"""Build core.json (the "core 80%" set) and the Anki/CSV exports.

phrases/core.json holds the source phrases. Each one was written to use at least one
word that is in the 2,000 most frequent words of spoken Persian (OpenSubtitles 2018)
but was missing from the deck (see tools/coverage.py). This script orders them by the
frequency of the rarest-needed word they teach (most common first), gives them ids,
and writes:

  core.json            the batch the app loads (batch 0, part 1)
  exports/core.csv     core set: fa, formal, finglish, en, cat, note, words, rank
  exports/anki-all.tsv the whole deck (base + weeks + core) for Anki import

    python3 tools/build_core.py
"""
import csv
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import coverage  # noqa: E402


def main():
    src = json.loads((ROOT / "phrases/core.json").read_text("utf-8"))
    freq = coverage.load_freq()
    rank = {w: i + 1 for i, (w, _) in enumerate(freq.most_common())}

    def best(p):
        rs = [rank.get(coverage.norm(w).replace("‌", ""), 99999) for w in p.get("words", [])]
        return min(rs) if rs else 99999

    src.sort(key=best)
    items = []
    for i, p in enumerate(src, 1):
        it = {"id": f"c-{i:04d}", "fa": p["fa"].strip(), "en": p["en"].strip(), "cat": p["cat"]}
        if p.get("note"):
            it["note"] = p["note"].strip()
        if p.get("formal") and coverage.tokens(p["formal"]) != coverage.tokens(p["fa"]):
            it["formal"] = p["formal"].strip()
        it["tr"] = p["tr"].strip()
        it["words"] = p.get("words", [])
        it["rank"] = best(p)
        items.append(it)
    doc = {"batch": 0, "part": 1, "added": "2026-12-07",
           "focus": "Core set: everyday phrases built around the most frequent spoken words.",
           "items": items}
    (ROOT / "core.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", "utf-8")

    out = ROOT / "exports"
    out.mkdir(exist_ok=True)
    with open(out / "core.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["id", "fa", "formal", "finglish", "en", "cat", "note", "words", "freq_rank"])
        for it in items:
            w.writerow([it["id"], it["fa"], it.get("formal", ""), it["tr"], it["en"], it["cat"],
                        it.get("note", ""), " ".join(it["words"]), it["rank"]])

    deck = coverage.load_deck()
    with open(out / "anki-all.tsv", "w", newline="", encoding="utf-8") as f:
        f.write("#separator:tab\n#html:false\n#columns:English\tPersian\tFormal\tFinglish\tNote\tId\tTags\n")
        w = csv.writer(f, delimiter="\t", quoting=csv.QUOTE_MINIMAL)
        for it in deck:
            src_tag = "core" if it["id"].startswith("c-") else ("base" if it["id"].startswith("0-") else "week")
            w.writerow([it["en"], it["fa"], it.get("formal", ""), it.get("tr", ""), it.get("note", ""),
                        it["id"], f"persian1000 {src_tag} {it.get('cat', '')}"])
    print(f"core.json: {len(items)} phrases; anki-all.tsv: {len(deck)} phrases")


if __name__ == "__main__":
    main()
