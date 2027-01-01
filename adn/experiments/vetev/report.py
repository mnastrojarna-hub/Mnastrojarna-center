"""One table out of the training runs of net.py, and the differences between pairs of runs.

For every run: megabytes, multiply-adds per token, how much text it read, bits per byte on the validation and the
test text.  For a pair "A:B" the difference A minus B on the test text with a 95 % interval (the windows of the test
text are resampled, the same windows for both runs).  "spread" = how far apart runs of the same network land when
only the random start differs; a difference between two variants smaller than that is not a result.

Usage: report.py RUNS_DIR OUT_CSV [PAIRS_CSV A:B ...] [spread=NAME,NAME,...]
"""

import glob, json, sys
import numpy as np
import pandas as pd

src, out = sys.argv[1], sys.argv[2]
rows = []
for p in sorted(glob.glob(f"{src}/*.json")):
    r = json.load(open(p))
    curve = f"{src}/{r['name']}_curve.csv"
    c = pd.read_csv(curve) if glob.glob(curve) else None
    rows.append(dict(name=r["name"], width=r["d"], middle=r["hidden"], groups=r["groups"], active=r["active"], table=r["table"], table_start=r["table_start"],
                     million_pieces=r["tokens"], megabytes=r["megabytes"], madds_per_token=r["madds_per_token"], bpb_valid=round(r["bpb_valid"], 4), bpb_test=round(r["bpb_test"], 4),
                     hours=round(r["seconds"] / 3600, 2), note=r["note"], curve="" if c is None else " ".join(f"{m:g}:{b:.3f}" for m, b in zip(c.million_pieces, c.bpb_valid))))
table = pd.DataFrame(rows)
table.to_csv(out, index=False)
print(table.drop(columns=["curve", "note", "table_start"]).to_string(index=False))

bits = lambda name: np.load(f"{src}/{name}_test.npy")
rng, pairs = np.random.default_rng(0), []
spread = [a[7:].split(",") for a in sys.argv[4:] if a.startswith("spread=")]
if spread:
    values = [float(table[table.name == n].bpb_test.iloc[0]) for n in spread[0]]
    print(f"spread of {len(values)} runs of the same network: {max(values) - min(values):.4f} bits per byte ({(max(values) / min(values) - 1) * 100:.2f} %)")
for a in sys.argv[4:]:
    if a.startswith("spread="):
        continue
    x, y = a.split(":")
    bx, by = bits(x), bits(y)
    pick = rng.integers(0, len(bx), (2000, len(bx)))
    ratio = bx[pick].sum(1) / by[pick].sum(1) - 1
    pairs.append(dict(a=x, b=y, a_bpb=float(table[table.name == x].bpb_test.iloc[0]), b_bpb=float(table[table.name == y].bpb_test.iloc[0]),
                      percent=round((bx.sum() / by.sum() - 1) * 100, 2), low=round(float(np.percentile(ratio, 2.5)) * 100, 2), high=round(float(np.percentile(ratio, 97.5)) * 100, 2),
                      spread_percent=round((max(values) / min(values) - 1) * 100, 2) if spread else None))
if pairs:
    pd.DataFrame(pairs).to_csv(sys.argv[3], index=False)
    print(pd.DataFrame(pairs).to_string(index=False))
