"""Routine work with a shallow read: the address is taken from a lower layer of the small core.

As "memory short 64" of routine.py, but the direction vector is read after layer L instead of after the last layer,
so only the first L layers are computed and the output layer is not computed at all.
Bill of the core per token: the weights of the first L layers (looking up the word's vector is free).
The CSV gives the share of the whole core's multiply-adds (whole = all layers + output layer, as billed in routine.py).

Usage: routine_depth.py TASK DATA_DIR TASK_DIR OUT_CSV WORK_DIR N_TEST N_STORE MODEL[=K:KIND] L[,L...]
"""

import csv, sys
import numpy as np
import torch as t
import adnr, routine

task, data, folder, out, work, n_test, n_store, spec = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], int(sys.argv[6]), int(sys.argv[7]), sys.argv[8]
WORDS, items = routine.load_task(task, folder)
test, test_y = items("test", n_test)
store, store_y = items("train", n_store)
classes = int(max(store_y.max(), test_y.max())) + 1
tok, model, madds, megabytes = routine.load(spec, data, work)
blocks = adnr.bill(model)[2]
layers = model.config.num_hidden_layers
depths = sorted({min(int(x), layers) for x in sys.argv[9].split(",")} | {layers})


def read(prompts):
    """-> for every depth the vector at the last position after that many layers (items x width)."""
    seqs = [tok.encode(p) for p in prompts]
    got = {d: [None] * len(seqs) for d in depths}
    with t.inference_mode():
        for idx, x, n in adnr.batches(seqs, 16, tok.pad_token_id or 0):
            hidden = model.model(input_ids=x, attention_mask=(t.arange(x.shape[1])[None] < n[:, None]).long(), output_hidden_states=True).hidden_states
            for d in depths:
                h = hidden[d][t.arange(len(idx)), n - 1].float()          # hidden[0] = the word vectors, hidden[d] = after d layers
                for r, i in enumerate(idx):
                    got[d][i] = h[r]
    return {d: t.stack(v) for d, v in got.items()}


queries, keys = read(test), read(store)
rows = []
for d in depths:
    k, q = keys[d], queries[d]
    mean = k.mean(0)
    turn = t.linalg.eigh(((k - mean).T @ (k - mean)) / len(k))[1].flip(1)[:, :64]
    choice, agree = routine.vote((k - mean) @ turn, store_y, (q - mean) @ turn, classes)
    acc = choice == test_y
    rows.append([task, spec, d, layers, n_store, round(megabytes * (blocks * d / layers + model.get_input_embeddings().weight.numel()) / (blocks + model.get_input_embeddings().weight.numel()) + n_store * 129 / 1e6, 1),
                 n_test, round(100 * acc.mean(), 2), routine.ci(acc), round(blocks * d / layers / madds, 3)])
    print(*rows[-1], flush=True)
with open(out, "w") as f:
    w = csv.writer(f)
    w.writerow("task model layers_computed layers_all stored_cases megabytes_of_layers_used items correct_pct ci95_points share_of_whole_core_bill".split())
    w.writerows(rows)
