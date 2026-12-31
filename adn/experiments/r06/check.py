import core as c
from core import t
from specialist import Specialist

a = c.Core(96, 4, 2, 101)
b = c.Core(96, 64, 2, 101)
for u, v in zip(a.matrices(), b.matrices()):
    assert t.equal(u, v) and t.equal(u.mask, v.mask)
for u, v in zip(a.blocks, b.blocks):
    assert t.equal(u.router.weight, v.router.weight[:4])
    assert t.equal(u.mix, v.mix[:4])
    assert t.equal(u.down.weight, v.down.weight)
opt = t.optim.AdamW(a.parameters())
out = a.predict(7, t.rand(20, 12))
out.square().mean().backward()
assert a.blocks[0].router.weight.grad.norm() > 0
for w in a.matrices():
    w.ema.copy_(w.grad)
    w.grad.mul_(w.mask)
opt.step()
c.refresh(a, opt, "grow", 0.3, None)
for w in a.matrices():
    assert not w[~w.mask].count_nonzero()
    assert (w.mask.sum(1) == w.size(1) // 4).all() and (w.mask != w.initial).any()
assert sum(c.allocation([0.02, 0.1, 0.4, 0.7, 0.2, 0.3, 0.2, 0.5])) == 1024
assert Specialist(32, 16, 101, 12, 2)(t.randn(4, 12)).shape == (4, 2)
print("OK")
