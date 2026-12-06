"""Build base.json (the first 1000 phrases) from the source batches in phrases/.

Drops duplicates (compared without spaces, ZWNJ or punctuation) and orders the deck
conversation-first: every round takes two phrases from each core speaking topic,
then one from each other topic.

    python3 tools/build_base.py
"""
import collections
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCES = "fabcde"  # f first: sentence starters and "about me" phrases
CORE = ["reactions", "glue", "starters", "smalltalk", "aboutme", "opinions",
        "plans", "feelings", "requests", "taarof", "time", "support"]
LIMIT = 1000


def norm(s):
    s = s.replace("ي", "ی").replace("ك", "ک")
    return re.sub(r"[‌\s؟?!.،,«»\"…]", "", s)


def main():
    by_cat, seen = collections.OrderedDict(), set()
    for name in SOURCES:
        for p in json.loads((ROOT / "phrases" / f"{name}.json").read_text("utf-8")):
            key = norm(p["fa"])
            if key in seen:
                continue
            seen.add(key)
            by_cat.setdefault(p["cat"], []).append(p)

    other = [c for c in by_cat if c not in CORE]
    idx = {c: 0 for c in by_cat}
    order = []

    def take(cat, n):
        for _ in range(n):
            if cat in by_cat and idx[cat] < len(by_cat[cat]):
                order.append(by_cat[cat][idx[cat]])
                idx[cat] += 1

    while any(idx[c] < len(by_cat[c]) for c in by_cat):
        for c in CORE:
            take(c, 2)
        for c in other:
            take(c, 1)

    items = []
    for i, p in enumerate(order[:LIMIT], 1):
        it = {"id": f"0-{i:04d}", "fa": p["fa"].strip(), "en": p["en"].strip(), "cat": p["cat"]}
        if p.get("note"):
            it["note"] = p["note"].strip()
        if p.get("formal") and norm(p["formal"]) != norm(p["fa"]):
            it["formal"] = p["formal"].strip()
        items.append(it)

    out = {"batch": 0, "part": 0, "added": "2026-12-06", "items": items}
    (ROOT / "base.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{len(seen)} unique phrases, wrote {len(items)} to base.json")


if __name__ == "__main__":
    main()
