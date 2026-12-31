"""Exploratory readout repair after consolidation with no new examples."""

from lifelong import *
import lifelong as l
from confirm import select


def repair(cfg, fresh=False):
    mode, d, D, seed = cfg
    bundle = t.load(ROOT / "weights" / f"{mode}-{d}-{D}-{seed}.pt", weights_only=True)
    m = Net(mode, d, D)
    m.load_state_dict(bundle["model"])
    m.eval()
    samples = dict(bundle["memory"])
    bank = []
    test = []
    with t.no_grad():
        for i in (8, 9):

            def embed(x):
                return m.core(m.enc[8](F.pad(x, (0, 1), value=1.0 if i == 9 else -1.0)))

            x, y, _, _, z, u = l.DATA[i]
            bank.append((embed(x[samples[i]]), y[samples[i]]))
            if fresh:
                # The exact same unseen inputs under both rule versions.
                z, u = synthetic(i, 958123, 8192)
            test.append((embed(z), u))
    rows = []
    for arm in ("unchanged", "shared", "split"):
        heads = nn.ModuleList(
            [copy.deepcopy(m.head[8]) for _ in range(2 if arm == "split" else 1)]
        )
        generator = t.Generator().manual_seed(seed + 135)
        opt = t.optim.AdamW(heads.parameters(), lr=0.004)
        if arm != "unchanged":
            for _ in range(80):
                opt.zero_grad(set_to_none=True)
                losses = []
                for i, (x, y) in enumerate(bank):
                    ix = t.randint(len(x), (48,), generator=generator)
                    losses.append(F.cross_entropy(heads[i % len(heads)](x[ix]), y[ix]))
                t.stack(losses).mean().backward()
                opt.step()
        with t.no_grad():
            acc = [
                float((heads[i % len(heads)](x).argmax(-1) == y).float().mean())
                for i, (x, y) in enumerate(test)
            ]
        row = [*cfg, arm, 2 * (d + 1) if arm == "split" else 0, *acc]
        if fresh:
            with t.no_grad():
                changed = test[0][1] != test[1][1]
                for i, (x, y) in enumerate(test):
                    z = heads[i % len(heads)](x).argmax(-1)
                    row.extend(
                        [
                            float((z[changed] == y[changed]).float().mean()),
                            float((z == test[1 - i][1]).float().mean()),
                        ]
                    )
        rows.append(row)
    return rows


def validate(cfg):
    return repair(cfg, True)


if __name__ == "__main__":
    fresh = len(sys.argv) > 1
    l.init()
    jobs = [(m, d, D, s) for m, d, D in select() for s in range(201, 207)]
    with mp.get_context("fork").Pool(2) as pool, open(
        ROOT / ("fresh.csv" if fresh else "conflict.csv"), "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "mode width D seed arm added old changed".split()
            + (
                "old_disagree old_wrongcue changed_disagree changed_wrongcue".split()
                if fresh
                else []
            )
        )
        for batch in pool.imap_unordered(validate if fresh else repair, jobs):
            writer.writerows(batch)
            f.flush()
