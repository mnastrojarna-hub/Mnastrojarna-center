"""Exploratory retests. Always run separately from lifelong.py and confirm.py."""

import lifelong as l
from lifelong import *


class ShortText(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.lookup = nn.EmbeddingBag(2049, 16, padding_idx=0, mode="mean")
        self.project = nn.Linear(16, d)

    def forward(self, x):
        return self.project(self.lookup(t.where(x > 0, 1 + (x - 1) % 2048, 0)))


class Routed(prior.Block):
    def forward(self, x):
        z = self.norm(x)
        delta = self.b(F.gelu(self.a(z)))
        logits = self.router(z)
        v, i = logits.topk(self.k, -1)
        prob = logits.softmax(-1)
        hard = t.zeros_like(prob).scatter(-1, i, v.softmax(-1))
        # Smooth surrogate for the otherwise zero top-1 gradient.
        if self.k == 1:
            hard = hard + prob - prob.detach()
        return x + delta + self.up(self.down(z) * (hard @ self.mix))


class Alternative(l.Net):
    def __init__(self, mode, d, D):
        super().__init__("small", d, D)
        if mode in ("shared", "compact"):
            self.blocks = nn.Sequential(*[self.blocks[0]] * 3)
        if mode == "compact":
            self.enc[4] = ShortText(d)
        if mode in ("top1", "top4"):
            for b in self.blocks:
                b.__class__ = Routed
                b.k = int(mode[-1])


if __name__ == "__main__":
    l.Net = Alternative
    configs = [
        ("small", 0),
        ("shared", 0),
        ("shared", 8),
        ("small", 4),
        ("small", 32),
        ("top1", 8),
        ("top4", 8),
    ]
    jobs = [
        (m, d, D, s, "balanced")
        for d in (256, 384)
        for m, D in configs
        for s in (101, 102, 103)
    ]
    jobs += [("compact", 64, D, s, "balanced") for D in (0, 8) for s in (101, 102, 103)]
    l.execute(jobs, "alternatives", int(sys.argv[1]))
