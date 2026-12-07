"""Measure how much of real spoken Persian the deck covers.

Source: the OpenSubtitles 2018 Persian word-frequency list (hermitdave/FrequencyWords,
CC-BY-SA-4.0), built from millions of lines of film and TV subtitles. Subtitles are the
best free proxy for everyday spoken language, and the Persian ones are mostly colloquial.

Coverage = share of all running words in the subtitles whose word form appears in at
least one deck phrase (spoken or formal form). It is a word-token measure, not a sentence
measure: see CORE.md for what it does and doesn't tell you.

    python3 tools/coverage.py                 # whole deck: base + weeks + core
    python3 tools/coverage.py --missing 200   # also list the 200 most frequent missing words
"""
import argparse
import json
import pathlib
import re
import urllib.request
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent
FREQ_URL = ("https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/"
            "content/2018/fa/fa_full.txt")
CACHE = pathlib.Path("/tmp/fa_full.txt")
ZWNJ = "‌"
SPLIT = re.compile("[\\s‎‏؟?!.،,«»\"…:؛;()\\-/]+")
HARAKAT = re.compile("[ً-ْٰ]")
# Common spelling variants in subtitles mapped to the deck's spelling.
VARIANTS = {"اره": "آره", "بزار": "بذار", "بزارید": "بذارید", "بزاری": "بذاری", "اینکارو": "این کارو",
            "هیچوقت": "هیچ وقت", "هیچکس": "هیچ کس", "بخاطر": "به خاطر", "چکار": "چی کار",
            "چیکار": "چی کار", "باهم": "با هم", "بنظر": "به نظر", "همینطور": "همین طور",
            "اینطور": "این طور", "اینطوری": "این طوری", "اینجوری": "این جوری", "یکم": "یه کم"}


def norm(s):
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("أ", "ا").replace("إ", "ا")
    return HARAKAT.sub("", s)


def tokens(text):
    """Word forms in a phrase. 'می‌خوام' yields 'میخوام', 'می' and 'خوام', because the
    subtitles spell it both joined and split."""
    out = []
    for t in SPLIT.split(norm(text)):
        if not t:
            continue
        out.append(t.replace(ZWNJ, ""))
        if ZWNJ in t:
            out += [x for x in t.split(ZWNJ) if x]
    return out


def load_freq():
    if not CACHE.exists():
        urllib.request.urlretrieve(FREQ_URL, CACHE)
    freq = Counter()
    for line in CACHE.read_text("utf-8").splitlines():
        parts = line.split()
        if len(parts) != 2 or not re.search("[؀-ۿ]", parts[0]):
            continue
        w = norm(parts[0]).replace(ZWNJ, "")
        if w in ("،", "؟", "؛", "ـه"):
            continue
        freq[w] += int(parts[1])
    return freq


def load_deck():
    items = list(json.loads((ROOT / "base.json").read_text("utf-8"))["items"])
    idx = json.loads((ROOT / "weeks/index.json").read_text("utf-8"))
    for name in idx.get("batches", []):
        items += json.loads((ROOT / "weeks" / name).read_text("utf-8"))["items"]
    core = ROOT / "core.json"
    if core.exists():
        items += json.loads(core.read_text("utf-8"))["items"]
    return items


def known_forms(items):
    known = set()
    for it in items:
        for k in ("fa", "formal"):
            if it.get(k):
                known.update(tokens(it[k]))
    return known


def is_known(w, known):
    if w in known:
        return True
    v = VARIANTS.get(w)
    return bool(v) and all(t in known for t in tokens(v))


def report(items, freq, missing_n=0):
    total = sum(freq.values())
    known = known_forms(items)
    ranked = [w for w, _ in freq.most_common()]
    covered = sum(c for w, c in freq.items() if is_known(w, known))
    print(f"{len(items)} phrases, {len(known)} distinct word forms")
    print(f"Coverage of running speech: {100 * covered / total:.1f}%")
    for n in (100, 250, 500, 1000, 2000, 3000):
        top = ranked[:n]
        have = sum(1 for w in top if is_known(w, known))
        share = 100 * sum(freq[w] for w in top) / total
        print(f"  top {n:>5} words (= {share:4.1f}% of speech): deck has {have}")
    if missing_n:
        miss = [w for w in ranked[:5000] if not is_known(w, known)][:missing_n]
        print(" ".join(miss))
    return covered / total


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--missing", type=int, default=0)
    a = ap.parse_args()
    report(load_deck(), load_freq(), a.missing)
