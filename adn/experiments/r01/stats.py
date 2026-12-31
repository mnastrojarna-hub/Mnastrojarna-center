import pandas as pd
import sys

groups = ["kind", "d", "D", "k", "board", "pct", "params", "synapses"]


def mean_results(stage):
    df = pd.read_csv(stage + ".csv")
    p = "v" if stage in ("wide", "screen") else "t"
    a = df.groupby(groups, sort=True)
    stats = a.agg(
        n=("seed", "size"),
        one=(p + "1", "mean"),
        two=(p + "2", "mean"),
        sd=(p + "2", "std"),
        worst=(p + "2", "min"),
        three=(p + "3", "mean"),
        loss=(p + "loss", "mean"),
        eff=(p + "eff", "mean"),
        sec=("sec", "median"),
    ).reset_index()
    return stats


if __name__ == "__main__":
    for name in sys.argv[1:]:
        a = mean_results(name)
        print(a.round(3).to_string(index=False))
