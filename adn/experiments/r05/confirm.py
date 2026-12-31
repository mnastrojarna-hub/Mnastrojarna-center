from lifelong import *
import lifelong as l
import pandas as pd


def select(file=ROOT / "screen.csv"):
    # Do not use any test metric here.
    df = pd.read_csv(
        file, usecols=["mode", "width", "D", "seed", "params", "task", "post_val"]
    )
    assert (
        len(df) == 480
        and df.groupby(["mode", "width", "D", "seed"]).size().eq(10).all()
    )
    table = (
        df.groupby(["mode", "width", "D", "params"])
        .post_val.mean()
        .reset_index()
        .sort_values("post_val", ascending=False)
    )
    first = table.iloc[0]
    grow = table[table["mode"].isin(["grow", "local"])].iloc[0]
    short = (
        table[table.post_val >= first.post_val - 0.01]
        .sort_values(["params", "post_val"], ascending=[True, False])
        .iloc[0]
    )

    def spec(r):
        return r["mode"], int(r.width), int(r.D)

    return sorted(
        set(
            [
                spec(first),
                spec(grow),
                spec(short),
                ("fixed", int(grow.width), int(grow.D)),
                ("small", 256, 0),
                ("dense", 256, 0),
            ]
        )
    )


def trial(args):
    return l.run(args, True, True)


if __name__ == "__main__":
    choices = select()
    print(choices, flush=True)
    jobs = [(m, d, D, s, "balanced") for m, d, D in choices for s in range(201, 207)]
    l.init()
    random.Random(199).shuffle(jobs)
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "confirm.csv", "w"
    ) as f, open(ROOT / "confirm_path.csv", "w") as h:
        a, b = csv.writer(f), csv.writer(h)
        a.writerow(
            "mode width D seed policy params live new seconds task initial_val pre_val post_val pre_test post_test".split()
        )
        b.writerow(["mode", "width", "D", "seed", "stage", *NAMES])
        for info, outcomes, path in pool.imap_unordered(trial, jobs):
            for policy, metrics in outcomes:
                for i, task in enumerate(NAMES):
                    a.writerow(
                        [*info[:4], policy, *info[4:], task, *[x[i] for x in metrics]]
                    )
            for i, row in enumerate(path):
                b.writerow([*info[:4], i, *row])
            f.flush()
            h.flush()
            print(*info, flush=True)
