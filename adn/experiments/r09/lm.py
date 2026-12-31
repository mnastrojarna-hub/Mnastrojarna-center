"""Causal byte LM comparison. CPU only. No pretrained components."""

import csv, math, os, statistics, time, json, random, sys, hashlib
from pathlib import Path
import torch as t
from torch import nn
import torch.nn.functional as F

t.set_num_threads(min(4, len(os.sched_getaffinity(0))))
L = 96
B = 8


def data(folder):
    def read(name, digest):
        path = Path(folder) / (name + ".csv")
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest
        with path.open(encoding="utf8") as f:
            return [(a + " " + b).encode() for _, a, b in csv.reader(f)]

    train = read(
        "train", "76a0a2d2f92b286371fe4d4044640910a04a803fdd2538e0f3f29a5c6f6b672e"
    )
    test = read(
        "test", "521465c2428ed7f02f8d6db6ffdd4b5447c1c701962353eb2c40d548c3c85699"
    )
    rng = random.Random(9001)
    rng.shuffle(train)
    rng.shuffle(test)
    seen = set(train)
    test = [r for r in test if r not in seen]

    def windows(records):
        chunks = []
        for r in records:
            i = rng.randrange(len(r) - L)
            chunks.append(r[i : i + L + 1])
        return (
            t.frombuffer(bytearray(b"".join(chunks)), dtype=t.uint8)
            .reshape(-1, L + 1)
            .long()
        )

    tr = windows(train[512:10000])
    val = windows(train[:256])
    te = windows(test[:512])
    assert len(set(map(bytes, t.cat([tr, val, te]).byte().tolist()))) == len(tr) + len(
        val
    ) + len(te)
    return tr, val, te


class Block(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.norm = nn.LayerNorm(d)
        self.qkv = nn.Linear(d, 3 * d)
        self.proj = nn.Linear(d, d)
        self.ln = nn.LayerNorm(d)
        self.ff = nn.Sequential(nn.Linear(d, d * 4), nn.GELU(), nn.Linear(d * 4, d))
        self.route = None

    def add_route(self, d):
        self.route = nn.Linear(d, 16)
        self.mix = nn.Parameter(t.randn(16, 32) * 0.2)
        self.down = nn.Linear(d, 32, bias=False)
        self.up = nn.Linear(32, d, bias=False)

    def forward(self, x):
        b, l, d = x.shape
        q, k, v = (
            self.qkv(self.norm(x))
            .view(b, l, 3, d // 32, 32)
            .permute(2, 0, 3, 1, 4)
            .unbind()
        )
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x + self.proj(y.transpose(1, 2).reshape(b, l, d))
        z = self.ln(x)
        x = x + self.ff(z)
        if self.route is not None:
            v, i = self.route(z).topk(2, -1)
            gate = (self.mix[i] * v.softmax(-1).unsqueeze(-1)).sum(-2)
            x = x + self.up(self.down(z) * gate)
        return x


class LM(nn.Module):
    def __init__(self, d, depth, mode):
        super().__init__()
        self.emb = nn.Embedding(256, d)
        self.pos = nn.Parameter(t.randn(L, d) * 0.02)
        nn.init.normal_(self.emb.weight, std=0.02)
        self.blocks = nn.ModuleList(Block(d) for _ in range(depth))
        self.end = nn.LayerNorm(d)
        if mode in ("adn", "loop"):
            for block in self.blocks:
                block.add_route(d)
        self.passes = 2 if mode == "loop" else 1

    def forward(self, x):
        h = self.emb(x) + self.pos[: x.size(1)]
        for _ in range(self.passes):
            for block in self.blocks:
                h = block(h)
        h = self.end(h)
        return F.linear(h, self.emb.weight), h


def ce(pred, y):
    return F.cross_entropy(pred.flatten(0, 1), y.flatten())


@t.no_grad()
def score(net, ds):
    return (
        sum(ce(net(q[:, :-1])[0], q[:, 1:]).item() * len(q) for q in ds.split(16))
        / len(ds)
        / math.log(2)
    )


@t.no_grad()
def with_memory(net, bank, test):
    # Only training positions. Select four uniformly spaced tokens from each seen window.
    states = []
    probs = []
    for q in bank.split(16):
        logits, h = net(q[:, :-1])
        states.append(h[:, 11::24].flatten(0, 1))
        probs.append(logits[:, 11::24].flatten(0, 1).softmax(-1))
    A = F.normalize(t.cat(states))
    T = F.one_hot(bank[:, 12::24].flatten(), 256).float()
    W = t.linalg.solve(A.T @ A + 0.3 * t.eye(A.size(1)), A.T @ (T - t.cat(probs)))
    out = t.zeros(3, dtype=t.float64)
    for q in test.split(8):
        logits, h = net(q[:, :-1])
        p = logits.flatten(0, 1).softmax(-1)
        z = F.normalize(h.flatten(0, 1))
        v, i = (z @ A.T).topk(8)
        knn = (T[i] * F.softmax(v * 20, dim=1).unsqueeze(-1)).sum(1)
        for k, r in enumerate(
            [
                0.75 * p + 0.25 * knn,
                p + 0.5 * (z @ W),
                0.75 * p + 0.25 * knn + 0.5 * (z @ W),
            ]
        ):
            r = r.clamp_min(1e-8)
            r = r / r.sum(1, keepdim=True)
            out[k] += F.nll_loss(r.log(), q[:, 1:].flatten(), reduction="sum")
    return (out / len(test) / L / math.log(2)).tolist()


def run(sets, d, n, steps, mode, seed):
    tr, val, test = sets
    t.manual_seed(seed)
    depth = n * 2 + 1 if mode == "big" else n
    net = LM(d, depth, mode)
    opt = t.optim.AdamW(
        net.parameters(), lr=0.001, betas=(0.9, 0.95), weight_decay=0.01
    )
    idx = t.randperm(len(tr), generator=t.Generator().manual_seed(seed + 600))[
        : steps * B
    ].reshape(steps, B)
    with t.no_grad():
        x = tr[:2, :-1].clone()
        p = net(x)[0]
        x[:, 48:] = (x[:, 48:] + 1) % 256
        assert t.allclose(net(x)[0][:, :48], p[:, :48], atol=1e-6)
    elapsed = 0.0
    curve = []
    for j, ix in enumerate(idx):
        start = time.perf_counter()
        q = tr[ix]
        lr = (
            0.001 * min(1, (j + 1) / 20) * (0.55 + 0.45 * math.cos(math.pi * j / steps))
        )
        for group in opt.param_groups:
            group["lr"] = lr
        opt.zero_grad(set_to_none=True)
        loss = ce(net(q[:, :-1])[0], q[:, 1:])
        loss.backward()
        t.nn.utils.clip_grad_norm_(net.parameters(), 1.0, error_if_nonfinite=True)
        opt.step()
        elapsed += time.perf_counter() - start
        if j + 1 in [steps // 2, steps]:
            curve.append(score(net, val))
    net.eval()
    bpb = score(net, test)
    with t.inference_mode():
        inp = test[:1, :-1].contiguous()
        times = []
        for j in range(35):
            start = time.perf_counter()
            net(inp)
            times.append(time.perf_counter() - start)
    mem = with_memory(net, tr[idx.flatten()[:512]], test)
    res = dict(
        width=d,
        depth=depth,
        model=mode,
        seed=seed,
        params=sum(p.numel() for p in net.parameters()),
        tokens=steps * B * L,
        train_sec=elapsed,
        ms=1000 * statistics.median(times[5:]),
        half_val=curve[0],
        val=curve[1],
        bpb=bpb,
        knn=mem[0],
        fast=mem[1],
        both=mem[2],
    )
    print("R09DATA " + json.dumps(res), flush=True)
    return res


if __name__ == "__main__":
    folder, d, n, steps, seeds, mode = sys.argv[1:]
    print("CPU threads", t.get_num_threads(), t.__version__)
    sets = data(folder)
    for seed in range(901, 901 + int(seeds)):
        run(sets, int(d), int(n), int(steps), mode, seed)
