"""ADN R01. CPU benchmark of routing, per-episode fast weights and a shared board."""

import argparse, csv, time, math, os, random
from pathlib import Path
import torch as t
import torch.nn as nn
import torch.nn.functional as F

t.set_num_threads(1)
N, Q, BS = 24, 4, 24
ROOT = Path(__file__).resolve().parent


def data(g, batch=BS, steps=3):
    # New random permutation of hidden symbols in every episode, in random row order.
    perm = t.rand(batch, N, generator=g).argsort(1)
    src = t.rand(batch, N, generator=g).argsort(1)
    query = t.rand(batch, N, generator=g).argsort(1)[:, :Q]
    answers = []
    u = query
    for _ in range(steps):
        u = perm.gather(1, u)
        answers.append(u)
    return src, perm.gather(1, src), query, t.stack(answers)


class Step(nn.Module):
    def __init__(self, d, D, k):
        super().__init__()
        self.D, self.k = D, k
        self.query = nn.Linear(d, d, bias=False)
        self.value = nn.Linear(d, d, bias=False)
        self.norm = nn.LayerNorm(d)
        self.ff = nn.Sequential(nn.Linear(d, 2 * d), nn.GELU(), nn.Linear(2 * d, d))
        self.out = nn.LayerNorm(d)
        if D:
            self.router = nn.Linear(d, D, bias=False)
            self.mix = nn.Parameter(t.randn(D, 4) * 0.5)
            self.U = nn.Linear(d, 16, bias=False)
            self.V = nn.Linear(16, d, bias=False)

    def forward(self, x, key, val, fast):
        q = self.query(x)
        if key.size(1):
            score = (q @ key.transpose(1, 2)) / math.sqrt(x.size(-1))
            msg = score.softmax(-1) @ val
        else:
            msg = 0
        if fast is not None:
            msg = msg + q @ fast
        return self.post(x, msg)

    def post(self, x, msg):
        z = self.norm(0.25 * x + self.value(msg))
        out = z + self.ff(z)
        ids = None
        if self.D:
            logits = self.router(z)
            top, ids = logits.topk(self.k, -1)
            # Hard top-k forward. Dense softmax surrogate for the router gradient.
            prob = logits.softmax(-1)
            hard = t.zeros_like(prob).scatter(-1, ids, top.softmax(-1))
            a = (hard + (prob - prob.detach())) @ self.mix
            out = out + self.V(
                (self.U(z).unflatten(-1, (4, 4)) * a.unsqueeze(-1)).flatten(-2)
            )
        return self.out(out), ids


class Model(nn.Module):
    def __init__(self, kind, d, D, k, board, pct):
        super().__init__()
        self.kind, self.board, self.pct = kind, board, pct
        self.E = nn.Embedding(N, d)
        self.head = nn.Linear(d, N)
        if kind == "decoder":
            self.pair = nn.Linear(2 * d, d)
            self.layers = nn.ModuleList(
                [
                    nn.TransformerEncoderLayer(
                        d, 4, 2 * d, 0.0, "gelu", batch_first=True, norm_first=True
                    )
                    for _ in range(2)
                ]
            )
        else:
            self.layers = nn.ModuleList(
                [Step(d, D, k) for _ in range(2 if kind == "untied" else 1)]
            )

    def forward(self, s, v, q, steps=2):
        key, val, x = self.E(s), self.E(v), self.E(q)
        if self.kind == "decoder":
            # Query tokens cannot communicate with one another. Each sees all pairs.
            seq = t.cat([self.pair(t.cat([key, val], -1)), x], 1)
            mask = t.ones(N + Q, N + Q, dtype=t.bool).triu(1)
            mask[N:, N:] = ~t.eye(Q, dtype=t.bool)
            preds = []
            for j in range(steps):
                seq = self.layers[min(j, 1)](seq, src_mask=mask)
                preds.append(self.head(seq[:, -Q:]))
            return t.stack(preds), None
        fast = None
        if self.pct:
            fast = self.memory(key, val)
        preds, ids = [], []
        for j in range(steps):
            x, i = self.layers[min(j, len(self.layers) - 1)](
                x, key[:, : self.board], val[:, : self.board], fast
            )
            preds.append(self.head(x))
            if i is not None:
                ids.append(i)
        return t.stack(preds), t.stack(ids) if ids else None

    def memory(self, key, val):
        d = key.size(-1)
        # Associative outer products. Keep the strongest absolute entries per episode.
        a = (key.transpose(1, 2) @ val) / (d * math.sqrt(N / d))
        f = a.flatten(1)
        ix = f.abs().topk(round(d * d * self.pct / 100), dim=1, sorted=False).indices
        return t.zeros_like(f).scatter(1, ix, f.gather(1, ix)).view_as(a)


@t.no_grad()
def evaluate(m, seed, n, D, k):
    m.eval()
    g = t.Generator().manual_seed(seed)
    hit = t.zeros(3)
    counts = t.zeros(D)
    loss = 0.0
    for _ in range(n):
        s, v, q, y = data(g)
        scores, ids = m(s, v, q, 3)
        hit += (scores.argmax(-1) == y).float().mean((1, 2))
        loss += F.cross_entropy(scores[1].flatten(0, 1), y[1].flatten()).item()
        if ids is not None:
            counts += ids[:2].reshape(-1).bincount(minlength=D)
    p = counts / counts.sum() if D else counts
    eff = float((-t.special.xlogy(p, p).sum()).exp()) if D else 0
    return [*(hit / n).tolist(), loss / n, eff, float(p.max()) if D else 0]


def configs():
    for d in [24, 48]:
        yield ("decoder", d, 0, 0, N, 0)
        yield ("untied", d, 0, 0, N, 0)
        yield ("shared", d, 0, 0, N, 0)
        yield ("shared", d, 0, 0, N, 30)
        yield ("shared", d, 0, 0, 12, 30)
        yield ("untied", d, 0, 0, 12, 30)
        for D in [4, 8, 16, 32]:
            for k in [1, 2, 4]:
                yield ("adn", d, D, k, 12, 30)
        for b in [0, 6, 12, N]:
            for p in [0, 10, 30, 60, 100]:
                if (b == 0 and p == 0) or (b == 12 and p == 30):
                    continue
                yield ("adn", d, 8, 2, b, p)
    for d in [12, 36, 72, 96]:
        yield ("shared", d, 0, 0, N, 0)
        yield ("untied", d, 0, 0, N, 0)
        yield ("adn", d, 8, 2, N, 30)


def run(job):
    conf, seed, iters, stage = job
    kind, d, D, k, b, p = conf
    t.manual_seed(seed)
    g = t.Generator().manual_seed(1000 + seed)
    m = Model(*conf)
    opt = t.optim.AdamW(m.parameters(), lr=0.004)
    start = time.perf_counter()
    for i in range(iters):
        s, v, q, y = data(g)
        logits, _ = m(s, v, q)
        loss = F.cross_entropy(logits.flatten(0, 2), y[:2].flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(m.parameters(), 1.0)
        opt.step()
    sec = time.perf_counter() - start
    val = evaluate(m, 70000, 16, D, k)
    test = (
        evaluate(m, 990001, 64, D, k) if stage not in ("screen", "smoke") else [""] * 6
    )
    args = (
        *conf,
        seed,
        iters,
        sum(a.numel() for a in m.parameters()),
        getattr(m, "links", round(d * d * p / 100)),
        sec,
    )
    return [*args, *val, *test]


header = "kind d D k board pct seed iters params synapses sec v1 v2 v3 vloss veff vmax t1 t2 t3 tloss teff tmax".split()
if __name__ == "__main__":
    import multiprocessing as mp

    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", default="screen")
    ap.add_argument("--iters", default=350, type=int)
    ap.add_argument("--workers", default=4, type=int)
    ap.add_argument("--seeds", default=3, type=int)
    a = ap.parse_args()
    grid = list(configs())
    if a.stage == "smoke":
        grid = grid[:5] + [grid[8], grid[16]]
    elif a.stage not in ("screen", "smoke"):
        import json

        grid = json.loads((ROOT / (a.stage + ".json")).read_text())
    jobs = [
        (c, seed, a.iters, a.stage)
        for c in grid
        for seed in (
            range(10, 10 + a.seeds) if a.stage == "confirm" else range(a.seeds)
        )
    ]
    random.Random(101).shuffle(jobs)
    with mp.get_context("fork").Pool(a.workers) as pool, open(
        ROOT / (a.stage + ".csv"), "w"
    ) as f:
        w = csv.writer(f)
        w.writerow(header)
        for r in pool.imap_unordered(run, jobs):
            w.writerow(r)
            f.flush()
            print(*r[:8], round(r[10], 2), round(r[12], 4), flush=True)
