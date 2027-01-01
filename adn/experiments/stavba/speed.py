"""Time and memory measured on the running program (the review of 1 January 2027: a count of multiply-adds is not time).

One model per run (so that the peak of memory belongs to it).  The test items of a task are read one at a time, as
messages come in an office: milliseconds per item (after 3 warm-up items) and the peak of resident memory of the
whole process.
  gen     a generative model: the item inside the instruction, its blocks over every token and the output layer once
          (the cost of the row "alone" in routine.py)
  vector  the same model reading only the direction vector (the cost of "memory" and "reader": no output layer)
  read    a model that only reads (routine_encoder.py), the bare text
The machine: what this session runs on (4 processor cores, no graphics card), 16-bit numbers for the generative models.

Usage: speed.py TASK TASK_DIR N_ITEMS OUT_CSV KIND MODEL      (the row is added to OUT_CSV)
"""

import csv, os, resource, sys, time
import torch as t
import routine

task, folder, n, out, kind, name = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]
words, items = routine.load_task(task, folder, raw=kind == "read")
texts, _ = items("test", n + 3)
if kind == "read":
    from transformers import AutoModel, AutoTokenizer
    tok, model = AutoTokenizer.from_pretrained(name), AutoModel.from_pretrained(name).eval()

    def one(text):
        x = tok([text], truncation=True, max_length=256, return_tensors="pt")
        return model(**x).last_hidden_state.mean(1)
else:
    import adnr
    tok, model = adnr.load(name)
    ids = t.tensor([tok.encode(w, add_special_tokens=False)[0] for w in words]) if words else None

    def one(text):
        h = model.model(input_ids=t.tensor([tok.encode(text)])).last_hidden_state[:, -1]
        return model.lm_head(h)[:, ids] if kind == "gen" and ids is not None else h

with t.inference_mode():
    for text in texts[:3]:
        one(text)
    start = time.time()
    for text in texts[3:]:
        one(text)
ms = (time.time() - start) / n * 1000
peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
new = not os.path.exists(out)
with open(out, "a") as f:
    w = csv.writer(f)
    if new:
        w.writerow("task model how items milliseconds_per_item peak_memory_megabytes threads".split())
    w.writerow([task, name, kind, n, round(ms, 2), round(peak), t.get_num_threads()])
print(task, name, kind, n, round(ms, 2), round(peak), flush=True)
