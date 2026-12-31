"""Reevaluate joint checkpoints on deduplicated examples and incomplete inputs."""

from joint import *
from audit import rows


def clean():
    sets = []
    for x, y, z, u in load():
        seen = set(rows(x))
        ids = []
        for i, k in enumerate(rows(z)):
            if k not in seen:
                ids.append(i)
                seen.add(k)
        sets.append((x, y, z[ids], u[ids]))
    return sets


def run(args):
    mode, d, D, seed = args
    t.manual_seed(seed)
    m = Model(mode, d, D)
    weights = t.load(ROOT / "data" / f"{mode}_{d}_{D}_{seed}.pt", weights_only=True)
    m.eval()
    out = []
    op = learn_op(seed)
    for condition in [
        "complete",
        "missing",
        "without_new",
        "random_cut",
        "without_router",
    ]:
        if condition in ("without_new", "random_cut") and mode != "grow":
            continue
        if condition == "without_router" and D == 0:
            continue
        m.load_state_dict(weights)
        gen = t.Generator().manual_seed(8070)
        removed = 0
        with t.no_grad():
            if condition == "without_router":
                for block in m.blocks:
                    block.up.weight.zero_()
            if condition in ("without_new", "random_cut"):
                for w in m.matrices():
                    recent = (w != 0) & ~w.initial
                    n = int(recent.sum())
                    removed += n
                    if condition == "without_new":
                        w[recent] = 0
                    else:
                        ids = (w.flatten() != 0).nonzero().flatten()
                        w.flatten()[ids[t.randperm(len(ids), generator=gen)[:n]]] = 0
            ps = []
            ys = []
            for i, (_, _, x, y) in enumerate(SETS):
                if condition == "missing":
                    x = x.masked_fill(t.rand(x.shape, generator=gen) < 0.25, 0)
                logits = t.cat(
                    [m.head[i](m.core(m.enc[i](batch))) for batch in x.split(512)]
                )
                ps.append(logits.softmax(-1))
                ys.append(y)
            acc = [float((p.argmax(1) == y).float().mean()) for p, y in zip(ps, ys)]
            out.append(
                [*args, condition, removed, *acc, sum(acc) / 5, *compose(ps, ys, op)]
            )
    return out


if __name__ == "__main__":
    SETS = clean()
    print([len(a[2]) for a in SETS], flush=True)
    jobs = [
        (mode, d, D, s)
        for s in (71, 72, 73)
        for mode, d, D in [
            ("grow", 256, 8),
            ("fixed", 256, 8),
            ("dense", 256, 0),
            ("grow", 384, 16),
        ]
    ]
    with mp.get_context("fork").Pool(3) as pool, open(ROOT / "robust.csv", "w") as f:
        out = csv.writer(f)
        out.writerow(
            [
                "mode",
                "width",
                "directions",
                "seed",
                "condition",
                "removed",
                *NAMES,
                "mean",
                "all5",
                "rule",
                "learned",
            ]
        )
        for batch in pool.imap_unordered(run, jobs):
            out.writerows(batch)
            f.flush()
