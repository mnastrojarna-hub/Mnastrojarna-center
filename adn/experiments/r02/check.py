from board import *
from consolidate import trial as synapses
from graph import job as graph
import csv

m, _, n = train(64, "grow", 8, 2, 1, 40)
assert int(m.mask.sum()) == 1024 and n > 0
assert not m.mid.weight[m.mask == 0].count_nonzero()
x, r, y, q, path = next(testdata(99, False))
assert (r[..., 3] == r[..., 2]).all()
assert t.equal(m(x), m(x, fast(x)))
with t.no_grad():
    a = m(x)
    x[1:] = 0
    t.testing.assert_close(a[0], m(x)[0])
    truth = F.one_hot(y, N).float()
    answers = route(truth, q, path, 32)
    assert t.equal(answers, route(truth, q, path, 1))
    u = q
    for j, rel in enumerate(path, 1):
        u = y[t.arange(len(q))[:, None], rel, u]
        if j in (1, 2, 4, 8):
            assert t.equal(u, answers[j.bit_length() - 1])
assert graph((128, "grow", 1))[3] == 128 * 12
for policy in ("count", "frozen", "adaptive"):
    a = synapses((128, policy, 0))
    assert len(a) == 60 and all(row[9] <= 10 and row[10] <= 3 for row in a)
    if policy == "frozen":
        assert all(row[8] == 0 for row in a[30:])
for name, num in zip(
    ["runs", "board", "graph", "simple", "plastic", "stress", "adaptive", "speed"],
    [92, 120, 80, 40, 3000, 240, 180, 9],
):
    with open(ROOT / (name + ".csv")) as f:
        rows = list(csv.reader(f))
        assert len(rows) == num + 1 and all(len(r) == len(rows[0]) for r in rows)
print(
    "PASS: masks, cached features, source copies, paths, isolation, memory budgets and CSV integrity"
)
