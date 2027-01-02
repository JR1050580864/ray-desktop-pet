"""Resolve PRTS operator pages and archive the original PNGs without replacing files."""
import argparse
import hashlib
from http.client import HTTPException
import io
import json
import os
from pathlib import Path
import re
import tempfile
import time
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode, urlsplit
from urllib.request import Request, urlopen

from PIL import Image


ROOT = Path(__file__).resolve().parents[4] / "参考素材" / "角色"
API = "https://prts.wiki/api.php"
KINDS = {"1": "精英零", "2": "精英二"}
SUFFIX = re.compile(r"(?:1|2|skin[1-9][0-9]*)")


def safe_name(name):
    name = unicodedata.normalize("NFC", name.strip()).replace("（", "(").replace("）", ")")
    if (not name or name.startswith(".") or name.endswith(".") or Path(name).is_reserved()
            or re.search(r'[\\/:*?"<>|#\[\]{}\x00-\x1f]', name)):
        raise ValueError(f"无效干员名 {name!r}")
    return name


def fetch(url, limit):
    req = Request(url, headers={"User-Agent": "PRTS-Portraits/1.0 (local artwork organizer)",
                                "Referer": "https://prts.wiki/"})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=25) as response:
                if response.geturl() != url:
                    raise ValueError("原址发生跳转，请核对网页")
                data = response.read(limit + 1)
                if len(data) > limit:
                    raise ValueError("响应超过预期大小")
                return data
        except (URLError, TimeoutError, ConnectionError, HTTPException) as exc:
            if attempt == 2 or (isinstance(exc, HTTPError) and exc.code not in (429, 500, 502, 503, 504)):
                raise
            time.sleep(2 ** attempt)


def query(**params):
    url = API + "?" + urlencode(dict(action="query", format="json", formatversion=2, **params))
    result = json.loads(fetch(url, 4 * 1024 * 1024))
    if "error" in result or "query" not in result:
        raise ValueError(f"PRTS 查询失败 {result.get('error', '')}")
    return result


def page_info(page):
    if not any(c["title"] == "分类:干员" for c in page.get("categories", [])):
        raise ValueError("未找到唯一的干员条目，请在干员一览核名")
    name = safe_name(page["title"])
    section = page["revisions"][0]["slots"]["main"]["content"]
    section = re.sub(r"<!--.*?-->", "", section, flags=re.S)
    fields = {k.strip(): v.strip() for k, v in re.findall(r"^\s*\|([^=\n]+)=(.*)$", section, re.M)}
    if fields.get("干员名") != name:
        raise ValueError("干员信息与页面标题不符")
    expected = {v: KINDS[v] for i, v in (("0", "1"), ("2", "2")) if fields.get(f"精英{i}介绍")}
    if not expected:
        raise ValueError("未能识别精英立绘选项，请核对详情页")
    for key, value in fields.items():
        match = re.fullmatch(r"时装([1-9][0-9]*)名称", key)
        if match and value:
            expected["skin" + match[1]] = value
    return name, expected


def variant(name, filename):
    prefix = f"立绘_{name}_"
    if filename.startswith(prefix) and filename.endswith(".png"):
        key = filename[len(prefix):-4]
        if SUFFIX.fullmatch(key):
            return key
    return None


def lookup(requested):
    # Only follow PRTS's own redirects. Never take the first fuzzy search hit.
    result = query(titles=requested, redirects=1, prop="categories|revisions",
                   clcategories="分类:干员", rvprop="content", rvslots="main", rvsection=1)
    page, = result["query"]["pages"]
    name, expected = page_info(page)
    images = {}
    more = {}
    while True:
        result = query(list="allimages", aiprefix=f"立绘_{name}_", ailimit=50,
                       aiprop="url|size|mime|sha1", **more)
        for item in result["query"]["allimages"]:
            key = variant(name, item["name"])
            if key:
                images[key] = item
        more = result.get("continue")
        if not more:
            return name, expected, images


def download(meta):
    url = urlsplit(meta["url"])
    path = unquote(url.path)
    if (url.scheme != "https" or url.netloc != "media.prts.wiki" or url.query or url.fragment
            or not re.fullmatch(r"/[a-f0-9]/[a-f0-9]{2}/" + re.escape(meta["name"]), path)):
        raise ValueError("原图地址与 PRTS 文件名不一致")
    return fetch(meta["url"], meta["size"])


def inspect_png(data, meta):
    if meta is not None:
        if (meta["mime"] != "image/png" or len(data) != meta["size"]
                or hashlib.sha1(data).hexdigest() != meta["sha1"]):
            raise ValueError("文件与 PRTS 原图的格式、字节数或校验值不符")
    with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
        image.verify()
    with Image.open(io.BytesIO(data), formats=["PNG"]) as image:
        if meta is not None and image.size != (meta["width"], meta["height"]):
            raise ValueError("尺寸与 PRTS 原图不符")
        rgba = image.convert("RGBA")
        if not rgba.getbbox():
            raise ValueError("整张图片透明")
        size = f"{image.width}×{image.height}"
        return size, hashlib.sha256(rgba.tobytes()).digest()


def archive_path(root, name, key):
    folder = root / name
    # Reject redirected operator folders, including Windows directory junctions.
    if folder.resolve().parent != root.resolve() or folder.is_symlink() or folder.is_junction():
        raise ValueError("干员目录指向其他位置")
    kind = "皮肤" if key.startswith("skin") else "核心立绘"
    target = folder / f"{kind}_{name}_{key}.png"
    if target.is_symlink():
        raise ValueError("目标是符号链接")
    return target


def publish(target, data):
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = tempfile.NamedTemporaryFile(dir=target.parent, suffix=".part", delete=False)
    temp = Path(tmp.name)
    try:
        with tmp:
            tmp.write(data)
        # Both operations fail if a file appeared during the download.
        if os.name == "nt":
            temp.rename(target)
        else:
            os.link(temp, target)
    finally:
        temp.unlink(missing_ok=True)


def browser_images(directory, name):
    images = {}
    for path in directory.iterdir():
        key = variant(name, path.name)
        if key and path.is_file() and not path.is_symlink():
            images[key] = path
    if not images:
        raise ValueError("暂存目录没有该干员的原名 PNG")
    return name, {k: KINDS.get(k, k) for k in sorted(images)}, images


def process(root, name, key, source, check, seen):
    target = archive_path(root, name, key)
    local = isinstance(source, Path)
    meta = None if local else source
    if meta is not None and variant(name, meta["name"]) != key:
        raise ValueError("文件名与所选立绘不符")
    exists = target.exists()
    if exists:
        data = target.read_bytes()
        if local and data != source.read_bytes():
            raise ValueError("同名文件内容不同，已保留原文件")
    elif check:
        raise ValueError("本机缺图")
    else:
        data = source.read_bytes() if local else download(meta)
    try:
        fingerprint = inspect_png(data, meta)
    except (OSError, SyntaxError, ValueError) as exc:
        if exists:
            raise ValueError(f"{target.name} 已保留，{exc}") from exc
        raise
    if fingerprint in seen and seen[fingerprint] != target:
        raise ValueError(f"与 {seen[fingerprint].name} 像素重复，请核对")
    if not exists:
        publish(target, data)
    seen[fingerprint] = target
    print("  ", "已核实" if exists else "新增", target.name, fingerprint[0])
    return not exists


def run(names, root=ROOT, check=False, browser_dir=None):
    inputs = [v.strip() for value in names for v in re.split(r"[、,，;；\r\n]+", value) if v.strip()]
    if not inputs:
        print("请提供干员名称")
        return 1
    done, seen = set(), {}
    added = verified = errors = 0
    failures = (OSError, HTTPException, ValueError, KeyError, IndexError, TypeError, SyntaxError,
                Image.DecompressionBombError)
    for raw in dict.fromkeys(inputs):
        try:
            requested = safe_name(raw)
            if requested in done:
                continue
            if browser_dir is None:
                name, expected, images = lookup(requested)
            else:
                name, expected, images = browser_images(browser_dir, requested)
            if name != raw:
                print(raw, "→", name)
            if name in done:
                continue
            done.add(name)
            print(name, " / ".join(expected.values()), flush=True)
            extras = images.keys() - expected.keys()
            if extras:
                print("  文件库另有未在详情页匹配的编号，待核对", sorted(extras))
                errors += 1
        except failures as exc:
            print("待核对", raw, exc)
            errors += 1
            continue
        for key, label in expected.items():
            try:
                if key not in images:
                    raise ValueError("详情页有此选项，原图库未找到对应 PNG")
                if process(root, name, key, images[key], check, seen):
                    added += 1
                else:
                    verified += 1
            except failures as exc:
                print("  待核对", name, key, label, exc)
                errors += 1
    print(f"新增 {added} 张，已有并核实 {verified} 张，待核对 {errors} 项")
    return int(bool(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="从 PRTS 按干员归档精英零、精英二和全部时装原图")
    parser.add_argument("names", nargs="+", help="干员名，可用顿号或逗号分隔")
    parser.add_argument("--check", action="store_true", help="只核对已有文件，不写入或下载图片")
    parser.add_argument("--browser-dir", type=Path, help="离线导入 Chrome 已保存的原名 PNG，需人工核对网页清单")
    args = parser.parse_args()
    raise SystemExit(run(args.names, check=args.check, browser_dir=args.browser_dir))
