"""Writes the one narrowing list of the ADN-R research from its single source (soupis_data.py):
    docs/18-soupis-pokusu-a-rozhodnuti.md      the full list
    README.md, chapters 6, 7 and 8             the short form, between the markers <!-- soupis:NAME --> ... <!-- /soupis:NAME -->
    docs/soupis-stav.json                      the same lists as data, for the page with the schema
Usage: python3 adn/docs/soupis.py [HH:MM]   (the time of the state in UTC; default: now)"""
import datetime
import json
import os
import sys

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import soupis_data as D  # noqa: E402
import soupis_render as R  # noqa: E402


def fill(x):
    if isinstance(x, str):
        for k, v in D.FILL.items():
            x = x.replace(k, v)
        return x
    if isinstance(x, dict):
        return {k: fill(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)):
        return type(x)(fill(v) for v in x)
    return x


now = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now(datetime.timezone.utc).strftime("%H:%M")
d = fill(dict(P=D.P, S=D.S, L=D.L, Z=D.Z, RUNNING=D.RUNNING, IDEAS=D.IDEAS, SERIES=D.SERIES, TEXT=D.TEXT))
assert "__" not in json.dumps(d, ensure_ascii=False), "a placeholder was left unfilled"
for k in "PSLZ":
    d[k] = R.number(d[k], k)
open(os.path.join(here, "18-soupis-pokusu-a-rozhodnuti.md"), "w", encoding="utf-8").write(R.doc18(d, now))
blocks = dict(zip(("six", "seven", "eight"), R.readme_blocks(d, now)))
readme = os.path.join(here, "..", "README.md")
s = open(readme, encoding="utf-8").read()
for key, block in blocks.items():
    a, b = f"<!-- soupis:{key} -->", f"<!-- /soupis:{key} -->"
    i, j = s.index(a), s.index(b)
    s = s[:i + len(a)] + "\n" + block.strip("\n") + "\n" + s[j:]
open(readme, "w", encoding="utf-8").write(s)
json.dump(R.page_json(d, now), open(os.path.join(here, "soupis-stav.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
c = R.counts(d)
print("written: document 18, plan chapters 6 to 8, soupis-stav.json |", " ".join(f"{k}={v}" for k, v in c.items()))
