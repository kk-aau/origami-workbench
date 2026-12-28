"""Exercise updates in a disposable, standalone copy of the method book."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SOURCE = Path(__file__).resolve().parents[1]


class MethodBook(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "flat-origami-design"
        for name in ("methods", "references", "scripts"):
            shutil.copytree(SOURCE / name, self.root / name)
        for name in ("README.md", "SKILL.md"):
            shutil.copyfile(SOURCE / name, self.root / name)
        self.index = self.root / "references" / "catalog.md"

    def cmd(self, *args, ok=True):
        result = subprocess.run(
            [sys.executable, "-B", "-X", "utf8", "scripts/methods.py", *args],
            cwd=self.root, text=True, encoding="utf-8", capture_output=True,
        )
        self.assertEqual(result.returncode, 0 if ok else 1, result.stdout + result.stderr)
        return result.stdout + result.stderr

    def add(self, key="test-route", ok=True):
        return self.cmd("new", key, "--title", "局部改道测试", "--stage", "构造",
                        "--when", "试验替换", "--idea", "保留两个端点，再检查区域。", ok=ok)

    def test_checked_in_index_matches_methods(self):
        before = self.index.read_bytes()
        self.cmd("check")
        self.cmd("index")
        self.assertEqual(before, self.index.read_bytes())

    def test_new_item_is_draft_and_index_is_explicit(self):
        self.add()
        p = self.root / "methods" / "test-route.md"
        original = p.read_bytes()
        self.add(ok=False)
        self.add("duplicate-title", ok=False)
        self.assertEqual(original, p.read_bytes())
        self.assertFalse((p.parent / "duplicate-title.md").exists())
        self.cmd("check", ok=False)
        self.cmd("index")
        self.cmd("check")
        self.assertIn("test-route.md", self.index.read_text(encoding="utf-8").split("## 候选")[1])
        p.write_text(p.read_text(encoding="utf-8").replace("| 候选 |", "| 已复核 |"), encoding="utf-8")
        self.cmd("index", ok=False)

    def test_invalid_id_cannot_leave_the_methods_directory(self):
        for key in ("../outside", "MixedCase", "two--parts", "x" * 65):
            with self.subTest(key=key):
                self.add(key, ok=False)
        self.assertFalse((self.root / "outside.md").exists())

    def test_broken_reference_or_history_does_not_replace_index(self):
        self.add()
        p = self.root / "methods" / "test-route.md"
        old = self.index.read_bytes()
        body = p.read_text(encoding="utf-8")
        cases = [body.replace("r1 ·", "r2 ·"),
                 body.replace("## 证据与边界", "## 未登记章节"),
                 body.replace("试验替换", "[无效](unknown-method.md)"),
                 body.replace("试验替换", "[越界](../../outside.md)")]
        for invalid in cases:
            p.write_text(invalid, encoding="utf-8")
            self.cmd("index", ok=False)
            self.assertEqual(old, self.index.read_bytes())

    def test_new_revision_updates_the_index(self):
        self.add()
        p = self.root / "methods" / "test-route.md"
        body = p.read_text(encoding="utf-8")
        stamp = body.split("- r1 · ")[1].split(" · ")[0]
        p.write_text(body + f"- r2 · {stamp} · 缩小适用范围。\n", encoding="utf-8")
        self.cmd("index")
        self.cmd("check")
        row = next(s for s in self.index.read_text(encoding="utf-8").splitlines()
                   if "test-route.md" in s)
        self.assertIn("| r2 |", row)
