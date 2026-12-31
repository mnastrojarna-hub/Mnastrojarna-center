"""How many times cheaper at the same quality: every variant against the line of ordinary models.

The line is the Qwen 2.5 family measured by yardstick.py (the best ordinary models per weight that were measured).
For a variant with quality Q the line is read at Q (straight between neighbouring models on a logarithmic size axis):
  bytes multiple  = megabytes of the ordinary model that reaches Q / megabytes of the variant
  madds multiple  = multiply-adds per token of that ordinary model / multiply-adds of the variant
Both thermometers are used: share of correct MMLU answers and bits per byte of text.  A variant outside the range of
the line is marked "outside".

Usage: summary.py LINE_CSV OUT_CSV VARIANT_CSV [...]    (VARIANT_CSV from weight_table.py or active_group.py)
"""

import csv, sys
import numpy as np

line = [r for r in csv.DictReader(open(sys.argv[1])) if "Qwen" in r["model"]]
size = np.log([float(r["stored_numbers"]) for r in line])
mb, madds = [float(r["mb_at_16_bits"]) for r in line], [float(r["madds_per_token"]) for r in line]
quality = {"mmlu": [float(r["correct_pct"]) for r in line], "text": [-float(r["bpb"]) for r in line]}
exact = {r["model"]: r for r in line}


def at(q, kind, values):
    """Value (megabytes or multiply-adds) of the ordinary model with quality q, and whether q lies on the line."""
    y = quality[kind]
    i = int(np.clip(np.searchsorted(y, q) - 1, 0, len(y) - 2))
    w = (q - y[i]) / (y[i + 1] - y[i])
    return float(np.exp(np.log(values[i]) + w * (np.log(values[i + 1]) - np.log(values[i])))), y[0] <= q <= y[-1]


rows = []
for path in sys.argv[3:]:
    for r in csv.DictReader(open(path)):
        e = exact[r["model"]]
        label = r.get("variant") or f"{r['who_chooses']} {r['fraction_computed']}"
        v_mb = float(r.get("megabytes") or e["mb_at_16_bits"])
        v_madds = float(e["madds_per_token"]) * float(r.get("madds_vs_full") or 1)
        out = [path.split("/")[-1], r["model"].split("/")[-1], label, r["questions"], r["correct_pct"], r["bpb"], v_mb, round(v_madds / 1e6)]
        # quality = the exact model on the line + the change measured on the same questions and pieces
        q_mmlu = float(e["correct_pct"]) + float(r.get("change_points") or 0) if "change_points" in r else float(r["correct_pct"])
        q_text = -float(e["bpb"]) * (1 + float(r["bpb_change_pct"]) / 100) if r.get("bpb_change_pct") not in (None, "") else (-float(r["bpb"]) if r["bpb"] else None)
        for kind, q in (("mmlu", q_mmlu), ("text", q_text)):
            if q is None:
                out += ["", "", ""]
                continue
            m, inside = at(q, kind, mb)
            a, _ = at(q, kind, madds)
            out += [round(m / v_mb, 2), round(a / v_madds, 2), "" if inside else "outside"]
        rows.append(out)
with open(sys.argv[2], "w") as f:
    w = csv.writer(f)
    w.writerow("file model variant questions correct_pct bpb megabytes madds_millions bytes_multiple_mmlu madds_multiple_mmlu note_mmlu bytes_multiple_text madds_multiple_text note_text".split())
    w.writerows(rows)
for r in rows:
    print(*r)
