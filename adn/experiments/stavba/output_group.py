"""A2 in the output layer: the direction vector as the address of the group of words worth scoring.

The output layer scores every word of the vocabulary for every generated token (27 % of all multiply-adds of the
0.5-billion Qwen).  Here the rows of the output table are sorted into C groups of words with similar directions
(k-means on the rows scaled to unit length).  For a token the final direction vector is first compared with the C group
centres; only the words of the P best groups are scored exactly.  A word outside those groups gets a small share
EPS of the probability, split by how often words occur in the TRAIN text.
Second way ("preview", after SVD-softmax, Shim et al. 2017): the output table is turned so that its first R columns
carry most of it; every word is first scored roughly from R numbers of the direction vector, and only the N best words
are then scored exactly.  Given as extra arguments R:N (R as a divisor of the width, e.g. 8:1024 = width/8 numbers).
Reported on WikiText-2 test pieces: bits per byte against scoring everything, how often the right next word and the
model's own first choice are inside the scored groups, and multiply-adds of the output layer.

With the environment variable ADNR_TABLE=K:KIND:WORK_DIR the model first gets the table of weights (weight_table.py);
"all" is then the model with the table of weights alone.

Usage: output_group.py DATA_DIR OUT_CSV N_PIECES MODEL C P[,P...] EPS [R:N ...]
"""

import csv, os, sys, time
import numpy as np
import torch as t
import adnr

data, out, n_pieces, name, c = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], int(sys.argv[5])
probes, eps = [int(x) for x in sys.argv[6].split(",")], float(sys.argv[7]) if len(sys.argv) > 7 else 1e-3
previews = [tuple(int(v) for v in x.split(":")) for x in sys.argv[8:]]
tok, model = adnr.load(name)
if os.environ.get("ADNR_TABLE"):
    import weight_table
    k, kind, work = os.environ["ADNR_TABLE"].split(":")
    os.makedirs(f"{work}/{name.split('/')[-1]}", exist_ok=True)
    print("table of weights, bits per stored number", round(weight_table.apply(model, tok, data, k, kind, f"{work}/{name.split('/')[-1]}"), 3), flush=True)
pieces = adnr.wikitext_pieces(data, n_pieces)
table = model.get_output_embeddings().weight.detach().float()
vocab, width = table.shape
unit = table / table.norm(dim=1, keepdim=True).clamp(min=1e-6)
gen = t.Generator().manual_seed(0)
centre = unit[t.randperm(vocab, generator=gen)[:c]].clone()
for _ in range(25):
    group = t.cat([(unit[a : a + 20000] @ centre.T).argmax(1) for a in range(0, vocab, 20000)])
    centre = t.zeros(c, width).index_add_(0, group, unit)
    centre = centre / centre.norm(dim=1, keepdim=True).clamp(min=1e-6)
sizes = t.bincount(group, minlength=c).float()
head = t.zeros(c, width).index_add_(0, group, table) / sizes.clamp(min=1)[:, None]  # centre in the table's own scale
count = t.ones(vocab)
for p in adnr.wikitext_pieces(data, 400, split="train"):
    count.index_add_(0, t.tensor(tok.encode(p, add_special_tokens=False)), t.ones(1).expand(len(tok.encode(p, add_special_tokens=False))))
floor = (count / count.sum()).log()

if previews:
    _, sv, turn = t.linalg.svd(table, full_matrices=False)  # table = u * sv @ turn ; turned table = table @ turn.T
    turned = table @ turn.T
final, state = [], {}
model.get_output_embeddings().register_forward_pre_hook(lambda m, a: final.append((a[0], state["len"])))
seqs = [tok.encode(p, add_special_tokens=False) for p in pieces]
size = sum(len(tok.decode(s[1:]).encode()) for s in seqs)
rows, base = [], None
stat = {p: np.zeros(5) for p in [0] + probes + previews}  # bits, tokens, right word inside, first choice inside, words scored
start = time.time()
with t.inference_mode():
    for idx, x, n in adnr.batches(seqs, 8, tok.pad_token_id or 0):
        final.clear()
        adnr.run(model, x, n, state, idx)
        h = final[0][0].float()
        keep = t.arange(x.shape[1] - 1)[None] < (n - 1)[:, None]
        h, target = h[:, :-1][keep], x[:, 1:][keep]
        logits = h @ table.T
        lp = logits.log_softmax(-1)
        stat[0] += [-float(lp.gather(1, target[:, None]).sum()) / np.log(2), len(target), len(target), len(target), vocab * len(target)]
        first = logits.argmax(1)
        ranked = (h @ head.T).argsort(dim=1, descending=True)
        for p in probes:
            chosen = t.zeros(len(h), c, dtype=t.bool).scatter_(1, ranked[:, :p], True)
            inside = chosen.gather(1, group[None].expand(len(h), vocab))
            lq = logits.masked_fill(~inside, -1e9).log_softmax(-1).gather(1, target[:, None])[:, 0]
            ok = inside.gather(1, target[:, None])[:, 0]
            mixed = t.where(ok, t.logaddexp(lq + np.log(1 - eps), floor[target] + np.log(eps)), floor[target] + np.log(eps))
            stat[p] += [-float(mixed.sum()) / np.log(2), len(target), float(ok.sum()), float(inside.gather(1, first[:, None]).sum()), float(inside.sum()) + c * len(h)]
        for r, n_best in previews:
            ht = h @ turn.T
            best = (ht[:, : width // r] @ turned[:, : width // r].T).topk(n_best, dim=1).indices
            lq = logits.gather(1, best).log_softmax(-1)
            hit = best == target[:, None]
            ok = hit.any(1)
            mixed = t.where(ok, t.logaddexp((lq * hit).sum(1) + np.log(1 - eps), floor[target] + np.log(eps)), floor[target] + np.log(eps))
            stat[(r, n_best)] += [-float(mixed.sum()) / np.log(2), len(target), float(ok.sum()), float((best == first[:, None]).any(1).sum()),
                                  (vocab / r + n_best) * len(h)]
blocks = adnr.bill(model)[2]
for p in [0] + probes + previews:
    bits, n_tok, right, top, scored = stat[p]
    rows.append([name, f"preview width/{p[0]}" if isinstance(p, tuple) else c, (p[1] if isinstance(p, tuple) else p) or "all", round(bits / size, 4), round(100 * (bits / stat[0][0] - 1), 2), round(100 * right / n_tok, 2), round(100 * top / n_tok, 2),
                 round(scored / n_tok), round(vocab * n_tok / scored, 1), round((blocks + vocab * width) / (blocks + scored / n_tok * width), 3)])
    print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("model groups_or_preview groups_or_words_scored bpb bpb_change_pct right_word_inside_pct first_choice_inside_pct words_scored_per_token output_layer_times_cheaper whole_model_times_cheaper".split())
    w.writerows(rows)
print(f"{time.time() - start:.0f}s")
