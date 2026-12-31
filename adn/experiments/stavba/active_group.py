"""A2: the active group on current public models, and whether fields of knowledge share it.

In every block the wide middle layer (88 % of the block's weights in these models) is computed only for a fraction of
its neurons; every other neuron gets its stored average value.  Who chooses the neurons to compute:
  o  oracle     the neurons that differ most from their average for this very token (needs the full computation first,
                so it saves nothing: it shows how small the group could be)
  s  static     the same neurons for every token (those that vary most on average) = a narrower network
  p  pointer    a small learned reader of the direction vector: the layer's input, scaled to unit length, goes through
                width/8 numbers and gives a score to every neuron; trained on TRAIN text to tell which neurons the oracle
                would pick for a quarter; costs about 5 % of the layer's multiplications.  The network itself is not changed.
                TRAIN text: TRAIN_PIECES pieces of the WikiText-2 train split and as many MMLU validation questions.
  f  field      the same neurons for every token of one MMLU subject (those that vary most on that subject's validation
                questions) = one group of weights per field of knowledge.  Scored on the questions only.
  g  gate       the middle layer of these models is a product: neuron = switch(x) * value(x), read out by output weights.
                The switches are computed for all neurons (a third of the layer's multiplications); they are the address:
                value and output are computed only for the neurons whose switch is most open (weighted by the usual size
                of their value and output weights).  Every other neuron gets switch(x) * its average value.
  O  oracle after the switches: like "g", but the neurons are picked knowing their true result (how small the group
                could be once the switches are known)
"Differs most" counts the size of the neuron's output weights.  Nothing in the network is trained.

Also written: OUT_fields.npz with, for every MMLU subject and two halves of its test questions, how much every neuron
varies; fields.py turns it into the map of which fields use the same neurons.

With the environment variable ADNR_TABLE=K:KIND:WORK_DIR the weights are first rewritten into the table of weights
(weight_table.py) and everything else (averages, pointer, scores) is done on the rewritten model: both parts together.
The row "all computed" is then the model with the table of weights alone.

Usage: active_group.py DATA_DIR OUT_CSV PER_SUBJECT N_PIECES MODEL MODES TRAIN_PIECES [FRACTIONS]   e.g. ... Qwen/Qwen2.5-0.5B ospf 600 0.5,0.25,0.125
"""

import csv, os, sys, time
import numpy as np
import torch as t
import adnr

data, out, per_subject, n_pieces, name, modes, train_pieces = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6], int(sys.argv[7])
fractions = [float(x) for x in sys.argv[8].split(",")] if len(sys.argv) > 8 else [0.5, 0.25, 0.125]
NAMES = {"o": "oracle", "s": "static", "p": "pointer", "f": "field", "g": "gate", "O": "oracle after gate"}
items, pieces = adnr.mmlu_items(data, per_subject), adnr.wikitext_pieces(data, n_pieces)
subjects = sorted({s for s, _, _ in items})
valid_items = adnr.mmlu_items(data, 1000, split="validation")
tok, model = adnr.load(name)
bits_per_weight = 16.0
if os.environ.get("ADNR_TABLE"):
    import weight_table
    k, kind, work = os.environ["ADNR_TABLE"].split(":")
    folder = f"{work}/{name.split('/')[-1]}"
    os.makedirs(folder, exist_ok=True)
    bits_per_weight = weight_table.apply(model, tok, data, k, kind, folder)
    print("table of weights", os.environ["ADNR_TABLE"], "bits per weight", round(bits_per_weight, 3), flush=True)
blocks = model.model.layers
L, width, inter = len(blocks), blocks[0].mlp.gate_proj.in_features, blocks[0].mlp.gate_proj.out_features
rank = width // 8
norm = [b.mlp.down_proj.weight.detach().float().norm(dim=0) for b in blocks]
state = {"mode": "full"}
gen = t.Generator().manual_seed(0)
reader = [[(t.randn(width, rank, generator=gen) / width**0.5).requires_grad_(), t.zeros(rank, requires_grad=True),
           (t.randn(rank, inter, generator=gen) / rank**0.5).requires_grad_(), t.zeros(inter, requires_grad=True)] for _ in blocks]
opt = t.optim.Adam([p for r in reader for p in r], lr=2e-3)


def score(layer, x):
    a, a0, b, b0 = reader[layer]
    x = x.float()
    return t.relu(x / x.pow(2).mean(-1, keepdim=True).sqrt().clamp(min=1e-6) @ a + a0) @ b + b0


def before(layer):
    def f(module, args):
        state["x"] = args[0]
    return f


def keep(what):
    def f(module, args, result):
        state[what] = result
    return f


def middle(layer):
    def f(module, args):
        mode, h = state["mode"], args[0]
        if mode == "full":
            return None
        real = t.arange(h.shape[1])[None] < state["len"][:, None]
        if mode == "mean":
            up = state["up"][real].float()
            state["sum"][layer] += h[real].float().sum(0)
            state["up_sum"][layer] += up.sum(0)
            state["up_sq"][layer] += up.pow(2).sum(0)
            state["n"][layer] += int(real.sum())
            return None
        if mode in "gO":  # the switches are known; the other neurons get switch * average value
            switch = module_act(state["gate"].float())
            base = switch * state["up_mean"][layer]
            pick = switch.abs() * state["up_rms"][layer] * norm[layer] if mode == "g" else (h.float() - base).abs() * norm[layer]
            mask = t.zeros_like(pick).scatter_(-1, pick.topk(round(state["fraction"] * inter), dim=-1).indices, 1.0)
            return ((base + mask * (h.float() - base)).to(h.dtype),)
        base = state["mean"][layer]
        imp = (h.float() - base).abs() * norm[layer]
        if mode == "learn":
            v, x = imp[real], state["x"][real]
            state["vary"][layer] += v.sum(0)
            if "p" not in modes:
                return None
            target = (v >= v.kthvalue(inter - inter // 4 + 1, dim=-1, keepdim=True).values).float()
            with t.enable_grad():
                s = score(layer, x)
                loss = t.nn.functional.binary_cross_entropy_with_logits(s, target)
                loss.backward()
            state["hit"][layer] += float((target.gather(-1, s.topk(inter // 4, dim=-1).indices)).mean())
            return None
        if mode == "profile":  # how much every neuron varies, per group of items (subject x half, or subject)
            group = state["group"][state["items"]]
            for g in group.unique():
                rows = real & (group == g)[:, None]
                state["profile"][int(g), layer] += imp[rows].sum(0)
                if layer == 0:
                    state["profile_n"][int(g)] += int(rows.sum())
            return None
        k = round(state["fraction"] * inter)
        if k == 0:
            return (base.to(h.dtype).expand_as(h),)
        if mode == "o":
            pick = imp
        elif mode == "s":
            pick = state["vary"][layer].expand_as(imp)
        elif mode == "p":
            pick = score(layer, state["x"])
        else:
            pick = state["field"][state["subject"][state["items"]], layer][:, None, :].expand_as(imp)
        mask = t.zeros_like(imp).scatter_(-1, pick.topk(k, dim=-1).indices, 1.0)
        return ((base + mask * (h.float() - base)).to(h.dtype),)
    return f


module_act = blocks[0].mlp.act_fn
for layer, b in enumerate(blocks):
    b.mlp.gate_proj.register_forward_hook(keep("gate"))
    b.mlp.up_proj.register_forward_hook(keep("up"))
    b.mlp.register_forward_pre_hook(before(layer))
    b.mlp.down_proj.register_forward_pre_hook(middle(layer))


def sweep(texts, batch=8, shuffle=False):
    seqs = [tok.encode(x, add_special_tokens=False) for x in texts]
    todo = list(adnr.batches(seqs, batch, tok.pad_token_id or 0))  # batches of similar length ...
    for i in np.random.default_rng(0).permutation(len(todo)) if shuffle else range(len(todo)):  # ... in mixed order
        idx, x, n = todo[i]
        with t.no_grad():
            adnr.run(model, x, n, state, t.tensor(idx.copy()))
        yield


start = time.time()
train = adnr.wikitext_pieces(data, train_pieces, split="train")
prompts = [p for _, p, _ in valid_items]
state.update(mode="mean", sum=[t.zeros(inter) for _ in blocks], up_sum=[t.zeros(inter) for _ in blocks], up_sq=[t.zeros(inter) for _ in blocks], n=[0] * L)
for _ in sweep(train[:: max(1, len(train) // 40)] + prompts[::12]):
    pass
state["mean"] = [s / n for s, n in zip(state["sum"], state["n"])]
state["up_mean"] = [s / n for s, n in zip(state["up_sum"], state["n"])]
state["up_rms"] = [(s / n).sqrt() for s, n in zip(state["up_sq"], state["n"])]
texts = train + prompts[:: max(1, len(prompts) // train_pieces)]
if "p" not in modes:
    texts = texts[::8]
state.update(mode="learn", vary=[t.zeros(inter) for _ in blocks], hit=[0.0] * L)
steps = len(range(0, len(texts), 8))
for step, _ in enumerate(sweep(texts, shuffle=True)):
    for g in opt.param_groups:
        g["lr"] = 2e-3 * (1 - step / steps) + 1e-4
    opt.step()
    opt.zero_grad()
    if "p" in modes and (step % 20 == 19 or step == steps - 1):
        print(f"learn step {step + 1}/{steps}  share of the oracle's quarter found by the pointer: {np.mean(state['hit']) / 20:.3f}  {time.time() - start:.0f}s", flush=True)
        state["hit"] = [0.0] * L
for r in reader:
    for p in r:
        p.requires_grad_(False)

# how much every neuron varies per subject: validation questions -> the group of weights of a field; test halves -> the map
subject_of = {s: i for i, s in enumerate(subjects)}
if "f" not in modes:
    prompts = []
state.update(mode="profile", group=t.tensor([subject_of[s] for s, _, _ in valid_items]), profile=t.zeros(len(subjects), L, inter), profile_n=t.zeros(len(subjects)))
for _ in sweep(prompts):
    pass
state["field"] = state["profile"] / state["profile_n"][:, None, None]
half = np.zeros(len(items), dtype=int)
for s in subjects:
    mine = [i for i, it in enumerate(items) if it[0] == s]
    half[mine[len(mine) // 2 :]] = 1
state.update(group=t.tensor([2 * subject_of[it[0]] + half[i] for i, it in enumerate(items)]), profile=t.zeros(2 * len(subjects), L, inter), profile_n=t.zeros(2 * len(subjects)))
for _ in sweep([p for _, p, _ in items] if "f" in modes else []):
    pass
if "f" in modes:
    np.savez_compressed(out.replace(".csv", "_fields.npz"), subjects=np.array(subjects), valid=state["field"].numpy().astype(np.float16),
                        halves=(state["profile"] / state["profile_n"][:, None, None]).numpy().astype(np.float16))
state["subject"] = t.tensor([subject_of[s] for s, _, _ in items])
print(f"prepared {time.time() - start:.0f}s", flush=True)

stored, madds, block_w = adnr.bill(model)
mlp_w = 3 * width * inter * L
rows, base = [], None
for mode, fraction in [("full", 1.0)] + [(m, f) for m in modes for f in fractions]:
    start = time.time()
    state.update(mode=mode, fraction=fraction)
    right, prob = adnr.mmlu(model, tok, items, state)
    if mode == "f":
        b, size = base[1], base[2]
    else:
        b, size = adnr.bpb(model, tok, pieces, state)
    if base is None:
        base = (right, b, size)
    d_right, d_bits = right - base[0], b - base[1]
    cost = madds - mlp_w * (1 - fraction) * (2 / 3 if mode in "gO" else 1) + (L * rank * (width + inter) if mode == "p" else 0)
    extra = L * (rank * (width + inter) + rank + inter) * 16 if mode == "p" else 0  # the pointer's own numbers, 16 bits each
    rows.append([name, NAMES.get(mode, "all computed"), fraction, round(cost / madds, 3), round((stored * bits_per_weight + extra) / 8e6, 1), len(items), round(100 * right.mean(), 2), round(100 * d_right.mean(), 2),
                 round(196 * d_right.std(ddof=1) / np.sqrt(len(items)), 2) if mode != "full" else "", round(prob.mean(), 4),
                 "" if mode == "f" else round(b.sum() / size.sum(), 4), "" if mode == "f" else round(100 * d_bits.sum() / base[1].sum(), 2),
                 "" if mode in ("f", "full") else round(196 * d_bits.std(ddof=1) * np.sqrt(len(pieces)) / base[1].sum(), 2), round(time.time() - start)])
    print(*rows[-1], flush=True)
    np.savez(out.replace(".csv", f"_{NAMES.get(mode, 'all')}_{fraction}.npz"), right=right, prob=prob, bits=b, size=size)
    with open(out, "w") as f:
        w = csv.writer(f)
        w.writerow("model who_chooses fraction_computed madds_vs_full megabytes questions correct_pct change_points ci95_points prob_correct bpb bpb_change_pct ci95_pct seconds".split())
        w.writerows(rows)
