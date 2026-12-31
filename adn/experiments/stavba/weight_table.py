"""A1: the table of weights on current public models.

Every weight matrix (the word table included) is rewritten so that each row holds only K different values:
a small table of K numbers per row and, for every weight, the address of one of them (log2 K bits).
  plain        the K values are fitted to the weights alone (1-D k-means per row, started from an even grid between the
               smallest and the largest weight so that the few large weights keep values of their own)
  weighted     an error on a weight counts as much as its input is used: input j gets the weight mean(x_j^2)
  compensated  weighted + the error made on one weight is made up for on the weights not yet rewritten in the same row,
               using how the inputs of the matrix go together (GPTQ, arXiv:2210.17323, with the per-row table)
  even         the ordinary way, for comparison: K evenly spaced values between the smallest and the largest weight of
               the row (two numbers per row instead of a table)
  even-compensated   the same with the error made up for as above (this is the usual GPTQ)
The input statistics come from CALIB text: 32 pieces of the WikiText-2 train split and one MMLU validation question per
subject, run through the untouched model.  Nothing is trained.  The exact model is measured first and every variant is
compared with it on the same questions and pieces.

Usage: weight_table.py DATA_DIR OUT_CSV PER_SUBJECT N_PIECES WORK_DIR MODEL VARIANT [...]
       VARIANT = K:plain | K:weighted | K:compensated | K:even | K:even-compensated      (WORK_DIR gets the input statistics, about 4 x inputs^2 bytes per matrix)
"""

import csv, os, sys, time
import numpy as np
import torch as t
import adnr

LEADER = {"k_proj": "q_proj", "v_proj": "q_proj", "up_proj": "gate_proj"}  # layers that read the same input


def linears(model):
    """-> [(name, layer, name of the layer whose input statistics it shares)] in the order of the forward pass."""
    out = []
    for name, m in model.named_modules():
        if isinstance(m, t.nn.Linear):
            head, _, leaf = name.rpartition(".")
            out.append((name, m, (head + "." if head else "") + LEADER.get(leaf, leaf)))
    return out


def statistics(model, tok, texts, folder, full, budget=3e9):
    """Saves the input statistics of every Linear layer (one file per distinct input) into `folder`:
    mean(x x^T) as NAME.npy if `full`, else only mean(x_j^2) as NAME.diag.npy."""
    layers = dict((lead, m) for name, m, lead in linears(model) if name == lead)
    if not full:
        todo = [n for n in layers if not os.path.exists(f"{folder}/{n}.diag.npy") and not os.path.exists(f"{folder}/{n}.npy")]
        acc, count, hooks, state = {n: t.zeros(layers[n].in_features, dtype=t.float64) for n in todo}, {n: 0 for n in todo}, [], {}

        def light(n):
            def f(module, args):
                x = args[0]
                x = x[t.arange(x.shape[1])[None] < state["len"][:, None]].float()
                acc[n] += x.pow(2).sum(0)
                count[n] += len(x)
            return f

        for n in todo:
            hooks.append(layers[n].register_forward_pre_hook(light(n)))
        if todo:
            with t.inference_mode():
                for _, x, n in adnr.batches([tok.encode(x, add_special_tokens=False) for x in texts], 8, tok.pad_token_id or 0):
                    adnr.run(model, x, n, state)
        for h in hooks:
            h.remove()
        for n in todo:
            np.save(f"{folder}/{n}.diag.npy", (acc[n] / count[n]).float().numpy())
        return
    todo = [n for n in layers if not os.path.exists(f"{folder}/{n}.npy")]
    seqs, state = [tok.encode(x, add_special_tokens=False) for x in texts], {}
    while todo:
        group, used = [], 0
        while todo and (not group or used + 4 * layers[todo[0]].in_features ** 2 <= budget):
            used += 4 * layers[todo[0]].in_features ** 2
            group.append(todo.pop(0))
        acc, count, hooks = {n: t.zeros(layers[n].in_features, layers[n].in_features) for n in group}, {n: 0 for n in group}, []

        def hook(n):
            def f(module, args):
                x = args[0]
                x = x[t.arange(x.shape[1])[None] < state["len"][:, None]].float()
                acc[n].addmm_(x.T, x)
                count[n] += len(x)
            return f

        for n in group:
            hooks.append(layers[n].register_forward_pre_hook(hook(n)))
        with t.inference_mode():
            for _, x, n in adnr.batches(seqs, 8, tok.pad_token_id or 0):
                adnr.run(model, x, n, state)
        for h in hooks:
            h.remove()
        for n in group:
            np.save(f"{folder}/{n}.npy", (acc[n] / count[n]).numpy())


def fit(w, k, col_weight=None, iters=15, chunk=1 << 26):
    """-> the k table values of every row, sorted (rows x k)."""
    out = t.empty(w.shape[0], k)
    step = max(1, chunk // w.shape[1])
    cw = t.ones(w.shape[1]) if col_weight is None else col_weight.clamp(min=float(col_weight.mean()) * 1e-6)
    for a in range(0, w.shape[0], step):
        x = w[a : a + step]
        lo, hi = x.min(1, keepdim=True).values, x.max(1, keepdim=True).values
        cent = lo + (hi - lo) * (t.arange(k) + 0.5) / k
        wx, ww = x * cw, cw.expand_as(x)
        for _ in range(iters):
            idx = t.searchsorted(((cent[:, 1:] + cent[:, :-1]) / 2).contiguous(), x)
            den = t.zeros_like(cent).scatter_add_(1, idx, ww)
            cent = t.where(den > 0, t.zeros_like(cent).scatter_add_(1, idx, wx) / den.clamp(min=1e-30), cent).sort(dim=1).values
        out[a : a + step] = cent
    return out


def even(w, k):
    lo, hi = w.min(1, keepdim=True).values, w.max(1, keepdim=True).values
    return lo + (hi - lo) * t.arange(k) / (k - 1)


def nearest(w, cent, chunk=1 << 26):
    out, step = t.empty_like(w), max(1, chunk // w.shape[1])
    for a in range(0, w.shape[0], step):
        c = cent[a : a + step]
        out[a : a + step] = c.gather(1, t.searchsorted(((c[:, 1:] + c[:, :-1]) / 2).contiguous(), w[a : a + step]))
    return out


def compensated(w, cent, h, block=128, damp=0.01):
    """Rewrites the columns left to right; the error of each column is spread over the columns still to come."""
    w, h = w.clone(), h.double().clone()
    dead = h.diagonal() == 0
    h[dead, dead] = 1
    w[:, dead] = 0
    h.diagonal().add_(damp * h.diagonal().mean())
    u = t.linalg.cholesky(t.cholesky_inverse(t.linalg.cholesky(h)), upper=True).float()
    bounds, q = ((cent[:, 1:] + cent[:, :-1]) / 2).contiguous(), t.empty_like(w)
    for a in range(0, w.shape[1], block):
        b = min(a + block, w.shape[1])
        w1, err, u1 = w[:, a:b].clone(), t.empty(w.shape[0], b - a), u[a:b, a:b]
        for i in range(b - a):
            col = w1[:, i : i + 1].contiguous()
            q[:, a + i : a + i + 1] = cent.gather(1, t.searchsorted(bounds, col))
            err[:, i] = (col[:, 0] - q[:, a + i]) / u1[i, i]
            w1[:, i + 1 :] -= err[:, i : i + 1] * u1[i : i + 1, i + 1 :]
        w[:, b:] -= err @ u[a:b, b:]
    return q


def rewrite(model, k, kind, folder):
    """Rewrites every weight matrix in place; returns bits needed: addresses + tables (16 bits per table value)."""
    bits, done = 0, set()
    for name, m, lead in linears(model):
        p = m.weight
        if id(p) in done:
            continue
        done.add(id(p))
        w = p.data.float()
        h, cw, full, per_row = None, None, kind.endswith("compensated"), 2 if kind.startswith("even") else k
        if full or (kind == "weighted" and os.path.exists(f"{folder}/{lead}.npy")):
            h = t.from_numpy(np.load(f"{folder}/{lead}.npy"))
            cw = h.diagonal().clone()
        elif kind == "weighted":
            cw = t.from_numpy(np.load(f"{folder}/{lead}.diag.npy"))
        cent = even(w, k) if kind.startswith("even") else fit(w, k, cw)
        p.data.copy_((compensated(w, cent, h) if full else nearest(w, cent)).to(p.dtype))
        bits += p.numel() * int(np.ceil(np.log2(k))) + p.shape[0] * per_row * 16
    for p in model.parameters():
        if id(p) not in done:
            if p.ndim == 2:  # a word table that is not shared with the output layer
                w = p.data.float()
                p.data.copy_(nearest(w, even(w, k) if kind.startswith("even") else fit(w, k)).to(p.dtype))
                bits += p.numel() * int(np.ceil(np.log2(k))) + p.shape[0] * (2 if kind.startswith("even") else k) * 16
            else:
                bits += p.numel() * 16
    return bits


def calibration(data):
    return adnr.wikitext_pieces(data, 32, split="train") + [p for _, p, _ in adnr.mmlu_items(data, 1, split="validation")]


def apply(model, tok, data, k, kind, folder):
    """Puts the table of weights into `model` (built once, then kept in `folder`); returns bits per stored number."""
    path = f"{folder}/table_{k}_{kind}.pt"
    if os.path.exists(path):
        saved = t.load(path)
        for n, p in model.named_parameters():
            if n in saved["weights"]:
                p.data.copy_(saved["weights"][n])
        return saved["bits"] / adnr.bill(model)[0]
    if kind not in ("plain", "even"):
        statistics(model, tok, calibration(data), folder, kind.endswith("compensated"))
    bits = rewrite(model, int(k), kind, folder)
    t.save({"bits": bits, "weights": {n: p.detach() for n, p in model.named_parameters() if p.ndim == 2}}, path)
    return bits / adnr.bill(model)[0]


if __name__ == "__main__":
    data, out, per_subject, n_pieces, work, name = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]
    items, pieces = adnr.mmlu_items(data, per_subject), adnr.wikitext_pieces(data, n_pieces)
    tok, model = adnr.load(name)
    original = {n: p.detach().clone() for n, p in model.named_parameters() if p.ndim == 2} if len(sys.argv) > 8 else {}
    stored = adnr.bill(model)[0]
    folder = f"{work}/{name.split('/')[-1]}"
    os.makedirs(folder, exist_ok=True)
    rows, base = [], None
    for variant in ["exact"] + sys.argv[7:]:
        start, bits = time.time(), stored * 16
        if variant != "exact":
            k, kind = variant.split(":")
            for n, p in model.named_parameters():
                if n in original:
                    p.data.copy_(original[n])
            bits = round(apply(model, tok, data, k, kind, folder) * stored)
        built = time.time() - start
        right, prob = adnr.mmlu(model, tok, items)
        b, size = adnr.bpb(model, tok, pieces)
        if base is None:
            base = (right, b)
        d_right, d_bits = right - base[0], b - base[1]
        rows.append([name, variant, round(bits / stored, 3), round(bits / 8e6, 1), len(items), round(100 * right.mean(), 2),
                     round(100 * d_right.mean(), 2), round(196 * d_right.std(ddof=1) / np.sqrt(len(items)), 2) if variant != "exact" else "",
                     round(prob.mean(), 4), round(b.sum() / size.sum(), 4), round(100 * d_bits.sum() / base[1].sum(), 2),
                     round(196 * d_bits.std(ddof=1) * np.sqrt(len(pieces)) / base[1].sum(), 2) if variant != "exact" else "", round(built), round(time.time() - start)])
        print(*rows[-1], flush=True)
        np.savez(out.replace(".csv", f"_{name.split('/')[-1]}_{variant.replace(':', '_')}.npz"), right=right, prob=prob, bits=b, size=size)
        with open(out, "w") as f:
            w = csv.writer(f)
            w.writerow("model variant bits_per_weight megabytes questions correct_pct change_points ci95_points prob_correct bpb bpb_change_pct ci95_pct build_seconds seconds".split())
            w.writerows(rows)
