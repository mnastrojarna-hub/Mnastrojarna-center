"""64 facts. Plastic connection budget is relative to ALL trainable weights.
The episodic keys use a fixed nonlinear feature lift. Cost is explicit.
"""

import experiment as e
import torch as t
import math, json, csv, multiprocessing as mp, random

e.N = 64
e.BS = 24


class LiftStep(e.Step):
    def forward(self, x, key, val, fast):
        if fast is None:
            return super().forward(x, key, val, None)
        q = self.query(x)
        msg = lift(q) @ fast
        if key.size(1):
            msg = (
                msg
                + ((q @ key.transpose(1, 2)) / math.sqrt(x.size(-1))).softmax(-1) @ val
            )
        return self.post(x, msg)


def lift(x):
    # Six deterministic features per coordinate. No extra learned parameters.
    return t.cat(
        [
            x,
            x.square() - 0.95,
            t.sin(2 * x),
            t.cos(2 * x) - 0.135,
            t.sin(3 * x),
            t.cos(3 * x),
        ],
        -1,
    )


class Wide(e.Model):
    def __init__(self, *args):
        super().__init__(*args)
        self.links = round(self.pct / 100 * sum(p.numel() for p in self.parameters()))
        assert self.links <= 6 * args[1] ** 2

    def memory(self, key, val):
        n, d = key.shape[1:]
        a = (lift(key).transpose(1, 2) @ val) / math.sqrt(n * 6 * d)
        f = a.flatten(1)
        ix = f.abs().topk(self.links, dim=1, sorted=False).indices
        return t.zeros_like(f).scatter(1, ix, f.gather(1, ix)).view_as(a)


e.Model = Wide
e.Step = LiftStep


def grid():
    for d in (32, 48):
        for kind in ("decoder", "untied", "shared"):
            yield [kind, d, 0, 0, 64, 0]
        for b in (0, 32, 64):
            for pct in (0, 10, 30, 50):
                if not b and not pct:
                    continue
                yield ["adn", d, 8, 2, b, pct]
        yield ["shared", d, 0, 0, 32, 30]
        yield ["shared", d, 0, 0, 32, 0]
        for D, k in [(4, 1), (4, 2), (8, 1), (8, 4), (16, 2), (32, 2)]:
            yield ["adn", d, D, k, 32, 30]


if __name__ == "__main__":
    import sys

    mode = sys.argv[1]
    poolsize = int(sys.argv[2])
    if mode == "wide":
        rows = list(grid())
        stage = "screen"
        seeds = range(3)
    else:
        assert mode == "wide_test"
        rows = json.loads((e.ROOT / "wide_test.json").read_text())
        stage = "test"
        seeds = range(10, 15)
    jobs = [(c, seed, 350, stage) for c in rows for seed in seeds]
    random.Random(543).shuffle(jobs)
    with mp.get_context("fork").Pool(poolsize) as pool, open(
        e.ROOT / (mode + ".csv"), "w"
    ) as f:
        w = csv.writer(f)
        w.writerow(e.header)
        for r in pool.imap_unordered(e.run, jobs):
            w.writerow(r)
            f.flush()
            print(*r[:8], round(r[10], 2), round(r[12], 4), flush=True)
