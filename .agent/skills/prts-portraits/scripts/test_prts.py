"""离线测试。所有图片由内存生成，归档位置为临时目录。"""
import hashlib
from http.client import IncompleteRead
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.parse import quote

from PIL import Image

import prts


class CatalogTest(unittest.TestCase):
    def test_page_and_paginated_files(self):
        section = ("|干员名=甲\n|精英0介绍=制服\n|精英2介绍=新装\n"
                   "<!--\n|时装2名称=旧\n-->\n|时装3名称=秋")
        page = {"title": "甲", "categories": [{"title": "分类:干员"}],
                "revisions": [{"slots": {"main": {"content": section}}}]}
        replies = [
            {"query": {"pages": [page]}},
            {"query": {"allimages": [{"name": f"立绘_甲_{k}.png"} for k in ("1", "1+", "2", "2b")]},
             "continue": {"aicontinue": "立绘_甲_skin3.png"}},
            {"query": {"allimages": [{"name": "立绘_甲_skin3.png"}, {"name": "立绘_甲_skin3_sp.png"}]}},
        ]
        with patch.object(prts, "query", side_effect=replies) as query:
            name, choices, files = prts.lookup("甲")
        self.assertEqual(name, "甲")
        self.assertEqual(choices, {"1": "精英零", "2": "精英二", "skin3": "秋"})
        self.assertEqual(files.keys(), choices.keys())
        self.assertIn("aicontinue", query.call_args.kwargs)
        page["categories"] = []
        with self.assertRaises(ValueError):
            prts.page_info(page)

    def test_interrupted_reply_has_bounded_retries(self):
        with patch.object(prts, "urlopen", side_effect=IncompleteRead(b"")) as request, \
                patch.object(prts.time, "sleep"):
            with self.assertRaises(IncompleteRead):
                prts.fetch(prts.API, 100)
        self.assertEqual(request.call_count, 3)


class PortraitsTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())) / "角色"
        self.pages, self.images = {}, {}
        self.add_operator("甲", {"1": "精英零", "2": "精英二", "skin1": "春", "skin3": "秋"})
        self.add_operator("乙", {"1": "精英零"})
        self.enterContext(patch.object(prts, "lookup", side_effect=self.lookup))
        self.download = self.enterContext(patch.object(
            prts, "download", side_effect=lambda meta: self.images[meta["name"]]))

    def add_operator(self, name, labels):
        files = {}
        for key in labels:
            filename = f"立绘_{name}_{key}.png"
            image = Image.new("RGBA", (16, 16), (20 * len(self.images), 80, 120, 255))
            image.putpixel((0, 0), (0, 0, 0, 0))
            buffer = io.BytesIO()
            image.save(buffer, "PNG")
            data = self.images[filename] = buffer.getvalue()
            files[key] = dict(name=filename, url="https://media.prts.wiki/a/ab/" + quote(filename),
                              size=len(data), mime="image/png", width=16, height=16,
                              sha1=hashlib.sha1(data).hexdigest())
        self.pages[name] = name, labels, files

    def lookup(self, name):
        if name not in self.pages:
            raise ValueError("未匹配到干员")
        return self.pages[name]

    def test_batch_preserves_original_bytes_and_numbers(self):
        self.assertEqual(prts.run(["甲、乙，甲"], self.root), 0)
        expected = {}
        for filename, data in self.images.items():
            _, name, key = filename.split("_")
            kind = "皮肤" if key.startswith("skin") else "核心立绘"
            expected[self.root / name / f"{kind}_{name}_{key}"] = data
        self.assertEqual({p: p.read_bytes() for p in self.root.rglob("*.png")}, expected)
        self.assertEqual(self.download.call_count, len(expected))
        self.download.reset_mock()
        self.assertEqual(prts.run(["甲", "乙"], self.root), 0)
        self.assertEqual(prts.run(["甲", "乙"], self.root, check=True), 0)
        self.download.assert_not_called()

    def test_check_missing_never_writes(self):
        self.assertNotEqual(prts.run(["乙"], self.root, check=True), 0)
        self.download.assert_not_called()
        self.assertFalse(self.root.exists())

    def test_conflict_preserves_existing_file(self):
        target = self.root / "乙" / "核心立绘_乙_1.png"
        target.parent.mkdir(parents=True)
        original = self.images["立绘_甲_2.png"]
        target.write_bytes(original)
        self.assertNotEqual(prts.run(["乙"], self.root), 0)
        self.assertEqual(target.read_bytes(), original)

    def test_unknown_name_and_wrong_png_do_not_stop_other_operators(self):
        self.images["立绘_甲_1.png"] = self.images["立绘_甲_2.png"]
        self.assertNotEqual(prts.run(["未匹配", "甲", "乙"], self.root), 0)
        self.assertFalse((self.root / "甲" / "核心立绘_甲_1.png").exists())
        self.assertEqual((self.root / "乙" / "核心立绘_乙_1.png").read_bytes(),
                         self.images["立绘_乙_1.png"])

    def test_interrupted_download_continues_and_rerun_fills_only_the_gap(self):
        original = self.download.side_effect
        self.download.side_effect = [IncompleteRead(b""), self.images["立绘_乙_1.png"]]
        self.pages["甲"] = "甲", {"1": "精英零"}, {"1": self.pages["甲"][2]["1"]}
        self.assertNotEqual(prts.run(["甲", "乙"], self.root), 0)
        self.assertTrue((self.root / "乙" / "核心立绘_乙_1.png").is_file())
        self.download.reset_mock()
        self.download.side_effect = original
        self.assertEqual(prts.run(["甲", "乙"], self.root), 0)
        self.download.assert_called_once_with(self.pages["甲"][2]["1"])

    def test_browser_import_checks_pixels_and_preserves_staging(self):
        stage = self.root.parent / "stage"
        stage.mkdir()
        for key in ("1", "2"):
            (stage / f"立绘_甲_{key}.png").write_bytes(self.images["立绘_甲_1.png"])
        (stage / "立绘_甲_skin1.png").write_bytes(b"bad")
        self.assertNotEqual(prts.run(["甲"], self.root, browser_dir=stage), 0)
        self.assertEqual([p.name for p in self.root.rglob("*.png")], ["核心立绘_甲_1.png"])
        self.assertEqual(len(list(stage.iterdir())), 3)
        self.download.assert_not_called()


if __name__ == "__main__":
    unittest.main(buffer=True)
