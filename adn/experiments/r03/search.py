"""R03. Discover sparse connections from binary feedback. CPU float32."""

import torch as t
import csv, sys, random, multiprocessing as mp
from pathlib import Path

t.set_num_threads(1)
B = 32
N = 768
K = 12
ROOT = Path(__file__).parent


def wiring(d, seed, leaks):
    g = t.Generator().manual_seed(seed + 500)
    # Four domains. Each output block has one hidden input block per domain.
    # In 'scattered' domains the hidden block is chosen independently per row.
    idx = []
    for i in range(4):
        shared = t.randint(d // (4 * B), (d // B,), generator=g).repeat_interleave(B)
        independent = t.randint(d // (4 * B), (d,), generator=g)
        block = independent if i < leaks else shared
        pair = t.rand(d, B, generator=g).topk(2).indices
        idx.append(pair + i * (d // 4) + B * block[:, None])
    return t.cat(idx, 1), t.randint(2, (d, 8), generator=g).float() * 2 - 1


def data(idx, w, seed, n=N):
    x = t.randn(len(idx), n, generator=t.Generator().manual_seed(seed))
    y = sum(x[idx[:, i]] * w[:, i, None] for i in range(idx.shape[1]))
    return x, (y > 0).float() * 2 - 1


def full(x, y, chunk=256):
    # Chunked reference does not store a d by d matrix.
    ids = []
    vals = []
    for batch in y.split(chunk):
        z = batch @ x.T
        j = z.abs().topk(K).indices
        ids.append(j)
        vals.append(z.gather(1, j))
    return t.cat(ids), t.cat(vals)


def local(x, y, p=2, random_blocks=False):
    d, n = x.shape
    m = d // B
    if random_blocks:
        blocks = t.randint(m // 4, (m, 4), generator=t.Generator().manual_seed(765))
    else:
        # p pilot rows per output block. Max absolute evidence within each input block.
        pilots = y.view(m, B, n)[:, :p].reshape(m * p, n)
        z = (pilots @ x.T).view(m, p, 4, m // 4, B)
        blocks = z.abs().amax((1, 4)).argmax(-1)
    blocks += t.arange(4)[None, :] * (m // 4)
    ids = []
    vals = []
    for start in range(0, m, 16):
        ix = blocks[start : start + 16]
        features = x.view(m, B, n)[ix].view(len(ix), 4 * B, n)
        scores = t.bmm(y.view(m, B, n)[start : start + 16], features.transpose(1, 2))
        j = scores.abs().topk(K).indices
        keys = ix[:, None, :].expand(-1, B, -1).gather(2, j // B) * B + j % B
        ids.append(keys.flatten(0, 1))
        vals.append(scores.gather(2, j).flatten(0, 1))
    return t.cat(ids), t.cat(vals)


def search(x, y, mode):
    d, n = x.shape
    if mode == "full":
        return *full(x, y), 1.0, 0
    p = 0 if mode == "random" else int(mode[-1])
    ids, v = local(x, y, p, p == 0)
    # The eighth true input is unknown. Use an empirical per-row confidence
    # threshold only for the known eight-cause task.
    cost = p / B + 4 * B / d
    retry = t.empty(0, dtype=t.long)
    if mode.startswith("rescue"):
        retry = (v[:, 7].abs() < 0.17 * n).nonzero().flatten()
        if len(retry):
            ids[retry], v[retry] = full(x, y[retry])
    return ids, v, cost + len(retry) / d, len(retry)


def predict(x, ids, v):
    # Fit a global threshold on correlation per link, not on ground-truth indices.
    w = v.sign() * (v.abs() >= 0.17 * N)
    return sum(x[ids[:, j]] * w[:, j, None] for j in range(K)) > 0


def trial(cfg):
    d, leaks, s = cfg
    idx, w = wiring(d, s, leaks)
    x, y = data(idx, w, 7000 + s)
    xt, yt = data(idx, w, 9000 + s, 256)
    rows = []
    for mode in ("full", "random", "block1", "block2", "block4", "rescue2"):
        j, v, cost, n = search(x, y, mode)
        recall = (
            ((j[:, :, None] == idx[:, None, :]) & (v.abs() >= 0.17 * N)[:, :, None])
            .any(1)
            .float()
            .mean()
        )
        acc = (predict(xt, j, v) == (yt > 0)).float().mean()
        rows.append([*cfg, mode, cost, n / d, float(recall), float(acc)])
    return rows


if __name__ == "__main__":
    jobs = [(d, l, s) for d in (1024, 4096, 8192) for l in (0, 1, 4) for s in range(5)]
    random.Random(12).shuffle(jobs)
    with mp.get_context("fork").Pool(4) as pool, open(ROOT / "search.csv", "w") as f:
        out = csv.writer(f)
        out.writerow("width scattered seed mode work retry recall accuracy".split())
        for batch in pool.imap_unordered(trial, jobs):
            out.writerows(batch)
            f.flush()
