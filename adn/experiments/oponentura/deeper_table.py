"""Control for R12-R14: the plain raster of R11 with one more byte of context, pruned to the same size.

R12-R14 add topic specialists, style and copy corrections, a 64 x 16 pyramid and a 7-byte memory to the depth-5 raster.
The cheapest alternative was never run: the same raster, same estimator, same pruning rule (drop a context seen fewer
than `limit` times, r11/build.cpp), only one or two bytes deeper.  Metric of R12-R14: 32 bytes given, the next 65 scored.
Size follows the layout of r11/pack.cpp: 2 052 B + 12 B per context + 4 B per follower + 8 B per follower seen more than 14 times.

Self-check: depth 5 at limits 1, 4, 8, 16 must reproduce BPB and MB of the "base" rows of r12/sweep.csv.

Usage: deeper_table.py LM_PY AGNEWS_DIR R11_DIR OUT_CSV   (working directory must hold train.bin / test.bin of r11/data.py)
"""

import csv, importlib.util, sys
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location("r11_frontier", Path(__file__).with_name("r11_frontier.py"))
fr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fr)
keys, L = fr.ns.keys, fr.ns.L
train, test, confirm = fr.load(sys.argv[3])


def levels(depth):
    """Counts of every context length, computed once."""
    for k in range(depth + 1):
        _, ct, _ = keys(train, k)
        pair, pair_n = np.unique(ct, return_counts=True)
        ctx, start = np.unique(pair >> np.uint64(8), return_index=True)
        yield k, pair, pair_n, ctx, start, np.diff(np.append(start, len(pair))), np.add.reduceat(pair_n, start)


def score(lv, rows, limit):
    p, size = np.full((rows.shape[0], L), 1 / 256), 2052
    for k, pair, pair_n, ctx, start, distinct, total in lv:
        kept = total >= limit
        size += 12 * int(kept.sum()) + 4 * int(distinct[kept].sum()) + 8 * int((pair_n[np.repeat(kept, distinct)] > 14).sum())
        qc, qct, first = keys(rows, k)
        i = np.minimum(np.searchsorted(ctx, qc), len(ctx) - 1)
        seen = (ctx[i] == qc) & kept[i]
        j = np.minimum(np.searchsorted(pair, qct), len(pair) - 1)
        cnt = np.where(pair[j] == qct, pair_n[j], 0)
        view = p[:, first - 1 :].reshape(-1)
        p[:, first - 1 :] = np.where(seen, (cnt + distinct[i] * view) / (total[i] + distinct[i]), view).reshape(rows.shape[0], -1)
    return float(-np.log2(p[:, 31:]).mean()), size / 1e6


want = {1: (1.739379726, 17.844544), 4: (1.752707279, 10.367236), 8: (1.768700253, 8.41182), 16: (1.794124522, 6.887252)}  # r12/sweep.csv
with open(sys.argv[4], "w") as f:
    out = csv.writer(f)
    out.writerow("depth limit MB bpb_after_32_bytes hold_bpb".split())
    for depth in (5, 6, 7):
        lv = list(levels(depth))
        for limit in (1, 2, 4, 8, 16, 32, 64):
            b, mb = score(lv, test, limit)
            row = [depth, limit, round(mb, 3), round(b, 5), round(score(lv, confirm, limit)[0], 5)]
            out.writerow(row)
            print(*row, flush=True)
            if depth == 5 and limit in want:
                assert abs(b - want[limit][0]) < 2e-6 and abs(mb - want[limit][1]) < 0.02, (b, mb, want[limit])
        if depth == 5:
            print("self-check against r12/sweep.csv passed", flush=True)
