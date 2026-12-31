"""R05: matched sequential training, no evaluation data in replay."""

import copy, csv, sys, random, time, math, hashlib
from pathlib import Path
import torch as t
from torch import nn
import torch.nn.functional as F
import multiprocessing as mp

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / "r04"))
import model as prior

t.set_num_threads(1)
NAMES = [
    "digits",
    "fashion",
    "letter",
    "motion",
    "news",
    "math",
    "geometry",
    "torque",
    "combined",
    "change",
]
STEPS = [72, 72, 72, 56, 120, 48, 48, 48, 64, 64]
MODES = [
    ("dense", 0),
    ("dense", 8),
    ("small", 8),
    ("fixed", 8),
    ("random", 8),
    ("grow", 8),
    ("local", 8),
    ("grow", 16),
]
B = 96
M = 256
SLEEP = 80


def clean(tr, z):
    def hashes(x):
        return [hashlib.sha256(a).digest() for a in x.numpy()]

    seen = set(hashes(tr))
    keep = []
    for i, k in enumerate(hashes(z)):
        if k not in seen:
            keep.append(i)
            seen.add(k)
    return t.tensor(keep)


def synthetic(task, seed, n):
    # Compare sums, squared distances, torques, then a combination and its revised rule.
    g = t.Generator().manual_seed(seed)
    x = t.rand(n, 12, generator=g)
    a, b, c, d, e, f, h, i, j, k, l, m = x.T
    add = a + b - c - d
    geom = e.square() + f.square() - h.square() - i.square()
    torque = j * k - l * m
    target = [add, geom, torque, add + geom + torque, add - geom + torque][task - 5]
    if task < 8:
        x = x[:, 4 * (task - 5) : 4 * (task - 4)]
    return (x - 0.5) * 2, (target > 0).long()


def datasets():
    sets = []
    for i, (x, y, z, u) in enumerate(prior.load()):
        ix = clean(x, z) if i in (2, 4) else t.arange(len(z))
        g = t.Generator().manual_seed(4100 + i)
        # Disjoint validation from training only, held-out test restricted for speed.
        v = t.randperm(len(x), generator=g)
        ix = ix[t.randperm(len(ix), generator=g)[:2048]]
        sets.append((x[v[1024:]], y[v[1024:]], x[v[:1024]], y[v[:1024]], z[ix], u[ix]))
    for i in range(5, 10):
        sets.append(
            (
                *synthetic(i, 5300 + i, 16000),
                *synthetic(i, 6200 + i, 1024),
                *synthetic(i, 7100 + i, 2048),
            )
        )
    return sets


class Net(prior.Model):
    def __init__(self, mode, d, D):
        super().__init__(mode, d, D)
        # New-rule cue is explicit. Last two tasks share weights and head.
        self.enc.extend([nn.Linear(n, d) for n in (4, 4, 4, 13)])
        self.head.extend([nn.Linear(d, 2) for _ in range(4)])

    def predict(self, i, x):
        if i >= 8:
            x = F.pad(x, (0, 1), value=1.0 if i == 9 else -1.0)
        k = min(i, 8)
        return self.head[k](self.core(self.enc[k](x)))


@t.no_grad()
def accuracy(m, i, part=2, n=0):
    x, y = DATA[i][part : part + 2]
    if n:
        x, y = x[:n], y[:n]
    return float((m.predict(i, x).argmax(-1) == y).float().mean())


def init():
    global DATA
    DATA = datasets()


def run(cfg, branch=False, save=False):
    mode, d, D, seed, policy = cfg
    t.manual_seed(seed)
    m = Net(mode, d, D)
    opt = t.optim.AdamW(m.parameters(), lr=0.002, weight_decay=0.01)
    gen = t.Generator().manual_seed(seed + 500)
    draws = t.Generator().manual_seed(seed + 1500)
    replay = t.Generator().manual_seed(seed + 3500)
    order = (
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] if seed % 2 else [2, 0, 1, 4, 3, 7, 6, 5, 8, 9]
    )
    memory = []
    step = 0
    learned = [0.0] * 10
    path = []

    def update(i, ix, rate, plastic):
        nonlocal step
        x, y = DATA[i][:2]
        for pg in opt.param_groups:
            pg["lr"] = rate
        opt.zero_grad(set_to_none=True)
        loss = F.cross_entropy(m.predict(i, x[ix]), y[ix])
        loss.backward()
        step += 1
        m.before(step, sum(STEPS))
        opt.step()
        if plastic:
            m.rewire(opt, step, sum(STEPS), gen)

    start = time.perf_counter()
    for block, i in enumerate(order):
        indices = t.randint(len(DATA[i][0]), (STEPS[i], B), generator=draws)
        for j, ix in enumerate(indices):
            update(i, ix, 0.0016 * min(1, (j + 1) / 6, (STEPS[i] - j + 3) / 12), True)
        unique = indices.unique()
        memory.append((i, unique[t.randperm(len(unique), generator=replay)[:M]]))
        learned[i] = accuracy(m, i)
        path.append(
            [
                accuracy(m, k, 2, 256) if k in order[: block + 1] else None
                for k in range(10)
            ]
        )
    seconds = time.perf_counter() - start
    before = [accuracy(m, k) for k in range(10)]
    before_test = [accuracy(m, k, 4) for k in range(10)]
    # Reset model AND optimizer for each alternative. No rewiring in this phase.
    model0 = copy.deepcopy(m.state_dict()) if branch else None
    opt0 = copy.deepcopy(opt.state_dict()) if branch else None
    variants = ["recent", "tiny", "balanced"] if branch else [policy]
    outcomes = []
    for arm in variants:
        if branch:
            m.load_state_dict(model0)
            opt.load_state_dict(copy.deepcopy(opt0))
        step = sum(STEPS)
        rest = t.Generator().manual_seed(seed + 7000)
        for it in range(SLEEP // 10):
            for j in t.randperm(10, generator=rest).tolist():
                i, bank = memory[j if arm != "recent" else -1]
                ix = bank[
                    t.randint(32 if arm == "tiny" else len(bank), (B,), generator=rest)
                ]
                update(i, ix, 0.00035, False)
        after = [accuracy(m, k) for k in range(10)]
        final = [accuracy(m, k, 4) for k in range(10)]
        outcomes.append((arm, (learned, before, after, before_test, final)))
    if save:
        folder = ROOT / "weights"
        folder.mkdir(exist_ok=True)
        t.save(
            {"model": m.state_dict(), "cfg": cfg, "memory": memory},
            folder / f"{mode}-{d}-{D}-{seed}.pt",
        )
    total = sum(p.numel() for p in m.parameters())
    live = total - sum(int((~w.mask).sum()) for w in m.matrices() if m.sparse)
    novel = sum(int((w.mask & ~w.initial).sum()) for w in m.matrices() if m.sparse)
    if m.sparse:
        for w in m.matrices():
            assert (
                not w[~w.mask].count_nonzero()
                and (w.mask.sum(1) == w.shape[1] // 4).all()
            )
    if branch:
        return [*cfg[:4], total, live, novel, seconds], outcomes, path
    return (
        [*cfg, total, live, novel, seconds],
        (learned, before, after, before_test, final),
        path,
    )


def execute(jobs, name, workers):
    init()
    random.Random(890).shuffle(jobs)
    with mp.get_context("fork").Pool(workers) as pool, open(
        ROOT / (name + ".csv"), "w"
    ) as f, open(ROOT / (name + "_path.csv"), "w") as h:
        a, b = csv.writer(f), csv.writer(h)
        a.writerow(
            "mode width D seed policy params live new seconds task initial_val pre_val post_val pre_test post_test".split()
        )
        b.writerow(["mode", "width", "D", "seed", "policy", "stage", *NAMES])
        for info, metrics, trace in pool.imap_unordered(run, jobs):
            for i, task in enumerate(NAMES):
                a.writerow([*info, task, *[x[i] for x in metrics]])
            for i, row in enumerate(trace):
                b.writerow([*info[:5], i, *row])
            f.flush()
            h.flush()
            print(
                *info[:5],
                round(info[-1], 1),
                round(sum(metrics[2]) / 10, 4),
                flush=True,
            )


if __name__ == "__main__":
    jobs = [
        (m, d, D, s, "balanced")
        for d in (256, 384)
        for m, D in MODES
        for s in (101, 102, 103)
    ]
    execute(jobs, "screen", int(sys.argv[1]))
