"""Maintain the project method catalogue using only the Python standard library."""
import argparse
from datetime import date
import os
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PROJECT = next((p for p in ROOT.parents if ROOT.parent == p / "docs/skills"
                and (p / "src/app/numberOrigami.ts").is_file()), None)
CARDS = ROOT / "methods"
INDEX = ROOT / "references" / "catalog.md"
ID = re.compile(r"[a-z][a-z0-9]*(?:-[a-z0-9]+)*")
STATES = ("已复核", "候选", "暂缓", "归档")
HEADINGS = ("前提与限制", "做法", "反例与回退", "证据与边界", "修订记录")
HEADER = "| 阶段 | 状态 | 何时考虑 |\n|---|---|---|"
DRAFT = "尚未复核"
VERSION = re.compile(r"- r([1-9][0-9]*) · (\d{4}-\d\d-\d\d) · (.+)")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def field(value):
    require(value.strip() and value == value.strip() and "\n" not in value
            and "\r" not in value and "|" not in value, "字段须为单行文本，不能含竖线或首尾空格")
    return value


def read_card(path):
    require(ID.fullmatch(path.stem) and not path.is_symlink(), "文件名须为小写英文短词，词间用连字符")
    body = path.read_text(encoding="utf-8")
    sections = re.split(r"^## (.+)$", body, flags=re.M)
    require(tuple(sections[1::2]) == HEADINGS, "章节缺失、重复或顺序不符，请对照维护规范")
    lines = sections[0].strip().splitlines()
    require(len(lines) == 5 and lines[0].startswith("# ") and not lines[1]
            and "\n".join(lines[2:4]) == HEADER, "标题或元数据表格式不符")
    title = field(lines[0][2:])
    columns = lines[4].split("|")
    require(len(columns) == 5 and not columns[0] and not columns[-1], "元数据表须有三列")
    stage, state, usage = [field(c.strip()) for c in columns[1:-1]]
    require(state in STATES, "未知状态 " + state)
    fields = dict(zip(HEADINGS, (v.strip() for v in sections[2::2])))
    require(all(fields.values()), "各节须有内容")
    evidence = fields["证据与边界"]
    require(all(re.search(r"^- " + k + r" \S", evidence, flags=re.M)
                for k in ("依据", "范围")), "证据须分别写明依据和范围")
    if state == "已复核":
        require(DRAFT not in evidence and "待补" not in body, "不能将未复核的候选标为已复核")
    previous = None
    for i, line in enumerate(fields["修订记录"].splitlines(), 1):
        match = VERSION.fullmatch(line)
        require(match and int(match[1]) == i and match[3].strip(), "修订须从 r1 逐条连续追加")
        day = date.fromisoformat(match[2])
        require(not previous or day >= previous, "修订日期倒序")
        previous = day
    return stage, title, state, usage, i


def catalogue():
    entries = []
    titles = set()
    for path in sorted(CARDS.glob("*.md")):
        try:
            stage, title, state, usage, rev = read_card(path)
            require(title not in titles, "方法重名，请检查是否应更新原方法")
            titles.add(title)
            entries.append((STATES.index(state), stage, title, usage, path.stem, rev))
        except ValueError as exc:
            raise ValueError(f"{path.name}，{exc}") from exc
    require(entries, "未找到方法")
    lines = ["# 平面折纸方法目录", "",
             "按当前问题选择，先读对应条目的前提和证据范围。目录由 methods.py 生成，修改方法原文后重建。"]
    active = None
    stages = ["读图", "表达", "构造", "优化", "验算"]
    def ordering(row):
        pos = stages.index(row[1]) if row[1] in stages else len(stages)
        return row[0], pos, row[1], row[2]

    for group, stage, title, usage, key, rev in sorted(entries, key=ordering):
        if group != active:
            active = group
            lines.extend(["", "## " + STATES[group], "",
                          "| 阶段 | 方法 | 何时考虑 | 修订 |", "|---|---|---|---|"])
        lines.append(f"| {stage} | [{title}](../methods/{key}.md) | {usage} | r{rev} |")
    return "\n".join(lines) + "\n", len(entries)


def verify_links(project, expected):
    files = [ROOT / "SKILL.md", ROOT / "README.md", *CARDS.glob("*.md"),
             *(ROOT / "references").glob("*.md")]
    if INDEX not in files:
        files.append(INDEX)
    for path in files:
        body = expected if path == INDEX else path.read_text(encoding="utf-8")
        for href in re.findall(r"\[[^\]]+\]\(([^)]+)\)", body):
            if href.startswith(("https://", "http://", "#")):
                continue
            target = (path.parent / href.split("#")[0]).resolve()
            require(target.is_relative_to(ROOT) and target.is_file(), f"{path.name} 链接无效 {href}")
        if project:
            for anchor in re.findall(r"\x60((?:src|tests|docs|scripts|public)/[^\x60\n ]+)\x60", body):
                require((ROOT / anchor).exists() or (project / anchor).exists(),
                        f"{path.name} 工程依据不存在 {anchor}")


def add(args):
    require(ID.fullmatch(args.id) and len(args.id) <= 64, "请使用简短的小写英文方法标识")
    for value in [args.title, args.stage, args.when, args.idea]:
        field(value)
    path = CARDS / (args.id + ".md")
    require(not path.exists(), "该标识已存在，请更新原方法及修订记录")
    require(not any(read_card(p)[1] == args.title for p in CARDS.glob("*.md")), "方法已存在同名条目")
    draft = (f"# {args.title}\n\n{HEADER}\n| {args.stage} | 候选 | {args.when} |\n\n"
             f"## 前提与限制\n\n{args.when}。适用范围待补实证。\n\n## 做法\n\n{args.idea}\n\n"
             "## 反例与回退\n\n待补反例。未能复核时保留原设计。\n\n"
             f"## 证据与边界\n\n- 依据 {DRAFT}，待补可重复的输入与结果。\n"
             "- 范围 仅为构造猜想。\n\n## 修订记录\n\n"
             f"- r1 · {date.today().isoformat()} · 登记待验证的构造思路。\n")
    with path.open("x", encoding="utf-8", newline="\n") as fp:
        fp.write(draft)
    print(f"已建立候选 {path.name}，请补充原文后运行 index 和 check。")


def main():
    parser = argparse.ArgumentParser(description="维护平面折纸设计方法库")
    cmds = parser.add_subparsers(dest="action", required=True)
    check = cmds.add_parser("check", help="只读检查条目、索引与本地引用")
    check.add_argument("--project", type=Path, help="显式检查指定的折纸工坊源码树")
    cmds.add_parser("index", help="从原文重建目录")
    new = cmds.add_parser("new", help="建立一条不可覆盖同名文件的候选")
    new.add_argument("id")
    for flag in ("title", "stage", "when", "idea"):
        new.add_argument("--" + flag, required=True)
    args = parser.parse_args()
    if args.action == "new":
        add(args)
        return
    expected, count = catalogue()
    project = getattr(args, "project", None) or PROJECT
    if project:
        require((project / "src/app/numberOrigami.ts").is_file(), "工程路径应指向 workbench-tauri 根目录")
    verify_links(project, expected)
    if args.action == "index":
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n",
                                         dir=INDEX.parent, delete=False) as stream:
            stream.write(expected)
        try:
            os.replace(stream.name, INDEX)
        finally:
            Path(stream.name).unlink(missing_ok=True)
    require(INDEX.is_file() and INDEX.read_text(encoding="utf-8") == expected,
            "目录缺失或过期，请运行 index")
    scope = "已核对工程路径" if project else "独立模式，未检查工坊路径"
    print(f"已检查 {count} 条方法、索引与本地引用。{scope}。几何及实折须按方法单独验证。")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as err:
        print(str(err), file=sys.stderr)
        sys.exit(1)
