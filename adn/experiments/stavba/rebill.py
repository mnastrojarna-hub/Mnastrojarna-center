"""Recomputes the compute bill in the routine tables (correction after the review of 1 January 2027).

Before: a model was charged its whole multiply-adds per generated token (blocks + output layer over the vocabulary)
for every token of the item.  The code never did that work: the output layer runs once per item where the class words
are scored ("alone") and not at all where only the direction vector is read (memory, reader, all of "requests").
Now:    blocks x tokens of the item
        + the output layer once, only in the rows "alone"
        + the search (cases x numbers of the address) or the reader (classes x width).
A model that only reads (routine_encoder.py) had no output layer in its bill, so its own cost stays; its ratio to the
big model changes because the big model's cost changes.  The reference is, as before, the biggest model of the task:
its answer "alone" for news and spam, its memory over the whole vector for requests.
Still not in this count: attention over the tokens, padding of batches, sorting of the neighbours.  Time and memory
measured on a running program are in speed.py.

The tables are rewritten in place (columns bill_vs_last_model / bill_vs_big, times_cheaper, share_of_whole_core_bill);
bill_models.csv lists what the count was made from.  Nothing else in the tables changes.

Usage: rebill.py RESULTS_DIR NEWS_DIR SPAM_DIR REQUESTS_DIR
"""

import csv, glob, json, re, sys
import numpy as np
from huggingface_hub import hf_hub_download
from safetensors import safe_open
from transformers import AutoTokenizer
import routine

R, FOLDER = sys.argv[1], dict(news=sys.argv[2], spam=sys.argv[3], requests=sys.argv[4])
MODELS = {"SmolLM2-135M": "HuggingFaceTB/SmolLM2-135M", "SmolLM2-360M": "HuggingFaceTB/SmolLM2-360M", "Qwen2.5-0.5B": "Qwen/Qwen2.5-0.5B",
          "Qwen2.5-1.5B": "Qwen/Qwen2.5-1.5B", "Qwen2.5-3B": "Qwen/Qwen2.5-3B"}
CLASSES, BIG, N_TEST = dict(news=4, spam=2, requests=77), "Qwen2.5-3B", 1000


def which(text):
    """the generative model a row speaks of, None for a model that only reads"""
    return next((k for k in MODELS if k in text), None)


info = {}
for short, name in MODELS.items():
    folder = hf_hub_download(name, "config.json", local_files_only=True).rsplit("/", 1)[0]
    blocks = head = 0
    for path in glob.glob(f"{folder}/*.safetensors"):
        with safe_open(path, "pt") as f:
            for key in f.keys():
                shape = f.get_slice(key).get_shape()
                if len(shape) == 2 and "embed_tokens" in key:
                    head, width = shape[0] * shape[1], shape[1]          # the output layer is the word table (tied)
                elif len(shape) == 2 and "lm_head" not in key:
                    blocks += shape[0] * shape[1]
    tok = AutoTokenizer.from_pretrained(name)
    tokens = {}
    for task in FOLDER:
        prompts, _ = routine.load_task(task, FOLDER[task])[1]("test", N_TEST)
        tokens[task] = float(np.mean([len(tok.encode(p)) for p in prompts]))
    info[short] = dict(blocks=blocks, head=head, width=width, tokens=tokens)
    print(short, info[short], flush=True)

read = lambda m, task: info[m]["tokens"][task] * info[m]["blocks"]                    # the blocks over the tokens of one item
old = lambda m, task: info[m]["tokens"][task] * (info[m]["blocks"] + info[m]["head"])  # what was charged before
big = {t: read(BIG, t) + (10000 * info[BIG]["width"] if t == "requests" else info[BIG]["head"]) for t in FOLDER}
big_old = {t: old(BIG, t) for t in FOLDER}


def single(task, model, what, n):
    m, cost = which(model), None
    cost = read(m, task)
    if what.startswith("alone"):
        return cost + info[m]["head"]
    if "whole vector" in what:
        return cost + n * info[m]["width"]
    if "short 64" in what or "taught" in what:
        return cost + n * 64
    if what.startswith("reader"):
        return cost + CLASSES[task] * info[m]["width"]
    raise ValueError(what)


share = lambda note: float(re.search(r"answers ([0-9.]+) % of items", note).group(1)) / 100


def rewrite(path, change):
    rows = list(csv.reader(open(path)))
    head, out = rows[0], [rows[0]]
    for row in rows[1:]:
        r = dict(zip(head, row))
        change(r)
        out.append([r[h] for h in head])
    with open(path, "w") as f:
        csv.writer(f).writerows(out)
    print("rewritten", path.split("/")[-1], len(out) - 1, "rows")


def routine_row(r):
    task, n = r["task"], int(r["stored_cases"] or 0)
    if " -> " in r["model"]:
        small = r["model"].split(" -> ")[0]
        what = "memory whole vector" if "whole vector" in r["what"] else "memory short 64"
        bill = (single(task, small, what, n) + (1 - share(r["note"])) * big[task]) / big[task]
    else:
        bill = single(task, r["model"], r["what"], n) / big[task]
    r["bill_vs_last_model"], r["times_cheaper"] = round(bill, 4), round(1 / bill, 2)


for name in ("routine_news", "routine_spam", "routine_requests", "routine_news_taught"):
    rewrite(f"{R}/{name}.csv", routine_row)


def encoder_row(r):      # its own cost (with the search) stays: big_old / times; only the reference changes
    bill = big_old[r["task"]] / float(r["times_cheaper"]) / big[r["task"]]
    r["bill_vs_big"], r["times_cheaper"] = round(bill, 5), round(1 / bill, 1)


for path in sorted(glob.glob(f"{R}/encoder_*.csv")):
    rewrite(path, encoder_row)


def alone(task, model, times):
    """the cost of reading one item relative to the big model: a generative core by the new count, a reading model as it was"""
    return read(which(model), task) / big[task] if which(model) else big_old[task] / times / big[task]


def more_row(r, state={}):
    task = r["task"]
    if " -> " not in r["model"]:
        state[r["model"]] = bill = 1.0 if which(r["model"]) == BIG else alone(task, r["model"], float(r["times_cheaper"]))
    else:
        bill = state[r["model"].split(" -> ")[0]] + 1 - share(r["note"])
    r["bill_vs_big"], r["times_cheaper"] = round(bill, 4), round(1 / bill, 2)


for path in sorted(glob.glob(f"{R}/routine_more_*.csv")):
    rewrite(path, more_row)


def pair_row(r, state={}):
    task, what = r["task"], r["what"]
    if " + " not in r["pair"]:
        bill = 1.0
    elif "alone" in what:
        a, b = r["pair"].split(" + ")
        bill = alone(task, a if "first" in what else b, float(r["times_cheaper"]))
        state[r["pair"], "first" in what] = bill
    else:
        bill = state[r["pair"], True] + state[r["pair"], False] + (1 - share(r["note"]) if "agree" in what else 0)
    r["bill_vs_big"], r["times_cheaper"] = round(bill, 4), round(1 / bill, 2)


for path in sorted(glob.glob(f"{R}/routine_pair_*.csv")):
    rewrite(path, pair_row)


def depth_row(r):        # reading needs no output layer: the whole core is its layers
    r["share_of_whole_core_bill"] = round(int(r["layers_computed"]) / int(r["layers_all"]), 3)


for path in sorted(glob.glob(f"{R}/routine_depth_*.csv")):
    rewrite(path, depth_row)

with open(f"{R}/bill_models.csv", "w") as f:
    w = csv.writer(f)
    w.writerow("model blocks_madds_per_token output_layer_madds width tokens_per_item_news tokens_per_item_spam tokens_per_item_requests".split())
    for m, x in info.items():
        w.writerow([MODELS[m], x["blocks"], x["head"], x["width"]] + [round(x["tokens"][t], 1) for t in ("news", "spam", "requests")])
print(json.dumps({t: round(big_old[t] / big[t], 3) for t in FOLDER}), "= how many times the big model was overcharged")
