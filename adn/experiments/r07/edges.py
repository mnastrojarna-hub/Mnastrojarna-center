"""Mechanism test. Sparse linear teacher, paired streams with changing relevant features."""

import numpy as np, csv, sys, multiprocessing as mp
from pathlib import Path

POLICIES = [
    "fixed",
    "random",
    "instant",
    "twice",
    "thrice",
    "adaptive",
    "freeze8",
    "select4",
    "dense",
]


def top(a, k):
    idx = np.argpartition(a, -k, axis=-1)[..., -k:]
    out = np.zeros_like(a, dtype=bool)
    np.put_along_axis(out, idx, True, axis=-1)
    return out


def job(args):
    d, budget, seed, regime = args
    rng = np.random.default_rng(seed + d)
    outputs = 12
    wt = rng.choice([-1.0, 1.0], size=(outputs, d)) * top(rng.random((outputs, d)), 8)
    base = top(rng.random(wt.shape), budget)
    masks = np.repeat(base[None], len(POLICIES), axis=0)
    masks[-1] = True
    w = np.zeros(masks.shape)
    history = np.zeros_like(w, dtype=int)
    evidence = np.zeros(wt.shape)
    writes = np.zeros(len(w))
    rows = []
    for epoch in range(24):
        if regime == "drift" and epoch in (8, 16):
            keep = top((wt != 0) * rng.random(wt.shape), 4)
            wt = wt * keep + rng.choice([-1.0, 1.0], size=wt.shape) * top(
                (wt == 0) * rng.random(wt.shape), 4
            )
        # One temporary estimate from each batch, discarded unless confirmed.
        x = rng.normal(size=(96, d))
        logits = x @ wt.T
        y = np.where(logits + rng.normal(size=logits.shape) * 0.7 > 0, 1.0, -1.0)
        err = y - np.tanh(x @ w.transpose(0, 2, 1))
        grad = err.transpose(0, 2, 1) @ x / len(x)
        w += 0.32 * grad * masks
        if epoch < 23:
            rank = np.abs(grad)
            rank[1] = rng.random(wt.shape)
            cand = top(np.where(masks, -1.0, rank), max(2, budget // 4))
            history = np.where(cand, history + 1, 0)
            thresholds = np.array([100, 1, 1, 2, 3, 2, 100, 100, 100])[:, None, None]
            enough = history >= thresholds
            enough[5] = cand[5] & ((history[5] >= 2) | (rank[5] > 0.32))
            if epoch < 8:
                enough[6] = enough[5]
            evidence += grad[7]
            # At most two replacements per output, ranked by current signal.
            accept = top(np.where(enough, rank, -1.0), 2) & enough
            # Protect strong learned edges.
            strength = np.where(masks, np.abs(w), np.inf)
            weak = np.argpartition(strength, 1, axis=-1)[..., :2]
            weakest = np.take_along_axis(strength, weak, axis=-1)
            assert (weakest[:, :, 0] <= weakest[:, :, 1]).all()
            new = np.argpartition(np.where(accept, -rank, np.inf), 1, axis=-1)[..., :2]
            benefit = np.take_along_axis(np.where(accept, rank, -1.0), new, axis=-1)
            replace = benefit > weakest * 0.8
            i, j, k = np.where(replace)
            masks[i, j, weak[i, j, k]] = False
            masks[i, j, new[i, j, k]] = True
            history[masks] = 0
            if epoch == 3:
                selected = top(np.abs(evidence), budget)
                writes[7] += (selected & ~masks[7]).sum()
                masks[7] = selected
            w *= masks
            writes += replace.sum((1, 2))
            assert (masks[:-1].sum(-1) == budget).all()
        if epoch in (7, 15, 23):
            z = rng.normal(size=(512, d))
            acc = ((z @ w.transpose(0, 2, 1) > 0) == (z @ wt.T > 0)).mean((1, 2))
            cover = (masks & (wt != 0)).sum((1, 2)) / (8 * outputs)
            for i, policy in enumerate(POLICIES):
                rows.append(
                    [*args, epoch + 1, policy, acc[i], cover[i], int(writes[i])]
                )
    return rows


if __name__ == "__main__":
    jobs = [
        (d, b, s, r)
        for d, b in [(32, 8), (128, 8), (128, 32), (512, 8), (512, 128)]
        for s in range(801, 813)
        for r in ["stable", "drift"]
    ]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        Path(__file__).with_suffix(".csv"), "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "features budget seed regime epoch policy accuracy coverage replacements".split()
        )
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
