"""Answers of several models to the same questions, kept whole (the four probabilities), for cascade.py.

For every MODEL (NAME or NAME=K:KIND, the latter with the table of weights of weight_table.py) the MMLU questions of
the yardstick are answered once and the probabilities of the four letters are saved together with the bill and with
the direction vector the model has at the moment it answers (the input of its output layer).  The same is saved for
the MMLU validation questions, which cascade.py uses to fit a reader of that vector ("will my answer be right?").

Usage: answers.py DATA_DIR OUT_DIR PER_SUBJECT WORK_DIR MODEL[=K:KIND] [...]
"""

import os, sys, time
import numpy as np
import torch as t
import adnr, weight_table

data, out, per_subject, work = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
items, val_items = adnr.mmlu_items(data, per_subject), adnr.mmlu_items(data, 1000, split="validation")
os.makedirs(out, exist_ok=True)
for spec in sys.argv[5:]:
    start = time.time()
    name, _, table = spec.partition("=")
    path = f"{out}/answers_{name.split('/')[-1]}_{(table or 'exact').replace(':', '_')}.npz"
    if os.path.exists(path):
        continue
    tok, model = adnr.load(name)
    stored, madds, _ = adnr.bill(model)
    megabytes = stored * 16 / 8e6
    if table:
        k, kind = table.split(":")
        folder = f"{work}/{name.split('/')[-1]}"
        os.makedirs(folder, exist_ok=True)
        megabytes = weight_table.apply(model, tok, data, k, kind, folder) * stored / 8e6
    state, vecs = {}, {}

    def keep(module, args):
        n = state["len"]
        v = args[0][t.arange(len(n)), n - 1].float()
        for r, i in enumerate(state["items"]):
            vecs[int(i)] = v[r].numpy().astype(np.float16)

    handle = model.lm_head.register_forward_pre_hook(keep)
    saved = {}
    for label, qs in (("", items), ("val_", val_items)):
        four = []
        vecs.clear()
        r, _ = adnr.mmlu(model, tok, qs, state=state, four=four)
        probs = np.zeros((len(qs), 4), dtype=np.float32)
        for i, p in four:
            probs[i] = p
        saved[label + "probs"], saved[label + "answer"], saved[label + "vec"] = probs, np.array([a for _, _, a in qs]), np.stack([vecs[i] for i in range(len(qs))])
        if not label:
            right = r
    handle.remove()
    np.savez(path, subject=np.array([s for s, _, _ in items]), madds=madds, megabytes=megabytes, **saved)
    print(name, table or "exact", round(megabytes, 1), round(100 * right.mean(), 2), f"{time.time() - start:.0f}s", flush=True)
    del model
