"""Reviewer control for ADN R07-B (edges.py).

Same generator, same streams, same nine policies as Codex's edges.py (the loop below is his code,
unchanged in behaviour and in random-number consumption). Added, without drawing any random numbers:
  dense_prune   the dense model's weights, but at test time only the `budget` largest |w| per output are kept
  dense_prune8  same, keeping 8 per output (the true number of relevant inputs)
  dense_l1_*    dense model trained with the same step plus soft-thresholding (plain L1 / lasso-style)
Prints means at the final epoch; `check` compares the nine original policies with the committed edges.csv.
"""
import numpy as np, csv, sys, collections
from pathlib import Path

POLICIES = ["fixed", "random", "instant", "twice", "thrice", "adaptive", "freeze8", "select4", "dense"]
L1 = [0.02, 0.05, 0.1]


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
    wl = np.zeros((len(L1), outputs, d))  # reviewer: L1 dense models
    history = np.zeros_like(w, dtype=int)
    evidence = np.zeros(wt.shape)
    writes = np.zeros(len(w))
    rows = []
    for epoch in range(24):
        if regime == "drift" and epoch in (8, 16):
            keep = top((wt != 0) * rng.random(wt.shape), 4)
            wt = wt * keep + rng.choice([-1.0, 1.0], size=wt.shape) * top((wt == 0) * rng.random(wt.shape), 4)
        x = rng.normal(size=(96, d))
        logits = x @ wt.T
        y = np.where(logits + rng.normal(size=logits.shape) * 0.7 > 0, 1.0, -1.0)
        err = y - np.tanh(x @ w.transpose(0, 2, 1))
        grad = err.transpose(0, 2, 1) @ x / len(x)
        w += 0.32 * grad * masks
        # reviewer: same step for the L1 models, then soft-threshold
        errl = y - np.tanh(x @ wl.transpose(0, 2, 1))
        wl += 0.32 * (errl.transpose(0, 2, 1) @ x / len(x))
        for i, lam in enumerate(L1):
            wl[i] = np.sign(wl[i]) * np.maximum(np.abs(wl[i]) - 0.32 * lam, 0.0)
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
            accept = top(np.where(enough, rank, -1.0), 2) & enough
            strength = np.where(masks, np.abs(w), np.inf)
            weak = np.argpartition(strength, 1, axis=-1)[..., :2]
            weakest = np.take_along_axis(strength, weak, axis=-1)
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
        if epoch in (7, 15, 23):
            z = rng.normal(size=(512, d))
            truth = z @ wt.T > 0
            acc = ((z @ w.transpose(0, 2, 1) > 0) == truth).mean((1, 2))
            for i, policy in enumerate(POLICIES):
                rows.append([*args, epoch + 1, policy, acc[i]])
            dense = w[-1]
            for name, k in (("dense_prune", budget), ("dense_prune8", 8)):
                p = dense * top(np.abs(dense), k)
                rows.append([*args, epoch + 1, name, ((z @ p.T > 0) == truth).mean()])
            for i, lam in enumerate(L1):
                rows.append([*args, epoch + 1, f"dense_l1_{lam}", ((z @ wl[i].T > 0) == truth).mean()])
    return rows


if __name__ == "__main__":
    jobs = [(d, b, s, r) for d, b in [(32, 8), (128, 8), (128, 32), (512, 8), (512, 128)]
            for s in range(801, 813) for r in ["stable", "drift"]]
    rows = [r for j in jobs for r in job(j)]
    if len(sys.argv) > 1:  # path to Codex's edges.csv: check exact reproduction of his nine policies
        ref = {(r["features"], r["budget"], r["seed"], r["regime"], r["epoch"], r["policy"]): float(r["accuracy"])
               for r in csv.DictReader(open(sys.argv[1]))}
        diff = [abs(ref[tuple(map(str, r[:5])) + (r[5],)] - r[6]) for r in rows if r[5] in POLICIES]
        print(f"check vs edges.csv: {len(diff)} values, max abs difference {max(diff):.2e}")
    agg = collections.defaultdict(list)
    for d, b, s, reg, ep, pol, acc in rows:
        if ep == 24:
            agg[(d, b, reg, pol)].append(acc)
    cols = ["adaptive", "freeze8", "dense", "dense_prune", "dense_prune8"] + [f"dense_l1_{l}" for l in L1]
    print("final accuracy %, mean of 12 streams")
    print("  d budget regime  " + " ".join(f"{c:>13s}" for c in cols))
    for d, b in [(32, 8), (128, 8), (128, 32), (512, 8), (512, 128)]:
        for reg in ("stable", "drift"):
            print(f"{d:>4} {b:>5}  {reg:6s} " + " ".join(f"{100*np.mean(agg[(d, b, reg, c)]):13.2f}" for c in cols))
    if len(sys.argv) > 2:
        with open(sys.argv[2], "w") as f:
            wr = csv.writer(f); wr.writerow("features budget seed regime epoch policy accuracy".split()); wr.writerows(rows)
