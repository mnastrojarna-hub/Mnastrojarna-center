"""Recombine scores of unchanged tasks and changed readouts on the original test."""

from analysis import *

x = read("confirm", 90)
x = x[x.policy == "balanced"]
y = pd.read_csv(ROOT / "conflict.csv")
y["id"] = y["mode"] + "-" + y.width.astype(str) + "-" + y.D.astype(str)
unchanged = (
    x[~x.task.isin(["combined", "change"])]
    .groupby(["id", "seed"])
    .post_test.sum()
    .rename("sum8")
)
y = y.join(unchanged, on=["id", "seed"])
y["avg10"] = (y.sum8 + y.old + y.changed) / 10
a = y[y.arm == "unchanged"].set_index(["id", "seed"]).avg10
b = x.groupby(["id", "seed"]).post_test.mean()
assert (a - b).abs().max() < 1e-8
s = 100 * y.groupby(["id", "arm"])[["old", "changed", "avg10"]].mean()
s.to_csv(ROOT / "repaired.csv")
print(s.round(3).to_string())
