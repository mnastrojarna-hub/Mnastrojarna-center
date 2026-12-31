"""Reviewer controls for ADN R09. Reuses Codex's lm.py unchanged (model, data, training loop, scoring).

Extra modes, all built on the same base initialisation as `small` (extra parts are created after the base):
  gelu   small + plain parallel branch d -> h -> d (GELU), same position and ~same parameter count as the routed adapter, no routing
  const  ADN adapter whose router sees a constant input, i.e. one fixed learned gate per block (no input-dependent routing)
  loop0  small Transformer applied twice (two passes), no adapter
  soft   ADN adapter with a continuous gate: softmax over all 16 directions instead of picking the top 2
         (same parameters and initialisation as `adn`; test T1 of docs/02-plan.md)
Usage:
  ctrl.py LM_PY DATA_DIR d n steps seeds mode [extra_records batch]
With extra_records > 0 the training set is extended by that many further AG News train records
(one 97-byte window each, disjoint from R09 val/test), and batch overrides lm.B.
"""

import importlib.util, json, random, sys
import torch as t
from torch import nn
import torch.nn.functional as F

spec = importlib.util.spec_from_file_location("lm", sys.argv[1])
lm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lm)

_forward = lm.Block.forward


def forward(self, x):
    extra = getattr(self, "extra", None)
    const = getattr(self, "const", False)
    soft = getattr(self, "soft", False)
    if extra is None and not const and not soft:
        return _forward(self, x)
    b, l, d = x.shape
    q, k, v = self.qkv(self.norm(x)).view(b, l, 3, d // 32, 32).permute(2, 0, 3, 1, 4).unbind()
    y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
    x = x + self.proj(y.transpose(1, 2).reshape(b, l, d))
    z = self.ln(x)
    x = x + self.ff(z)
    if extra is not None:
        x = x + extra(z)
    if soft:
        x = x + self.up(self.down(z) * (self.route(z).softmax(-1) @ self.mix))
    if const:
        v, i = self.route(t.ones_like(z)).topk(2, -1)
        gate = (self.mix[i] * v.softmax(-1).unsqueeze(-1)).sum(-2)
        x = x + self.up(self.down(z) * gate)
    return x


lm.Block.forward = forward
Base = lm.LM


class LM(Base):
    def __init__(self, d, depth, mode):
        super().__init__(d, depth, {"gelu": "small", "loop0": "small", "const": "adn", "soft": "adn"}.get(mode, mode))
        if mode == "gelu":
            h = round((16 * d + 16 + 16 * 32 + 2 * 32 * d) / (2 * d))  # match adapter parameter count
            for block in self.blocks:
                block.extra = nn.Sequential(nn.Linear(d, h, bias=False), nn.GELU(), nn.Linear(h, d, bias=False))
        if mode == "const":
            for block in self.blocks:
                block.const = True
        if mode == "soft":
            for block in self.blocks:
                block.soft = True
        if mode == "loop0":
            self.passes = 2


lm.LM = LM

if __name__ == "__main__":
    folder, d, n, steps, seeds, mode = sys.argv[2:8]
    extra = int(sys.argv[8]) if len(sys.argv) > 8 else 0
    if len(sys.argv) > 9:
        lm.B = int(sys.argv[9])
    print("CPU threads", t.get_num_threads(), t.__version__, "B", lm.B, flush=True)
    tr, val, te = lm.data(folder)
    if extra:
        import csv
        from pathlib import Path

        with (Path(folder) / "train.csv").open(encoding="utf8") as f:
            rec = [(a + " " + b).encode() for _, a, b in csv.reader(f)]
        rng = random.Random(9001)
        rng.shuffle(rec)  # same order as lm.data(): records 0..9999 are R09's val/train
        rng2 = random.Random(4242)
        held = set(map(bytes, t.cat([val, te]).byte().tolist()))
        chunks = []
        for r in rec[10000 : 10000 + extra]:
            i = rng2.randrange(len(r) - lm.L)
            w = r[i : i + lm.L + 1]
            if w not in held:
                chunks.append(w)
        more = t.frombuffer(bytearray(b"".join(chunks)), dtype=t.uint8).reshape(-1, lm.L + 1).long()
        tr = t.cat([tr, more])
        print("train windows", len(tr), flush=True)
    for seed in range(901, 901 + int(seeds)):
        res = lm.run((tr, val, te), int(d), int(n), int(steps), mode, seed)
