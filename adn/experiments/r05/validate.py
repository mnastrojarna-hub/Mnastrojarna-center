"""Check consistency of the published results after completing every run."""

from analysis import *


def verify():
    baseline = read("confirm", 90)
    q = baseline.query("policy=='balanced'")
    for col in ["pre_test", "pre_val", "initial_val", "new"]:
        assert baseline.groupby(["id", "seed", "task"])[col].nunique().eq(1).all()
    assert baseline.groupby(["id", "seed", "task"]).policy.nunique().eq(3).all()
    final = pd.read_csv(ROOT / "fixed_comparison.csv")
    assert len(final) == 27 and final.id.is_unique
    first = pd.read_csv(ROOT / "shortlist.csv")
    assert set(first.loc[first.post_val >= first.post_val.max() - 0.01, "id"]).issubset(
        set(final.id)
    )
    assert (final.live <= final.params).all()
    assert len(pd.read_csv(ROOT / "shortlist.csv")) == 40
    assert len(pd.read_csv(ROOT / "tasks.csv")) == 270

    def keyed(name):
        a = pd.read_csv(ROOT / (name + ".csv"))
        a["id"] = a["mode"] + "-" + a.width.astype(str) + "-" + a.D.astype(str)
        return a

    mem = keyed("memory")
    assert len(mem) == 600 and len(keyed("usps")) == 90
    z = mem.merge(
        q[["id", "seed", "task", "post_test"]],
        on=["id", "seed", "task"],
        validate="many_to_one",
    )
    assert len(z) == 600 and (z.raw - z.post_test).abs().max() < 1e-6
    probe = keyed("conflict")
    assert len(probe) == 90
    for name, label in [("old", "combined"), ("changed", "change")]:
        z = probe[probe.arm == "unchanged"].merge(
            q[q.task == label], on=["id", "seed"], validate="one_to_one"
        )
        assert len(z) == 30 and (z[name] - z.post_test).abs().max() < 1e-6
    f = keyed("fresh")
    assert len(f) == 90 and f.groupby(["id", "seed"]).arm.nunique().eq(3).all()
    assert (f[f.arm == "split"].added == 514).all()
    assert not len(f[f.isna().any(axis=1)])
    print(
        "PASS R05 full report, 282 runs, 40 screened, 27 retested, 30 shared prefixes"
    )


if __name__ == "__main__":
    verify()
