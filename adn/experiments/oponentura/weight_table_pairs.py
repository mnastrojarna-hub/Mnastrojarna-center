"""Summary of weight_table.py: quality against bytes, and "a larger model with a small table of values" against
"a smaller model with exact weights".

Metric: bytes 33..97 of a window after a 32-byte prompt (bits / 65), all windows and "novel" windows.
The untouched models that weight_table.py did not run are taken from the files of llm_raster.py (first N windows).

Usage: weight_table_pairs.py OUT_CSV RUN_DIR [DIR_OF_llm_raster.py ...]
"""

import csv, sys
from pathlib import Path
import numpy as np

params = {"distilgpt2": 81912576, "gpt2": 124439808, "gpt2-medium": 354823168, "gpt2-large": 774030080}
RASTER_MB = 47.5  # token raster of llm_raster.py: 3.96 M pairs at 12 bytes
run = Path(sys.argv[2])
novel = np.load(run / "llm_raster_windows.npz")["novel"]
n, cfg = len(novel), {}
for f in sorted(run.glob("weight_table_*.npz")):
    name, k = f.stem.removeprefix("weight_table_").rsplit("_", 1)
    d = np.load(f)
    cfg[(name, k)] = (float(d["size"]), d["alone_tail"], d["mixed_tail"])
for d in sys.argv[3:]:
    for f in Path(d).glob("llm_raster_*.npz"):
        name = f.stem.removeprefix("llm_raster_")
        if name in params:
            z = np.load(f)
            full = (params[name] * 2 / 1e6, z["alone_tail"][:n], z["mixed_tail"][:n])
            if (name, "0") in cfg:  # the same model scored by both scripts must agree
                assert np.allclose(cfg[(name, "0")][1], full[1], rtol=1e-4) and np.allclose(cfg[(name, "0")][2], full[2], rtol=1e-4), name
            cfg.setdefault((name, "0"), full)
label = lambda key: f"{key[0]} " + ("exact" if key[1] == "0" else f"{key[1].rstrip('c')} values per {'column' if key[1].endswith('c') else 'matrix'}")
order = sorted(cfg, key=lambda key: (params[key[0]], -cfg[key][0]))


def diff(x, y, sel):
    """x against y in per cent of y with a 95 % interval over windows (negative = x is better)."""
    d = (x - y)[sel]
    half = 1.96 * d.std(ddof=1) / np.sqrt(len(d))
    return [round(100 * float(v) / y[sel].mean(), 2) for v in (d.mean(), d.mean() - half, d.mean() + half)]


with open(sys.argv[1], "w") as f:
    out = csv.writer(f)
    out.writerow("model_and_table size_MB tail_bpb tail_bpb_novel loss_vs_exact_pct ci95_low ci95_high size_with_raster_MB with_raster_tail_bpb with_raster_tail_bpb_novel".split())
    for key in order:
        size, a, m = cfg[key]
        loss = diff(a, cfg[(key[0], "0")][1], slice(None)) if key[1] != "0" else ["", "", ""]
        out.writerow([label(key), round(size, 1), round(a.mean() / 65, 4), round(a[novel].mean() / 65, 4), *loss, round(size + RASTER_MB, 1), round(m.mean() / 65, 4), round(m[novel].mean() / 65, 4)])
    out.writerow([])
    out.writerow("smaller_in_bytes size_MB larger_in_bytes size_MB times_more_bytes windows difference_pct ci95_low ci95_high".split())
    best = [k for k in order if k[1] in ("0", "16", "16c", "256")]
    for with_raster, tag in ((False, ""), (True, " + raster")):
        for x in best:
            for y in best:
                sx, sy = cfg[x][0] + RASTER_MB * with_raster, cfg[y][0]
                if x[0] != y[0] and sx < sy and (with_raster or (x[1] != "0" and y[1] == "0")) and (not with_raster or y[1] == "0"):
                    for sel, w in ((slice(None), "all"), (novel, "novel")):
                        out.writerow([label(x) + tag, round(sx, 1), label(y), round(sy, 1), round(sy / sx, 1), w, *diff(cfg[x][2 if with_raster else 1], cfg[y][1], sel)])
print(Path(sys.argv[1]).read_text())
