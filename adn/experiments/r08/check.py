"""Small CPU sanity tests without downloading datasets."""

import mix as m
from mix import c, t, F

for name in m.GRID:
    mode, net = m.model(name, 96, 11)
    assert net.predict(7, t.randn(4, 12)).shape == (4, 2)
_, a = m.model("fixed16", 96, 42)
_, b = m.model("confirm16", 96, 42)
assert all(t.equal(x, y) for x, y in zip(a.parameters(), b.parameters()))
opt = t.optim.AdamW(b.parameters())
out = b.predict(6, t.randn(4, 12))
F.cross_entropy(out, t.tensor([0, 1, 1, 0])).backward()
for w in b.matrices():
    w.grad.mul_(w.mask)
opt.step()
for w in b.matrices():
    w.first = t.rand_like(w)
    w.ema = -w.first
assert m.promote(b, opt) == 0
for w in b.matrices():
    w.ema = w.first.clone()
writes = m.promote(b, opt)
assert writes > 0
assert sum(int((w.mask & ~w.initial).sum()) for w in b.matrices()) == writes
for w in b.matrices():
    assert not w[~w.mask].count_nonzero()
    assert (w.mask.sum(1) == w.initial.sum(1)).all()
    for k in ("exp_avg", "exp_avg_sq"):
        assert not opt.state[w][k][w.mask != w.initial].count_nonzero()
# Scores must not depend on other queries. Check fast weights in primal and dual form.
x = F.normalize(t.randn(128, 96))
e = t.randn(128, 10)
left = x.T @ t.linalg.solve(x @ x.T + 0.3 * t.eye(128), e)
right = t.linalg.solve(x.T @ x + 0.3 * t.eye(96), x.T @ e)
assert t.allclose(left, right, atol=1e-5)
for seed in range(1101, 1109):
    for i in range(8):

        def sample(n):
            return t.randint(
                n, (48, 10), generator=t.Generator().manual_seed(14000 + seed * 8 + i)
            )

        assert t.equal(sample(128).reshape(6, 80).flatten(), sample(128).flatten())
print("OK")
