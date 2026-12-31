"""Estimate which domains have structure before choosing a search strategy."""

from search import *


def detect(x, y):
    # Check 2 rows from each of 16 groups without access to the true graph.
    d = len(x)
    samples = t.arange(16) * (d // (16 * B)) * B
    probe = y[t.stack([samples, samples + 1], 1).flatten()]
    z = (probe @ x.T).view(16, 2, 4, d // (4 * B), B)
    best = z.abs().amax(-1).argmax(-1)
    return ((best[:, 0] == best[:, 1]).float().mean(0) > 0.75).tolist()


def hybrid(x, y):
    d, n = x.shape
    domain = d // 4
    grouped = detect(x, y)
    shared = [i for i, v in enumerate(grouped) if v]
    free = [i for i, v in enumerate(grouped) if not v]
    if not shared:
        return *full(x, y), 1 + 32 / d, grouped
    if not free:
        return *local(x, y, 1), 32 / d + 1 / B + 4 * B / d, grouped
    xa = t.cat([x[i * domain : (i + 1) * domain] for i in shared])
    xb = t.cat([x[i * domain : (i + 1) * domain] for i in free])
    map_a = t.tensor(shared) * domain
    map_b = t.tensor(free) * domain
    ids = []
    values = []
    for start in range(0, d, 256):
        out = y[start : start + 256]
        m = len(out) // B
        p = (out[::B] @ xa.T).view(m, len(shared), domain // B, B)
        choices = p.abs().amax(-1).argmax(-1)
        keys = choices * B + map_a
        choices += t.arange(len(shared)) * (domain // B)
        blocks = xa.view(-1, B, n)[choices].view(m, -1, n)
        z = t.bmm(out.view(m, B, n), blocks.transpose(1, 2))
        a = z.abs().topk(K).indices
        rows = keys[:, None, :].expand(-1, B, -1).gather(2, a // B) + a % B
        za = z.gather(2, a).flatten(0, 1)
        zb = out @ xb.T
        b = zb.abs().topk(K).indices
        allv = t.cat((za, zb.gather(1, b)), 1)
        allj = t.cat((rows.flatten(0, 1), map_b[b // domain] + b % domain), 1)
        best = allv.abs().topk(K).indices
        ids.append(allj.gather(1, best))
        values.append(allv.gather(1, best))
    return (
        t.cat(ids),
        t.cat(values),
        32 / d + len(free) / 4 + len(shared) * (0.25 / B + B / d),
        grouped,
    )


def bench(args):
    d, l, s, noise = args
    idx, w = wiring(d, s, l)
    x, y = data(idx, w, 20000 + s)
    if noise:
        y[t.rand(y.shape, generator=t.Generator().manual_seed(s + 101)) < noise] *= -1
    xt, yt = data(idx, w, 30000 + s, 256)
    rows = []
    for mode in ("full", "hybrid"):
        if mode == "full":
            j, v = full(x, y)
            cost = 1
            groups = -1
        else:
            j, v, cost, group = hybrid(x, y)
            groups = sum(group)
        acc = (predict(xt, j, v) == (yt > 0)).float().mean()
        rows.append([*args, mode, groups, cost, float(acc)])
    return rows


if __name__ == "__main__":
    jobs = [
        (d, l, s, n)
        for d in (2048, 8192)
        for l in (0, 1, 2, 4)
        for s in range(10, 15)
        for n in (0.0, 0.1)
    ]
    random.Random(12).shuffle(jobs)
    with mp.get_context("fork").Pool(4) as pool, open(ROOT / "hybrid.csv", "w") as f:
        out = csv.writer(f)
        out.writerow("width scattered seed noise mode grouped work accuracy".split())
        for batch in pool.imap_unordered(bench, jobs):
            out.writerows(batch)
            f.flush()
