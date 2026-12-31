"""Prespecified identification test. Same data, change only query/value initialization.
Run separately from experiment.py. The board and the synapses have different budgets.
"""

import wide as w
import torch as t
import random, sys, multiprocessing as mp, csv

e = w.e


class Stable(w.Wide):
    def __init__(self, *args):
        super().__init__(*args)
        if self.kind != "decoder":
            for layer in self.layers:
                t.nn.init.eye_(layer.query.weight)
                t.nn.init.eye_(layer.value.weight)


def designs():
    for d in (32, 48):
        for kind in ("shared", "untied"):
            yield [kind, d, 0, 0, 64, 0]
        for board, p in [
            (0, 30),
            (32, 0),
            (32, 10),
            (32, 30),
            (32, 50),
            (64, 0),
            (64, 30),
        ]:
            yield ["adn", d, 8, 2, board, p]
        for D, k in [(4, 2), (8, 1), (8, 4), (16, 2), (32, 2)]:
            yield ["adn", d, D, k, 32, 30]
        yield ["shared", d, 0, 0, 32, 30]


if __name__ == "__main__":
    e.Model = Stable
    e.BS = 24
    workers = int(sys.argv[1])
    jobs = [(c, seed, 180, "test") for c in designs() for seed in range(10, 15)]
    random.Random(183).shuffle(jobs)
    with mp.get_context("fork").Pool(workers) as pool, open(
        e.ROOT / "stable.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(e.header)
        for r in pool.imap_unordered(e.run, jobs):
            writer.writerow(r)
            f.flush()
            print(*r[:8], round(r[10], 2), round(r[12], 4), flush=True)
