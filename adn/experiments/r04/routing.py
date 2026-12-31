"""Measure selection diversity and association with input domain on held-out data."""

from model import *


def entropy(p):
    return -t.special.xlogy(p, p).sum(-1)


@t.no_grad()
def diagnostics(model, sets):
    counts = t.zeros(3, 5, model.blocks[0].D)
    for i, (_, _, x, _) in enumerate(sets):
        for batch in x.split(512):
            z = model.enc[i](batch)
            for k, layer in enumerate(model.blocks):
                ids = layer.router(layer.norm(z)).topk(2).indices
                counts[k, i] += ids.flatten().bincount(minlength=layer.D)
                z = layer(z)
    p = counts / counts.sum(-1, keepdim=True)
    total = entropy(p.mean(1))
    mi = (total - entropy(p).mean(1)) / t.log(t.tensor(2.0))
    return [
        [i + 1, float(total[i].exp()), float(mi[i]), float(p[i].mean(0).max())]
        for i in range(3)
    ]


if __name__ == "__main__":
    sets = load()
    with open(ROOT / "routing.csv", "w") as f:
        out = csv.writer(f)
        out.writerow(
            "mode width directions seed layer effective domain_bits max_fraction".split()
        )
        for s in (71, 72, 73):
            for mode, d, D in [("grow", 256, 8), ("fixed", 256, 8), ("grow", 384, 16)]:
                m = Model(mode, d, D)
                m.load_state_dict(
                    t.load(ROOT / "data" / f"{mode}_{d}_{D}_{s}.pt", weights_only=True)
                )
                for r in diagnostics(m.eval(), sets):
                    out.writerow([mode, d, D, s, *r])
