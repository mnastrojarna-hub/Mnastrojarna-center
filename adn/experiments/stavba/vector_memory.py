"""A3c: memory read by the direction vector (the "special vector" as the address).

Store: for every token position of the store text, the direction vector the model has just before it chooses the next
word (the input of its output layer) and the word that followed.  Nothing in the model is trained.
Reading: the current direction vector is the address; the 16 nearest stored vectors vote for their followers
    p_store(w) = sum, over the neighbours whose follower is w, of softmax(-distance^2 / T)
    p = (1 - L) * p_model + L * p_store
T and L (one L per quarter of "how near the nearest stored vector is") are chosen on other text of the same kind and
applied once to the test text.  Reading costs no pass through the model, only the search.
  full address    all numbers of the direction vector
  short address   the vector turned and cut to R numbers; the turn is fitted on the store (principal directions)
  last tokens     for comparison, the count table of experience.py over the same store text (address = last 0..3 tokens)
Two kinds of text: news (AG News: store from train, test from test) and encyclopedia (WikiText-2: store from the
train split, T and L from its last pieces, test = the 60 pieces of the text thermometer).
Bill: a record takes 2 bytes per number of its address + 3 bytes for the follower; a pair of the count table 12 bytes.
Search as counted here is exhaustive (records x numbers multiply-adds per token); an index would make it cheaper.

Usage: vector_memory.py DATA_DIR AG_DIR OUT_CSV STORE_TOKENS N_NEWS_TEST R[,R...] MODEL
"""

import csv, sys, time
import numpy as np
import torch as t
import adnr, experience as ex

data, ag, out, store_tokens, n_news, name = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), sys.argv[7]
ranks = [int(x) for x in sys.argv[6].split(",")]
NEIGHBOURS = 16
tok, model = adnr.load(name)
stored, madds, _ = adnr.bill(model)
enc = lambda xs: [s for s in (tok.encode(x, add_special_tokens=False) for x in xs) if len(s) > 1]


def upto(seqs, limit):
    out, total = [], 0
    for s in seqs:
        if total >= limit:
            break
        out.append(s)
        total += len(s) - 1
    return out


def vectors(seqs, with_model):
    """-> direction vector before every scored token (float32), the token that followed and, if asked, the model's probability of it."""
    keys, nxt, prob = [None] * len(seqs), [None] * len(seqs), [None] * len(seqs)
    with t.inference_mode():
        for idx, x, n in adnr.batches(seqs, 16, tok.pad_token_id or 0):
            mask = (t.arange(x.shape[1])[None] < n[:, None]).long()
            h = model.model(input_ids=x, attention_mask=mask).last_hidden_state
            lp = model.lm_head(h)[:, :-1].float().log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1) if with_model else None
            for r, i in enumerate(idx):
                keys[i], nxt[i] = h[r, : n[r] - 1].float(), x[r, 1 : n[r]]
                if with_model:
                    prob[i] = lp[r, : n[r] - 1].double().exp()
    return t.cat(keys), t.cat(nxt), (t.cat(prob).numpy() if with_model else None)


def search(keys, values, queries, targets):
    """-> squared distances of the nearest stored vectors (queries x NEIGHBOURS) and whether their follower is the right word."""
    norm, dist, hit = keys.pow(2).sum(1), [], []
    for a in range(0, len(queries), 256):
        q = queries[a : a + 256]
        d = (q.pow(2).sum(1, keepdim=True) + norm[None] - 2 * q @ keys.T).topk(NEIGHBOURS, dim=1, largest=False)
        dist.append(d.values.clamp(min=0))
        hit.append(values[d.indices] == targets[a : a + 256, None])
    return t.cat(dist).double().numpy(), t.cat(hit).numpy()


def fit_and_apply(val, test):
    """val, test = (model prob, distances, hits).  -> mixed probability of the right word on test, chosen T factor, L per quarter."""
    edges = np.quantile(val[1][:, 0], [0.25, 0.5, 0.75])
    scale = np.median(val[1][:, 0]) + 1e-9
    grid = np.linspace(0, 0.95, 20)

    def store_prob(part, c):
        w = np.exp(-(part[1] - part[1][:, :1]) / (c * scale))
        return (w * part[2]).sum(1) / w.sum(1)

    best = None
    for c in (0.03, 0.1, 0.3, 1.0, 3.0):
        ps, bucket, weights, bits = store_prob(val, c), np.searchsorted(edges, val[1][:, 0]), [], 0.0
        for b in range(4):
            m = bucket == b
            cost = [-np.log2((1 - l) * val[0][m] + l * ps[m]).sum() for l in grid]
            weights.append(float(grid[int(np.argmin(cost))]))
            bits += min(cost)
        if best is None or bits < best[0]:
            best = (bits, c, weights)
    _, c, weights = best
    l = np.array(weights)[np.searchsorted(edges, test[1][:, 0])]
    return (1 - l) * test[0] + l * store_prob(test, c), c, weights


def per_item(bits, seqs):
    return np.array([b.sum() for b in np.split(bits, np.cumsum([len(s) - 1 for s in seqs])[:-1])])


news_train, news_test = ex.texts(f"{ag}/train.csv", 0), ex.texts(f"{ag}/test.csv", 0)
wiki_train = adnr.wikitext_pieces(data, 8000, split="train")  # the first pieces fill the store, the last 20 choose T and L
kinds = {
    "news": (upto(enc(news_train), store_tokens), enc(news_train[110000:110300]), enc(news_test[:n_news])),
    "encyclopedia": (upto(enc(wiki_train[:-200]), store_tokens), enc(wiki_train[-20:]), enc(adnr.wikitext_pieces(data, 60))),
}
rows = []
for kind, (store, val, test) in kinds.items():
    start = time.time()
    keys, values, _ = vectors(store, False)
    part = {}
    for label, seqs in (("val", val), ("test", test)):
        q, target, prob = vectors(seqs, True)
        part[label] = (q, target, prob)
    size = np.array([len(tok.decode(s[1:]).encode()) for s in test])
    alone = per_item(-np.log2(part["test"][2]), test)
    n = len(keys)
    print(f"{kind}: store {len(store)} items, {n} records; test {len(test)} items, {len(part['test'][1])} tokens; {time.time() - start:.0f}s", flush=True)

    def row(address, mixed_prob, megabytes, extra, note, records=None):
        mixed = per_item(-np.log2(mixed_prob), test)
        gain = mixed - alone
        rows.append([name, kind, address, records or n, round(megabytes, 1), round(extra / madds, 3), len(test), round(alone.sum() / size.sum(), 4), round(mixed.sum() / size.sum(), 4),
                     round(100 * gain.sum() / alone.sum(), 2), round(196 * gain.std(ddof=1) * np.sqrt(len(gain)) / alone.sum(), 2), note, round(time.time() - start)])
        print(*rows[-1], flush=True)

    # address = the last 0..3 tokens (count table over the same store text)
    seen = np.unique(np.concatenate(store))
    code = np.full(len(tok), 65535, dtype=np.int64)
    code[seen] = np.arange(len(seen))
    tables, pairs = ex.build([code[np.array(s)] for s in store])
    pr = {label: ex.raster(tables, [code[np.array(s)] for s in seqs], len(tok)) for label, seqs in (("val", val), ("test", test))}
    grid, weights = np.linspace(0, 1, 41), []
    for k in range(-1, ex.K + 1):
        m = pr["val"][1] == k
        weights.append(float(min(grid, key=lambda w: -np.log2(w * part["val"][2][m] + (1 - w) * pr["val"][0][m]).sum())) if m.sum() >= 200 else 1.0)
    w = np.array(weights)[pr["test"][1] + 1]
    row("last tokens", w * part["test"][2] + (1 - w) * pr["test"][0], pairs * 12 / 1e6, 0, "weight of model by known context " + " ".join(f"{x:.2f}" for x in weights))

    # address = the direction vector, whole and cut short
    mean = keys.mean(0)
    turn = t.linalg.eigh(((keys - mean).T @ (keys - mean)) / n)[1].flip(1)  # principal directions of the stored vectors, strongest first
    for r, m in [(keys.shape[1], n // 4), (keys.shape[1], n)] + [(r, n) for r in ranks]:  # m = how many records of the store are used
        cut = (lambda v: v) if r == keys.shape[1] else (lambda v: (v - mean) @ turn[:, :r])
        k_r = cut(keys[:m])
        found = {label: (part[label][2],) + search(k_r, values[:m], cut(part[label][0]), part[label][1]) for label in ("val", "test")}
        mixed, c, lam = fit_and_apply(found["val"], found["test"])
        row("direction vector" if r == keys.shape[1] else f"short vector {r}", mixed, m * (2 * r + 3) / 1e6, m * r,
            f"T factor {c}, weight of store by nearness " + " ".join(f"{x:.2f}" for x in lam) + f", right word among the neighbours {100 * found['test'][2].any(1).mean():.1f} %", m)
    with open(out, "w") as f:
        c = csv.writer(f)
        c.writerow("model text address records store_megabytes search_madds_vs_model items bpb bpb_with_store change_pct ci95_pct note seconds".split())
        c.writerows(rows)
    del keys, values, part
