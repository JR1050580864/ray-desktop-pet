"""Project-specific Windows release. Only 'ship' can push or write to GitHub."""
import argparse
import http.client
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

from github_release import ENV, ORIGIN, OWNER, REPO, GitHub, confirm, publish, require
from distribution import inventory, promote
from stage_live2d import model_files

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
STORE = ROOT / ".tools/packaging"
VENV = STORE / "venv/Scripts/python.exe"
# The wardrobe test checks that the source snapshot has one shared launcher.
# The packaged payload is separately selected by stage_live2d.
INPUTS = ("runtime", "shared", ":(top,glob)启动*.cmd")
SKILL = ".agent/skills/ray-release"
TAG = re.compile(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")


def git(*args):
    p = subprocess.run(["git", "-c", f"credential.username={OWNER}", "-c", "http.version=HTTP/1.1",
                        "-c", "core.quotepath=false", *args], env=ENV, cwd=ROOT,
                       stdout=subprocess.PIPE, check=True)
    return p.stdout.decode("utf8").rstrip("\r\n")


def check_source(base, head):
    """Check every new tree, including files force-added and later removed."""
    require(not git("status", "--porcelain", "--", ".gitignore"), "请先提交源码同步规则。")
    git("merge-base", "--is-ancestor", base, head)
    revisions = git("rev-list", base + ".." + head).splitlines() or [head]
    for revision in revisions:
        paths = git("ls-tree", "-r", "-z", "--name-only", revision)
        result = subprocess.run(["git", "check-ignore", "--no-index", "--stdin", "-z"],
                                cwd=ROOT, input=paths.encode("utf8"), stdout=subprocess.PIPE)
        require(result.returncode in (0, 1), "无法核对源码同步范围。")
        excluded = result.stdout.decode("utf8").split("\0")[:-1]
        require(not excluded, f"{revision[:8]} 含本地专用文件，禁止推送 {excluded[:8]}")
        embedded = subprocess.run(["git", "grep", "-IlE", "data:(image|video)/[^; ]+;base64,[a-zA-Z0-9+/]{64}",
                                   revision, "--"], cwd=ROOT)
        require(embedded.returncode == 1, f"请核对 {revision[:8]} 中的嵌入图片或视频。")
    print("源码范围检查通过，已检查提交数", len(revisions), flush=True)


def number(tag):
    m = TAG.fullmatch(tag)
    require(m and all(int(x) <= 65535 for x in m.groups()), "版本格式应为 vX.Y.Z，分量范围 0–65535。")
    return tuple(map(int, m.groups()))


def versions(root):
    files = [root / "runtime" / n for n in ("package.json", "package-lock.json")]
    pkg, lock = [json.loads(p.read_bytes()) for p in files]
    require(pkg["name"] == lock["name"] == "ray-pet" and
            pkg["version"] == lock["version"] == lock["packages"][""]["version"],
            "请先核对 package.json 与 package-lock.json 的名称及三个版本字段。")
    tag = "v" + pkg["version"]
    number(tag)
    return tag, files


def prepare(root, tag):
    old, files = versions(root)
    require(number(tag) >= number(old), "禁止降低版本。")
    if old == tag:
        return
    changes = []
    for i, path in enumerate(files, start=1):
        raw = path.read_bytes()
        expected = json.loads(raw)
        expected["version"] = tag[1:]
        if i == 2:
            expected["packages"][""]["version"] = tag[1:]
        updated = re.sub(rb'("version"\s*:\s*")[^"]+"', rb'\g<1>' + tag[1:].encode() + b'"', raw, count=i)
        require(json.loads(updated) == expected, f"检查版本字段排布 {path}")
        changes.append((path, updated))
    for path, data in changes:
        path.write_bytes(data)
    require(versions(root)[0] == tag, "本地版本检查失败。")


def refs(offline=False):
    lines = (git("show-ref", "--heads", "--tags", "--dereference") if offline else
             git("ls-remote", "origin", "refs/heads/main", "refs/tags/*"))
    pairs = dict(reversed(line.split()) for line in lines.splitlines())
    tags = {ref[10:]: pairs.get(ref + "^{}", sha) for ref, sha in pairs.items()
            if ref.startswith("refs/tags/") and not ref.endswith("^{}")}
    return pairs["refs/heads/main"], tags


def proposal(declared, tags, head, dirty, drafts):
    if declared in drafts:
        return f"核对已有草稿 {declared}，目标 {drafts[declared]}"
    current = max((t for t in tags if TAG.fullmatch(t)), key=number, default=None)
    if not current or number(declared) > number(current):
        return declared
    if tags[current] == head and not dirty:
        return f"{current} 已标记此提交。仅核对发布状态，不重复发版。"
    x, y, z = number(current)
    next_tag = f"v{x}.{y}.{z + 1}"
    if next_tag in drafts:
        return f"已有草稿 {next_tag}，先核对再继续。"
    number(next_tag)
    return next_tag


def snapshot(commit, dest):
    archive = dest / "src.zip"
    git("archive", "--format=zip", "-0", "--output=" + str(archive), commit, "--", *INPUTS)
    with zipfile.ZipFile(archive) as bundle:
        bundle.extractall(dest)
    # Source archives deliberately contain no artwork or model exports.
    models = model_files(ROOT, dest, dest)
    print("已从本机载入 Live2D 运行文件", len(models), flush=True)
    for name in ("electron/package.json", "electron/dist", "pngjs"):
        src, dst = [p / "runtime/node_modules" / name for p in (ROOT, dest)]
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            shutil.copyfile(src, dst)


def build(tag, commit):
    require(VENV.exists(), "请先按技能中的说明在本项目安装 PyInstaller。")
    builds = STORE / "builds"
    builds.mkdir(parents=True, exist_ok=True)
    job = Path(tempfile.mkdtemp(prefix="live-", dir=builds))
    print("构建", job, flush=True)
    with tempfile.TemporaryDirectory(prefix="src-", dir=STORE) as temp:
        src = Path(temp)
        snapshot(commit, src)
        require(versions(src)[0] == tag, "提交与版本号不匹配。")
        subprocess.run(["node", "runtime/test.mjs"], cwd=src, check=True)
        subprocess.run(["node", "runtime/test-wardrobe.mjs", "--installed"], cwd=src, check=True)
        subprocess.run([VENV, "-X", "utf8", HERE / "build.py", "--source", src, "--job", job,
                        "--commit", commit], cwd=ROOT, check=True)
        require(model_files(src, src) == model_files(job / "payload", src),
                "打包后的 Live2D 资源与构建快照不同。")
    # Run the independent install test from the host Python. On some Windows
    # desktops a venv launcher under Documents cannot create a temp profile.
    # Import the archive reader from the exact environment that built the EXE.
    verify_env = {**ENV, "PYTHONPATH": str(VENV.parents[1] / "Lib/site-packages"), "PYTHONNOUSERSITE": "1"}
    subprocess.run([sys.executable, "-X", "utf8", HERE / "verify.py", "--job", job],
                   cwd=ROOT, env=verify_env, check=True)
    return job


def evidence(job, tag):
    report = json.loads((job / "validation.json").read_bytes())
    catalog = json.loads((job / "catalog.json").read_bytes())
    require(catalog and all(set(report[key]) == set(catalog) for key in ("Portable", "Single")),
            "两种发行包必须通过全部干员和皮肤的验收。")
    return inventory(job / "dist", tag)


def validated(tag, commit, new):
    receipts = STORE / "receipts"
    receipt = receipts / f"{tag}-{commit}.json"
    if not receipt.exists():
        require(new, "发现同名远端版本但没有本机验收记录，禁止重建并覆盖。")
        job = build(tag, commit)
        record = dict(tag=tag, commit=commit, job=job.name, files=evidence(job, tag))
        receipts.mkdir(parents=True, exist_ok=True)
        with receipt.open("x", encoding="utf8") as f:
            json.dump(record, f, indent=2)
    record = json.loads(receipt.read_bytes())
    require(record["tag"] == tag and record["commit"] == commit and
            re.fullmatch(r"live-[a-z0-9_]+", record["job"]), "验收记录不匹配。")
    job = STORE / "builds" / record["job"]
    require(evidence(job, tag) == record["files"], "本地文件与原验收记录不一致，停止续传。")
    dist = promote(ROOT, job, tag, record["files"])
    print("已验收的发行文件", dist, flush=True)
    return job, dist, record["files"]


def clean(commit):
    require(git("rev-parse", "HEAD") == commit and git("branch", "--show-current") == "main",
            "HEAD 或分支变化，请重新核对。")
    require(not git("status", "--porcelain", "--untracked-files=all", "--", *INPUTS, "Live2D", SKILL, ".gitignore")
            and not git("diff", "--cached", "--name-only"), "构建输入、技能或暂存区存在未提交的变更。")
    require(git("ls-files", "--", SKILL + "/scripts/release.py"), "请先把发布技能纳入项目。")


def ship(api, args, head, published, drafts, remote, tags):
    tag = args.tag
    require(api.public_tag in (None, tag), "公开同步授权与版本不符。")
    require(head == args.commit and versions(ROOT)[0] == tag, "请指定当前提交的完整 SHA 和版本。")
    clean(head)
    require(tag not in drafts or drafts[tag] == head, "同名草稿的目标提交不一致。")
    done = tag in published
    if done:
        require(tags.get(tag) == head, "已发布版本对应其他提交。")
    else:
        require(tag not in tags, "标签已存在，不会覆盖。")
        check_source(remote, head)
        print("待推送的提交\n" + git("log", "--oneline", remote + ".." + head), flush=True)
    job, dist, expected = validated(tag, head, not done and tag not in drafts)
    clean(head)
    if done:
        confirm(api, tag, head, expected)
    else:
        if tag not in drafts:
            require(model_files(ROOT, ROOT) == model_files(job / "payload", ROOT),
                    "本地模型与本次验收副本不同，请在上传前核对。")
        api.verify_target()
        require(refs() == (remote, tags), "构建期间远端分支或标签发生变化。")
        if remote != head:
            git("-c", "push.followTags=false", "push", "origin", head + ":refs/heads/main")
        require(refs()[0] == head, "推送后远端 main 校验失败。")
        publish(api, job, dist, tag, head, args.summary, expected, allow_relay=args.relay)
    tip, actual = refs()
    require(actual.get(tag) == head and tip == head, "远端 main 或标签与验收提交不符。")
    import relay
    relay.cleanup(job)
    git("fetch", "--no-tags", "origin", f"refs/tags/{tag}:refs/tags/{tag}")
    print("发布验证完成", tag, head)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    plan = sub.add_parser("plan", help="只读检查")
    plan.add_argument("--offline", action="store_true")
    check = sub.add_parser("check-source", help="只读核对待推送提交，不打包或写入远端")
    check.add_argument("--base", default="origin/main")
    setup = sub.add_parser("prepare", help="仅更新本地版本字段")
    setup.add_argument("--tag", required=True)
    sub.add_parser("preview", help="本地试打包当前提交，不推送、不复用").add_argument("--commit", required=True)
    release = sub.add_parser("ship", help="验收、推送、创建或续传草稿、发布并校验")
    release.add_argument("--tag", required=True)
    release.add_argument("--commit", required=True)
    release.add_argument("--summary", required=True)
    release.add_argument("--relay", action="store_true", help="仅在直传中断后允许使用同一仓库的 Actions 续传")
    for command in (plan, setup, release):
        command.add_argument("--public-target", metavar="OWNER/REPO@vX.Y.Z",
                             help="仅在用户明确同意公开该版本的源码和发行附件后指定。默认为私有。")
    args = parser.parse_args()
    require(git("branch", "--show-current") == "main", "请核对当前分支，应为 main。")
    head = git("rev-parse", "HEAD")
    if args.cmd == "check-source":
        check_source(git("rev-parse", "--verify", "--end-of-options", args.base + "^{commit}"), head)
        return
    if args.cmd == "preview":
        require(head == args.commit, "提交号不匹配。")
        tag = "v" + json.loads(git("show", head + ":runtime/package.json"))["version"]
        number(tag)
        job = build(tag, head)
        files = evidence(job, tag)
        print(promote(ROOT, job, tag, files), files)
        return
    for flags in ([], ["--push"]):
        require(git("remote", "get-url", *flags, "--all", "origin") == ORIGIN, "仓库 URL 不符合预期。")
    offline = getattr(args, "offline", False)
    public_tag = None
    if args.public_target is not None:
        repo, _, public_tag = args.public_target.partition("@")
        require(repo == REPO and TAG.fullmatch(public_tag) and not offline
                and public_tag == getattr(args, "tag", public_tag), "公开仓库或版本指定错误。")
    api = None if offline else GitHub(public_tag=public_tag)
    rows = [] if offline else api.releases()
    drafts = {r["tag_name"]: r["target_commitish"] for r in rows if r["draft"]}
    published = {r["tag_name"] for r in rows if not r["draft"]}
    remote, tags = refs(offline)
    declared = versions(ROOT)[0]
    if args.cmd == "plan":
        dirty = git("status", "--porcelain", "--untracked-files=all")
        # Ignored model edits are release inputs even when Git is clean.
        receipt = STORE / "receipts" / f"{declared}-{head}.json"
        if tags.get(declared) == head and not dirty and receipt.is_file():
            job = json.loads(receipt.read_bytes())["job"]
            require(re.fullmatch(r"live-[a-z0-9_]+", job), "验收记录不匹配。")
            payload = STORE / "builds" / job / "payload"
            if payload.is_dir() and model_files(ROOT, ROOT) != model_files(payload, ROOT):
                dirty = "本地 Live2D 运行文件有更新，打包时读取，不提交素材。"
        target = "仅本地" if offline else ("已确认公开仓库 " if public_tag else "已确认私有仓库 ") + ORIGIN
        print(target, "\nHEAD", head,
              "\nmain", remote, "\n当前版本", declared, "\n草稿", "未联网检查" if offline else drafts,
              "\n变更\n" + dirty)
        print("建议", proposal(declared, tags, head, dirty, drafts))
        if not offline and remote != head:
            git("merge-base", "--is-ancestor", remote, head)
            print(git("log", "--stat", remote + ".." + head))
        return
    tag = args.tag
    number(tag)
    require(sum(r["tag_name"] == tag for r in rows) <= 1, "存在重名的 Release。")
    if args.cmd == "prepare" or tag not in published:
        require(all(number(tag) > number(t) for t in tags.keys() | published if TAG.fullmatch(t)),
                "只能发布高于既有标签的正式版本。")
    if args.cmd == "prepare":
        require(tag not in drafts, "已有草稿，先检查断点。")
        prepare(ROOT, tag)
        print("本地版本", tag)
    else:
        require(args.summary.strip(), "请输入此次发布的实际变更摘要。")
        ship(api, args, head, published, drafts, remote, tags)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, http.client.HTTPException, subprocess.CalledProcessError,
            KeyError, ValueError) as exc:
        sys.exit(f"已停止 · {exc}")
