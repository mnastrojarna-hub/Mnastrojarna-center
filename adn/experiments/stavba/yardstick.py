"""A0: the line of ordinary models.  Every later variant is a point in the same chart.

Usage: yardstick.py DATA_DIR OUT_CSV PER_SUBJECT N_PIECES MODEL [...]
"""

import csv, sys, time
import numpy as np
import adnr

data, out, per_subject, n_pieces = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
items, pieces = adnr.mmlu_items(data, per_subject), adnr.wikitext_pieces(data, n_pieces)
rows = []
for name in sys.argv[5:]:
    start = time.time()
    tok, model = adnr.load(name)
    stored, madds, blocks = adnr.bill(model)
    right, prob = adnr.mmlu(model, tok, items)
    bits, size = adnr.bpb(model, tok, pieces)
    se = right.std(ddof=1) / np.sqrt(len(right))
    rows.append([name, stored, round(stored * 2 / 1e6, 1), madds, len(items), round(100 * right.mean(), 2), round(100 * se, 2),
                 round(prob.mean(), 4), len(pieces), round(bits.sum() / size.sum(), 4), round(time.time() - start)])
    print(*rows[-1], flush=True)
    np.savez(out.replace(".csv", f"_{name.split('/')[-1]}.npz"), right=right, prob=prob, bits=bits, size=size)
    with open(out, "w") as f:
        w = csv.writer(f)
        w.writerow("model stored_numbers mb_at_16_bits madds_per_token questions correct_pct se_pct prob_correct pieces bpb seconds".split())
        w.writerows(rows)
    del model
