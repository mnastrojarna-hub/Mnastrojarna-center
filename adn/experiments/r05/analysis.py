"""One statistical unit = one training seed; never count repeated rows as replications."""

import pandas as pd
import numpy as np
from pathlib import Path
from scipy.stats import t

ROOT = Path(__file__).parent
KEY = ["mode", "width", "D"]
MET = [
    "pre_test",
    "post_test",
    "real",
    "synthetic",
    "forget_before",
    "forget_after",
    "old",
    "new_rule",
]
REAL = ["digits", "fashion", "letter", "motion", "news"]


def read(name, n):
    a = pd.read_csv(ROOT / (name + ".csv"))
    assert len(a) == 10 * n and not a.isna().any().any(), name
    assert a.groupby(KEY + ["seed", "policy"]).task.nunique().eq(10).all()
    a["id"] = a["mode"] + "-" + a.width.astype(str) + "-" + a.D.astype(str)
    return a


def aggregate(a):
    a = a.copy()
    a["real"] = a.post_test.where(a.task.isin(REAL))
    a["synthetic"] = a.post_test.where(~a.task.isin(REAL))
    a["old"] = a.post_test.where(a.task == "combined")
    a["new_rule"] = a.post_test.where(a.task == "change")
    a["forget_before"] = (a.initial_val - a.pre_val).where(a.task != "change")
    a["forget_after"] = (a.initial_val - a.post_val).where(a.task != "change")
    a["task_avg"] = a.post_test
    cols = ["params", "live", "new", "post_val", *MET]
    return a.groupby(["id", "seed", "policy"])[cols].mean().reset_index()


def interval(x):
    delta = x.mean()
    spread = t.ppf(0.975, len(x) - 1) * x.std(ddof=1) / np.sqrt(len(x))
    return np.array([delta, delta - spread, delta + spread]) * 100


def paired(a, ref):
    b = aggregate(a)
    out = []
    base = b[b.id == ref].set_index("seed")
    tasks = a.groupby(["id", "task"]).post_test.mean().unstack()
    for arch, q in b.groupby("id"):
        q = q.set_index("seed")
        assert len(q) == len(base) == 6 and set(q.index) == set(base.index)
        delta, low, high = interval(q.post_test - base.post_test)
        verdict = (
            "reference"
            if arch == ref
            else (
                "inferior"
                if high < -1
                else (
                    "superior"
                    if low > 1
                    else "close" if low >= -1 and high <= 1 else "uncertain"
                )
            )
        )
        gaps = (tasks.loc[arch] - tasks.loc[ref]) * 100
        out.append(
            [
                arch,
                int(q.params.mean()),
                int(q.live.mean()),
                *list(100 * q[MET].mean()),
                delta,
                low,
                high,
                gaps.idxmin(),
                gaps.min(),
                100 * (q.forget_after - base.forget_after).mean(),
                verdict,
            ]
        )
    return pd.DataFrame(
        out,
        columns=[
            "id",
            "params",
            "live",
            *MET,
            "delta",
            "low",
            "high",
            "worst_task",
            "worst_delta",
            "forget_delta",
            "verdict",
        ],
    ).sort_values("post_test", ascending=False)


def replay(a):
    b = aggregate(a)
    out = []
    for arch, q in b.groupby("id"):
        p = q.pivot(index="seed", columns="policy", values="post_test")
        start = q[q.policy == "balanced"].set_index("seed").pre_test
        assert q.groupby("seed").pre_test.nunique().max() == 1
        for arm in ["recent", "tiny", "balanced"]:
            out.append(
                [
                    arch,
                    arm,
                    100 * start.mean(),
                    100 * p[arm].mean(),
                    *interval(p[arm] - start),
                    *interval(p[arm] - p.recent),
                ]
            )
    return pd.DataFrame(
        out,
        columns="id policy pre post gain low high vs_recent recent_low recent_high".split(),
    )


def summary():
    screening = pd.concat(
        [read(n, c) for n, c in [("screen", 48), ("alternatives", 48), ("plastic", 24)]]
    )
    aggregate(screening).groupby("id").mean(numeric_only=True).sort_values(
        "post_val", ascending=False
    ).to_csv(ROOT / "shortlist.csv")
    a = read("confirm", 90)
    q = a[a.policy == "balanced"]
    extra = pd.concat(
        [
            read(n, c)
            for n, c in [
                ("extra_alt", 30),
                ("extra_main", 24),
                ("extra_plastic", 12),
                ("isolate", 30),
                ("near", 36),
            ]
        ]
    )
    assert not set(q.id).intersection(extra.id)
    data = pd.concat([q, extra])
    assert len(data.id.unique()) == 27
    for ref, filename in [
        ("dense-256-0", "reference"),
        ("grow-256-16", "challengers"),
        ("fixed-256-16", "fixed_comparison"),
    ]:
        table = paired(data, ref)
        table["primary"] = table.id.isin(q.id)
        table.to_csv(ROOT / (filename + ".csv"), index=False)
    replay(a).to_csv(ROOT / "sleep.csv", index=False)
    data.groupby(["id", "task"])[["pre_test", "post_test"]].mean().to_csv(
        ROOT / "tasks.csv"
    )
    print(table.round(3).to_string(index=False))


if __name__ == "__main__":
    summary()
