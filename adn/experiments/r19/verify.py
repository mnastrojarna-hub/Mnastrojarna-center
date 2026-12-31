"""Reproduce the numeric gate. Also compare equal access to the same table.
python verify.py path/to/op/results path/to/work path/to/output
No fitting, resampling, or selection of models in this script.
"""
import csv
from pathlib import Path
import sys
import numpy as np


def read(path):
    with path.open(newline="") as f:
        return list(csv.reader(f))


def compare(expected, observed):
    a, b = read(expected), read(observed)
    if list(map(len, a)) != list(map(len, b)):
        raise ValueError(f"{observed}: changed shape")
    diffs = [(i, j, x, y) for i, (row, other) in enumerate(zip(a, b), 1)
             for j, (x, y) in enumerate(zip(row, other), 1) if x != y]
    cells = sum(map(len, a))
    print(expected.name, "cells", cells, "mismatches", len(diffs), diffs[:10])
    return cells, diffs


def write(path, rows):
    with path.open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)


def contrasts(work, dest):
    share = [["n_test", "core", "positions", "set", "n", "share_windows_pct",
              "bpb_reduction", "share_of_total_bit_reduction_pct"]]
    rows = [["n_test", "positions", "set", "n", "candidate", "reference",
             "candidate_bpb", "reference_bpb", "delta_pct", "lo_pct", "hi_pct",
             "candidate_lower_loss_pct"]]
    for folder, n, names in [("full", 7000, ["distilgpt2", "gpt2"]),
                              ("short", 2000, ["distilgpt2", "gpt2", "gpt2-medium", "gpt2-large"])]:
        def load(label):
            with np.load(work / folder / f"llm_raster_{label}.npz") as z:
                return dict(z)
        windows = load("windows")
        novel = windows["novel"]
        if novel.shape != (n,) or novel.dtype != bool:
            raise ValueError("unexpected test mask")
        if folder == "full":
            full_mask = novel
        elif not np.array_equal(novel, full_mask[:n]):
            raise ValueError("masks disagree")
        models = {k: load(k) for k in names}
        for label, sel in [("all", np.ones(n, dtype=bool)), ("novel", novel), ("shared32", ~novel)]:
            for scope, suffix, div in [("whole", "", 96), ("tail", "_tail", 65)]:
                def pair(a, b, x, y):
                    # Same paired normal approximation as llm_pairs.py.
                    # Denominator fixed at mean observed reference loss.
                    x, y = x[sel] / div, y[sel] / div
                    d = x - y
                    h = 1.96 * d.std(ddof=1) / np.sqrt(len(d))
                    pct = lambda v: round(float(100 * v / y.mean()), 4)
                    rows.append([n, scope, label, len(x), a, b, round(x.mean(), 6),
                                 round(y.mean(), 6), pct(d.mean()), pct(d.mean() - h),
                                 pct(d.mean() + h), round(100 * (d < 0).mean(), 3)])
                for i, small in enumerate(names):
                    mix = models[small]["mixed" + suffix]
                    plain = models[small]["alone" + suffix]
                    if label != "all":
                        saved = plain - mix
                        share.append([n, small, scope, label, sel.sum(), round(100 * sel.mean(), 3),
                                      round(saved[sel].mean() / div, 6),
                                      round(100 * saved[sel].sum() / saved.sum(), 4)
                                      if saved.sum() != 0 else ""])
                    pair(small + "+R", small, mix, plain)
                    if scope == "whole":
                        for raster in ("byte_raster", "token_raster"):
                            pair(raster, small, windows[raster], plain)
                    for large in names[i+1:]:
                        pair(small + "+R", large, mix, models[large]["alone" + suffix])
                        pair(small + "+R", large + "+R", mix, models[large]["mixed" + suffix])
    write(dest / "contrasts.csv", rows)
    write(dest / "contributions.csv", share)


def main(ref, work, dest):
    dest.mkdir(parents=True, exist_ok=True)
    stats = [["file", "cells_including_headers_and_blanks", "different_cells"]]
    cases = {"llm_raster_7000.csv": work / "full/llm_raster.csv",
             "llm_raster_2000.csv": work / "short/llm_raster.csv",
             "llm_pairs.csv": work / "pairs.csv"}
    for name, actual in cases.items():
        count, diffs = compare(ref / name, actual)
        stats.append([name, count, len(diffs)])
        write(dest / name, read(actual))
    write(dest / "match.csv", stats)
    if any(s[-1] for s in stats[1:]):
        raise SystemExit("Published precision not reproduced. Stop and inspect the differences.")
    contrasts(work, dest)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
