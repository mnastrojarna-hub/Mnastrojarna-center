"""How small can the addresses of the table of weights be packed without any loss?

The table of weights gives every weight an address of log2 K bits.  The K values of a row are not used equally often
(most weights sit near zero), so the addresses can be packed (entropy coding) to fewer bits with nothing lost.
For a model with the table of weights (weight_table.py) this counts, row by row, the entropy of the addresses:
  packed bits = sum over rows of (weights in the row x entropy of its addresses) + the tables (16 bits per value)
This is the size on disk or in transit; in memory the addresses must be unpacked or read through a decoder.

Usage: pack.py DATA_DIR OUT_CSV WORK_DIR MODEL=K:KIND [...]
"""

import csv, os, sys
import numpy as np
import torch as t
import adnr, weight_table

data, out, work = sys.argv[1:4]
rows = []
for spec in sys.argv[4:]:
    name, _, table = spec.partition("=")
    k, kind = table.split(":")
    tok, model = adnr.load(name)
    stored = adnr.bill(model)[0]
    folder = f"{work}/{name.split('/')[-1]}"
    os.makedirs(folder, exist_ok=True)
    plain = weight_table.apply(model, tok, data, k, kind, folder) * stored
    packed, done = 0.0, set()
    for p in model.parameters():
        if id(p) in done:
            continue
        done.add(id(p))
        if p.ndim != 2:
            packed += p.numel() * 16
            continue
        w = p.data.float()
        step = max(1, (1 << 26) // w.shape[1])
        for a in range(0, w.shape[0], step):
            s = w[a : a + step].sort(dim=1).values
            new = t.ones_like(s, dtype=t.bool)
            new[:, 1:] = s[:, 1:] != s[:, :-1]
            run = new.cumsum(1) - 1                                   # which of the row's values each weight is
            count = t.zeros(s.shape[0], int(k) + 1).scatter_add_(1, run.clamp(max=int(k)), t.ones_like(s))
            prob = count / s.shape[1]
            packed += float((-(prob * t.log2(prob.clamp(min=1e-30))).sum(1) * s.shape[1]).sum()) + s.shape[0] * int(k) * 16
    rows.append([name, table, round(plain / stored, 3), round(plain / 8e6, 1), round(packed / stored, 3), round(packed / 8e6, 1), round(plain / packed, 3)])
    print(*rows[-1], flush=True)
    del model
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("model variant bits_per_weight megabytes packed_bits_per_weight packed_megabytes times_smaller".split())
    w.writerows(rows)
