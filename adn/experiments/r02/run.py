"""ADN R02. Independent worlds, conflicting reports and compositional queries."""

import torch as t
from torch import nn
import torch.nn.functional as F
import random, time, sys, csv, multiprocessing as mp
from pathlib import Path

t.set_num_threads(1)
R, S, C, N = 4, 8, 12, 32
ROOT = Path(__file__).parent


def world(g, b, n, shift=False):
    # Source quality varies by domain and world. Independent audit observations.
    def rand(*shape):
        return t.rand(*shape, generator=g)

    base = t.arange(S)[None, None, :].sub(t.arange(R)[None, :, None] * 2) % S
    if shift:
        base = (base + 4) % S
    p = ((rand(b, R, S) - 0.5) * 0.98 + 0.60 + (0.5 - base / 7) * 0.53).clamp(
        0.06, 0.98
    )
    audit = (rand(b, R, S, C) < p[..., None]).float()
    correct = rand(b, R, n, S) < p[:, :, None, :]
    # Two sources repeat their neighbour, a third error mode is a shared false lead.
    for j in (3, 7):
        audit[:, :, j] = audit[:, :, j - 1]
        correct[:, :, :, j] = correct[:, :, :, j - 1]
    truth = t.randint(N, (b, R, n), generator=g)
    false = (truth + 1 + t.randint(N - 1, (b, R, n), generator=g)) % N
    errors = (truth[..., None] + 1 + t.randint(N - 1, correct.shape, generator=g)) % N
    report = t.where(
        correct,
        truth[..., None],
        t.where(rand(*correct.shape) < 0.78, false[..., None], errors),
    )
    for j in (3, 7):
        report[..., j] = report[..., j - 1]
    return audit, report, truth


def fast(x):
    return ((x.sum(-1) + 1) / (C + 2)).logit()


class Net(nn.Module):
    def __init__(self, d, mode, D=8, k=2):
        super().__init__()
        self.mode, self.k, self.D = mode, k, D
        self.register_buffer("domains", t.eye(R))
        self.start = nn.Linear(S * C + R, d)
        self.mid = nn.Linear(d, d, bias=False)
        self.finish = nn.Linear(d, S)
        self.register_buffer("mask", t.ones(d, d))
        if mode in ("fixed", "random", "grow"):
            self.mask.copy_(
                t.rand(d, d).flatten().argsort().argsort().reshape(d, d) < d * d // 4
            )
            self.mid.weight.data.mul_(self.mask * 2)
        if D:
            self.router = nn.Linear(d, D)
            self.down = nn.Linear(d, 16, bias=False)
            self.up = nn.Linear(16, d, bias=False)
            self.mix = nn.Parameter(t.randn(D, 16) * 0.2)
        self.gain = nn.Parameter(t.tensor(1.0))
        self.changes = 0

    def forward(self, x, cache=None):
        h = F.gelu(
            self.start(
                t.cat([x.flatten(2), self.domains.expand(x.shape[0], -1, -1)], -1)
            )
        )
        # Retain derivative at absent edges for topology search only.
        w = self.mid.weight
        z = F.linear(h, w + (w * self.mask - w).detach())
        if self.D:
            scores = self.router(h)
            v, i = scores.topk(self.k, -1)
            gate = (v.softmax(-1)[..., None] * self.mix[i]).sum(-2)
            z = z + self.up(self.down(h) * gate)
        y = self.finish(F.gelu(z) + h)
        if self.mode != "raw":
            y = y + self.gain * (fast(x) if cache is None else cache)
        return y

    @t.no_grad()
    def update(self, opt, step, steps, g):
        if self.mode not in ("fixed", "random", "grow"):
            return
        w = self.mid.weight
        if self.mode != "fixed" and step % 20 == 0 and step <= steps * 0.75:
            m = self.mask.flatten()
            n = int(m.sum() * 0.15)
            remove = (
                w.flatten()
                .abs()
                .masked_fill(m == 0, t.inf)
                .topk(n, largest=False)
                .indices
            )
            score = (
                w.grad.flatten().abs()
                if self.mode == "grow"
                else t.rand(m.shape, generator=g)
            )
            add = score.masked_fill(m != 0, -1).topk(n).indices
            m[remove] = 0
            m[add] = 1
            self.changes += n
            for a in (w, opt.state[w]["exp_avg"], opt.state[w]["exp_avg_sq"]):
                a.flatten()[t.cat([remove, add])] = 0
        w.mul_(self.mask)
        for key in ("exp_avg", "exp_avg_sq"):
            opt.state[w][key].mul_(self.mask)


def votes(w, r):
    return w.new_zeros((*r.shape[:-1], N)).scatter_add_(
        -1, r, w.unsqueeze(2).expand_as(r)
    )


def train(d, mode, D, k, seed, steps):
    t.manual_seed(seed)
    g = t.Generator().manual_seed(2000 + seed)
    gen = t.Generator().manual_seed(9000 + seed)
    m = Net(d, mode, D, k)
    init = m.mask.clone()
    opt = t.optim.AdamW(m.parameters(), lr=0.003)
    start = time.perf_counter()
    for step in range(1, steps + 1):
        x, r, y = world(g, 32, 8)
        out = votes(m(x), r)
        loss = F.cross_entropy(out.flatten(0, 2), y.flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        m.update(opt, step, steps, gen)
    return (
        m.eval(),
        time.perf_counter() - start,
        int(((m.mask == 1) & (init == 0)).sum()),
    )


def testdata(seed, shift):
    g = t.Generator().manual_seed(seed)
    for _ in range(8):
        x, r, y = world(g, 48, N, shift)
        q = t.randint(N, (48, 16), generator=g)
        path = t.randint(R, (8, 48, 16), generator=g)
        yield x, r, y, q, path


@t.no_grad()
def evaluate(m, seed, shift):
    hits = t.zeros(6, dtype=t.float64)
    for x, r, y, q, path in testdata(seed, shift):
        if m == "vote":
            w = t.ones_like(x[..., 0])
        elif m == "rule":
            w = fast(x)
            w[:, :, [3, 7]] = 0
        else:
            w = m(x)
        scores = votes(w, r)
        pred = scores.argmax(-1)
        hits[0] += (pred == y).double().mean()
        hits[1] += F.cross_entropy(scores.flatten(0, 2), y.flatten())
        batch = t.arange(len(x))[:, None]
        a = b = q
        for j, rel in enumerate(path, 1):
            a = pred[batch, rel, a]
            b = y[batch, rel, b]
            if j in (1, 2, 4, 8):
                hits[2 + j.bit_length() - 1] += (a == b).double().mean()
    return (hits / 8).tolist()


def job(args):
    d, mode, D, k, seed, steps = args
    m, sec, novel = train(*args)
    weights = sum(p.numel() for p in m.parameters())
    active = weights - int((1 - m.mask).sum()) - int(mode == "raw")
    return [
        *args,
        weights,
        active,
        m.changes,
        novel,
        sec,
        *evaluate(m, 61321, False),
        *evaluate(m, 61933, True),
    ]


if __name__ == "__main__":
    steps = int(sys.argv[1])
    configs = [
        (d, mode, 8, 2)
        for d in (64, 128, 256)
        for mode in ("raw", "dense", "fixed", "random", "grow")
    ]
    configs += [(d, "dense", 0, 0) for d in (64, 128, 256)]
    jobs = [(*c, i, steps) for c in configs for i in range(5)]
    random.Random(13).shuffle(jobs)
    header = "d mode D k seed steps params active changes surviving seconds".split()
    header += [
        a + b
        for a in ("id_", "shift_")
        for b in ("edge", "loss", "h1", "h2", "h4", "h8")
    ]
    with mp.get_context("fork").Pool(7) as pool, open(ROOT / "runs.csv", "w") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        for mode in ("vote", "rule"):
            writer.writerow(
                [0, mode]
                + [0] * 9
                + evaluate(mode, 61321, False)
                + evaluate(mode, 61933, True)
            )
        for row in pool.imap_unordered(job, jobs):
            writer.writerow(row)
            f.flush()
