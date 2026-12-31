"""Additional comparison after seeing frequency results."""

from scale import c, ROOT, mp, sys, csv, random
from core import t, F, copy


def job(args):
    width, seed, period = args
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

    used = [0] * 8
    for pos, i in enumerate(order):
        indices = t.randint(len(c.DATA[i][0]), (48, 80), generator=g)
        uniq = indices.unique()
        bank[i] = uniq[t.randperm(len(uniq), generator=g)[:128]]
        for pg in opt.param_groups:
            pg["lr"] = 0.0016
        for idx in indices:
            step(i, idx)
        for pg in opt.param_groups:
            pg["lr"] = 0.00045
        if period == "prefix":
            plan = [(order[(pos - k) % (pos + 1)], k) for k in range(8)]
        else:
            n = 4 if period == "half" else 2
            plan = [(i, k) for k in range(n)]
            if pos == 7:
                plan += [(j, k) for j in order for k in range(8 - n)]
        rg = t.Generator().manual_seed(seed + 5000 + pos - 7)
        samples = {
            j: t.randint(
                128,
                (64, 80),
                generator=t.Generator().manual_seed(20000 + seed * 8 + j),
            )
            for j in order
        }

        for index in t.randperm(len(plan), generator=rg).tolist():
            j = plan[index][0]
            step(j, bank[j][samples[j][used[j]]])
            used[j] += 1
    assert sum(used) == 64 and (period == "prefix" or used == [8] * 8)
    return [[*args, c.NAMES[i], 7 - order.index(i), c.score(m, i)] for i in range(8)]


if __name__ == "__main__":
    c.init()
    jobs = [(96, s, p) for s in range(701, 709) for p in ["prefix", "half", "quarter"]]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "hybrid.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow("width seed period task age after".split())
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
            print(rows[0][:3], flush=True)
