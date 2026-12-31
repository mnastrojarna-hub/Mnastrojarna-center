"""Descriptive sensitivity to the overlap definition. No refit or new examples.
After verify.py succeeds: python overlap.py WORK OUTDIR
Only inspect the same fixed 124M vs 774M pair from the review.
"""
import csv
from pathlib import Path
import sys
import numpy as np


def clean_mask(train, test, length):
    """Exact substring checks. Build the dictionary on the smaller side."""
    offsets = range(98 - length)
    possible = {row[j:j+length] for row in test for j in offsets}
    # Remove any substring seen in the training windows. Chunks save memory.
    for row in train:
        possible.difference_update(row[j:j+length] for j in offsets)
    return np.array([all(row[j:j+length] in possible for j in offsets) for row in test])


def main(work, dest):
    def windows(split, n):
        b = (work / f"{split}.bin").read_bytes()
        if len(b) != 97*n:
            raise ValueError(f"{split} size mismatch")
        return [b[j:j+97] for j in range(0, len(b), 97)]
    train = windows("train", 110000)
    test = windows("test", 7000)[:2000]
    # The published sample kept every window. Guard against UTF-8 filtering.
    for row in test:
        row.decode("utf-8")
    def arr(name, field):
        with np.load(work / "short" / f"llm_raster_{name}.npz") as f:
            a = f[field]
        if a.shape != (len(test),):
            raise ValueError("unexpected shape")
        return a
    official = arr("windows", "novel")
    small = arr("gpt2", "mixed_tail") / 65
    small_plain = arr("gpt2", "alone_tail") / 65
    large = arr("gpt2-large", "alone_tail") / 65
    both = arr("gpt2-large", "mixed_tail") / 65
    rows = [["exclude_if_shared_bytes_ge", "n_remaining", "small_mix_bpb",
             "large_bpb", "large_mix_bpb", "vs_large_pct", "lo_pct", "hi_pct",
             "vs_large_mix_pct", "small_plain_bpb", "vs_small_plain_pct"]]
    previous = np.zeros(len(test), dtype=bool)
    for k in (8, 16, 24, 32, 48, 64):
        sel = clean_mask(train, test, k)
        if np.any(previous & ~sel):
            raise ValueError("non-monotone masks")
        previous = sel
        if k == 32 and not np.array_equal(official, sel):
            raise ValueError("published and independently reconstructed masks disagree")
        n = int(sel.sum())
        if n < 2:
            rows.append([k, n] + [""] * 9)
            continue
        x, y, z = small[sel], large[sel], both[sel]
        d = x - y
        h = 1.96 * d.std(ddof=1) / np.sqrt(n)
        rel = lambda a: round(100 * a / y.mean(), 4)
        rows.append([k, n, round(x.mean(), 6), round(y.mean(), 6), round(z.mean(), 6),
                     rel(d.mean()), rel(d.mean() - h), rel(d.mean() + h),
                     round(100 * (x-z).mean() / z.mean(), 4), round(small_plain[sel].mean(), 6),
                     round(100 * (x-small_plain[sel]).mean()/small_plain[sel].mean(), 4)])
        print(*rows[-1], flush=True)
    with (dest / "overlap.csv").open("w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:]))
