"""Fresh worlds and training seeds. Match the absolute temporary memory for each width."""

import stable as s
import torch as t
import csv, multiprocessing as mp, sys

e = s.e
original = e.evaluate


def evaluate(model, seed, n, D, k):
    return original(model, 321789 if seed == 990001 else seed, n, D, k)


class Control(s.Stable):
    def __init__(self, *args):
        kind, d, D, k, b, p = args
        super().__init__(*args)
        self.links = {32: 3552, 48: 6696}[d]
        if kind == "constant":
            layer = self.layers[0]
            # all scores tied, always choose the same pair; no gradient to router
            t.nn.init.zeros_(layer.router.weight)
            layer.router.weight.requires_grad_(False)


if __name__ == "__main__":
    e.Model = Control
    e.evaluate = evaluate
    jobs = [
        ([kind, d, D, k, 32, 30], seed, 180, "test")
        for d in (32, 48)
        for kind, D, k in [
            ("shared", 0, 0),
            ("constant", 8, 2),
            ("adn", 4, 2),
            ("adn", 8, 1),
            ("adn", 8, 2),
            ("adn", 8, 4),
            ("adn", 16, 2),
            ("adn", 32, 2),
        ]
        for seed in range(20, 25)
    ]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        e.ROOT / "control.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(e.header)
        for row in pool.imap_unordered(e.run, jobs):
            writer.writerow(row)
            f.flush()
