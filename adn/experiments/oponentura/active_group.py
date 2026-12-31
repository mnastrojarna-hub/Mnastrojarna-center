"""How small is the group of weights one computation really needs, and can a table say which group and what the rest is?

In every block of a pretrained GPT-2 the wide middle layer (4 x width neurons, two thirds of the block's weights) is
computed only for a fraction of its neurons; every other neuron gets a stored number instead of a computed one.
  o  oracle, common value : computed = the neurons that differ most from their usual value for this very token
                            (needs the full computation first, so it saves nothing: it shows how small the group is);
                            the rest = each neuron's average value over all tokens
  s  static, common value : computed = the same neurons for every token (the most variable ones) = a narrower network
  T  oracle, table value  : like "o", but the rest = the neuron's average value for the CURRENT TOKEN, read from a table
  t  table, table value   : computed = the neurons the table marks as most variable for the current token; the rest from
                            the table.  With fraction 0 the whole middle layer is replaced by one table look-up.
  D  oracle, direction value : like "T", but the table is addressed by the DIRECTION of the layer's input vector
                            (signs of 12 random projections of the centred input = one of 4096 addresses per layer)
  d  direction, direction value : computed = the neurons that table marks as most variable for this direction
  R  low rank, table value : computed = the neurons a cheap estimate expects to differ most from the token's stored
                            value; the estimate projects the input direction to width/8 numbers (best rank-width/8
                            copy of the layer's input weights, no training) and costs about 8 % of the multiplications
                            of the middle layer (input and output weights together)
The tables (average and spread of every neuron for every token or direction) are filled from N_TRAIN training windows;
an address seen n times is pulled towards the common value with weight 1/(n+1).  Nothing is trained.
The size of a neuron's output weights is part of "differs most".

Scored on the first N_TEST windows of R11: 32 bytes given, the next 65 scored (bits per byte).

Usage: active_group.py LM_PY AGNEWS_DIR R11_DIR OUT_DIR N_TEST MODEL:MODES:N_TRAIN[:FRACTIONS] [...]
       e.g. gpt2:osTt:5000   or   gpt2-large:o:300:0.25,0.125
"""

import csv, importlib.util, sys, time
from pathlib import Path
import numpy as np
import torch as t
from transformers import AutoModelForCausalLM

here = Path(__file__).parent
jobs, sys.argv = [a.split(":") for a in sys.argv[6:]], sys.argv[:6]  # llm_raster.py then prepares the windows only
spec = importlib.util.spec_from_file_location("llm_raster", here / "llm_raster.py")
lr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lr)
FRACTIONS, BOS = (0.5, 0.25, 0.125, 0.0625, 0.0), lr.BOS
NAMES = {"o": "oracle, common value", "s": "static, common value", "T": "oracle, table value", "t": "table, table value",
         "D": "oracle, direction value", "d": "direction, direction value", "R": "low rank, table value"}
SAME_AT_ZERO, BITS = {"o": "s", "T": "t", "D": "d", "R": "t"}, 12
state = {}


def batches(seqs):
    by_len = np.argsort([len(s) for s in seqs])
    for a in range(0, len(seqs), 48):
        idx = by_len[a : a + 48]
        x = t.full((len(idx), max(len(seqs[i]) for i in idx)), BOS)
        for r, i in enumerate(idx):
            x[r, : len(seqs[i])] = t.tensor(seqs[i])
        yield idx, x, t.tensor([len(seqs[i]) for i in idx])


def before(layer):
    """Sees the input vector of the middle layer: its average (mode "centre"), its direction address, the vector itself."""
    def f(module, args):
        h = args[0]
        if state["mode"] == "centre":
            valid = t.arange(h.shape[1])[None] < state["len"][:, None]
            state["centre"][layer] += h[valid].sum(0)
            state["centre_n"][layer] += int(valid.sum())
        elif state["by_direction"]:
            state["dkey"][layer] = ((((h - state["centre"][layer]) @ state["proj"][layer]) > 0) * state["pow"]).sum(-1)
        state["h"] = h
    return f


def hook(layer):
    def f(module, inputs, out):
        mode = state["mode"]
        if mode in ("full", "centre"):
            return out
        if mode == "collect":
            valid = (t.arange(out.shape[1])[None] < state["len"][:, None]).flatten()
            key, a = state["key"].flatten()[valid], out.flatten(0, 1)[valid]
            state["mean"][layer].index_add_(0, key, a)
            state["spread"][layer].index_add_(0, key, a * a)
            if layer == 0:
                state["count"].index_add_(0, key, t.ones(len(key)))
            if state["by_direction"]:
                key = state["dkey"][layer].flatten()[valid]
                state["dmean"][layer].index_add_(0, key, a)
                state["dspread"][layer].index_add_(0, key, a * a)
                state["dcount"][layer].index_add_(0, key, t.ones(len(key)))
            return out
        if mode in "Dd":
            row, mean, spread = state["dkey"][layer], state["dmean"][layer], state["dspread"][layer]
        else:
            row = state["key"] if mode in "TtR" else t.zeros_like(state["key"]) + state["common"]
            mean, spread = state["mean"][layer], state["spread"][layer]
        base = mean[row]
        k = round(state["fraction"] * out.shape[-1])
        if k == 0:
            return base
        if mode in "oTD":
            imp = (out - base).abs()
        elif mode == "R":
            imp = (module.forward((state["h"] @ state["low_a"][layer]) @ state["low_b"][layer] + state["bias"][layer]) - base).abs()
        else:
            imp = spread[row]
        mask = t.zeros_like(out).scatter_(-1, (imp * state["norm"][layer]).topk(k, dim=-1).indices, 1.0)
        return base + mask * (out - base)
    return f


def finish(means, spreads, counts):
    """Sums -> average and spread of every neuron at every address, pulled towards the common value."""
    for m, s, n in zip(means, spreads, counts):
        g1, g2 = m.sum(0) / n.sum(), s.sum(0) / n.sum()
        m.add_(g1).div_(n[:, None] + 1)
        s.add_(g2).div_(n[:, None] + 1).sub_(m * m).clamp_(min=0).sqrt_()


def tail(model, seqs):
    """Bits of bytes 33..97 of every window."""
    res = [None] * len(seqs)
    with t.inference_mode():
        for idx, x, n in batches(seqs):
            state["key"], state["len"] = state["remap"][x], n
            lp = model(x).logits[:, :-1].log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1)
            for r, i in enumerate(idx):
                res[i] = lp[r, : len(seqs[i]) - 1].double().exp().numpy()
    return lr.per_window(-np.log2(np.concatenate(res)), seqs)[1]


rows = []
for name, modes, n_train, *only in jobs:
    start, wanted = time.time(), [float(x) for x in only[0].split(",")] if only else FRACTIONS
    model = AutoModelForCausalLM.from_pretrained(name).eval()
    blocks = model.transformer.h
    for layer, b in enumerate(blocks):
        b.mlp.act.register_forward_hook(hook(layer))
        b.mlp.register_forward_pre_hook(before(layer))
    train = lr.train_seqs[: int(n_train)]
    by_token, by_direction = any(m in modes for m in "TtR"), any(m in modes for m in "Dd")
    seen = np.unique(np.concatenate(train)).astype(np.int64) if by_token else np.zeros(0, dtype=np.int64)
    remap = t.full((lr.V,), len(seen))  # the last row = the common value, also used for tokens not seen in N_TRAIN
    remap[t.tensor(seen)] = t.arange(len(seen))
    width = blocks[0].mlp.c_proj.weight.shape[0]
    state.update(remap=t.full((lr.V,), len(seen)) if not by_token else remap, common=len(seen), mode="collect", count=t.zeros(len(seen) + 1),
                 norm=[b.mlp.c_proj.weight.detach().norm(dim=1) for b in blocks],
                 mean=[t.zeros(len(seen) + 1, width) for _ in blocks], spread=[t.zeros(len(seen) + 1, width) for _ in blocks])
    d_in, gen = blocks[0].mlp.c_fc.weight.shape[0], t.Generator().manual_seed(1)
    state.update(by_direction=by_direction, dkey=[None] * len(blocks), pow=2 ** t.arange(BITS))
    if by_direction:
        state.update(mode="centre", centre=[t.zeros(d_in) for _ in blocks], centre_n=[0] * len(blocks))
        tail(model, train[:300])
        state.update(mode="collect", centre=[c / n for c, n in zip(state["centre"], state["centre_n"])],
                     proj=[t.randn(d_in, BITS, generator=gen) for _ in blocks], dcount=[t.zeros(2**BITS + 1) for _ in blocks],
                     dmean=[t.zeros(2**BITS + 1, width) for _ in blocks], dspread=[t.zeros(2**BITS + 1, width) for _ in blocks])
    if "R" in modes:
        low = [t.linalg.svd(b.mlp.c_fc.weight.detach(), full_matrices=False) for b in blocks]
        state.update(low_a=[u[:, : d_in // 8] * sv[: d_in // 8] for u, sv, _ in low], low_b=[vh[: d_in // 8] for _, _, vh in low],
                     bias=[b.mlp.c_fc.bias.detach() for b in blocks])
    tail(model, train)
    finish(state["mean"], state["spread"], [state["count"]] * len(blocks))
    if by_direction:
        finish(state["dmean"], state["dspread"], state["dcount"])
    unseen = round(float(np.mean([int(remap[tok]) == len(seen) for s in lr.test_seqs for tok in s[:-1]])), 4) if by_token else ""
    state["mode"] = "full"
    full = tail(model, lr.test_seqs)
    params = sum(p.numel() for p in model.parameters())
    rows.append([name, params, "all computed", 1.0, len(full), round(full.mean() / 65, 4), "", "", "", n_train, ""])
    print(*rows[-1], f"{time.time() - start:.0f}s", flush=True)
    for mode in modes:
        for fraction in FRACTIONS:
            if fraction not in wanted or (fraction == 0 and (mode == "R" or SAME_AT_ZERO.get(mode, "-") in modes)):
                continue  # with nothing computed the way of choosing does not matter
            state["mode"], state["fraction"] = mode, fraction
            d = tail(model, lr.test_seqs) - full
            half = 1.96 * d.std(ddof=1) / np.sqrt(len(d))
            rows.append([name, params, NAMES[mode], fraction, len(full), round((full + d).mean() / 65, 4),
                         *[round(100 * float(v) / full.mean(), 2) for v in (d.mean(), d.mean() - half, d.mean() + half)], n_train, unseen if mode in "TtR" else ""])
            print(*rows[-1], f"{time.time() - start:.0f}s", flush=True)
            with open(Path(sys.argv[4]) / "active_group.csv", "w") as f:
                c = csv.writer(f)
                c.writerow("model params computed_neurons fraction_computed windows tail_bpb loss_pct ci95_low ci95_high train_windows_for_tables share_of_test_tokens_not_in_table".split())
                c.writerows(rows)
    for key in ("mean", "spread", "dmean", "dspread", "low_a", "low_b"):
        state.pop(key, None)
    del model
