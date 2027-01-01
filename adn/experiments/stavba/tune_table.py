"""The table of weights taught by a teacher: only the values of the tables are trained, the addresses stay.

Start: the model with the table of weights K:KIND of weight_table.py (every row has K values, every weight an address).
Then the K values of every row are moved by gradient steps so that the model with the table gives the same
probabilities of the next word as the untouched model (the teacher) on training text: pieces of the WikiText-2 train
split and MMLU validation questions.  The addresses do not change, so the size does not change.
Measured before and after, on the same test questions and pieces as everything else (none of them is trained on).

Usage: tune_table.py DATA_DIR OUT_CSV PER_SUBJECT N_PIECES WORK_DIR MODEL K:KIND STEPS LR
       (one step = 8 pieces of text + 16 questions, about 4 thousand tokens, run three texts at a time)
"""

import csv, os, sys, time
import numpy as np
import torch as t
import adnr, weight_table

data, out, per_subject, n_pieces, work, name, variant = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6], sys.argv[7]
steps, lr = int(sys.argv[8]), float(sys.argv[9])
k, kind = variant.split(":")
k = int(k)
items, pieces = adnr.mmlu_items(data, per_subject), adnr.wikitext_pieces(data, n_pieces)
tok, teacher = adnr.load(name)
_, model = adnr.load(name)
stored = adnr.bill(model)[0]
folder = f"{work}/{name.split('/')[-1]}"
os.makedirs(folder, exist_ok=True)
bits = weight_table.apply(model, tok, data, k, kind, folder) * stored
for p in list(model.parameters()) + list(teacher.parameters()):
    p.requires_grad_(False)

# every weight matrix -> the values of its rows (rows x K), the addresses (rows x columns, one byte each)
slots, seen = [], set()
for p in model.parameters():
    if p.ndim != 2 or id(p) in seen:
        continue
    seen.add(id(p))
    w = p.data.float()
    cent, idx = t.full((w.shape[0], k), float("inf")), t.empty(w.shape, dtype=t.uint8)
    step = max(1, (1 << 24) // w.shape[1])
    for a in range(0, w.shape[0], step):
        s = w[a : a + step].sort(dim=1).values
        new = t.ones_like(s, dtype=t.bool)
        new[:, 1:] = s[:, 1:] != s[:, :-1]
        cent[a : a + step].scatter_(1, (new.cumsum(1) - 1).clamp(max=k - 1), s)
        idx[a : a + step] = t.searchsorted(cent[a : a + step].contiguous(), w[a : a + step].contiguous()).clamp(max=k - 1).to(t.uint8)
    cent[cent == float("inf")] = 0
    slot = dict(p=p, cent=cent, idx=idx, scale=w.std(1, keepdim=True).clamp(min=1e-8), delta=t.zeros(w.shape[0], k), grad=t.zeros(w.shape[0], k), step=step)
    slot["delta"].grad = t.zeros_like(slot["delta"])
    slots.append(slot)
    p.requires_grad_(True)
    del w
print(f"{len(slots)} matrices, {sum(s['cent'].numel() for s in slots)} table values to train", flush=True)


def place(check=False):
    """writes the weights the tables and addresses give into the model"""
    with t.no_grad():
        for s in slots:
            values = s["cent"] + s["scale"] * s["delta"]
            for a in range(0, len(values), s["step"]):
                w = values[a : a + s["step"]].gather(1, s["idx"][a : a + s["step"]].long()).to(s["p"].dtype)
                if check:
                    assert t.equal(w, s["p"].data[a : a + s["step"]]), "the table does not reproduce the weights"
                s["p"].data[a : a + s["step"]] = w


def collect():
    """the gradient of the weights -> the gradient of the table values (the sum over the weights that share a value)"""
    for s in slots:
        g = s["p"].grad
        for a in range(0, len(g), s["step"]):
            s["grad"][a : a + s["step"]].scatter_add_(1, s["idx"][a : a + s["step"]].long(), g[a : a + s["step"]].float())
        s["p"].grad = None


def measure(label, built):
    start = time.time()
    place()
    right, prob = adnr.mmlu(model, tok, items)
    b, size = adnr.bpb(model, tok, pieces)
    return label, right, prob, b, size, built, time.time() - start


place(check=True)
with t.no_grad():
    t_right, t_prob = adnr.mmlu(teacher, tok, items)
    t_b, t_size = adnr.bpb(teacher, tok, pieces)
results = [("exact", t_right, t_prob, t_b, t_size, 0, 0), measure(variant, 0)]
print(*[(r[0], round(100 * r[1].mean(), 2), round(r[3].sum() / r[4].sum(), 4)) for r in results], flush=True)

train_text = adnr.wikitext_pieces(data, 8000, split="train")
train_q = [p for _, p, _ in adnr.mmlu_items(data, 1000, split="validation")]
rng = np.random.default_rng(0)
opt = t.optim.Adam([s["delta"] for s in slots], lr=lr)
start = time.time()
for step in range(steps):
    for g in opt.param_groups:
        g["lr"] = lr * (1 - step / steps)
    texts = [train_text[i] for i in rng.integers(0, len(train_text), 8)] + [train_q[i] for i in rng.integers(0, len(train_q), 16)]
    seqs = [tok.encode(x, add_special_tokens=False) for x in texts]
    total, count = 0.0, 0
    for idx, x, n in adnr.batches(seqs, 3, tok.pad_token_id or 0):       # few texts at a time: the scores of all words on every position are big
        mask = t.arange(x.shape[1])[None] < n[:, None]
        with t.no_grad():
            target = adnr.run(teacher, x, n)[mask].float().softmax(-1)
            own = float((target * t.log(target.clamp(min=1e-30))).sum())
        loss = -(target * adnr.run(model, x, n)[mask].float().log_softmax(-1)).sum()
        loss.backward()
        collect()
        total, count = total + float(loss.detach()) + own, count + int(mask.sum())
        del target, loss
    for s in slots:
        s["delta"].grad.copy_(s["grad"] * s["scale"] / count)
        s["grad"].zero_()
    opt.step()
    place()
    if step % 5 == 0 or step == steps - 1:
        print(f"step {step} distance from the teacher {total / count:.4f} nats per token, {count} tokens, {time.time() - start:.0f}s", flush=True)
results.append(measure(variant + " taught", time.time() - start))

base = results[0]
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("model variant bits_per_weight megabytes questions correct_pct change_points ci95_points prob_correct bpb bpb_change_pct ci95_pct build_seconds seconds".split())
    for label, right, prob, b, size, built, took in results:
        d_right, d_bits = right - base[1], b - base[3]
        used = stored * 16 if label == "exact" else bits
        w.writerow([name, label, round(used / stored, 3), round(used / 8e6, 1), len(items), round(100 * right.mean(), 2), round(100 * d_right.mean(), 2),
                    round(196 * d_right.std(ddof=1) / np.sqrt(len(items)), 2) if label != "exact" else "", round(prob.mean(), 4), round(b.sum() / size.sum(), 4),
                    round(100 * d_bits.sum() / base[3].sum(), 2), round(196 * d_bits.std(ddof=1) * np.sqrt(len(pieces)) / base[3].sum(), 2) if label != "exact" else "",
                    round(built), round(took)])
        print(label, round(100 * right.mean(), 2), round(100 * d_right.mean(), 2), round(b.sum() / size.sum(), 4), round(100 * d_bits.sum() / base[3].sum(), 2), flush=True)
d = results[2][1] - results[1][1]
print("taught - not taught, points", round(100 * d.mean(), 2), "+-", round(196 * d.std(ddof=1) / np.sqrt(len(d)), 2))
