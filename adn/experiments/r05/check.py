"""Small offline CPU controls, no external training data."""

import lifelong as l
from lifelong import *
from alternatives import Alternative


def smoke():
    g = t.Generator().manual_seed(7)
    sets = []
    for i, n in enumerate([784, 784, 16, 561, 48]):
        x = (
            t.randn(800, n, generator=g)
            if i != 4
            else t.randint(8193, (800, n), generator=g)
        )
        y = t.randint(prior.CLASSES[i], (800,), generator=g)
        sets.append((x[:600], y[:600], x[600:700], y[600:700], x[700:], y[700:]))
    for i in range(5, 10):
        sets.append(
            (
                *synthetic(i, i, 600),
                *synthetic(i, 10 + i, 100),
                *synthetic(i, 100 + i, 100),
            )
        )
    l.DATA = sets
    l.STEPS = [12] * 10
    l.SLEEP = 10
    cfg = ("grow", 64, 8, 101, "balanced")
    info, results, path = l.run(cfg, True)
    assert info[-2] > 0
    assert len(path) == 10 and sum(v is not None for v in path[0]) == 1
    assert results[-1][0] == "balanced"
    assert results[-1][1] == l.run(cfg)[1]
    # Changing test labels cannot change training or validation.
    l.DATA = [(*a[:-1], 1 - a[-1] if i >= 5 else a[-1]) for i, a in enumerate(l.DATA)]
    assert l.run(cfg)[1][:3] == results[-1][1][:3]
    for mode in ("shared", "compact", "top1", "top4"):
        m = Alternative(mode, 64, 8)
        m.predict(9, sets[9][0][:16]).sum().backward()
        assert m.blocks[0].router.weight.grad.norm() > 0
        if mode in ("shared", "compact"):
            assert m.blocks[0] is m.blocks[-1]
    print("PASS R05: new links, replay branches, isolation, sharing, routing gradients")


if __name__ == "__main__":
    smoke()
