"""How does the R09/R10 count table (interpolated byte n-grams) scale with training text?

Same estimator as Codex's r09/ngram.py and r10/raster.cpp:
  p_0 = 1/256;  for k = 0..depth:  if context of length k was seen:
  p_k = (count(context, target) + D * p_{k-1}) / (count(context) + D),  D = distinct followers of the context
Contexts never cross a window boundary. Vectorised with numpy so that millions of bytes fit in memory.

Usage: ngram_scale.py LM_PY DATA_DIR OUT_CSV
Checks itself against the three values in r09/ngram.csv (depth 5, the 2 048 R09 windows per seed).
"""

import csv, importlib.util, random, sys
from pathlib import Path
import numpy as np
import torch as t

spec = importlib.util.spec_from_file_location("lm", sys.argv[1])
lm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lm)
folder = sys.argv[2]
L = lm.L


def extended(tr, val, te, extra):
    """Identical to the training-set extension in ctrl.py (records 10000.. of the shuffled train file)."""
    with (Path(folder) / "train.csv").open(encoding="utf8") as f:
        rec = [(a + " " + b).encode() for _, a, b in csv.reader(f)]
    rng = random.Random(9001)
    rng.shuffle(rec)
    rng2 = random.Random(4242)
    held = set(map(bytes, t.cat([val, te]).byte().tolist()))
    chunks = []
    for r in rec[10000 : 10000 + extra]:
        i = rng2.randrange(len(r) - L)
        w = r[i : i + L + 1]
        if w not in held:
            chunks.append(w)
    more = t.frombuffer(bytearray(b"".join(chunks)), dtype=t.uint8).reshape(-1, L + 1).long()
    return t.cat([tr, more])


def keys(rows, k):
    """Integer code of (k context bytes, target) and of the context alone, for every target with >= k bytes before it."""
    x = rows.astype(np.uint64)
    ctx = np.zeros((x.shape[0], L + 1 - max(k, 1)), dtype=np.uint64)
    first = max(k, 1)  # target index runs first..L
    for j in range(k):
        ctx = (ctx << np.uint64(8)) | x[:, first - k + j : L + 1 - k + j]
    tgt = x[:, first:]
    return ctx.ravel(), ((ctx << np.uint64(8)) | tgt).ravel(), first


def probs(train, test, depth):
    """Probability of every correct test byte, number of contexts and number of (context, target) pairs."""
    n_test = test.shape[0]
    p = np.full((n_test, L), 1 / 256)
    order = np.full((n_test, L), -1)  # longest context length found in the table, per target
    cells = edges = 0
    for k in range(depth + 1):
        c, ct, _ = keys(train, k)
        pair, pair_n = np.unique(ct, return_counts=True)
        ctx_of_pair = pair >> np.uint64(8)
        ctx, start = np.unique(ctx_of_pair, return_index=True)
        distinct = np.diff(np.append(start, len(pair)))
        total = np.add.reduceat(pair_n, start)
        cells += len(ctx)
        edges += len(pair)
        qc, qct, first = keys(test, k)
        i = np.searchsorted(ctx, qc)
        i[i == len(ctx)] = 0
        seen = ctx[i] == qc
        j = np.searchsorted(pair, qct)
        j[j == len(pair)] = 0
        cnt = np.where(pair[j] == qct, pair_n[j], 0)
        view = p[:, first - 1 :].reshape(-1)  # column index = target index - 1
        new = (cnt + distinct[i] * view) / (total[i] + distinct[i])
        p[:, first - 1 :] = np.where(seen, new, view).reshape(n_test, -1)
        order[:, first - 1 :] = np.where(seen, k, order[:, first - 1 :].reshape(-1)).reshape(n_test, -1)
    probs.order = order
    return p, cells, edges


def table(train, test, depth):
    """Returns test BPB, number of contexts and number of (context, target) pairs."""
    p, cells, edges = probs(train, test, depth)
    return float(-np.log2(p).mean()), cells, edges


if __name__ == "__main__":
    tr, val, te = lm.data(folder)
    test = te.numpy()
    ref = {901: 2.511342060392146, 902: 2.501797376257396, 903: 2.4957719209813702}  # r09/ngram.csv
    for seed, want in ref.items():
        idx = t.randperm(len(tr), generator=t.Generator().manual_seed(seed + 600))[:2048]
        got = table(tr[idx].numpy(), test, 5)[0]
        assert abs(got - want) < 1e-9, (seed, got, want)
    print("self-check against r09/ngram.csv passed", flush=True)

    big = extended(tr, val, te, 60000)
    print("train windows", len(big), flush=True)
    with open(sys.argv[3], "w") as f:
        w = csv.writer(f)
        w.writerow("seed windows train_targets depth test_bpb contexts pairs approx_table_bytes".split())
        for seed in (901, 902):
            # the first n windows of exactly the order in which ctrl.py feeds the network (2 000 steps x 32)
            order = t.randperm(len(big), generator=t.Generator().manual_seed(seed + 600))[:64000]
            for n in (2048, 8000, 16000, 32000, 64000):
                sub = big[order[:n]].numpy()
                for depth in (2, 3, 5, 7):
                    bpb, cells, edges = table(sub, test, depth)
                    row = [seed, n, n * L, depth, round(bpb, 4), cells, edges, cells * 24 + edges * 12]
                    w.writerow(row)
                    print(*row, flush=True)
