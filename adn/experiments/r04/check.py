"""Small offline CPU tests. No dataset downloads needed."""

from joint import *


def check():
    t.manual_seed(71)
    shape = [784, 784, 16, 561]
    xs = [t.randn(4, d) for d in shape] + [t.randint(8193, (4, 48))]
    for mode, D in [
        ("grow", 8),
        ("fixed", 8),
        ("local", 8),
        ("random", 8),
        ("small", 8),
        ("dense", 0),
    ]:
        m = Model(mode, 64, D)
        opt = t.optim.AdamW(m.parameters(), lr=0.002)
        logits = m(xs)
        assert [tuple(a.shape) for a in logits] == [(4, c) for c in CLASSES]
        sum(a.square().mean() for a in logits).backward()
        if D:
            assert m.blocks[0].router.weight.grad.norm() > 0
        m.before(80, 240)
        opt.step()
        m.rewire(opt, 80, 240, t.Generator().manual_seed(7))
        if m.sparse:
            for w in m.matrices():
                assert (w.mask.sum(1) == w.shape[1] // 4).all()
                assert (w[~w.mask] == 0).all()
                assert (w.initial != w.mask).any().item() == (mode != "fixed")
        a = m(xs)
        xs[0][0] *= -1
        b = m(xs)
        t.testing.assert_close(a[-1], b[-1])
    op = learn_op(71)
    y = [t.arange(n) for n in CLASSES]
    ps = [t.eye(n) for n in CLASSES]
    assert compose(ps, y, op) == [1.0, 1.0, 1.0]
    print("PASS R04: routing, gradients, sparsity, batch isolation, 5-step composition")


if __name__ == "__main__":
    check()
