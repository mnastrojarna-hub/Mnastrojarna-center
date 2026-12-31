import pandas as pd, numpy as np
from scipy.stats import t
from pathlib import Path

C = pd.read_csv("core.csv")
assert len(C) == 1440
B = pd.read_csv("control.csv")
assert len(B) == 96 and B.ratio.nunique() > 1
C = pd.concat([C, B], ignore_index=True)
for (d, s), part in B.groupby(["width", "seed"]):
    orig = C[
        (C["mode"] == "adaptive") & (C.arm == "equal") & (C.width == d) & (C.seed == s)
    ]
    assert sorted(orig.ratio) == sorted(part.ratio)
C["model"] = C["mode"] + C.D.astype(str) + "k" + C.k.astype(str) + "_" + C.arm
assert not C.duplicated(["width", "model", "task", "seed"]).any()
assert (C.groupby(["width", "model", "seed"]).slots.sum() == 1024).all()
C["forget"] = (C.initial_val - C.post_val).where(C.position < 7)
C["early"] = (C.initial_val - C.pre_val).where(C.position < 7)
C["real"] = C.post.where(~C.task.isin(["interaction", "combined", "change"]))
C["synthetic"] = C.post.where(C.real.isna())
C["gain"] = C.post - C.pre
fields = "pre post real synthetic gain early forget".split()
C[fields] = 100 * C[fields]
G = C.groupby(["width", "model"])[fields + ["params", "live", "new"]].mean()
G.to_csv("summary.csv", float_format="%.4f")
print(G[["post", "real", "synthetic", "gain", "forget"]].round(2).to_string())


def stats(x):
    assert len(x) == 6 and x.notna().all()
    m = x.mean()
    h = t.ppf(0.975, 5) * x.sem()
    return [m, m - h, m + h]


out = []
for scope, z in [("all", C), ("real", C[C.real.notna()])] + list(C.groupby("task")):
    P = z.pivot_table(index="seed", columns=["width", "model"], values="post")
    for w in (96, 256):

        def pair(a, b):
            out.append([scope, w, a, b, *stats(P[w, a] - P[w, b])])

        for a in P[w]:
            if a != "fixed16k2_equal":
                pair(a, "fixed16k2_equal")
        for d in (4, 64):
            pair(f"grow{d}k2_equal", f"fixed{d}k2_equal")
        for a in ("fixed", "grow"):
            pair(a + "64k2_equal", a + "4k2_equal")
        for a in ("fixed16k2_", "adaptive16k2_"):
            for b in ("permuted", "equal"):
                pair(a + "by_loss", a + b)
        if "rotate16k2_equal" in P[w]:
            pair("adaptive16k2_equal", "rotate16k2_equal")
        pair("adaptive16k2_equal", "grow16k2_equal")
    for a in ("fixed", "grow"):

        def dif(w):
            return P[w, a + "64k2_equal"] - P[w, a + "4k2_equal"]

        out.append(
            [
                scope,
                "interaction",
                a + "64-4@256",
                a + "64-4@96",
                *stats(dif(256) - dif(96)),
            ]
        )
R = pd.DataFrame(out, columns="scope width A B delta low high".split())
R = R.drop_duplicates()
R.to_csv("contrasts.csv", index=False, float_format="%.4f")
print(
    R[(R.scope == "all") & (~R.A.str.endswith("permuted"))]
    .round(2)
    .to_string(index=False)
)
S = pd.read_csv("specialist.csv")
assert len(S) == 150
assert not S.duplicated(["task", "width", "D", "seed"]).any()
L = []
for task, z in S.groupby("task"):
    for D in (0, 16):
        for d in ([32, 64] if D else [32]):

            def group(w):
                return z[(z.D == D) & (z.width == w)].set_index("seed").sort_index()

            a, b = group(d), group(256)
            L.append(
                [
                    task,
                    D,
                    d,
                    b.params.mean() / a.params.mean(),
                    b.live.mean() / a.live.mean(),
                    100 * a.test.mean(),
                    100 * b.test.mean(),
                    *stats(100 * (a.test - b.test)),
                ]
            )
T = pd.DataFrame(
    L, columns="task D width stored_ratio live_ratio small large delta low high".split()
)
print(T.round(2).to_string(index=False))
T.to_csv("compression.csv", index=False, float_format="%.4f")
effects = []
for task, z in S.groupby("task"):
    P = z.pivot(index="seed", columns=["width", "D"], values="test")

    def effect(d):
        return 100 * (P[d, 16] - P[d, 0])

    for width, x in [
        ("32", effect(32)),
        ("256", effect(256)),
        ("256-32", effect(256) - effect(32)),
    ]:
        effects.append([task, width, *stats(x)])
E = pd.DataFrame(effects, columns="task width delta low high".split())
E.to_csv("adapter.csv", index=False, float_format="%.4f")
print(E.round(2).to_string(index=False))
Q = pd.read_csv("letter.csv").pivot(index="seed", columns="D", values="test") * 100
assert Q.shape == (8, 3) and Q.notna().all().all()
print(Q.mean())
for x, y in [(16, -16), (16, 0), (-16, 0)]:
    v = Q[x] - Q[y]
    print(x, y, v.mean(), t.interval(0.95, 7, loc=v.mean(), scale=v.sem()))
Z = pd.concat([pd.read_csv(x + ".csv") for x in ("letter", "capacity")])
print(Z.groupby("D")[["test", "params", "live"]].mean())
P = Z.pivot(index="seed", columns="D", values="test") * 100
assert P.shape == (8, 6) and P.notna().all().all()
comp = []
for x, y in [
    (16, -16),
    (16, 0),
    (16, -1),
    (64, 4),
    (16, 4),
    (64, 16),
    (4, -1),
    (64, -1),
]:
    v = P[x] - P[y]
    comp.append(
        [
            x,
            y,
            P[x].mean(),
            P[y].mean(),
            v.mean(),
            *t.interval(0.95, 7, loc=v.mean(), scale=v.sem()),
        ]
    )
H = pd.DataFrame(comp, columns="A B scoreA scoreB delta low high".split())
print(H.round(3))
H.to_csv("letter_summary.csv", index=False, float_format="%.4f")
