#!/usr/bin/env python3
import datetime
import html
import json
import os
import re
import subprocess
import sys

PAGE_NAME = "index.html"
TASKS = os.path.join(".agro", "tasks")
TITLE_PATTERN = re.compile(r"<title[^>]*>(.*?)</title\s*>", re.IGNORECASE | re.DOTALL)

TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spec index</title>
<style>
body { font-family: system-ui, sans-serif; margin: 2rem auto; max-width: 60rem; padding: 0 1rem; color: #1f2328; }
header { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; margin-bottom: 1rem; }
h1 { font-size: 1.4rem; margin: 0 auto 0 0; }
input, select { font: inherit; padding: 0.35rem 0.5rem; }
input { min-width: 16rem; }
ul { list-style: none; padding: 0; margin: 0; }
li { display: grid; grid-template-columns: 1fr auto; gap: 0.15rem 1rem; padding: 0.6rem 0; border-bottom: 1px solid #d0d7de; }
.title { font-weight: 600; }
.meta { color: #59636e; font-size: 0.85rem; grid-column: 1 / -1; }
.status { font-size: 0.85rem; }
</style>
</head>
<body>
<header>
<h1>Spec index</h1>
<input id="search" type="search" placeholder="Filter" aria-label="Filter">
<select id="sort" aria-label="Sort">
<option value="newest">Newest first</option>
<option value="oldest">Oldest first</option>
<option value="title">Title</option>
</select>
<span id="count"></span>
</header>
<ul id="list"></ul>
<script type="application/json" id="data">__DATA__</script>
<script>
(function () {
  var entries = JSON.parse(document.getElementById("data").textContent);
  var search = document.getElementById("search");
  var sort = document.getElementById("sort");
  var list = document.getElementById("list");
  var count = document.getElementById("count");
  function key(entry) { return entry.path || entry.slug; }
  function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  var orders = {
    newest: function (a, b) { return compareText(b.date, a.date) || compareText(key(a), key(b)); },
    oldest: function (a, b) { return compareText(a.date, b.date) || compareText(key(a), key(b)); },
    title: function (a, b) { return compareText(a.title.toLowerCase(), b.title.toLowerCase()) || compareText(key(a), key(b)); }
  };
  function haystack(entry) {
    return [entry.title, entry.slug, entry.status, entry.stories.join(" "), entry.path || ""].join("\\n").toLowerCase();
  }
  function href(path) { return "./" + path.split("/").map(encodeURIComponent).join("/"); }
  function item(entry) {
    var row = document.createElement("li");
    var title = document.createElement(entry.path ? "a" : "span");
    title.className = "title";
    title.textContent = entry.title;
    if (entry.path) title.href = href(entry.path);
    var status = document.createElement("span");
    status.className = "status";
    status.textContent = entry.status;
    var meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = [entry.date.slice(0, 10), entry.path || entry.slug].concat(entry.stories).join(" \\u00b7 ");
    row.append(title, status, meta);
    return row;
  }
  function render() {
    var query = search.value.trim().toLowerCase();
    var visible = entries.filter(function (entry) { return haystack(entry).indexOf(query) !== -1; });
    visible.sort(orders[sort.value] || orders.newest);
    list.replaceChildren.apply(list, visible.map(item));
    count.textContent = visible.length + " of " + entries.length;
  }
  search.addEventListener("input", render);
  sort.addEventListener("change", render);
  render();
})();
</script>
</body>
</html>
"""


def visible(name):
    return not name.startswith(".")


def child_directories(directory):
    try:
        names = sorted(os.listdir(directory))
    except OSError:
        return []
    return [name for name in names if visible(name) and os.path.isdir(os.path.join(directory, name))]


def discover_pages(root):
    pages = []
    for first in child_directories(root):
        if os.path.isfile(os.path.join(root, first, PAGE_NAME)):
            pages.append(f"{first}/{PAGE_NAME}")
        for second in child_directories(os.path.join(root, first)):
            if os.path.isfile(os.path.join(root, first, second, PAGE_NAME)):
                pages.append(f"{first}/{second}/{PAGE_NAME}")
    return pages


def discover_records(root):
    tasks = os.path.join(root, TASKS)
    records = {}
    for slug in child_directories(tasks):
        directory = os.path.join(TASKS, slug)
        if any(os.path.isfile(os.path.join(root, directory, name)) for name in ("prd.md", "prd.json")):
            records[slug] = directory
    return records


def read_text(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            return handle.read()
    except OSError:
        return None


def collapse(text):
    return " ".join(text.split())


def page_title(root, page):
    text = read_text(os.path.join(root, page)) if page else None
    match = TITLE_PATTERN.search(text or "")
    if match:
        return collapse(html.unescape(match.group(1)))
    return ""


def heading_title(root, record):
    text = read_text(os.path.join(root, record, "prd.md")) if record else None
    for line in (text or "").splitlines():
        if line.startswith("# "):
            heading = line[2:].strip()
            return collapse(heading[len("PRD: "):] if heading.startswith("PRD: ") else heading)
    return ""


def load_prd(root, record):
    text = read_text(os.path.join(root, record, "prd.json")) if record else None
    if text is None:
        return None
    try:
        prd = json.loads(text)
    except ValueError:
        return None
    return prd if isinstance(prd, dict) else None


def user_stories(prd):
    stories = prd.get("userStories") if prd else None
    return [story for story in stories if isinstance(story, dict)] if isinstance(stories, list) else []


def status_of(prd):
    if prd is None:
        return "page"
    if prd.get("blocked"):
        return "blocked"
    stories = user_stories(prd)
    passed = sum(1 for story in stories if story.get("passes") is True)
    if stories and passed == len(stories):
        return "done"
    return f"in progress {passed}/{len(stories)}"


def utc_iso(moment):
    return moment.astimezone(datetime.timezone.utc).replace(microsecond=0).isoformat()


def commit_date(root, paths):
    try:
        result = subprocess.run(
            ["git", "-C", root, "log", "-1", "--format=%cI", "--", *paths],
            capture_output=True,
            text=True,
            check=False,
        )
    except OSError:
        return ""
    output = result.stdout.strip() if result.returncode == 0 else ""
    return utc_iso(datetime.datetime.fromisoformat(output)) if output else ""


def modification_date(root, paths):
    times = []
    for path in paths:
        full = os.path.join(root, path)
        targets = [full]
        if os.path.isdir(full):
            targets = [os.path.join(full, name) for name in ("prd.md", "prd.json") if os.path.isfile(os.path.join(full, name))]
        times.extend(os.path.getmtime(target) for target in targets)
    return utc_iso(datetime.datetime.fromtimestamp(max(times), datetime.timezone.utc))


def entry(root, page, slug, record):
    paths = [path for path in (page, record) if path]
    prd = load_prd(root, record)
    return {
        "path": page,
        "slug": slug,
        "title": page_title(root, page) or heading_title(root, record) or slug,
        "status": status_of(prd),
        "stories": [str(story.get("id")) for story in user_stories(prd) if story.get("id") is not None],
        "date": commit_date(root, paths) or modification_date(root, paths),
    }


def build_entries(root):
    pages = discover_pages(root)
    records = discover_records(root)
    entries = []
    for page in pages:
        slug = page.split("/")[-2]
        record = records.pop(slug, None) if page == f"{slug}/{PAGE_NAME}" else None
        entries.append(entry(root, page, slug, record))
    for slug, record in records.items():
        entries.append(entry(root, None, slug, record))
    entries.sort(key=lambda item: item["path"] or item["slug"])
    entries.sort(key=lambda item: item["date"], reverse=True)
    return entries


def render(entries):
    data = json.dumps(entries, ensure_ascii=True, separators=(",", ":"))
    data = data.replace("&", "\\u0026").replace("<", "\\u003c").replace(">", "\\u003e")
    return TEMPLATE.replace("__DATA__", data)


def main(argv):
    if len(argv) != 2:
        print("usage: build-index.py <repo-root>", file=sys.stderr)
        return 2
    root = argv[1]
    if not os.path.isdir(root):
        print(f"build-index.py: not a directory: {root}", file=sys.stderr)
        return 2
    entries = build_entries(root)
    with open(os.path.join(root, PAGE_NAME), "w", encoding="utf-8", newline="\n") as handle:
        handle.write(render(entries))
    print(f"indexed {sum(1 for item in entries if item['path'])} pages")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
