"""Exploratory follow-up. Calibrate per model, task and memory size on validation only."""

import mix as m
from mix import c, t, ROOT, mp, csv, sys

original = m.evaluate
types = ["plain", "knn", "fast", "both", "bank"]


def job(args):
    chosen = []

    def capture(net, i, bank, part):
        validation = original(net, i, bank, 2)[1:]
        winner = max(range(len(types)), key=validation.__getitem__)
        test = original(net, i, bank, 4)
        chosen.append(
            [
                args[2],
                args[3],
                c.NAMES[i],
                len(bank),
                *validation,
                types[winner],
                test[winner + 1],
                test[4],
            ]
        )
        return test

    m.evaluate = capture
    m.job(args)
    return chosen


if __name__ == "__main__":
    m.init("large")
    more = len(sys.argv) > 2 and sys.argv[2] == "extend"
    models = ("fixed64", "fixed0", "early16") if more else ("fixed16", "confirm16")
    jobs = [("large", 256, n, s) for s in range(1101, 1109) for n in models]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / ("extended.csv" if more else "choice.csv"), "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            ["name", "seed", "task", "capacity", *types, "winner", "test", "check_both"]
        )
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
            print(rows[0][:2], flush=True)
