"""GitHub Releases for this repository. Private by default, never infer public consent."""
import hashlib
import http.client
import json
import os
import subprocess
import time
from urllib.parse import quote

OWNER = "JR1050580864"
REPO = OWNER + "/ray-desktop-pet"
ORIGIN = "https://github.com/" + REPO + ".git"
BASE = "/repos/" + REPO
ENV = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as f:
        return "sha256:" + hashlib.file_digest(f, "sha256").hexdigest()


class APIError(RuntimeError):
    def __init__(self, status, method, route):
        self.status = status
        super().__init__(f"GitHub {method} {route} HTTP {status}")


class GitHub:
    def __init__(self, *, public_tag=None):
        self.public_tag = public_tag
        request = f"protocol=https\nhost=github.com\nusername={OWNER}\npath={REPO}.git\n\n"
        r = subprocess.run(["git", "credential", "fill"], input=request, env=ENV,
                           capture_output=True, text=True)
        fields = dict(x.split("=", 1) for x in r.stdout.splitlines() if "=" in x)
        require(not r.returncode and fields.get("username", "").lower() == OWNER.lower()
                and fields.get("password"), "请检查当前账号的 Git Credential Manager 登录状态。")
        self._token = fields["password"]
        self.verify_target()

    def request(self, method, route="", data=None, upload=None):
        # Fixed hosts. Never follow a redirect with an authorization header.
        host = "uploads.github.com" if upload else "api.github.com"
        headers = {"Authorization": "Bearer " + self._token, "User-Agent": "RayPet-Release",
                   "Accept": "application/vnd.github+json"}
        conn = http.client.HTTPSConnection(host, timeout=240 if upload else 35, blocksize=262144)
        stream = None
        try:
            if upload:
                stream = upload.open("rb")
                headers["Content-Length"] = str(upload.stat().st_size)
                headers["Content-Type"] = {".zip": "application/zip", ".exe": "application/octet-stream",
                                           ".txt": "text/plain"}[upload.suffix]
                body = stream
            elif data is not None:
                headers["Content-Type"] = "application/json"
                body = json.dumps(data).encode()
            else:
                body = None
            conn.request(method, BASE + route, body=body, headers=headers)
            response = conn.getresponse()
            raw = response.read()
            if response.status not in (200, 201):
                raise APIError(response.status, method, route)
            return json.loads(raw)
        finally:
            if stream:
                stream.close()
            conn.close()

    def verify_target(self):
        meta = self.request("GET")
        visibility = "public" if self.public_tag else "private"
        require(meta["id"] == 1514607757 and meta["visibility"] == visibility
                and meta["private"] == (visibility == "private") and not meta["archived"]
                and meta["full_name"] == REPO and meta["owner"]["type"] == "User"
                and meta["default_branch"] == "main" and meta["permissions"]["push"],
                f"请核对仓库、可见性（要求 {visibility}）、默认分支和写入权限。")

    def releases(self):
        result = []
        for page in range(1, 101):
            rows = self.request("GET", f"/releases?per_page=100&page={page}")
            result.extend(rows)
            if len(rows) < 100:
                return result
        raise RuntimeError("请核对完整的 Release 列表。")


def version_assets(dist, tag):
    stem = f"RayPet-{tag}-Live2D-win-x64"
    paths = [dist / (stem + suffix) for suffix in ("-Single.exe", "-Portable.zip")]
    manifest = dist / "SHA256SUMS.txt"
    expected = [digest(p)[7:] + "  " + p.name for p in paths]
    require(sorted(manifest.read_text(encoding="ascii").splitlines()) == sorted(expected),
            "本地附件与校验清单不一致。")
    return [manifest, *paths]


def notes(tag, commit, summary, shared):
    sheet, extra, operators = [json.loads((shared / name).read_bytes()) for name in
                               ("ray.json", "live2d.json", "operators.json")]
    actors = {sheet["name"]: list(sheet["outfits"].values()) + list(extra.values())}
    for profile in operators.values():
        actors[profile["name"]] = [item["name"] for item in profile["skins"].values()]
    lineup = "\n".join(f"- **{name}**　{'、'.join(skins)}" for name, skins in actors.items())
    return f"""## 莱伊桌宠 · Live2D · Windows x64

{summary.strip()}

一个应用包含 {len(actors)} 位干员、{sum(map(len, actors.values()))} 款 Live2D 皮肤。运行所需的模型已内置，请下载下方的单文件版或便携版。源码包不含美术素材和模型。

{lineup}

| 下载文件 | 使用方式 |
| --- | --- |
| *-Portable.zip（推荐） | 完整解压，保留 _internal 目录，运行 RayPet.exe |
| *-Single.exe | 双击后等待内置组件展开 |
| SHA256SUMS.txt | 用 PowerShell 的 Get-FileHash 核对 SHA-256 |

右键角色或托盘图标切换干员和皮肤。双击换装，或单击角色后按菜单中的数字键。滚轮缩放，左键拖动，Esc 退出。单击托盘兔子图标复位。

两种包均已完成全部皮肤的渲染和窗口交互测试。当前 EXE 未做数字签名。

[源码快照 {commit[:7]}](https://github.com/{REPO}/commit/{commit})"""


def check_draft(release, tag, commit):
    require(release["draft"] and release["tag_name"] == tag and release["target_commitish"] == commit,
            "同名版本已发布或草稿指向其他提交，停止写入。")


def missing_assets(release, expected):
    missing = dict(expected)
    for asset in release["assets"]:
        name = asset["name"]
        require(name in missing, f"发现额外或重复的附件 {name}，请单独检查。")
        size, sha = missing.pop(name)
        require(asset["state"] == "uploaded" and asset["size"] == size and asset.get("digest") == sha,
                f"{name} 不完整或摘要不一致，已保留原附件，未覆盖。")
    return missing


def publish(api, job, dist, tag, commit, summary, verified, allow_relay=False):
    require(api.public_tag in (None, tag), "公开发布授权与版本不符。")
    require(dist == job.parents[3] / "dist" and dist == dist.resolve(), "只允许上传项目根目录 dist 的附件。")
    assets = version_assets(dist, tag)
    expected = {p.name: (p.stat().st_size, digest(p)) for p in assets}
    require(expected == {name: tuple(spec) for name, spec in verified.items()},
            "dist 内的文件与本次验收结果不符。")
    api.verify_target()
    require(api.request("GET", "/git/ref/heads/main")["object"]["sha"] == commit,
            "远端 main 已发生变化，请重新核对。")
    matches = [r for r in api.releases() if r["tag_name"] == tag]
    require(len(matches) <= 1, "同名 Release 不唯一。")
    if matches:
        draft = matches[0]
    else:
        draft = api.request("POST", "/releases", {
            "tag_name": tag, "target_commitish": commit, "draft": True, "prerelease": False,
            "name": f"莱伊桌宠 {tag} · Live2D · Windows x64",
            "body": notes(tag, commit, summary, job / "payload/shared")})
    check_draft(draft, tag, commit)
    route = "/releases/" + str(int(draft["id"]))

    def remaining():
        # GitHub can list a starter before the upload or its digest is visible.
        # Never race an in-flight transfer, nor remove an existing release asset.
        for attempt in range(25):
            current = api.request("GET", route)
            check_draft(current, tag, commit)
            pending = [a["name"] for a in current["assets"] if a["name"] in expected and
                       (a["state"] == "starter" or (a["state"] == "uploaded" and not a.get("digest")))]
            if not pending:
                return missing_assets(current, expected)
            if attempt == 24:
                raise RuntimeError(f"草稿附件仍在处理中，已保留，稍后检查并续传 {pending}")
            time.sleep(5)

    interrupted = job / "direct-interrupted"
    for path in assets:
        if path.name not in remaining():
            continue
        # Do not compete with a previous transfer job in the same workspace.
        if (job / "relay-started").exists() or (allow_relay and interrupted.exists()):
            break
        require(digest(path) == expected[path.name][1], "附件在验收后发生变化。")
        print("上传", path, flush=True)
        try:
            api.request("POST", route + "/assets?name=" + quote(path.name), upload=path)
        except APIError as exc:
            if exc.status not in (408, 429, 500, 502, 503, 504):
                raise
            if exc.status == 429:
                raise RuntimeError("GitHub 限流，保留草稿，稍后重试。") from exc
        except (OSError, http.client.HTTPException):
            print("连接中断，重新查询草稿。", flush=True)
        if path.name in remaining():
            interrupted.touch()
            break
    missing = remaining()
    if missing:
        require(allow_relay, "大文件直传未完成，草稿已保留。核对 Actions 额度后可用 --relay 继续。")
        import relay
        api.verify_target()
        require(api.request("GET", "/actions/permissions")["enabled"], "此仓库未启用 Actions。")
        require(all(digest(p) == expected[p.name][1] for p in assets), "续传前 dist 校验失败。")
        (job / "relay-started").touch()
        transfer = relay.relay(job, draft["id"], tag, commit, [p for p in assets if p.name in missing],
                               private=api.public_tag is None)
        print("临时传输任务", transfer, flush=True)
        for _ in range(40):
            if not remaining():
                break
            runs = api.request("GET", "/actions/runs?event=push&head_sha=" + transfer)["workflow_runs"]
            if runs and runs[0]["status"] == "completed" and runs[0]["conclusion"] != "success":
                raise RuntimeError("任务未成功，请检查 " + runs[0]["html_url"])
            time.sleep(10)
    require(not remaining(), "附件尚未齐全，保留草稿及断点。")
    api.verify_target()
    require(api.request("GET", "/git/ref/heads/main")["object"]["sha"] == commit,
            "上传期间远端分支发生变化，保留草稿。")
    require(not any(t["ref"] == "refs/tags/"+tag for t in
                    api.request("GET", "/git/matching-refs/tags/" + tag)), "标签已存在，停止发布。")
    api.request("PATCH", route, {"draft": False, "prerelease": False, "make_latest": "true"})
    return confirm(api, tag, commit, expected)


def confirm(api, tag, commit, expected=None):
    api.verify_target()
    release = api.request("GET", "/releases/tags/" + tag)
    require(not release["draft"] and not release["prerelease"] and release["published_at"]
            and release["tag_name"] == tag and release["target_commitish"] == commit,
            "Release 状态与预期不符。")
    require(api.request("GET", "/releases/latest")["id"] == release["id"], "Latest 与预期不符。")
    if expected:
        require(not missing_assets(release, expected), "发布后附件缺失。")
    print(release["html_url"])
    for a in release["assets"]:
        print(a["browser_download_url"], a["size"], a.get("digest"))
    return release
