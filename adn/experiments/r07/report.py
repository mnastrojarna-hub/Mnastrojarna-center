import pandas as pd, numpy as np
from pathlib import Path
from scipy.stats import t

root = Path(__file__).resolve().parent


def read(n):
    return pd.read_csv(root / (n + ".csv"))


def save(df, n):
    df.to_csv(root / (n + ".csv"), float_format="%.5f")


comparisons = []


def contrast(group, name, z):
    assert z.notna().all()
    m = z.mean()
    h = z.sem() * t.ppf(0.975, len(z) - 1)
    comparisons.append([group, name, len(z), m, m - h, m + h])


def scale():
    x = pd.concat([read("../r06/core"), read("scale")])
    x = x[(x.D == 16) & (x.k == 2) & (x.arm == "equal")]
    assert (
        len(x) == 3 * 5 * 6 * 8
        and not x.duplicated(["mode", "width", "seed", "task"]).any()
    )
    x["gain"] = x.post - x.pre
    x[["pre", "post", "gain"]] *= 100
    a = x.groupby(["width", "mode"])[["params", "pre", "post", "gain", "new"]].mean()
    save(a, "scale_summary")
    print(a.round(3).to_string())
    for col in ["pre", "post", "gain"]:
        p = x.pivot_table(index="seed", columns=["width", "mode"], values=col)
        for mode in ("grow", "low", "adaptive", "random"):
            diff = {w: p[w, mode] - p[w, "fixed"] for w in [96, 256, 448]}
            for w in diff:
                contrast(col, mode + "-" + str(w), diff[w])
            contrast(col, mode + "-448minus96", diff[448] - diff[96])
    z = x.pivot_table(index=["width", "task"], columns="mode", values="post")
    save(z, "tasks")


def sleep():
    x = read("sleep")
    assert (
        len(x) == 1152
        and (x.groupby(["width", "task", "arm"]).age.nunique() == 8).all()
    )
    assert (x.groupby(["width", "seed", "task"]).before.nunique() == 1).all()
    assert (x.groupby(["width", "seed", "arm"]).steps.sum() == 64).all()
    x[["before", "after"]] *= 100
    a = x.pivot_table(index="arm", columns="width", values="after")
    a.loc["before"] = x.groupby("width").before.mean()
    save(a, "sleep_summary")
    print(a.round(2))
    age = x.pivot_table(index="age", columns="arm", values="after")
    age["before"] = x.groupby("age").before.mean()
    save(age, "age")
    print(age.round(1).to_string())
    for d, g in x.groupby("width"):
        p = g.pivot_table(index="seed", columns="arm", values="after")
        for arm in p:
            contrast("sleep" + str(d), arm + "-all", p[arm] - p["all"])


def board():
    x = read("board")
    assert len(x) == 8 * 19 * 24
    q = 100 * x.pivot_table(
        index="policy", columns=["drift", "noise"], values="accuracy"
    )
    save(q, "board_summary")
    print(q.round(2).to_string())
    for (d, n), g in x.groupby(["drift", "noise"]):
        p = g.pivot(index="stream", columns="policy", values="accuracy") * 100
        for a, b in [
            ("auto", "latest"),
            ("auto", "votes"),
            ("auto", "decay"),
            ("sleep2", "sleep1"),
            ("dual2", "sleep2"),
            ("fast_board32", "fast32"),
        ]:
            contrast("board" + str(d) + "/" + str(n), a + "-" + b, p[a] - p[b])


def edges():
    x = read("edges")
    assert len(x) == 3240
    early = x[x.epoch == 8].pivot(
        index=["features", "budget", "regime", "seed"],
        columns="policy",
        values="accuracy",
    )
    assert (early.adaptive == early.freeze8).all()
    x = x[x.epoch == 24]
    wide = x.pivot(
        index="seed",
        columns=["features", "budget", "regime", "policy"],
        values="accuracy",
    )
    for regime in ("stable", "drift"):

        def diff(d, b):
            return 100 * (
                wide[d, b, regime, "adaptive"] - wide[d, b, regime, "freeze8"]
            )

        contrast(
            "interaction-" + regime, "512minus32-budget8", diff(512, 8) - diff(32, 8)
        )
        contrast(
            "interaction-" + regime,
            "512minus32-density25",
            diff(512, 128) - diff(32, 8),
        )
        contrast(
            "interaction-" + regime,
            "512-budget8minus128",
            diff(512, 8) - diff(512, 128),
        )
    q = 100 * x.pivot_table(
        index=["features", "budget", "regime"], columns="policy", values="accuracy"
    )
    save(q, "edge_summary")
    print(q.round(2).to_string())
    for key, g in x.groupby(["features", "budget", "regime"]):
        p = g.pivot(index="seed", columns="policy", values="accuracy") * 100
        for col in p:
            contrast(
                "edges" + "-".join(map(str, key)),
                "adaptive-" + col,
                p.adaptive - p[col],
            )


def frequency():
    f = read("frequency")
    assert len(f) == 256
    x = read("sleep")
    ref = x[(x.width == 96) & (x.arm == "all")]
    merged = f[f.period == 8].merge(ref, on=["seed", "task"], validate="one_to_one")
    assert len(merged) == 64 and np.allclose(
        merged.after_x, merged.after_y, atol=0, rtol=0
    )
    p = 100 * f.pivot_table(index="seed", columns="period", values="after")
    hybrid = read("hybrid")
    assert len(hybrid) == 192
    for name, g in hybrid.groupby("period"):
        p[name] = 100 * g.groupby("seed").after.mean()
        contrast("frequency", name + "-8", p[name] - p[8])
    save(p, "frequency_summary")
    print(p.mean())
    for per in [1, 2, 4]:
        contrast("frequency", str(per) + "-8", p[per] - p[8])


if __name__ == "__main__":
    edges()
    board()
    sleep()
    frequency()
    scale()
    tab = pd.DataFrame(comparisons, columns="group pair n mean low high".split())
    tab.to_csv(root / "intervals.csv", index=False, float_format="%.5f")
