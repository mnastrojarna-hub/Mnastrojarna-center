"""Depth as needed: how many of its layers does a model need for a question?

Three things on the MMLU questions of the yardstick, nothing is trained:
  exit     the answer read after layer L (the direction vector there, put through the last normalisation and the output
           layer): share of correct answers for every L, and how often it already is the answer of the whole model
  oracle   the earliest layer from which the answer stays the answer of the whole model: the mean share of layers a
           question needs, if somebody knew when to stop (the ceiling of stopping early without training)
  sure     stopping at the first of a few layers where the highest of the four probabilities passes a threshold; the
           threshold is chosen on even questions and scored on odd ones and the other way round (lowest bill that
           keeps the whole model's share of correct answers, or that share minus 2 points)
  cut      a whole run of N layers is left out for every question.  The run is the one over which the direction vector
           turns the least (measured on MMLU validation questions), as in arXiv:2403.17887.
The bill of a stop at layer L is L / all layers of the blocks, the output layer is paid once.  Looking at how sure
the model is at a stop is counted as free (for these questions it needs four rows of the output layer), so "sure" is
the favourable case.

Usage: depth.py DATA_DIR OUT_CSV PER_SUBJECT MODEL N[,N...]
"""

import csv, sys, time
import numpy as np
import torch as t
import adnr

data, out, per_subject, name = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
cuts = [int(x) for x in sys.argv[5].split(",")]
tok, model = adnr.load(name)
items = adnr.mmlu_items(data, per_subject)
layers = model.model.layers
depth = len(layers)
letters = t.tensor([tok.encode(" " + l, add_special_tokens=False)[0] for l in adnr.LETTERS])
answer = np.array([a for _, _, a in items])
stored, madds, blocks = adnr.bill(model)
head_share = (madds - blocks) / madds  # the output layer's share of the multiply-adds


grab = []
hooks = [layers[0].register_forward_pre_hook(lambda m, a, k: grab.append(a[0] if a else k["hidden_states"]), with_kwargs=True)]
hooks += [l.register_forward_hook(lambda m, a, o: grab.append(o[0] if isinstance(o, tuple) else o)) for l in layers]


def last_vectors(prompts):
    """-> the direction vector at the last position before the first layer and after every layer (questions x (layers + 1) x width)."""
    seqs, res = [tok.encode(p) for p in prompts], [None] * len(prompts)
    with t.inference_mode():
        for idx, x, n in adnr.batches(seqs, 8, tok.pad_token_id or 0):
            grab.clear()
            model.model(input_ids=x, attention_mask=(t.arange(x.shape[1])[None] < n[:, None]).long())
            v = t.stack([h[t.arange(len(idx)), n - 1] for h in grab], 1)
            for r, i in enumerate(idx):
                res[i] = v[r]
    grab.clear()
    return t.stack(res)


start = time.time()
rows = []
v = last_vectors([p for _, p, _ in items])
cal = last_vectors([p for _, p, _ in adnr.mmlu_items(data, 3, split="validation")]).float()
for h in hooks:
    h.remove()
with t.inference_mode():
    probs = model.lm_head(model.model.norm(v))[..., letters].float().softmax(-1).numpy()  # questions x (layers + 1) x 4
choice = probs.argmax(-1)
whole = choice[:, -1]
right = (choice == answer[:, None]).astype(float)
base = 100 * right[:, -1].mean()
bill = lambda l: (1 - head_share) * l / depth + head_share
for l in range(1, depth + 1):
    rows.append([name, "exit", l, round(bill(l), 3), round(100 * right[:, l].mean(), 2), round(100 * (choice[:, l] == whole).mean(), 2), ""])
stays = (choice == whole[:, None])[:, ::-1].cumprod(1)[:, ::-1]      # from layer l on the answer is the final one
need = stays.argmax(1)                                               # earliest such layer
rows.append([name, "oracle", round(float(need.mean()), 2), round(float(np.mean([bill(l) for l in need])), 3), round(base, 2), 100.0,
             "share of questions settled by half of the layers %.1f" % (100 * (need <= depth // 2).mean())])
print(*rows[-1], flush=True)
stops = [l for l in range(depth // 4, depth, max(1, depth // 12))]   # layers where a stop is allowed
sure = probs.max(-1)
n = len(items)
halves = [np.arange(0, n, 2), np.arange(1, n, 2)]


def stop_run(th, idx):
    ended = np.full(len(idx), depth)
    open_ = np.ones(len(idx), dtype=bool)
    for l in stops:
        stop = open_ & (sure[idx, l] >= th)
        ended[stop] = l
        open_ &= ~stop
    return right[idx, ended], (1 - head_share) * ended / depth + head_share


for goal, slack in (("match", 0.0), ("minus2", 2.0)):
    got_right, got_bill, chosen = np.zeros(n), np.zeros(n), []
    for fit, test in (halves, halves[::-1]):
        best = None
        for th in np.linspace(0.3, 1.01, 72):
            r, b = stop_run(th, fit)
            if 100 * r.mean() >= 100 * right[fit, -1].mean() - slack and (best is None or b.mean() < best[0]):
                best = (b.mean(), th)
        chosen.append(best[1])
        got_right[test], got_bill[test] = stop_run(best[1], test)
    d = got_right - right[:, -1]
    rows.append([name, f"sure {goal}", "", round(float(got_bill.mean()), 3), round(100 * got_right.mean(), 2), "",
                 f"change {100 * d.mean():.2f} +- {196 * d.std(ddof=1) / np.sqrt(n):.2f} points, thresholds " + " ".join(f"{x:.2f}" for x in chosen)])
    print(*rows[-1], flush=True)

# leaving out a run of layers for every question
unit = cal / cal.norm(dim=-1, keepdim=True)
for width in cuts:
    turn = [float(t.arccos((unit[:, s] * unit[:, s + width]).sum(-1).clamp(-1, 1)).mean()) for s in range(0, depth - width + 1)]
    s = int(np.argmin(turn[:-1])) if len(turn) > 1 else 0           # the very last layers are kept: they prepare the output
    kept = t.nn.ModuleList([l for i, l in enumerate(layers) if not s <= i < s + width])
    model.model.layers = kept
    r, _ = adnr.mmlu(model, tok, items)
    model.model.layers = layers
    d = r - right[:, -1]
    rows.append([name, "cut", width, round(bill(depth - width), 3), round(100 * r.mean(), 2), "",
                 f"layers {s}..{s + width - 1} left out, turn {turn[s]:.3f} rad, change {100 * d.mean():.2f} +- {196 * d.std(ddof=1) / np.sqrt(n):.2f} points"])
    print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("model what layers bill_vs_whole correct_pct same_answer_as_whole_pct note".split())
    w.writerows(rows)
print(f"{name} whole {base:.2f} % in {time.time() - start:.0f}s")
