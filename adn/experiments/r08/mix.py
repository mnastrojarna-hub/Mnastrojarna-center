"""R08. Matched sequential training, consolidation and memory ablations."""

import sys, random, csv, time, copy, multiprocessing as mp, math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "r06"))
import core as c
from core import t, F, nn

GRID = [
    "fixed0",
    "fixed4",
    "fixed16",
    "fixed64",
    "fixed16x4",
    "adaptive0",
    "adaptive16",
    "confirm0",
    "confirm4",
    "confirm16",
    "confirm64",
    "confirm16x4",
    "low16",
    "early16",
    "random16",
    "gelu0",
    "dense0",
    "dense16",
]


def init(stage):
    c.init()
    if stage != "screen":
        for i, (x, y, z, u) in enumerate(c.l.prior.load()):
            ds = c.DATA[i]
            idx = c.l.clean(t.cat([x, ds[4]]), z)
            g = t.Generator().manual_seed(8130 + i)
            idx = idx[t.randperm(len(idx), generator=g)[:1536]]
            assert len(idx) > 500
            c.DATA[i] = (*ds[:4], z[idx], u[idx])
        for i in [5, 6, 7]:
            pair = (
                c.nonlinear(28280, 2048)
                if i == 5
                else c.l.synthetic(i + 2, 28280 + i, 2048)
            )
            c.DATA[i] = (*c.DATA[i][:4], *pair)


class Extra(c.Block):
    def forward(self, x):
        return super().forward(x) + self.extra(self.norm(x))


def model(name, d, s):
    import re

    mode, num, k = re.fullmatch(r"([a-z]+)(\d+)(?:x(\d+))?", name).groups()
    m = c.Core(d, int(num), int(k or 2), s)
    if mode == "gelu":
        t.manual_seed(50000 + s)
        h = round((80 * d + 528) / (2 * d))
        for b in m.blocks:
            b.__class__ = Extra
            b.extra = nn.Sequential(
                nn.Linear(d, h, bias=False), nn.GELU(), nn.Linear(h, d, bias=False)
            )
    if mode == "dense":
        t.manual_seed(65000 + s)
        for w in m.matrices():
            w.mask.fill_(True)
            w.initial.fill_(True)
            nn.init.kaiming_uniform_(w, a=math.sqrt(5))
    return mode, m


@t.no_grad()
def promote(m, opt):
    count = 0
    for w in m.matrices():
        n = max(1, round(w.size(1) / 4 * 0.09))
        a = w.first
        b = w.ema

        def nominees(x):
            ids = x.abs().masked_fill(w.mask, -1).topk(3 * n).indices
            return t.zeros_like(w.mask).scatter_(1, ids, True)

        same = nominees(a) & nominees(b) & (a * b > 0)
        val, add = (a * b).masked_fill(~same, -1).topk(n)
        drop = w.abs().masked_fill(~w.mask, t.inf).topk(n, largest=False).indices
        rows, cols = t.where(val > 0)
        count += rows.numel()
        src = drop[rows, cols]
        dst = add[rows, cols]
        w.mask[rows, src] = False
        w.mask[rows, dst] = True
        for z in [w, opt.state[w]["exp_avg"], opt.state[w]["exp_avg_sq"]]:
            z[rows, src] = 0
            z[rows, dst] = 0
        w.ema.zero_()
    return count


def encode(m, i, x):
    if i >= 6:
        x = F.pad(x, (0, 1), value=1.0 if i == 7 else -1.0)
    return m.enc[min(i, 6)](x)


@t.no_grad()
def evaluate(m, i, bank, part):
    x, y = c.DATA[i][:2]
    z, u = c.DATA[i][part : part + 2]
    h = m.core(encode(m, i, t.cat([x[bank], z])))
    logit = m.head[i](h)
    A, B = F.normalize(h).split([len(bank), len(z)])
    pred = logit[len(bank) :].softmax(-1)
    target = F.one_hot(y[bank], pred.size(1)).float()
    v, j = (B @ A.T).topk(8)
    knn = (target[j] * t.softmax(v * 20, dim=1).unsqueeze(-1)).sum(1)
    if len(bank) > 512:
        fast = t.linalg.solve(
            A.T @ A + 0.3 * t.eye(A.size(1)),
            A.T @ (target - logit[: len(bank)].softmax(-1)),
        )
    else:
        fast = A.T @ t.linalg.solve(
            A @ A.T + 0.3 * t.eye(len(bank)), target - logit[: len(bank)].softmax(-1)
        )
    correction = B @ fast

    def acc(p):
        return (p.argmax(1) == u).float().mean().item()

    return [
        len(u),
        acc(pred),
        acc(0.75 * pred + 0.25 * knn),
        acc(pred + 0.5 * correction),
        acc(0.75 * pred + 0.25 * knn + 0.5 * correction),
        acc(knn),
    ]


def job(args):
    stage, d, name, s = args
    mode, m = model(name, d, s)
    opt = t.optim.AdamW(m.parameters(), lr=0.0016)
    g = t.Generator().manual_seed(9000 + s)
    gen = t.Generator().manual_seed(7400 + s)
    order = [3, 6, 2, 5, 0, 7, 4, 1]
    shift = (s - 1001) % 8
    order = order[shift:] + order[:shift]
    bank = {}
    learnt = {}
    writes = 0

    def update(loss, track=False):
        opt.zero_grad(set_to_none=True)
        loss.backward()
        for w in m.matrices():
            if track:
                w.ema.mul_(0.85).add_(w.grad, alpha=0.15)
            w.grad.mul_(w.mask)
        opt.step()

    start = time.perf_counter()
    for pos, i in enumerate(order):
        x, y = c.DATA[i][:2]
        idx = t.randint(len(x), (40, 80), generator=g)
        uniq = idx.unique()
        bank[i] = uniq[
            t.randperm(len(uniq), generator=g)[
                : 2048 if stage == "large" else 512 if stage == "sizes" else 128
            ]
        ]
        change = mode in ["adaptive", "confirm", "low", "random"] or (
            mode == "early" and pos < 2
        )
        losses = []
        for j, q in enumerate(idx):
            out = m.predict(i, x[q])
            loss = F.cross_entropy(out, y[q])
            losses.append(loss.item() / math.log(out.size(1)))
            update(loss, change and j < 20)
            if change and j == 9 and mode in ["confirm", "early"]:
                for w in m.matrices():
                    w.first = w.ema.clone()
                    w.ema.zero_()
            if change and j == 19:
                if mode in ["confirm", "early"]:
                    writes += promote(m, opt)
                else:
                    r = (
                        0.1
                        if mode in ("low", "random")
                        else 0.05 + 0.45 * min(1.0, sum(losses[-8:]) / 8)
                    )
                    c.refresh(m, opt, mode, r, gen)
                    writes += sum(
                        w.size(0) * max(1, round(w.size(1) / 4 * r / (1 + r)))
                        for w in m.matrices()
                    )
        learnt[i] = c.score(m, i, 2)
    pre = [c.score(m, i, 2) for i in range(8)]
    state = copy.deepcopy(m.state_dict())
    os = copy.deepcopy(opt.state_dict())
    params = sum(p.numel() for p in m.parameters())
    active = params - sum(int((~w.mask).sum()) for w in m.matrices())
    train = time.perf_counter() - start
    rows = []
    arms = ["shuffle", "mix"] if stage != "sizes" else ["mix32", "mix128", "mix512"]
    if stage == "large":
        arms = ["mix512"]
        assert min(map(len, bank.values())) == 2048
    for arm in arms:
        cap = int(arm[3:]) if stage in ("sizes", "large") else 128
        samples = {
            i: bank[i][
                t.randint(
                    cap,
                    (48, 10),
                    generator=t.Generator().manual_seed(14000 + s * 8 + i),
                )
            ]
            for i in order
        }
        start = time.perf_counter()
        m.load_state_dict(state)
        opt.load_state_dict(copy.deepcopy(os))
        for pg in opt.param_groups:
            pg["lr"] = 0.00045
        if arm == "shuffle":
            plan = [(i, k) for i in order for k in range(6)]
            random.Random(s + 818).shuffle(plan)
            for i, k in plan:
                q = samples[i].reshape(6, 80)[k]
                x, y = c.DATA[i][:2]
                update(F.cross_entropy(m.predict(i, x[q]), y[q]))
        else:
            for j in range(48):
                h = m.core(
                    t.cat([encode(m, i, c.DATA[i][0][samples[i][j]]) for i in order])
                )
                update(
                    t.stack(
                        [
                            F.cross_entropy(m.head[i](z), c.DATA[i][1][samples[i][j]])
                            for i, z in zip(order, h.chunk(8))
                        ]
                    ).mean()
                )
        replay = time.perf_counter() - start
        for w in m.matrices():
            assert (
                not w[~w.mask].count_nonzero()
                and (w.mask.sum(1) == w.initial.sum(1)).all()
            )
        for i in range(8):
            val = c.score(m, i, 2)
            for read in (
                [512, 1024, 2048]
                if stage == "large"
                else [32, 128, 512] if stage == "sizes" else [128]
            ):
                met = evaluate(m, i, bank[i][:read], 2 if stage == "screen" else 4)
                assert all(math.isfinite(a) for a in met)
                rows.append(
                    [
                        *args,
                        (arm + "_" + str(read)) if stage in ("sizes", "large") else arm,
                        c.NAMES[i],
                        order.index(i),
                        params,
                        active,
                        writes,
                        train,
                        replay,
                        learnt[i],
                        pre[i],
                        val,
                        *met,
                    ]
                )
    return rows


if __name__ == "__main__":
    stage = sys.argv[1]
    init(stage)
    if stage == "screen":
        jobs = [(stage, 96, n, s) for s in [1001, 1003, 1005, 1007] for n in GRID]
    else:
        jobs = [
            (stage, int(sys.argv[3]), n, s)
            for s in range(1101, 1109)
            for n in sys.argv[4:]
        ]
    random.Random(168).shuffle(jobs)
    with mp.get_context("fork").Pool(int(sys.argv[2])) as pool, open(
        ROOT / (stage + ".csv"), "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(
            "stage width name seed replay task position params active writes seconds replay_sec learnt pre val items plain knn fast both bank".split()
        )
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
            print(rows[0][:4], round(rows[0][10], 2), flush=True)
