"""Exploratory equal-size control on UCI Letter, paired with letter.py."""

import specialist as s
import core as c
from core import t, nn, mp, sys, csv, ROOT


class ExtraBlock(c.Block):
    def forward(self, x):
        return super().forward(x) + self.extra(self.norm(x))


class Extra(s.Specialist):
    def __init__(self, width, D, seed, n, h):
        super().__init__(width, max(0, D), seed, n, h)
        if D == -1:
            for b in self.blocks:
                b.__class__ = ExtraBlock
                b.extra = nn.Sequential(
                    nn.Linear(width, 48, bias=False),
                    nn.GELU(),
                    nn.Linear(48, width, bias=False),
                )


if __name__ == "__main__":
    s.Specialist = Extra
    c.init()
    jobs = [(2, 32, D, i) for i in range(601, 609) for D in (4, 64, -1)]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "capacity.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "task width D seed params live val100 val400 test loss seconds".split()
        )
        for row in pool.imap_unordered(s.job, jobs):
            writer.writerow(row)
            f.flush()
