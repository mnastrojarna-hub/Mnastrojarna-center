"""R06. Sequential comparisons with matched initial weights and masks."""

import sys, random, time, csv, copy
from pathlib import Path
import multiprocessing as mp
import torch as t
from torch import nn
import torch.nn.functional as F

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "r05"))
import lifelong as l

t.set_num_threads(1)
NAMES = [
    "digits",
    "fashion",
    "letter",
    "motion",
    "news",
    "interaction",
    "combined",
    "change",
]
CONFIG = (
    [("fixed", d, 2) for d in (0, 4, 16, 64)]
    + [("fixed", 16, 4)]
    + [("grow", d, 2) for d in (4, 16, 64)]
    + [("low", 16, 2), ("random", 16, 2), ("adaptive", 16, 2)]
)


def nonlinear(seed, n):
    x = t.rand(n, 12, generator=t.Generator().manual_seed(seed)) * 2 - 1
    y = (
        (x[:, :4] * x[:, 4:8]).sum(-1)
        + t.sin(x[:, 8] * 3)
        + x[:, 9] * x[:, 10]
        - x[:, 11]
    )
    return x, (y > 0).long()


def init():
    global DATA
    old = l.datasets()
    DATA = (
        old[:5]
        + [(*nonlinear(9310, 16000), *nonlinear(9311, 1024), *nonlinear(9312, 2048))]
        + old[8:]
    )


class Block(l.prior.Block):
    def forward(self, x):
        z = self.norm(x)
        delta = self.b(F.gelu(self.a(z)))
        if self.D:
            val, ids = self.router(z).topk(self.k, -1)
            gate = (self.mix[ids] * val.softmax(-1).unsqueeze(-1)).sum(1)
            delta = delta + self.up(self.down(z) * gate)
        return x + delta


class Core(l.prior.Model):
    def __init__(self, width, D, k, seed):
        # Build the same base first. Slice nested router rows from a shared draw.
        t.manual_seed(seed)
        super().__init__("fixed", width, 0)
        self.enc.extend([nn.Linear(12, width), nn.Linear(13, width)])
        self.head.extend([nn.Linear(width, 2) for i in range(3)])
        for j, b in enumerate(self.blocks):
            b.__class__ = Block
            b.D = D
            b.k = k
            if D:
                t.manual_seed(10000 + seed * 3 + j)
                r = nn.Linear(width, 64)
                mix = t.randn(64, 32) * 0.2
                b.down = nn.Linear(width, 32, bias=False)
                b.up = nn.Linear(32, width, bias=False)
                b.router = nn.Linear(width, D)
                b.router.weight.data.copy_(r.weight[:D])
                b.router.bias.data.copy_(r.bias[:D])
                b.mix = nn.Parameter(mix[:D].clone())

    def predict(self, i, x):
        if i >= 6:
            x = F.pad(x, (0, 1), value=1.0 if i == 7 else -1.0)
        return self.head[i](self.core(self.enc[min(i, 6)](x)))


@t.no_grad()
def score(m, i, part=4):
    x, y = DATA[i][part : part + 2]
    return (m.predict(i, x).argmax(1) == y).float().mean().item()


@t.no_grad()
def refresh(m, opt, mode, r, gen):
    for w in m.matrices():
        n = max(1, round(w.size(1) / 4 * r / (1 + r)))
        drop = w.abs().masked_fill(~w.mask, t.inf).topk(n, largest=False).indices
        value = t.rand(w.shape, generator=gen) if mode == "random" else w.ema.abs()
        add = value.masked_fill(w.mask, -1).topk(n).indices
        w.mask.scatter_(1, drop, False).scatter_(1, add, True)
        for a in (w, opt.state[w]["exp_avg"], opt.state[w]["exp_avg_sq"]):
            a.scatter_(1, drop, 0)
            a.scatter_(1, add, 0)
        w.ema.zero_()


def allocation(losses, budget=1024):
    # Fixed total of 1024 examples, at least 32 per task. Higher residual loss gets more.
    x = t.tensor(losses).clamp(0.05, 1.0) ** 1.5
    qty = x / x.sum() * (budget - 32 * len(losses))
    take = qty.long() + 32
    missing = budget - int(take.sum())
    if missing:
        take[(qty - qty.floor()).topk(missing).indices] += 1
    return take.tolist()


def job(args):
    schedule = args[5] if len(args) > 5 else None
    args = args[:5]
    width, mode, D, k, seed = args
    m = Core(width, D, k, seed)
    opt = t.optim.AdamW(m.parameters(), lr=0.0016)
    g = t.Generator().manual_seed(9000 + seed)
    gen = t.Generator().manual_seed(7400 + seed)
    order = t.randperm(6, generator=g).tolist() + [6, 7]
    loss_history = [0.0] * 8
    learned = [0.0] * 8
    rates = [0.0] * 8
    memory = {}

    def step(i, idx, track):
        x, y = DATA[i][:2]
        out = m.predict(i, x[idx])
        loss = F.cross_entropy(out, y[idx])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        with t.no_grad():
            for w in m.matrices():
                if track:
                    w.ema.mul_(0.85).add_(w.grad, alpha=0.15)
                w.grad.mul_(w.mask)
        opt.step()
        return loss.item() / __import__("math").log(out.shape[1])

    start = time.perf_counter()
    for i in order:
        indices = t.randint(len(DATA[i][0]), (48, 80), generator=g)
        uniq = indices.unique()
        memory[i] = uniq[t.randperm(len(uniq), generator=g)[:1024]]
        loss = []
        for j, idx in enumerate(indices):
            loss.append(step(i, idx, mode != "fixed" and j < 24))
            if j == 23 and mode != "fixed":
                r = 0.1 if mode == "low" else 0.3
                if mode == "adaptive":
                    r = 0.05 + 0.45 * min(1.0, sum(loss[-8:]) / 8)
                if mode == "rotate":
                    r = schedule[i]
                rates[i] = r
                refresh(m, opt, mode, r, gen)
        loss_history[i] = sum(loss[-8:]) / 8
        learned[i] = score(m, i, 2)
    pre = [score(m, i) for i in range(8)]
    pre_val = [score(m, i, 2) for i in range(8)]
    train_sec = time.perf_counter() - start
    params = sum(p.numel() for p in m.parameters())
    live = params - sum(int((~w.mask).sum()) for w in m.matrices())
    new = sum(int((w.mask & ~w.initial).sum()) for w in m.matrices())
    rows = []
    arms = (
        ["equal", "by_loss", "permuted"]
        if D == 16 and k == 2 and mode in ("fixed", "adaptive")
        else ["equal"]
    )
    if len(arms) > 1:
        state = copy.deepcopy(m.state_dict())
        optstate = copy.deepcopy(opt.state_dict())
    for arm in arms:
        if len(arms) > 1:
            m.load_state_dict(state)
            opt.load_state_dict(copy.deepcopy(optstate))
        caps = [128] * 8 if arm == "equal" else allocation(loss_history)
        if arm == "permuted":
            caps = caps[3:] + caps[:3]
        assert sum(caps) == 1024 and all(len(memory[i]) >= caps[i] for i in range(8))
        rgen = t.Generator().manual_seed(530 + seed)
        for pg in opt.param_groups:
            pg["lr"] = 0.00045
        for _ in range(8):
            for i in t.randperm(8, generator=rgen).tolist():
                step(i, memory[i][t.randint(caps[i], (80,), generator=rgen)], False)
        for w in m.matrices():
            assert (
                not w[~w.mask].count_nonzero()
                and (w.mask.sum(1) == w.shape[1] // 4).all()
            )
        for i in range(8):
            rows.append(
                [
                    *args,
                    arm,
                    NAMES[i],
                    order.index(i),
                    params,
                    live,
                    new,
                    train_sec,
                    rates[i],
                    loss_history[i],
                    caps[i],
                    learned[i],
                    pre_val[i],
                    pre[i],
                    score(m, i, 2),
                    score(m, i),
                ]
            )
    return rows


HEADER = "width mode D k seed arm task position params live new seconds ratio loss slots initial_val pre_val pre post_val post".split()
if __name__ == "__main__":
    init()
    jobs = [(w, *cfg, s) for w in (96, 256) for cfg in CONFIG for s in range(401, 407)]
    random.Random(351).shuffle(jobs)
    with mp.get_context("fork").Pool(int(sys.argv[1])) as pool, open(
        ROOT / "core.csv", "w"
    ) as f:
        writer = csv.writer(f)
        writer.writerow(HEADER)
        for rows in pool.imap_unordered(job, jobs):
            writer.writerows(rows)
            f.flush()
            print(*rows[0][:5], round(rows[0][11], 2), flush=True)
