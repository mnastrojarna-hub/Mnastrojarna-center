"""Routine work with the ordinary specialised tool: a small model that only reads (a sentence encoder) as the address.

The honest "ordinary arrangement" for sorting messages is not a big generative model but a small reading model
(it cannot write text) with a classifier on top.  Measured here exactly like the cores in routine.py: the vector of
the item (mean over its tokens) is the address; "memory" = the 16 nearest solved cases vote, "reader" = a linear
layer fitted on the solved cases.  The vectors are saved in the same form, so routine_more.py can read them.
Bill: the weights of the layers for every token (looking up a word's vector is free).

Usage: routine_encoder.py TASK TASK_DIR OUT_CSV N_TEST N[,N...] BIG_NPZ MODEL[:PREFIX] [...]
       (BIG_NPZ = the vectors of the biggest model saved by routine.py, for the bill, or its multiply-adds per item
        as a number; PREFIX is put before every text)
"""

import csv, sys, time
import numpy as np
import torch as t
from transformers import AutoModel, AutoTokenizer
import routine

task, folder, out, n_test = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
sizes = [int(x) for x in sys.argv[5].split(",")]
big_cost = float(sys.argv[6]) if sys.argv[6].replace(".", "").isdigit() else float(np.load(sys.argv[6])["cost"])
_, items = routine.load_task(task, folder, raw=True)
test, test_y = items("test", n_test)
store, store_y = items("train", max(sizes))
classes = int(max(store_y.max(), test_y.max())) + 1
rows = []
for spec in sys.argv[7:]:
    name, _, prefix = spec.partition(":")
    start = time.time()
    tok, model = AutoTokenizer.from_pretrained(name), AutoModel.from_pretrained(name).eval()
    lookups = sum(p.numel() for n, p in model.named_parameters() if "embeddings" in n)
    stored = sum(p.numel() for p in model.parameters())
    madds, megabytes = stored - lookups, stored * 16 / 8e6

    def read(texts):
        got, tokens = [], 0
        with t.inference_mode():
            for a in range(0, len(texts), 32):
                x = tok([prefix + " " + s if prefix else s for s in texts[a : a + 32]], padding=True, truncation=True, max_length=256, return_tensors="pt")
                h, m = model(**x).last_hidden_state, x["attention_mask"][..., None]
                got.append(((h * m).sum(1) / m.sum(1)).float())
                tokens += int(m.sum())
        return t.cat(got), tokens / len(texts)

    vec, tokens = read(test)
    keys, _ = read(store)
    cost = madds * tokens
    np.savez(f"{out[:-4]}_{name.replace('/', '_')}.npz", keys=keys.numpy().astype(np.float16), vec=vec.numpy().astype(np.float16), store_y=store_y, test_y=test_y, cost=cost, megabytes=megabytes)
    for n in sizes:
        k, y = keys[:n], store_y[:n]
        mean = k.mean(0)
        turn = t.linalg.eigh(((k - mean).T @ (k - mean)) / n)[1].flip(1)[:, :64]
        for label, a, b, r in (("memory whole vector", k - mean, vec - mean, k.shape[1]), ("memory short 64", (k - mean) @ turn, (vec - mean) @ turn, 64)):
            if label == "memory short 64" and n < 64:
                continue
            acc = routine.vote(a, y, b, classes)[0] == test_y
            rows.append([task, name, label, n, round(megabytes + n * (2 * r + 1) / 1e6, 1), n_test, round(100 * acc.mean(), 2), routine.ci(acc), round((cost + n * r) / big_cost, 4), round(big_cost / (cost + n * r), 1), f"tokens per item {tokens:.0f}", round(time.time() - start)])
            print(*rows[-1], flush=True)
        if n >= 1000:
            acc = routine.reader(k, y, vec) == test_y
            rows.append([task, name, "reader", n, round(megabytes + classes * k.shape[1] * 2 / 1e6, 1), n_test, round(100 * acc.mean(), 2), routine.ci(acc), round(cost / big_cost, 4), round(big_cost / cost, 1), "", round(time.time() - start)])
            print(*rows[-1], flush=True)
    del model
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("task model what stored_cases megabytes items correct_pct ci95_points bill_vs_big times_cheaper note seconds".split())
    w.writerows(rows)
