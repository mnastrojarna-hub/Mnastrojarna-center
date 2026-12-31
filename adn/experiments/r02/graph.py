"""Mechanism test: can the learner discover a fixed network across four domains?"""

import torch as t
import torch.nn.functional as F
import csv, sys, random, multiprocessing as mp

t.set_num_threads(1)


def job(args, export=False):
    d, mode, seed = args
    g = t.Generator().manual_seed(seed + 500)
    gen = t.Generator().manual_seed(seed + 600)
    # Each output depends on 8 unknown inputs: 2 per domain, signs unknown.
    idx = t.cat(
        [t.rand(d, d // 4, generator=g).topk(2).indices + i * d // 4 for i in range(4)],
        1,
    )
    target = t.zeros(d, d).scatter_(
        1, idx, t.randint(2, idx.shape, generator=g).float() * 2 - 1
    )

    def data(n):
        x = t.randn(n, d, generator=g)
        return x, (x[:, idx] * target.gather(1, idx)).sum(-1) > 0

    mask = t.zeros(d, d).scatter_(1, t.rand(d, d, generator=g).topk(12).indices, 1.0)
    if mode in ("dense", "prune", "once"):
        mask.fill_(1)
    original = mask.clone()
    w = t.zeros_like(mask)
    avg = t.zeros_like(w)
    for step in range(1, 241):
        x, y = data(64)
        grad = (((x @ w.T).sigmoid() - y.float()).T @ x) / 64
        w.sub_(grad * mask, alpha=0.25)
        if (mode == "once" and step == 12) or (mode == "prune" and step == 240):
            keep = w.abs().topk(12).indices
            mask.zero_().scatter_(1, keep, 1.0)
            w.mul_(mask)
        if mode in ("random", "grow"):
            avg.mul_(0.85).add_(grad, alpha=0.15)
            if step % 12 == 0 and step <= 180:
                remove = (
                    w.abs().masked_fill(mask == 0, t.inf).topk(2, largest=False).indices
                )
                score = avg.abs() if mode == "grow" else t.rand(d, d, generator=gen)
                add = score.masked_fill(mask == 1, -1).topk(2).indices
                mask.scatter_(1, remove, 0.0).scatter_(1, add, 1.0)
                w.mul_(mask)
                avg.zero_()
    assert (mask.sum(-1) == (d if mode == "dense" else 12)).all()
    assert (w[mask == 0] == 0).all()
    if export:
        return w, target
    x, y = data(1024)

    def acc(a):
        return float(((x @ a.T > 0) == y).float().mean())

    return [
        d,
        mode,
        seed,
        int(mask.sum()),
        int((mask * (1 - original)).sum()),
        float((mask * target.abs()).sum() / (8 * d)),
        acc(w),
        acc(w * original),
    ]


if __name__ == "__main__":
    extra = len(sys.argv) > 1
    jobs = [
        (d, m, s)
        for d in (128, 256, 512, 1024)
        for m in (("once", "prune") if extra else ("fixed", "random", "grow", "dense"))
        for s in range(5)
    ]
    random.Random(12).shuffle(jobs)
    with mp.get_context("fork").Pool(6) as pool, open(
        "simple.csv" if extra else "graph.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "d mode seed links new_links recall accuracy remove_new".split()
        )
        for row in pool.imap_unordered(job, jobs):
            writer.writerow(row)
            f.flush()
