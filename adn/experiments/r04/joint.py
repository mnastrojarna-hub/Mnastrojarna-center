"""Fresh training seeds. Cross-domain composition with an explicitly taught operation."""

from model import *
import itertools


def learn_op(seed):
    # Shared recurrent transition, trained from scratch on pairs of states and symbols.
    t.manual_seed(seed)
    op = nn.Sequential(nn.Linear(33, 128), nn.GELU(), nn.Linear(128, 7))
    opt = t.optim.AdamW(op.parameters(), lr=0.025)
    a, b = t.cartesian_prod(t.arange(7), t.arange(26)).T
    x = t.cat((F.one_hot(a, 7), F.one_hot(b, 26)), 1).float()
    for _ in range(120):
        loss = F.cross_entropy(op(x), (3 * a + b) % 7)
        opt.zero_grad()
        loss.backward()
        opt.step()
    return op(x).detach().softmax(1).view(7, 26, 7)


@t.no_grad()
def compose(prob, ys, op):
    # All five domains in each episode. No sequences were used in training.
    g = t.Generator().manual_seed(7401)
    n = 20000
    order = t.tensor(list(itertools.permutations(range(5))))[
        t.randint(120, (n,), generator=g)
    ]
    samples = [t.randint(len(y), (n,), generator=g) for y in ys]
    ps = t.stack([F.pad(p[j], (0, 26 - p.size(1))) for p, j in zip(prob, samples)], 1)
    labels = t.stack([y[j] for y, j in zip(ys, samples)], 1)
    positions = t.arange(n)
    truth = t.randint(7, (n,), generator=g)
    hard = truth.clone()
    state = F.one_hot(truth, 7).float()
    for i in range(5):
        d = order[:, i]
        truth = (3 * truth + labels[positions, d]) % 7
        pr = ps[positions, d]
        hard = (3 * hard + pr.argmax(-1)) % 7
        state = t.bmm(
            state.unsqueeze(1), (pr @ op.permute(1, 0, 2).reshape(26, 49)).view(n, 7, 7)
        ).squeeze(1)
    return [
        float((ps.argmax(-1) == labels).all(1).float().mean()),
        float((hard == truth).float().mean()),
        float((state.argmax(1) == truth).float().mean()),
    ]


@t.no_grad()
def test(m, sets, op):
    raw = []
    memory = []
    ys = []
    cache = 0
    for i, (tr, ty, x, y) in enumerate(sets):

        def enc(a):
            return t.cat([m.core(m.enc[i](batch)) for batch in a.split(512)])

        z = enc(x)
        prob = m.head[i](z).softmax(-1)
        # 64 labelled training examples per class, never test examples.
        ids = t.cat([t.where(ty == j)[0][:64] for j in range(CLASSES[i])])
        keys = F.normalize(enc(tr[ids]))
        cache += keys.numel() * 4 + ids.numel() * 8
        values, idx = (F.normalize(z) @ keys.T).topk(12, 1)
        p = t.zeros_like(prob).scatter_add_(1, ty[ids[idx]], (values * 20).softmax(1))
        raw.append(prob)
        memory.append(0.75 * prob + 0.25 * p)
        ys.append(y)
    return [
        [
            method,
            cache if method == "cache" else 0,
            *[float((p.argmax(1) == y).float().mean()) for p, y in zip(ps, ys)],
            *compose(ps, ys, op),
        ]
        for method, ps in [("raw", raw), ("cache", memory)]
    ]


def job(args):
    record = train(args, save=True)
    mode, d, D, seed, steps = args
    m = Model(mode, d, D)
    m.load_state_dict(
        t.load(ROOT / "data" / f"{mode}_{d}_{D}_{seed}.pt", weights_only=True)
    )
    m.eval()
    op = learn_op(seed)
    assert t.equal(op.argmax(2), (3 * t.arange(7)[:, None] + t.arange(26)) % 7)
    return [[*record[:9], *row] for row in test(m, load(), op)]


if __name__ == "__main__":
    jobs = [
        (mode, d, D, s, 1400)
        for s in (71, 72, 73)
        for mode, d, D in [
            ("grow", 256, 8),
            ("fixed", 256, 8),
            ("dense", 256, 0),
            ("grow", 384, 16),
        ]
    ]
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "joint.csv", "w"
    ) as f:
        out = csv.writer(f)
        out.writerow(
            [
                "mode",
                "width",
                "directions",
                "seed",
                "steps",
                "params",
                "live",
                "new",
                "seconds",
                "memory",
                "bytes",
                *NAMES,
                "all5",
                "rule",
                "learned",
            ]
        )
        for batch in pool.imap_unordered(job, jobs):
            out.writerows(batch)
            f.flush()
