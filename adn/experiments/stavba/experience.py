"""A3b: memory of experience read by address, on current models (the raster of R10-R11 over the model's own tokens).

The store is a count table "what followed the last 0..3 tokens" built from N_STORE news items (AG News train).  Reading
it costs no computation of the model: the last tokens are the address.  For every test item (AG News test) the model
alone and the model together with the store are scored:
    p = w * p_model + (1 - w) * p_store,   one w per length of the longest context the store knows,
the weights w are chosen on N_VAL other train items and applied once to the test items.
Bill of the store: 12 bytes per stored (context, follower) pair, as in llm_raster.py from the earlier review (git history, commit e863fdf3).
A model given as NAME=K:KIND gets the table of weights first (weight_table.py, kept in WORK_DIR).

Usage: experience.py DATA_DIR AG_DIR OUT_CSV WORK_DIR N_STORE N_TEST N_VAL MODEL[=K:KIND] [...]
"""

import csv, os, sys, time
import numpy as np
import pandas as pd
import torch as t
import adnr, weight_table

K = 3


def texts(path, seed):
    rows = pd.read_csv(path, header=None).sample(frac=1, random_state=seed)
    return [f"{a} {b}" for a, b in zip(rows[1], rows[2])]


def flat(seqs):
    return np.concatenate(seqs).astype(np.uint64), np.concatenate([np.arange(len(s)) for s in seqs])


def keys(tk, pos, k):
    """Codes of (k previous tokens) and of (context, target) for every target that has k tokens before it."""
    idx = np.flatnonzero(pos >= max(k, 1))
    ctx = np.zeros(len(idx), dtype=np.uint64)
    for m in range(k, 0, -1):
        ctx = (ctx << np.uint64(16)) | tk[idx - m]
    return idx, ctx, (ctx << np.uint64(16)) | tk[idx]


def raster(tables, seqs, vocab):
    """Probability the store gives to every correct token (the first token of an item is not scored); longest known context."""
    qk, qpos = flat(seqs)
    p, order = np.full(len(qk), 1 / vocab), np.full(len(qk), -1)
    for k, (ctx, distinct, total, pair, pair_n) in enumerate(tables):
        idx, qc, qct = keys(qk, qpos, k)
        i = np.minimum(np.searchsorted(ctx, qc), len(ctx) - 1)
        seen = ctx[i] == qc
        j = np.minimum(np.searchsorted(pair, qct), len(pair) - 1)
        cnt = np.where(pair[j] == qct, pair_n[j], 0)
        p[idx] = np.where(seen, (cnt + distinct[i] * p[idx]) / (total[i] + distinct[i]), p[idx])
        order[idx[seen]] = k
    return p[qpos > 0], order[qpos > 0]


def build(seqs):
    tk, pos = flat(seqs)
    tables, pairs = [], 0
    for k in range(K + 1):
        _, _, ct = keys(tk, pos, k)
        pair, pair_n = np.unique(ct, return_counts=True)
        ctx, start = np.unique(pair >> np.uint64(16), return_index=True)
        tables.append((ctx, np.diff(np.append(start, len(pair))), np.add.reduceat(pair_n, start), pair, pair_n))
        pairs += len(pair)
    return tables, pairs


def score(model, tok, seqs):
    """Probability the model gives to every correct token, same order as raster()."""
    res = [None] * len(seqs)
    with t.inference_mode():
        for idx, x, n in adnr.batches(seqs, 16, tok.pad_token_id or 0):
            lp = adnr.run(model, x, n)[:, :-1].float().log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1)
            for r, i in enumerate(idx):
                res[i] = lp[r, : n[r] - 1].double().exp().numpy()
    return np.concatenate(res)


def per_item(bits, seqs):
    cut = np.cumsum([len(s) - 1 for s in seqs])[:-1]
    return np.array([b.sum() for b in np.split(bits, cut)])


if __name__ == "__main__":
    data, ag, out, work = sys.argv[1:5]
    n_store, n_test, n_val = (int(x) for x in sys.argv[5:8])


    train, test = texts(f"{ag}/train.csv", 0), texts(f"{ag}/test.csv", 0)[:n_test]
    store_texts, val = train[:n_store], train[n_store : n_store + n_val]


    rows, cache = [], {}
    grid = np.linspace(0, 1, 41)
    for spec in sys.argv[8:]:
        start = time.time()
        name, _, table = spec.partition("=")
        tok, model = adnr.load(name)
        stored = adnr.bill(model)[0]
        megabytes = stored * 16 / 8e6
        if table:
            k, kind = table.split(":")
            folder = f"{work}/{name.split('/')[-1]}"
            os.makedirs(folder, exist_ok=True)
            megabytes = weight_table.apply(model, tok, data, k, kind, folder) * stored / 8e6
        if len(tok) not in cache:  # models of one family share the tokens, so the store is built once
            enc = lambda xs: [tok.encode(x, add_special_tokens=False) for x in xs]
            raw = {"store": enc(store_texts), "val": enc(val), "test": enc(test)}
            seen = np.unique(np.concatenate(raw["store"]))
            assert len(seen) < 65535
            code = np.full(len(tok), 65535, dtype=np.int64)  # tokens the store never saw share one code that matches nothing
            code[seen] = np.arange(len(seen))
            tables, pairs = build([code[s] for s in raw["store"]])
            pr = {part: raster(tables, [code[s] for s in raw[part]], len(tok)) for part in ("val", "test")}
            size = np.array([len(tok.decode(s[1:]).encode()) for s in raw["test"]])
            cache[len(tok)] = (raw, pr, pairs, size)
            del tables
            print(f"store: {n_store} items, {sum(map(len, raw['store']))} tokens, {pairs} pairs, {pairs * 12 / 1e6:.1f} MB", flush=True)
        raw, pr, pairs, size = cache[len(tok)]
        pc = {part: score(model, tok, raw[part]) for part in ("val", "test")}
        weights = []
        for k in range(-1, K + 1):
            m = pr["val"][1] == k
            weights.append(float(min(grid, key=lambda w: -np.log2(w * pc["val"][m] + (1 - w) * pr["val"][0][m]).sum())) if m.sum() >= 200 else 1.0)
        w = np.array(weights)[pr["test"][1] + 1]
        alone = per_item(-np.log2(pc["test"]), raw["test"])
        mixed = per_item(-np.log2(w * pc["test"] + (1 - w) * pr["test"][0]), raw["test"])
        gain = mixed - alone
        half = 1.96 * gain.std(ddof=1) * np.sqrt(len(gain))
        rows.append([name, table or "exact", round(megabytes, 1), round(pairs * 12 / 1e6, 1), len(test), round(alone.sum() / size.sum(), 4), round(mixed.sum() / size.sum(), 4),
                     round(100 * gain.sum() / alone.sum(), 2), round(100 * half / alone.sum(), 2), " ".join(f"{x:.3f}" for x in weights), round(time.time() - start)])
        print(*rows[-1], flush=True)
        np.savez(out.replace(".csv", f"_{name.split('/')[-1]}_{(table or 'exact').replace(':', '_')}.npz"), alone=alone, mixed=mixed, size=size)
        with open(out, "w") as f:
            c = csv.writer(f)
            c.writerow("model variant megabytes store_megabytes items bpb bpb_with_store change_pct ci95_pct weight_of_model_by_known_context seconds".split())
            c.writerows(rows)
        del model
    if rows:  # the store alone
        raw, pr, pairs, size = next(iter(cache.values()))
        print("store alone, bits per byte", round(float(-np.log2(pr["test"][0]).sum() / size.sum()), 4))
