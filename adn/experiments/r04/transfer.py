"""USPS transfer: no weight updates. Cache from USPS train only."""

import bz2
from model import *


def usps(file):
    with bz2.open(ROOT / "data" / file, "rt") as f:
        a = t.tensor([[float(z.split(":")[-1]) for z in l.split()] for l in f])
    x = (a[:, 1:].view(-1, 1, 16, 16) + 1) / 2
    z = F.interpolate(x, (20, 20), mode="bilinear", align_corners=False)
    return F.pad(z, (4, 4, 4, 4)).flatten(1), a[:, 0].long() - 1


def vote(z, keys, lab, k=7):
    top, ix = (F.normalize(z) @ F.normalize(keys).T).topk(k)
    return t.zeros(len(z), 10).scatter_add_(1, lab[ix], (top * 20).softmax(1))


@t.no_grad()
def transfer(m, train, test, seed):
    a, b = train
    x, y = test

    def enc(u):
        return t.cat([m.core(m.enc[0](batch)) for batch in u.split(512)])

    z = enc(x)
    base = m.head[0](z).softmax(-1)
    g = t.Generator().manual_seed(seed + 600)
    bank = []
    for j in range(10):
        ids = t.where(b == j)[0]
        bank.append(ids[t.randperm(len(ids), generator=g)[:32]])
    order = t.stack(bank)

    def acc(p):
        return float((p.argmax(1) == y).float().mean())

    result = []
    for size in (1, 8, 32):
        i = order[:, :size].flatten()
        mem = vote(z, enc(a[i]), b[i])
        result.append(
            [
                size,
                acc(base),
                acc(vote(x, a[i], b[i])),
                acc(mem),
                acc(0.5 * (base + mem)),
            ]
        )
    return result


if __name__ == "__main__":
    train, test = usps("usps.bz2"), usps("usps.t.bz2")
    assert len(train[0]) == 7291 and len(test[0]) == 2007
    with open(ROOT / "transfer.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(
            "mode width directions seed per_class raw pixels features mix".split()
        )
        for s in (71, 72, 73):
            for mode, d, D in [
                ("grow", 256, 8),
                ("fixed", 256, 8),
                ("dense", 256, 0),
                ("grow", 384, 16),
            ]:
                m = Model(mode, d, D)
                m.load_state_dict(
                    t.load(ROOT / "data" / f"{mode}_{d}_{D}_{s}.pt", weights_only=True)
                )
                for row in transfer(m.eval(), train, test, s):
                    writer.writerow([mode, d, D, s, *row])
