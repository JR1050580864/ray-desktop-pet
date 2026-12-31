"""Optional, resumable transfer to the verified draft in the same repository."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import time

REPO = "JR1050580864/ray-desktop-pet"
URL = f"https://github.com/{REPO}.git"
BLOCK = 19 * 1024 * 1024
TAG = r"v[0-9]+\.[0-9]+\.[0-9]+"
SHA = r"[0-9a-f]{40}"


def _git(folder, *args, stdin=None):
    # Always use the isolated bare repo. Never stage or check out into the user's tree.
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_TERMINAL_PROMPT="0", GCM_INTERACTIVE="never")
    cmd = ["git", "--git-dir", str(folder), "-c", "credential.username=JR1050580864",
           "-c", "http.version=HTTP/1.1", "-c", "http.postBuffer=67108864",
           "-c", "pack.compression=0", "-c", "pack.window=0", *args]
    try:
        p = subprocess.run(cmd, cwd=folder, input=stdin, env=env, capture_output=True, timeout=240)
    except subprocess.TimeoutExpired:
        raise RuntimeError(f"临时分支 git {args[0]} 超时") from None
    if p.returncode:
        raise RuntimeError(f"临时分支 git {args[0]} 失败，退出码 {p.returncode}")
    return p.stdout.decode("utf-8").strip()


def _save(job, state):
    tmp = job / "relay.json.tmp"
    tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
    tmp.replace(job / "relay.json")


def _prepare(job, release_id, tag, commit, files, private=True):
    token = secrets.token_hex(8)
    branch = f"transfer/ray-{tag}-{token}"
    db = job / f"relay-{token}.git"
    db.mkdir()
    _git(db, "init", "--bare", "--quiet", "--initial-branch=staging")
    _git(db, "remote", "add", "origin", URL)
    chain, tree, digests, restore = [], [], {}, []

    def add_blob(path, data):
        oid = _git(db, "hash-object", "-w", "--stdin", stdin=data)
        tree.append(f"100644 blob {oid}\t{path}\n")

    def checkpoint(message):
        oid = _git(db, "mktree", stdin="".join(tree).encode())
        parent = ["-p", chain[-1]] if chain else []
        chain.append(_git(db, "commit-tree", oid, *parent, "-m", message))

    for i, f in enumerate(files):
        h = hashlib.sha256()
        with f.open("rb") as stream:
            count = 0
            while data := stream.read(BLOCK):
                h.update(data)
                add_blob(f"asset-{i}-{count:06}.bin", data)
                count += 1
                checkpoint(f"Transfer {f.name} part {count}")
        if not count:
            raise RuntimeError(f"空附件 {f.name}")
        digests[f.name] = h.hexdigest()
        restore.append(f"cat asset-{i}-*.bin > {f.name}")
    checks = "".join(f"{digest}  {name}\n" for name, digest in digests.items())
    add_blob("checks.txt", checks.encode())
    yaml = Path(__file__).with_name("relay.yml").read_text(encoding="utf-8")
    for key, value in {"TAG": tag, "ID": str(release_id), "COMMIT": commit, "REPO": REPO,
                       "BRANCH": branch, "PRIVATE": "true" if private else "false",
                       "RESTORE": "\n          ".join(restore)}.items():
        yaml = yaml.replace(f"@{key}@", value)
    # The only commit with a workflow comes after all binary checkpoints.
    workflow = _git(db, "hash-object", "-w", "--stdin", stdin=yaml.encode())
    for name in ("ray-release.yml", "workflows"):
        mode = "100644 blob" if name.endswith(".yml") else "040000 tree"
        workflow = _git(db, "mktree", stdin=f"{mode} {workflow}\t{name}\n".encode())
    tree.append(f"040000 tree {workflow}\t.github\n")
    checkpoint(f"Attach verified Live2D files to draft {tag}")
    _git(db, "update-ref", "refs/heads/staging", chain[-1])
    state = dict(id=release_id, tag=tag, commit=commit, token=token, chain=chain, files=digests, private=private)
    _save(job, state)
    return state


def _target(job, state):
    token = state["token"]
    if not re.fullmatch(r"[0-9a-f]{16}", token) or not re.fullmatch(TAG, state["tag"]):
        raise RuntimeError("临时分支记录不合法")
    db = job / f"relay-{token}.git"
    if (not db.is_dir() or db.resolve() != db or
            _git(db, "remote", "get-url", "--push", "--all", "origin") != URL or
            _git(db, "remote", "get-url", "--all", "origin") != URL or
            _git(db, "rev-list", "--reverse", "refs/heads/staging").splitlines() != state["chain"]):
        raise RuntimeError("临时仓库与本次发布记录不匹配")
    return db, f"refs/heads/transfer/ray-{state['tag']}-{token}"


def _tip(db, ref):
    line = _git(db, "ls-remote", "--heads", "origin", ref)
    return line.split()[0] if line else ""


def relay(job: Path, release_id: int, tag: str, commit: str, missing: list[Path], *, private=True) -> str:
    """After caller checks destination and draft, stage missing assets and return the run's head SHA."""
    job = job.resolve(strict=True)
    if any(p.resolve().parent != job.parents[3] / "dist" for p in missing):
        raise RuntimeError("续传仅允许项目根目录 dist 中的验收附件。")
    if (type(release_id) is not int or release_id <= 0 or not re.fullmatch(TAG, tag)
            or not re.fullmatch(SHA, commit)):
        raise RuntimeError("发布参数不合法")
    prefix = f"RayPet-{tag}-Live2D-win-x64-"
    allowed = {prefix+"Single.exe", prefix+"Portable.zip", "SHA256SUMS.txt"}
    names = {f.name for f in missing}
    if not names or len(names) != len(missing) or not names <= allowed:
        raise RuntimeError("附件清单不合法")
    record = job / "relay.json"
    state = json.loads(record.read_text(encoding="utf-8")) if record.exists() else None
    if not state or state.get("closed"):
        state = _prepare(job, release_id, tag, commit, missing, private)
    if state.get("private", True) != private:
        raise RuntimeError("中转记录与本次仓库可见性不同。")
    if (state["id"], state["tag"], state["commit"]) != (release_id, tag, commit):
        raise RuntimeError("不能沿用其他发布的临时分支")
    for f in missing:
        with f.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != state["files"].get(f.name):
                raise RuntimeError(f"附件变化，停止续传 {f.name}")
    db, ref = _target(job, state)
    chain = state["chain"]
    tip = _tip(db, ref)
    if tip and tip not in chain:
        raise RuntimeError("临时分支已被其他人修改")
    for index in range(chain.index(tip) + 1 if tip else 0, len(chain)):
        new = chain[index]
        print(f"{ref} {index + 1}/{len(chain)}", flush=True)
        for attempt in range(6):
            try:
                _git(db, "push", f"--force-with-lease={ref}:{tip}", "origin", f"{new}:{ref}")
                break
            except RuntimeError:
                current = _tip(db, ref)
                if current == new:
                    break
                if current != tip or attempt == 5:
                    raise
                time.sleep(2)
        tip = new
    if _tip(db, ref) != chain[-1]:
        raise RuntimeError("传输结束后远端分支校验失败")
    return chain[-1]


def cleanup(job: Path) -> None:
    """Remove only our own exact completed branch. Keep the local receipt for retries."""
    job = job.resolve(strict=True)
    record = job / "relay.json"
    if not record.exists():
        return
    state = json.loads(record.read_text(encoding="utf-8"))
    if state.get("closed"):
        return
    db, ref = _target(job, state)
    tip = _tip(db, ref)
    if tip:
        if tip != state["chain"][-1]:
            raise RuntimeError("远端分支与最终传输提交不匹配，已保留")
        _git(db, "push", f"--force-with-lease={ref}:{tip}", "origin", f":{ref}")
        if _tip(db, ref):
            raise RuntimeError("临时分支清理未完成")
    state["closed"] = True
    _save(job, state)
