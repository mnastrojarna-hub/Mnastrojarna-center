"""Small core with the raster against a larger core without it, on the same windows (files written by llm_raster.py).

Two metrics: "whole" = all 97 bytes of a window (bits / 96), "tail" = bytes 33..97 after a 32-byte prompt (bits / 65,
the metric of R12-R14).  Two sets of windows: all, and "novel" = no 32-byte stretch shared with a training window.
The whole-window metric is dominated by the first tokens of a window that starts in the middle of a word and has no
context; cores of different size are therefore compared on the tail.

Usage: llm_pairs.py OUT_CSV DIR [DIR ...]     (every DIR must come from a run with the same N_TEST)
"""

import csv, sys
from pathlib import Path
import numpy as np

size = {"distilgpt2": 82, "gpt2": 124, "gpt2-medium": 355, "gpt2-large": 774}  # million parameters
data, novel = {}, None
for d in sys.argv[2:]:
    for f in Path(d).glob("llm_raster_*.npz"):
        name = f.stem.removeprefix("llm_raster_")
        if name == "windows":
            novel = np.load(f)["novel"]
        else:
            data[name] = np.load(f)
names = sorted(data, key=size.get)
with open(sys.argv[1], "w") as f:
    out = csv.writer(f)
    out.writerow("metric windows n core million_params bpb_alone bpb_with_raster".split())
    for metric, a, m, div in (("whole", "alone", "mixed", 96), ("tail", "alone_tail", "mixed_tail", 65)):
        for label, sel in (("all", slice(None)), ("novel", novel)):
            for name in names:
                out.writerow([metric, label, len(data[name][a][sel]), name, size[name], round(data[name][a][sel].mean() / div, 4), round(data[name][m][sel].mean() / div, 4)])
    out.writerow([])
    out.writerow("metric windows n small_core_with_raster larger_core_alone times_larger bpb_small_with_raster bpb_larger_alone difference_pct ci95_low_pct ci95_high_pct".split())
    for metric, a, m, div in (("whole", "alone", "mixed", 96), ("tail", "alone_tail", "mixed_tail", 65)):
        for label, sel in (("all", slice(None)), ("novel", novel)):
            for i, s in enumerate(names):
                for b in names[i + 1 :]:
                    x, y = data[s][m][sel], data[b][a][sel]
                    d = x - y  # bits per window, negative = the small core with the raster is better
                    half = 1.96 * d.std(ddof=1) / np.sqrt(len(d))
                    rel = lambda v: round(100 * float(v) / y.mean(), 2)
                    out.writerow([metric, label, len(d), s, b, round(size[b] / size[s], 1), round(x.mean() / div, 4), round(y.mean() / div, 4), rel(d.mean()), rel(d.mean() - half), rel(d.mean() + half)])
print(Path(sys.argv[1]).read_text())
