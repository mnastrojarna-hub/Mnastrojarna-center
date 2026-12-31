import core as c
from core import t, nn, F, mp, sys, random, csv, time, ROOT


class Specialist(c.Core):
    def __init__(self, width, D, seed, n, h):
        super().__init__(width, D, 2, seed)
        t.manual_seed(1730 + seed)
        self.enc = nn.Linear(n, width)
        self.head = nn.Linear(width, h)

    def forward(self, x):
        return self.head(self.core(self.enc(x)))


def job(args):
    i, d, D, s = args
    x, y, v, a, z, b = c.DATA[i]
    m = Specialist(d, D, s, x.size(1), int(y.max()) + 1)
    opt = t.optim.AdamW(m.parameters(), lr=0.0016)
    p = sum(w.numel() for w in m.parameters())
    live = p - sum(int((~w.mask).sum()) for w in m.matrices())
    start = time.perf_counter()
    vals = []
    for j, idx in enumerate(
        t.randint(len(x), (400, 96), generator=t.Generator().manual_seed(s + 19020))
    ):
        loss = F.cross_entropy(m(x[idx]), y[idx])
        opt.zero_grad()
        loss.backward()
        for w in m.matrices():
            w.grad.mul_(w.mask)
        opt.step()
        if j in (99, 399):
            with t.no_grad():
                vals.append(float((m(v).argmax(1) == a).float().mean()))
    with t.no_grad():
        pred = m(z)
        return [
            c.NAMES[i],
            d,
            D,
            s,
            p,
            live,
            *vals,
            float((pred.argmax(1) == b).float().mean()),
            float(F.cross_entropy(pred, b)),
            time.perf_counter() - start,
        ]


if __name__ == "__main__":
    c.init()
    jobs = [
        (i, d, D, s)
        for i in [1, 2, 3, 5, 6]
        for d, D in [(32, 16), (64, 16), (256, 16), (32, 0), (256, 0)]
        for s in range(501, 507)
    ]
    random.Random(359).shuffle(jobs)
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "specialist.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "task width D seed params live val100 val400 test loss seconds".split()
        )
        for row in pool.imap_unordered(job, jobs):
            writer.writerow(row)
            f.flush()
            print(*row[:4], row[-1], flush=True)
