"""Build glossary.json: Persian word form -> short English gloss.

Salvaged from the farsi-sentence-vault repo (same author, deleted in December
2026): its knowledge base (topic words, 105 conjugated verbs, pronoun tables) and
the word-by-word breakdowns of its 1,830 sentences. That repo is gone, so
glossary.json in this repo is now the copy to keep; this script only documents
how it was made. Keys are normalised the same way the app
does it (Persian ی/ک, no diacritics, no ZWNJ, no spaces).

Usage: python3 tools/build_glossary.py /path/to/farsi-sentence-vault
"""
import json, re, sys, collections
from pathlib import Path

src = Path(sys.argv[1])
kb = json.loads((src / 'web/data/kb.json').read_text())
seed = json.loads((src / 'web/data/seed_sentences.json').read_text())['sentences']


def key(s):
    s = s.replace('ي', 'ی').replace('ك', 'ک').replace('~', ' ')
    s = re.sub('[ً-ْٰ]', '', s)
    return re.sub(r'[\s‌.,،!?؟«»"…:؛()]+', '', s)


def short(en):
    en = re.sub(r'\s*\([^)]*\)', '', str(en)).strip()
    return en[:40]


gl = {}
def put(fa, en, strong=False):
    k = key(fa)
    if not k or not en:
        return
    if strong or k not in gl:
        gl[k] = short(en)

# 1. topic words: best, hand-written lemma glosses
for t in kb['topics']:
    for w in t['words']:
        put(w['fa'], w['en'], strong=True)
# 2. verbs: infinitive and every conjugated form
for v in kb['verbs']:
    put(v['inf'], v['en'].split('|')[0] if '|' in v['en'] else v['en'], strong=True)
    for t in v['tenses']:
        for f in t['forms']:
            put(f['fa'], f['en'])
            for a in f.get('alt', []) or []:
                put(a, f['en'])
# 3. pronoun tables
for p in kb['pronouns']:
    for f in p['forms']:
        put(f['fa'], f['en'])
# 4. sentence breakdowns: the most common gloss of each form in context
votes = collections.defaultdict(collections.Counter)
for s in seed:
    for b in s.get('breakdown', []):
        if b.get('fa') and b.get('en'):
            votes[key(b['fa'])][short(b['en'])] += 1
for k, c in votes.items():
    if k not in gl:
        gl[k] = c.most_common(1)[0][0]

gl = {k: v for k, v in sorted(gl.items()) if v}
out = Path(__file__).resolve().parent.parent / 'glossary.json'
out.write_text(json.dumps(gl, ensure_ascii=False, separators=(',', ':')))
print(len(gl), 'entries,', out.stat().st_size // 1024, 'KB')
