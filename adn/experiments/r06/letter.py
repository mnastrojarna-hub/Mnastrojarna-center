"""Follow-up after inspecting part of specialist.csv. Same test set, new seeds."""

import specialist as s
import core as c
from core import t, mp, csv, sys, ROOT


class Matched(s.Specialist):
    def __init__(self, width, D, seed, n, h):
        super().__init__(width, abs(D), seed, n, h)
        if D < 0:
            # One learned gate per block, shared across all inputs. Keep top-k and parameter count.
            for b in self.blocks:
                b.router.register_forward_pre_hook(
                    lambda module, args: (t.ones_like(args[0]),)
                )


if __name__ == "__main__":
    s.Specialist = Matched
    c.init()
    jobs = [(2, 32, D, i) for i in range(601, 609) for D in (16, -16, 0)]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "letter.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "task width D seed params live val100 val400 test loss seconds".split()
        )
        for row in pool.imap_unordered(s.job, jobs):
            writer.writerow(row)
            f.flush()
