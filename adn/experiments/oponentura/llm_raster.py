"""Real pretrained language models on Codex's own R11 windows, alone and together with a raster of stored experience.

Question (the core of ADN-R): if a small computing core gets an addressable memory of what was seen in the domain,
does it reach the quality of a several times larger core?

core    : public GPT-2 checkpoints of four sizes (never trained on these windows), used as they are
raster  : the same count table as r09/ngram.py and r10/raster.cpp (D = distinct followers), but over the core's tokens
          instead of bytes, contexts of 0..3 previous tokens, built from the same 110 000 training windows as R11
together: p = w * p_core + (1 - w) * p_raster, one w per length of the longest context the raster knows;
          the weights are chosen on the 590 "confirm" windows only and applied once to the test windows

Bits are counted for the whole 97-byte window and divided by 96, so the first byte, which the byte raster of R11 gets
for free, is charged to the language model (conservative). Only windows that are valid UTF-8 are used (cut characters).
"tail" = bytes 33..97, the part R12-R14 score after a 32-byte prompt; a token's bits are spread evenly over its bytes.
"novel" = test windows that share no 32-byte stretch with any training window.

Usage: llm_raster.py LM_PY AGNEWS_DIR R11_DIR OUT_DIR N_TEST MODEL [MODEL ...]
       (working directory must be empty or hold train.bin / test.bin of r11/data.py; needs torch and transformers)
"""

import csv, importlib.util, sys, time
from pathlib import Path
import numpy as np
import torch as t
from transformers import AutoModelForCausalLM, GPT2Tokenizer

spec = importlib.util.spec_from_file_location("r11_frontier", Path(__file__).with_name("r11_frontier.py"))
fr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fr)
ns = fr.ns
out_dir, n_test, models = Path(sys.argv[4]), int(sys.argv[5]), sys.argv[6:]
train, test, confirm = fr.load(sys.argv[3])
test = test[:n_test]  # data.py shuffles the windows, so the first N are a random sample
tok = GPT2Tokenizer.from_pretrained("gpt2")  # all four checkpoints share this vocabulary
BOS, V, K = 50256, 50257, 3
blen = np.array([len(s) for s in tok.convert_ids_to_tokens(list(range(V)))])  # byte-level BPE: one vocabulary character per byte


def encode(rows):
    """Token ids (with a start mark) of every window that is valid UTF-8, and which windows those are."""
    keep, seqs = [], []
    for i, r in enumerate(rows.astype(np.uint8)):
        try:
            ids = tok(bytes(r).decode("utf-8"))["input_ids"]
        except UnicodeDecodeError:
            continue
        assert blen[ids].sum() == 97
        keep.append(i)
        seqs.append([BOS] + ids)
    return np.array(keep), seqs


def flat(seqs):
    return np.concatenate(seqs).astype(np.uint64), np.concatenate([np.arange(len(s)) for s in seqs])


def keys(tk, pos, k):
    """Codes of (k previous tokens) and of (context, target) for every target that has k tokens before it."""
    idx = np.flatnonzero(pos >= max(k, 1))
    ctx = np.zeros(len(idx), dtype=np.uint64)
    for m in range(k, 0, -1):
        ctx = (ctx << np.uint64(16)) | tk[idx - m]
    return idx, ctx, (ctx << np.uint64(16)) | tk[idx]


def raster(train_seqs, seqs):
    """Probability the token raster gives to every correct token; longest known context; number of stored pairs."""
    tk, pos = flat(train_seqs)
    qk, qpos = flat(seqs)
    p, order, pairs = np.full(len(qk), 1 / V), np.full(len(qk), -1), 0
    for k in range(K + 1):
        _, _, ct = keys(tk, pos, k)
        pair, pair_n = np.unique(ct, return_counts=True)
        ctx, start = np.unique(pair >> np.uint64(16), return_index=True)
        distinct, total = np.diff(np.append(start, len(pair))), np.add.reduceat(pair_n, start)
        pairs += len(pair)
        idx, qc, qct = keys(qk, qpos, k)
        i = np.minimum(np.searchsorted(ctx, qc), len(ctx) - 1)
        seen = ctx[i] == qc
        j = np.minimum(np.searchsorted(pair, qct), len(pair) - 1)
        cnt = np.where(pair[j] == qct, pair_n[j], 0)
        new = (cnt + distinct[i] * p[idx]) / (total[i] + distinct[i])
        p[idx] = np.where(seen, new, p[idx])
        order[idx[seen]] = k
    targets = qpos > 0
    return p[targets], order[targets], pairs


def core(name, seqs):
    """Probability a pretrained model gives to every correct token (same order as raster()), and its parameter count."""
    model = AutoModelForCausalLM.from_pretrained(name).eval()
    return score(model, seqs), sum(q.numel() for q in model.parameters())


def score(model, seqs):
    by_len, res = np.argsort([len(s) for s in seqs]), [None] * len(seqs)
    with t.inference_mode():
        for a in range(0, len(seqs), 48):
            idx = by_len[a : a + 48]
            x = t.full((len(idx), max(len(seqs[i]) for i in idx)), BOS)
            for r, i in enumerate(idx):
                x[r, : len(seqs[i])] = t.tensor(seqs[i])  # padding on the right cannot influence earlier positions
            lp = model(x).logits[:, :-1].log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1)
            for r, i in enumerate(idx):
                res[i] = lp[r, : len(seqs[i]) - 1].double().exp().numpy()
    return np.concatenate(res)


def per_window(bits, seqs):
    """Bits of each window (all 97 bytes) and of its bytes 33..97, a token's bits spread evenly over its bytes."""
    whole, tail, a = [], [], 0
    for s in seqs:
        n = len(s) - 1
        b = np.repeat(bits[a : a + n] / blen[s[1:]], blen[s[1:]])
        whole.append(b.sum())
        tail.append(b[32:].sum())
        a += n
    return np.array(whole), np.array(tail)


t.set_num_threads(4)
keep = {}
keep["train"], train_seqs = encode(train)
keep["confirm"], confirm_seqs = encode(confirm)
keep["test"], test_seqs = encode(test)
print("valid UTF-8 windows", {k: f"{len(v)}" for k, v in keep.items()}, "train tokens", sum(map(len, train_seqs)) - len(train_seqs), flush=True)

stretches = {bytes(r[i : i + 32]) for r in train.astype(np.uint8) for i in range(66)}
novel = np.array([not any(bytes(r[i : i + 32]) in stretches for i in range(66)) for r in test.astype(np.uint8)[keep["test"]]])
del stretches

pr, od, pairs = {}, {}, 0
for part, seqs in (("confirm", confirm_seqs), ("test", test_seqs)):
    pr[part], od[part], pairs = raster(train_seqs, seqs)
byte_p = ns.probs(train, test, 5)[0][keep["test"]]  # Codex's byte raster, depth 5, the 96 targets of R11
n = len(test_seqs)
bpb = lambda bits, m=slice(None): float(bits[m].sum() / (96 * len(bits[m])))
tailbpb = lambda bits, m=slice(None): float(bits[m].sum() / (65 * len(bits[m])))
rows = [  # 17.8 MB = the lossless micro format of r11/economics.csv
    ["byte raster depth 5 (R11)", 0, 17.8, n, round(float(-np.log2(byte_p).mean()), 4), "", "", "", "", "",
     round(float(-np.log2(byte_p[:, 31:]).mean()), 4), "", round(float(-np.log2(byte_p[novel]).mean()), 4), "", round(float(novel.mean()), 4)]
]
rw, rt = per_window(-np.log2(pr["test"]), test_seqs)
rows.append(["token raster alone", 0, round(pairs * 12 / 1e6, 1), n, round(bpb(rw), 4), "", "", "", "", "", round(tailbpb(rt), 4), "", round(bpb(rw, novel), 4), "", ""])
np.savez(out_dir / "llm_raster_windows.npz", novel=novel, byte_raster=-np.log2(byte_p).sum(1), token_raster=rw)
grid = np.linspace(0, 1, 41)
for name in models:
    start = time.time()
    pc, params = {}, 0
    for part, seqs in (("confirm", confirm_seqs), ("test", test_seqs)):
        pc[part], params = core(name, seqs)
    weights = []
    for k in range(K + 1):
        m = od["confirm"] == k
        weights.append(float(min(grid, key=lambda w: -np.log2(w * pc["confirm"][m] + (1 - w) * pr["confirm"][m]).sum())) if m.sum() >= 200 else 1.0)
    w = np.array(weights)[od["test"]]
    aw, at = per_window(-np.log2(pc["test"]), test_seqs)
    mw, mt = per_window(-np.log2(w * pc["test"] + (1 - w) * pr["test"]), test_seqs)
    gain = mw - aw  # per window, negative = the raster helps
    half = 1.96 * gain.std(ddof=1) / np.sqrt(n)
    rel = lambda x: round(100 * float(x) / aw.mean(), 2)
    rows.append([name, params, round(params * 4 / 1e6, 1), n, round(bpb(aw), 4), round(bpb(mw), 4), rel(gain.mean()), rel(gain.mean() - half), rel(gain.mean() + half),
                 " ".join(f"{x:.3f}" for x in weights), round(tailbpb(at), 4), round(tailbpb(mt), 4), round(bpb(aw, novel), 4), round(bpb(mw, novel), 4), ""])
    np.savez(out_dir / f"llm_raster_{name}.npz", alone=aw, mixed=mw, alone_tail=at, mixed_tail=mt)
    print(*rows[-1], f"{time.time() - start:.0f}s", flush=True)
    with open(out_dir / "llm_raster.csv", "w") as f:
        c = csv.writer(f)
        c.writerow("model params size_MB windows bpb bpb_with_raster raster_gain_pct ci95_low_pct ci95_high_pct weight_of_core_by_known_context "
                   "tail_bpb tail_bpb_with_raster novel_bpb novel_bpb_with_raster share_novel".split())
        c.writerows(rows)
