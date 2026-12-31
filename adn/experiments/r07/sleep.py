"""Different ages and consolidation windows from matched checkpoints."""

from scale import c, ROOT, mp, sys, csv, random
from core import t, F, copy


def job(args):
    width, seed = args
    m = c.Core(width, 16, 2, seed)
    opt = t.optim.AdamW(m.parameters(), lr=0.0016)
    g = t.Generator().manual_seed(12000 + seed)
    order = [3, 6, 2, 5, 0, 7, 4, 1]
    shift = seed - 701
    if width == 256:
        order = order[::-1]
    order = order[shift:] + order[:shift]
    bank = {}

    def step(i, idx):
        x, y = c.DATA[i][:2]
        loss = F.cross_entropy(m.predict(i, x[idx]), y[idx])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        for w in m.matrices():
            w.grad.mul_(w.mask)
        opt.step()

    for i in order:
        indices = t.randint(len(c.DATA[i][0]), (48, 80), generator=g)
        uniq = indices.unique()
        bank[i] = uniq[t.randperm(len(uniq), generator=g)[:128]]
        for idx in indices:
            step(i, idx)
    before = [c.score(m, i) for i in range(8)]
    state = copy.deepcopy(m.state_dict())
    os = copy.deepcopy(opt.state_dict())
    rows = []
    for arm in [
        "recent1",
        "recent2",
        "recent3",
        "old3",
        "all",
        "older",
        "recent",
        "block",
        "repeat3",
    ]:
        m.load_state_dict(state)
        opt.load_state_dict(copy.deepcopy(os))
        for pg in opt.param_groups:
            pg["lr"] = 0.00045
        rg = t.Generator().manual_seed(seed + 5000)
        counts = {
            "recent1": [64] + [0] * 7,
            "recent2": [32] * 2 + [0] * 6,
            "recent3": [22, 21, 21] + [0] * 5,
            "old3": [0] * 5 + [21, 21, 22],
            "all": [8] * 8,
            "older": [1, 3, 5, 7, 9, 11, 13, 15],
            "recent": [15, 13, 11, 9, 7, 5, 3, 1],
            "block": [8] * 8,
            "repeat3": [8] * 8,
        }[arm]
        plan = [i for i, n in zip(order[::-1], counts) for _ in range(n)]
        assert len(plan) == 64
        if arm != "block":
            plan = [plan[j] for j in t.randperm(64, generator=rg).tolist()]
        samples = {
            i: t.randint(
                128, (64, 80), generator=t.Generator().manual_seed(20000 + seed * 8 + i)
            )
            for i in order
        }
        used = [0] * 8
        for i in plan:
            step(i, bank[i][samples[i][used[i] if arm != "repeat3" else used[i] % 3]])
            used[i] += 1
        for i in range(8):
            age = 7 - order.index(i)
            rows.append(
                [
                    width,
                    seed,
                    arm,
                    c.NAMES[i],
                    age,
                    counts[age],
                    before[i],
                    c.score(m, i),
                ]
            )
    return rows


if __name__ == "__main__":
    c.init()
    jobs = [(w, s) for s in range(701, 709) for w in [96, 256]]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "sleep.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow("width seed arm task age steps before after".split())
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
            print(rows[0][:2], flush=True)
