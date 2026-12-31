"""Integrity checks and a tiny train/evaluate run, CPU only."""

import torch as t
import experiment as e


def check():
    t.manual_seed(19)
    s, v, q, y = e.data(t.Generator().manual_seed(5))
    perm = t.zeros_like(s).scatter(1, s, v)
    u = q
    for target in y:
        u = perm.gather(1, u)
        assert t.equal(target, u)
    model = e.Model("adn", 24, 8, 2, 12, 30)
    a, ids = model(s, v, q)
    assert a.shape == (2, 24, 4, 24) and ids.shape == (2, 24, 4, 2)
    assert (ids[..., 0] != ids[..., 1]).all()
    assert (model.memory(model.E(s), model.E(v)).count_nonzero((1, 2)) == 173).all()
    a.square().mean().backward()
    assert model.layers[0].router.weight.grad.norm() > 0
    with t.no_grad():
        for typ in ["decoder", "shared", "untied", "adn"]:
            D, k = (8, 2) if typ == "adn" else (0, 0)
            m = e.Model(typ, 24, D, k, 24, 0).eval()
            p = m(s, v, q)[0]
            x = q.clone()
            x[:, 0] = (x[:, 0] + 1) % 24
            p2 = m(s, v, x)[0]
            t.testing.assert_close(p[:, :, 1:], p2[:, :, 1:])
            t.testing.assert_close(p[:, :1], m(s[:1], v[:1], q[:1])[0])
    trial = e.run((["adn", 24, 8, 2, 12, 30], 123, 8, "screen"))
    assert len(trial) == len(e.header) and trial[8] == 5792
    from stable import Stable

    m = Stable("adn", 32, 8, 2, 32, 30)
    s, v, q, y = e.data(t.Generator().manual_seed(701))
    assert m.links == 3552
    fast = m.memory(m.E(s), m.E(v))
    assert (fast.count_nonzero((1, 2)) == m.links).all()
    assert m(s, v, q)[0].shape == (2, 24, 4, 64)
    print(
        "PASS: targets, routing, gradients, query isolation, fast memory, mini-training"
    )


if __name__ == "__main__":
    check()
