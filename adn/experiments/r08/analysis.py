"""Recompute R08 without training. Rates enter as fractions, leave in percent."""

import pandas as pd, numpy as np
from scipy.stats import t
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read(n):
    return pd.read_csv(ROOT / (n + ".csv"))


def write(a, n, index=True):
    a.to_csv(ROOT / (n + ".csv"), index=index, float_format="%.5f")


methods = ["plain", "knn", "fast", "both", "bank"]
modes = methods + ["policy"]


def select(s):
    v = s.groupby("task")[methods].mean()
    return v.idxmax(axis=1).to_dict()


def prep(a, policy):
    a = a.copy()
    assert (
        a.notna().all().all()
        and not a.duplicated(["name", "seed", "replay", "task"]).any()
    )
    assert (a.groupby(["name", "seed", "replay"]).task.nunique() == 8).all()
    assert (a.groupby(["name", "seed", "task"])["pre"].nunique() == 1).all()
    a[methods + ["learnt", "pre", "val"]] *= 100
    a["policy"] = [row[policy[row["task"]]] for row in a.to_dict("records")]
    a["forget"] = (a.learnt - a.val).where(a.position != 7)
    a["forget_pre"] = (a.learnt - a.pre).where(a.position != 7)
    return a


def ci(z):
    assert z.notna().all() and len(z) in [4, 8]
    d = z.mean()
    h = z.sem() * t.ppf(0.975, len(z) - 1)
    return [d, d - h, d + h]


def overview(a, tag):
    keys = ["name", "replay"]
    fields = ["params", "active", "writes", "forget_pre", "forget"] + modes
    tab = a.groupby(keys)[fields].mean()
    write(tab, tag + "_summary")
    tasks = a.groupby(keys + ["task"])[modes].mean()
    write(tasks, tag + "_tasks")
    y = a.groupby(keys + ["seed"])[modes].mean()
    ref = y.loc["fixed16", "shuffle"].plain
    tref = tasks.loc["fixed16", "shuffle"].plain
    rows = []
    for name, r in tab.index:
        v = y.loc[name, r]
        w = tasks.loc[name, r]
        for m in modes:
            gap = w[m] - tref
            rows.append(
                [
                    name,
                    r,
                    m,
                    v[m].mean(),
                    w.loc[["fashion", "motion", "letter", "news", "digits"], m].mean(),
                    *ci(v[m] - ref),
                    gap.idxmin(),
                    gap.min(),
                    *ci(v[m] - v.plain),
                ]
            )
    result = pd.DataFrame(
        rows,
        columns="name replay method mean public delta low high worst loss own_delta own_low own_high".split(),
    )
    write(result, tag + "_comparisons", False)
    print(tag, result.nlargest(5, "mean").round(3).to_string(index=False))
    return y


def paired(a):
    rows = []
    for scope, g in [("all", a)] + list(a.groupby("task")):
        P = g.groupby(["name", "replay", "seed"])[modes].mean()

        def pair(n, z):
            rows.append([scope, n, *ci(z)])

        for arm in ["mix", "shuffle"]:
            for n in (
                "confirm16",
                "adaptive16",
                "early16",
                "fixed0",
                "gelu0",
                "fixed64",
                "confirm16x4",
                "confirm64",
                "fixed16x4",
                "dense0",
            ):
                pair(
                    n + "-fixed16/" + arm,
                    P.loc[n, arm].plain - P.loc["fixed16", arm].plain,
                )
            pair(
                "confirm16-adaptive16/" + arm,
                P.loc["confirm16", arm].plain - P.loc["adaptive16", arm].plain,
            )
            pair(
                "confirm16-early16/" + arm,
                P.loc["confirm16", arm].plain - P.loc["early16", arm].plain,
            )
        for n in ["fixed16", "fixed0", "adaptive16", "confirm16", "early16", "gelu0"]:
            pair(n + "/mix-shuffle", P.loc[n, "mix"].plain - P.loc[n, "shuffle"].plain)
        pair(
            "interaction-confirm-mix",
            P.loc["confirm16", "mix"].plain
            - P.loc["confirm16", "shuffle"].plain
            - P.loc["fixed16", "mix"].plain
            + P.loc["fixed16", "shuffle"].plain,
        )
        for m in modes[1:]:
            pair("pooled/" + m, (P[m] - P.plain).groupby("seed").mean())
    write(
        pd.DataFrame(rows, columns="scope pair delta low high".split()), "paired", False
    )


def sizes(z, a):
    assert len(z) == 2304
    ref = z[z.replay == "mix128_128"].merge(
        a[a.replay == "mix"], on=["name", "seed", "task"], validate="one_to_one"
    )
    assert len(ref) == 256
    for m in methods:
        assert np.allclose(ref[m + "_x"], ref[m + "_y"], rtol=0, atol=1e-5), m
    z[["train", "read"]] = z.replay.str.extract(r"mix(\d+)_(\d+)").astype(int)
    assert (z.groupby(["name", "seed", "task", "train"]).plain.nunique() == 1).all()
    q = z.groupby(["train", "read"])[modes].mean()
    write(q, "sizes_summary")
    print(q.round(3))
    write(z.groupby(["name", "train", "read"])[modes].mean(), "sizes_models")
    write(z.groupby(["task", "train", "read"])[modes].mean(), "sizes_tasks")
    rows = []
    for scope, g in [("all", z)] + list(z.groupby("name")) + list(z.groupby("task")):
        p = g.groupby(["train", "read", "seed"])[modes].mean()
        for m in modes:
            for n, d in [
                ("replay512-128", p.loc[512, 128][m] - p.loc[128, 128][m]),
                ("read512-128", p.loc[128, 512][m] - p.loc[128, 128][m]),
                ("combined512-128", p.loc[512, 512][m] - p.loc[128, 128][m]),
                ("full-vs-base", p.loc[512, 512][m] - p.loc[128, 128].plain),
                ("full-vs-own", p.loc[512, 512][m] - p.loc[512, 512].plain),
            ]:
                rows.append([scope, m, n, *ci(d)])
    write(
        pd.DataFrame(rows, columns="scope method pair delta low high".split()),
        "sizes_contrasts",
        False,
    )


def large(l, z):
    assert len(l) == 384
    r = l[l.replay == "mix512_512"].merge(
        z[z.replay == "mix512_512"], on=["name", "seed", "task"], validate="one_to_one"
    )
    assert len(r) == 128
    for m in methods:
        assert np.allclose(r[m + "_x"], r[m + "_y"], rtol=0, atol=1e-5), m
    l["read"] = l.replay.str.split("_").str[-1].astype(int)
    write(l.groupby(["name", "read"])[modes].mean(), "large_models")
    write(l.groupby(["task", "read"])[modes].mean(), "large_tasks")
    rows = []
    for scope, g in [("all", l)] + list(l.groupby("name")) + list(l.groupby("task")):
        p = g.groupby(["read", "seed"])[modes].mean()
        for m in modes:
            for n, d in [
                ("2048-512", p.loc[2048][m] - p.loc[512][m]),
                ("2048-1024", p.loc[2048][m] - p.loc[1024][m]),
                ("2048-own", p.loc[2048][m] - p.loc[2048].plain),
            ]:
                rows.append([scope, m, n, *ci(d)])
    write(
        pd.DataFrame(rows, columns="scope method pair delta low high".split()),
        "large_contrasts",
        False,
    )
    print(l.groupby("read")[modes].mean().round(3))


if __name__ == "__main__":
    s = read("screen")
    assert len(s) == 1152
    policy = select(s)
    print(policy)
    overview(prep(s, policy), "validation")
    a = prep(pd.concat([read("main"), read("extra")], ignore_index=True), policy)
    assert (
        len(a) == 2304
        and (a.groupby(["name", "replay", "task"]).position.nunique() == 8).all()
    )
    assert set(a.name) == set(s.name)
    overview(a, "test")
    paired(a)
    z = prep(read("sizes"), policy)
    sizes(z, a)
    large(prep(read("large"), policy), z)
    h = read("choice")
    assert len(h) == 384 and (h[methods].idxmax(axis=1) == h.winner).all()
    raw = read("large")
    raw["capacity"] = raw.replay.str.split("_").str[-1].astype(int)
    cols = ["name", "seed", "task", "capacity"]
    hh = h[cols + ["winner", "test", "check_both"]].merge(
        raw[cols + methods], on=cols, validate="one_to_one"
    )
    assert len(hh) == 384 and (hh.check_both == hh.both).all()
    assert all(r["test"] == r[r["winner"]] for r in hh.to_dict("records"))
    hh[methods + ["test"]] *= 100
    write(
        hh.groupby(["capacity", "task"])[["test", "both", "plain", "bank"]].mean(),
        "choice_tasks",
    )
    write(
        hh.groupby(["capacity", "name"])[["test", "both", "plain", "bank"]].mean(),
        "choice_models",
    )
    write(
        hh.groupby(["capacity", "task", "winner"]).size().unstack(fill_value=0),
        "choices",
    )
    rows = []
    for scope, g in [("all", hh)] + list(hh.groupby("name")) + list(hh.groupby("task")):
        p = g.groupby(["capacity", "seed"])[methods + ["test"]].mean()
        for n in [512, 1024, 2048]:
            for m in ["plain", "bank", "both"]:
                rows.append(
                    [
                        scope,
                        n,
                        m,
                        p.loc[n].test.mean(),
                        *ci(p.loc[n].test - p.loc[n, m]),
                    ]
                )
        for method in ["test", "both"]:
            rows.append(
                [
                    scope,
                    2048,
                    method + "-512",
                    p.loc[2048][method].mean(),
                    *ci(p.loc[2048][method] - p.loc[512][method]),
                ]
            )
    write(
        pd.DataFrame(
            rows, columns="scope capacity against mean delta low high".split()
        ),
        "choice_contrasts",
        False,
    )
    p = hh[hh.capacity == 2048].groupby(["seed", "name"]).test.mean().unstack()
    baseline = (
        a[(a.name == "fixed16") & (a.replay == "shuffle")].groupby("seed").plain.mean()
    )
    pairs = {
        "fixed-confirm": p.fixed16 - p.confirm16,
        "choice-base": p.mean(axis=1) - baseline,
        "fixed-choice-base": p.fixed16 - baseline,
    }
    write(
        pd.DataFrame(
            [[n, *ci(v)] for n, v in pairs.items()],
            columns="pair delta low high".split(),
        ),
        "final_pairs",
        False,
    )
    e = read("extended")
    assert len(e) == 576 and (e[methods].idxmax(axis=1) == e.winner).all()
    combined = pd.concat([h, e], ignore_index=True)
    assert not combined.duplicated(cols).any()
    combined[["test", "check_both"]] *= 100
    write(
        combined.groupby(["name", "capacity"])[["test", "check_both"]].mean(),
        "selection_summary",
    )
    q = combined[combined.capacity == 2048]
    task = q.pivot_table(index="task", columns="name", values="test")
    write(task, "selection_tasks")
    scores = q.groupby(["seed", "name"]).test.mean().unstack()
    rows = []
    for name in scores.columns:
        delta = task[name] - task.fixed16
        rows.append(
            [
                name,
                scores[name].mean(),
                *ci(scores[name] - scores.fixed16),
                delta.idxmin(),
                delta.min(),
            ]
        )
    write(
        pd.DataFrame(rows, columns="model mean delta low high worst gap".split()),
        "selection_pairs",
        False,
    )
