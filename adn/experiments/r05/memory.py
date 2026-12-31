"""Inference-only use of stored examples and independently labelled USPS samples."""

import lifelong as l
from lifelong import *
from confirm import select
from transfer import transfer, usps, vote


@t.no_grad()
def evaluate(cfg):
    mode, d, D, seed = cfg
    bundle = t.load(ROOT / "weights" / f"{mode}-{d}-{D}-{seed}.pt", weights_only=True)
    m = Net(mode, d, D)
    m.load_state_dict(bundle["model"])
    m.eval()
    out = []
    for i, bank in sorted(bundle["memory"]):
        x, y, _, _, z, u = l.DATA[i]
        k = min(i, 8)

        def enc(a):
            if i >= 8:
                a = F.pad(a, (0, 1), value=1.0 if i == 9 else -1.0)
            return m.core(m.enc[k](a))

        keys = enc(x[bank])
        hidden = enc(z)
        base = m.head[k](hidden).softmax(-1)

        def acc(p):
            return float((p.argmax(-1) == u).float().mean())

        for size in (32, 256):
            val, ix = (F.normalize(hidden) @ F.normalize(keys[:size]).T).topk(7)
            probs = t.zeros_like(base).scatter_add_(
                1, y[bank[ix]], (20 * val).softmax(-1)
            )
            out.append(
                [
                    *cfg,
                    NAMES[i],
                    size,
                    acc(base),
                    acc(probs),
                    acc(0.75 * base + 0.25 * probs),
                ]
            )
    extra = [[*cfg, *row] for row in transfer(m, TRAIN, TEST, seed)]
    return out, extra


if __name__ == "__main__":
    l.init()
    TRAIN, TEST = usps("usps.bz2"), usps("usps.t.bz2")
    jobs = [(m, d, D, s) for m, d, D in select() for s in range(201, 207)]
    with mp.get_context("fork").Pool(3) as pool, open(
        ROOT / "memory.csv", "w"
    ) as f, open(ROOT / "usps.csv", "w") as h:
        a, b = csv.writer(f), csv.writer(h)
        a.writerow("mode width D seed task examples raw memory mixed".split())
        b.writerow("mode width D seed per_class raw pixels features mixed".split())
        for rows, extra in pool.imap_unordered(evaluate, jobs):
            a.writerows(rows)
            b.writerows(extra)
