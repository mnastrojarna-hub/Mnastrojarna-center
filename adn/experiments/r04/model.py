import torch as t
from torch import nn
import torch.nn.functional as F
import time, csv, sys, random, multiprocessing as mp
from pathlib import Path

t.set_num_threads(1)
ROOT = Path(__file__).parent
NAMES = ["digits", "fashion", "letter", "motion", "news"]
CLASSES = [10, 10, 26, 6, 4]


class Block(nn.Module):
    def __init__(self, d, h, D):
        super().__init__()
        self.norm = nn.LayerNorm(d)
        self.a = nn.Linear(d, h, bias=False)
        self.b = nn.Linear(h, d, bias=False)
        if D:
            self.router = nn.Linear(d, D)
            self.mix = nn.Parameter(t.randn(D, 32) * 0.2)
            self.down = nn.Linear(d, 32, bias=False)
            self.up = nn.Linear(32, d, bias=False)
        self.D = D

    def forward(self, x):
        z = self.norm(x)
        delta = self.b(F.gelu(self.a(z)))
        if self.D:
            scores = self.router(z)
            v, i = scores.topk(2, -1)
            gate = (self.mix[i] * v.softmax(-1).unsqueeze(-1)).sum(1)
            delta = delta + self.up(self.down(z) * gate)
        return x + delta


class Model(nn.Module):
    def __init__(self, mode, d=256, D=8, depth=3):
        super().__init__()
        self.mode = mode
        self.enc = nn.ModuleList(
            [nn.Linear(n, d) for n in (784, 784, 16, 561)]
            + [
                nn.Sequential(
                    nn.EmbeddingBag(8193, 64, padding_idx=0, mode="mean"),
                    nn.Linear(64, d),
                )
            ]
        )
        self.head = nn.ModuleList(nn.Linear(d, n) for n in CLASSES)
        self.blocks = nn.Sequential(
            *[Block(d, d // 2 if mode == "small" else 2 * d, D) for _ in range(depth)]
        )
        self.norm = nn.LayerNorm(d)
        self.sparse = mode not in ("dense", "small")
        if self.sparse:
            for w in self.matrices():
                ix = t.rand_like(w).topk(w.shape[1] // 4).indices
                mask = t.zeros_like(w, dtype=t.bool).scatter_(1, ix, True)
                w.data.mul_(mask * 2)
                w.mask = mask
                w.initial = mask.clone()
                w.ema = t.zeros_like(w)

    def matrices(self):
        return [v.weight for b in self.blocks for v in (b.a, b.b)]

    def core(self, h):
        return self.norm(self.blocks(h))

    def forward(self, xs):
        h = self.core(t.cat([e(x) for e, x in zip(self.enc, xs)]))
        return [a(x) for a, x in zip(self.head, h.chunk(5))]

    @t.no_grad()
    def before(self, step, total):
        if not self.sparse:
            return
        for w in self.matrices():
            if self.mode in ("grow", "local") and step <= total * 0.75:
                w.ema.mul_(0.9).add_(w.grad, alpha=0.1)
            w.grad.mul_(w.mask)

    @t.no_grad()
    def rewire(self, opt, step, total, gen):
        if (
            self.mode not in ("grow", "random", "local")
            or step % 80
            or step > total * 0.75
        ):
            return
        for w in self.matrices():
            k = max(1, int(0.12 * (1 - step / total) * w.shape[1] / 4))
            remove = w.abs().masked_fill(~w.mask, t.inf).topk(k, largest=False).indices
            score = (
                t.rand(w.shape, generator=gen) if self.mode == "random" else w.ema.abs()
            )
            if self.mode == "local":
                # Restrict ranking, not backward FLOPs: 2 pilot rows per 16, top half of blocks.
                r, c = w.shape
                z = score.view(r // 16, 16, c // 16, 16)[:, :2].amax((1, 3))
                keep = t.zeros_like(z, dtype=t.bool).scatter_(
                    1, z.topk(c // 32).indices, True
                )
                score.view(r // 16, 16, c // 16, 16).masked_fill_(
                    ~keep[:, None, :, None], -t.inf
                )
            add = score.masked_fill(w.mask, -t.inf).topk(k).indices
            w.mask.scatter_(1, remove, False).scatter_(1, add, True)
            for a in (w, opt.state[w]["exp_avg"], opt.state[w]["exp_avg_sq"]):
                a.scatter_(1, remove, 0.0).scatter_(1, add, 0.0)
            w.ema.zero_()


def load():
    return t.load(ROOT / "data/sets.pt", weights_only=True, mmap=True)


@t.no_grad()
def evaluate(m, sets):
    m.eval()
    acc = []
    for i, (_, _, x, y) in enumerate(sets):
        logits = t.cat([m.head[i](m.core(m.enc[i](batch))) for batch in x.split(512)])
        acc.append(float((logits.argmax(-1) == y).float().mean()))
    return acc


def train(args, save=False):
    mode, d, D, seed, steps = args
    t.manual_seed(seed)
    gen = t.Generator().manual_seed(850 + seed)
    data_gen = t.Generator().manual_seed(900 + seed)
    sets = load()
    m = Model(mode, d, D)
    opt = t.optim.AdamW(m.parameters(), lr=0.002, weight_decay=0.01)
    total = sum(p.numel() for p in m.parameters())
    active = total - sum(int((~w.mask).sum()) for w in m.matrices() if m.sparse)
    start = time.perf_counter()
    for step in range(1, steps + 1):
        for pg in opt.param_groups:
            pg["lr"] = 0.002 * min(1.0, step / 80, (steps - step + 1) / (0.3 * steps))
        xs = []
        ys = []
        for x, y, _, _ in sets:
            i = t.randint(len(x), (64,), generator=data_gen)
            xs.append(x[i])
            ys.append(y[i])
        logits = m(xs)
        loss = sum(F.cross_entropy(a, b) for a, b in zip(logits, ys)) / 5
        opt.zero_grad(set_to_none=True)
        loss.backward()
        m.before(step, steps)
        opt.step()
        m.rewire(opt, step, steps, gen)
    sec = time.perf_counter() - start
    novel = 0
    if m.sparse:
        for w in m.matrices():
            assert (
                not w[~w.mask].count_nonzero()
                and (w.mask.sum(1) == w.shape[1] // 4).all()
            )
            novel += int((w.mask & ~w.initial).sum())
    scores = evaluate(m, sets)
    if save:
        t.save(m.state_dict(), ROOT / "data" / f"{mode}_{d}_{D}_{seed}.pt")
    return [*args, total, active, novel, sec, *scores, sum(scores) / 5]


if __name__ == "__main__":
    steps, workers = map(int, sys.argv[1:3])
    jobs = [
        (mode, 256, D, s, steps)
        for s in (41, 42, 43)
        for mode, D in [
            ("dense", 0),
            ("dense", 8),
            ("small", 8),
            ("fixed", 8),
            ("grow", 8),
            ("random", 8),
            ("local", 8),
        ]
    ]
    random.Random(42).shuffle(jobs)
    with mp.get_context("fork").Pool(workers) as pool, open(
        ROOT / "multitask.csv", "w"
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
                *NAMES,
                "mean",
            ]
        )
        for row in pool.imap_unordered(train, jobs):
            out.writerow(row)
            f.flush()
            print(row, flush=True)
