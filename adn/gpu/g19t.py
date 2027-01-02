"""Series G19t on a graphics card: a public model with coarse weights TRAINED to read a memory of solved problems.
(adn/README.md, chapter 8; limits T0-T3 in docs/15-adn-r-vyzkumna-vetev.md, chapter 23.)

Series G19 showed the form without training: the memory of solved problems only put in front of the finished coarse
model made it worse (73.0 -> 68.2 per cent), the exact model bore it (79.6 -> 78.4).  Here the idea is tried in its
trained form (rule 12): the weights of the model stay as they are (the coarse one stays coarse) and a small added
part (a low-rank addition to every linear layer of the blocks, "LoRA") is trained on the 7,473 solved training
problems of GSM8K.

Adopted (docs/16-plan-stavby.md): a short targeted training gives a coarse model its arithmetic back (B17, shown for
4 bits), low-rank additions, training with retrieved examples in the prompt, the learned address (A2).
New and measured here (gap E-23, trained form): a model with three values of a weight trained to read a memory of
solved procedures, against its exact twin with the same training, with megabytes.

  g19t.py data  WORK [key=value ...]           adds to g19data.json (made by g19.py data) the neighbours of every solved problem
  g19t.py train WORK NAME MODEL [key=value ...]
        keys: memory (1: trained and asked with the four most similar solved problems; 0: the problem alone)
              weight_bits (bits a weight takes in the model's own packed file; 0 = 16)   rank   rounds (passes over the data)
              batch   lr   limit (only so many test problems)   learn (only so many training problems)   most
              before (1: the untrained model is asked first, for the trial)
  g19t.py table WORK CSV
  g19t.py limits FOLDER                        the limits T1-T3 from the results in FOLDER

Arms (names): t17m, t17p (the coarse model: reader of the memory / trained on the problem alone), q17m, q17p (the exact twin).
"""

import json, math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2, g19
from g1 import settings

TARGETS = ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj")
# right answers of the untrained models on the same 500 problems in series G19 (docs/15, chapter 22); not measured again
UNTRAINED = dict(q17=dict(plain=79.6, near4=78.4, megabytes=3441.1), t17=dict(plain=73.0, near4=68.2, megabytes=456.9))
ORDER = ("t17m", "t17p", "q17m", "q17p")
# Pieces of text (examples times the longest example) that go through the model in one part of a training batch.  With
# the added parts on every layer a piece takes about 4.4 MB of the card's memory at 1.7 thousand million weights, so a
# card with 46 GB holds about 10,000; the first start of the arm with the memory ran out at batches of 8 long prompts.
ROOM = 6000


def data(work, args):
    c = settings(args, dict(k=4))
    d = json.load(open(f"{work}/g19data.json"))
    asked = [s["question"] for s in d["store"]]
    tops = g2.dense_tops(asked, asked, k=min(c["k"] + 1, len(asked)))
    d["store_near"] = [[int(j) for j in top if j != i][: c["k"]] for i, top in enumerate(tops)]  # a solved problem is never its own example
    json.dump(d, open(f"{work}/g19tdata.json", "w"))
    own = np.mean([any(d["store"][j]["answer"] == s["answer"] for j in near) for s, near in zip(d["store"], d["store_near"])])
    print("solved problems to learn from", len(d["store"]), "| neighbours each", len(d["store_near"][0]), "| the right number stands among the shown answers:",
          round(100 * own, 1), "%", flush=True)


def add_parts(model, rank, scale=2.0):
    """a trainable low-rank addition on every linear layer of the blocks; the model's own weights stay frozen"""
    import torch as t

    class Added(t.nn.Module):
        def __init__(self, base):
            super().__init__()
            self.base = base
            self.a = t.nn.Parameter(t.randn(rank, base.in_features, device=base.weight.device) / math.sqrt(base.in_features))
            self.b = t.nn.Parameter(t.zeros(base.out_features, rank, device=base.weight.device))

        def forward(self, x):
            y = self.base(x)
            return y + (t.nn.functional.linear(t.nn.functional.linear(x.to(self.a.dtype), self.a), self.b) * scale).to(y.dtype)

    params = []
    for holder_name, holder in list(model.named_modules()):
        if ".layers." not in "." + holder_name + ".":
            continue
        for key in TARGETS:
            if isinstance(getattr(holder, key, None), t.nn.Linear):
                part = Added(getattr(holder, key))
                setattr(holder, key, part)
                params += [part.a, part.b]
    return params, len(params) // 2


def examples(tok, d, memory, learn):
    """the training texts: the prompt (with the four nearest other solved problems, or alone) and the worked solution"""
    rows = []
    for i, s in enumerate(d["store"][: learn or len(d["store"])]):
        if memory:
            prompt = g2.chat(tok, g19.SOLVE_MEMORY, g19.shown([d["store"][j] for j in d["store_near"][i]]) + "Problem: " + s["question"])
        else:
            prompt = g2.chat(tok, g2.SOLVE, s["question"])
        rows.append((prompt, f"{s['steps']}\nAnswer: {s['answer']}" + tok.eos_token))
    return rows


def ask(model, tok, device, d, cond, c, batch):
    problems, prompts = g19.prompts_of(tok, d, cond, c["limit"])
    t0 = time.time()
    texts, pieces = g2.write(model, tok, device, prompts, batch, c["most"])
    replies = [g2.last_number(x) for x in texts]
    rows = [dict(id=p["id"], reply=r[:40], ok=bool(g2.same_number(r, p["answers"][0])), ended="Answer:" in x) for p, r, x in zip(problems, replies, texts)]
    print(time.strftime("%H:%M:%S"), "asked", cond, len(rows), "right", round(100 * np.mean([r["ok"] for r in rows]), 1), "| pieces per second", round(pieces / max(time.time() - t0, 1e-9), 1),
          "| e.g.", json.dumps([(p["question"][:50], x[-60:], p["answers"][0]) for p, x in list(zip(problems, texts))[:2]]), flush=True)
    return rows


def one_part(model, tok, device, pairs, pieces):
    import torch as t

    width = max(len(a) + len(y) for a, y in pairs)
    x = t.tensor([a + y + [tok.pad_token_id] * (width - len(a) - len(y)) for a, y in pairs], device=device)
    mask = t.tensor([[1] * (len(a) + len(y)) + [0] * (width - len(a) - len(y)) for a, y in pairs], device=device)
    want = t.tensor([[-100] * len(a) + y + [-100] * (width - len(a) - len(y)) for a, y in pairs], device=device)
    keep = want[:, 1:] != -100  # the places of the solution; the word scores are computed only there (the whole table of scores would take gigabytes)
    with t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
        hidden = model.base_model(input_ids=x, attention_mask=mask).last_hidden_state
        logits = model.get_output_embeddings()(hidden[:, :-1][keep])
    loss = t.nn.functional.cross_entropy(logits.float(), want[:, 1:][keep], reduction="sum") / pieces
    loss.backward()
    return loss.item()


def parts_of(pairs, room):
    """the batch cut in halves until a part (its examples times its longest example) holds at most `room` pieces"""
    if len(pairs) == 1 or len(pairs) * max(len(a) + len(y) for a, y in pairs) <= room:
        return [pairs]
    half = len(pairs) // 2
    return parts_of(pairs[:half], room) + parts_of(pairs[half:], room)


def descend(model, tok, device, pairs, pieces, room=ROOM):
    """adds to the gradients the loss of these (prompt, solution) pairs, counted on the solution only and divided by the
    pieces of the whole batch.  A batch too large for the card goes in parts, one after the other (the same gradient,
    so the result stays comparable): it is cut beforehand by its number of pieces, and when the card's memory still does
    not hold a part, the step starts again with every part halved.

    The first form of this fallback (2 Jan 2027) tried the halves inside the "except" block: there the failed attempt
    still held its memory, so the halves failed too and the arm with the long prompts stopped.  Now the retry happens
    after the block is left and the gradients of the failed attempt are thrown away."""
    import gc
    import torch as t

    parts = parts_of(pairs, room)
    while True:
        failed = False
        try:
            return sum(one_part(model, tok, device, part, pieces) for part in parts)
        except t.OutOfMemoryError:
            failed = True
        if failed:  # outside the except block: the failed attempt no longer holds its memory
            if all(len(part) == 1 for part in parts):
                raise RuntimeError("one training example alone does not fit the memory of the card")
            for p in model.parameters():
                p.grad = None  # the step starts again from nothing
            gc.collect()
            t.cuda.empty_cache()
            parts = [half for part in parts for half in ([part[: len(part) // 2], part[len(part) // 2:]] if len(part) > 1 else [part])]
            print("out of memory: the step starts again in", len(parts), "parts", flush=True)


def train(work, name, model_name, args):
    import torch as t

    c = settings(args, dict(memory=1, weight_bits=0.0, rank=16, rounds=2, batch=8, lr=2e-4, limit=0, learn=0, most=g2.LONG, seed=0, before=0))
    d = json.load(open(f"{work}/g19tdata.json"))
    tok, model, device = g2.load(model_name)
    base = sum(p.numel() for p in model.parameters())
    t.manual_seed(c["seed"])
    params, wrapped = add_parts(model, c["rank"])
    added = sum(p.numel() for p in params)
    megabytes = base * (c["weight_bits"] or 16) / 8e6 + added * 16 / 8e6
    print("model", model_name, "| own weights", base, "(frozen) | added part", added, "numbers on", wrapped, "layers | megabytes", round(megabytes, 1), flush=True)
    rows = examples(tok, d, c["memory"], c["learn"])
    own, other = ("near4", "plain") if c["memory"] else ("plain", "near4")
    ask_batch = 32 if model.config.hidden_size <= 2100 else 12
    opt = t.optim.AdamW(params, lr=c["lr"], weight_decay=0.0, betas=(0.9, 0.99))
    steps_a_round = math.ceil(len(rows) / c["batch"])
    total, step, began, curve, got, rng = steps_a_round * c["rounds"], 0, time.time(), [], {}, np.random.default_rng(c["seed"])
    batch = c["batch"]
    if c["before"]:  # the trial: the untrained model with the added part in place (it adds nothing yet) answers as in series G19
        got["round0"] = {own: ask(model, tok, device, d, own, c, ask_batch)}
    for r in range(c["rounds"]):
        model.train()
        tok.padding_side = "right"
        order = rng.permutation(len(rows))
        # chunks of similar length (less padding), the chunks in a random order
        chunks = [sorted(order[a : a + 64 * batch], key=lambda i: len(rows[i][0])) for a in range(0, len(order), 64 * batch)]
        batches = [ch[a : a + batch] for ch in chunks for a in range(0, len(ch), batch)]
        rng.shuffle(batches)
        seen = []
        for idx in batches:
            rate = c["lr"] * min(1.0, (step + 1) / 30) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / total)))
            for g in opt.param_groups:
                g["lr"] = rate
            opt.zero_grad(set_to_none=True)
            pairs = [(tok(rows[i][0], add_special_tokens=False).input_ids, tok(rows[i][1], add_special_tokens=False).input_ids) for i in idx]
            loss = descend(model, tok, device, pairs, sum(len(y) for _, y in pairs))
            t.nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
            step += 1
            seen.append(loss)
            if step % 25 == 0 or step == total:
                print(time.strftime("%H:%M:%S"), f"round {r + 1} step {step} of {total} loss {np.mean(seen[-25:]):.4f} seconds {time.time() - began:.0f}", flush=True)
        curve.append(dict(round=r + 1, loss=round(float(np.mean(seen)), 4), loss_last_tenth=round(float(np.mean(seen[-max(1, len(seen) // 10):])), 4), seconds=round(time.time() - began)))
        model.eval()
        got[f"round{r + 1}"] = {own: ask(model, tok, device, d, own, c, ask_batch)}
        save(work, name, model_name, c, base, added, megabytes, curve, got, began)
    got[f"round{c['rounds']}"][other] = ask(model, tok, device, d, other, c, ask_batch)  # beside: asked in the other condition
    save(work, name, model_name, c, base, added, megabytes, curve, got, began)
    t.save({n: p.detach().cpu() for n, p in model.named_parameters() if p.requires_grad}, f"{work}/g19t_{name}.added.pt")  # the added part only; not exported


def save(work, name, model_name, c, base, added, megabytes, curve, got, began):
    json.dump(dict(name=name, model=model_name, **c, weights=base, added=added, megabytes=round(megabytes, 1), seconds=round(time.time() - began), curve=curve, sets=got),
              open(f"{work}/g19t_{name}.json", "w"))


def finished(folder):
    import gzip

    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g19t_") and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            # files of the second wave that are not trained runs (the teacher's summary, the untrained runs) have no "rounds"
            if "sets" in r and "rounds" in r and f"round{r['rounds']}" in r["sets"] and len(r["sets"][f"round{r['rounds']}"]) == 2:
                runs[r["name"]] = r
    return runs


def right(r, cond, round_=None):
    rows = r["sets"][f"round{round_ or r['rounds']}"].get(cond)
    return None if rows is None else np.array([x["ok"] for x in rows], float)


def table(work, csv):
    import pandas as pd

    runs, rows = finished(work), []
    for name in [n for n in ORDER if n in runs] + sorted(set(runs) - set(ORDER)):
        r = runs[name]
        own, other = ("near4", "plain") if r["memory"] else ("plain", "near4")
        row = dict(run=name, trained="with the memory" if r["memory"] else "the problem alone", megabytes=r["megabytes"], added_megabytes=round(r["added"] * 16 / 8e6, 1),
                   untrained_plain=UNTRAINED.get(name[:3], {}).get("plain"), untrained_near4=UNTRAINED.get(name[:3], {}).get("near4"))
        for k in range(1, r["rounds"] + 1):
            row[f"round{k}_{own}"] = round(100 * float(right(r, own, k).mean()), 1)
            row[f"round{k}_loss"] = r["curve"][k - 1]["loss"]
        row[f"beside_{other}"] = round(100 * float(right(r, other).mean()), 1)
        row["minutes"] = round(r["seconds"] / 60)
        rows.append(row)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    print(frame.to_string(index=False))


def limits(folder):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 23), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:10s} {text}", flush=True)

    whole = lambda *names: all(n in runs and len(right(runs[n], "near4")) == 500 for n in names)
    if whole("t17m"):
        mean, low, high = g2.interval(right(runs["t17m"], "near4"), rng)
        say("T1", "met" if mean >= 78.6 else "NOT met", f"the coarse reader with the memory ({runs['t17m']['megabytes']:.0f} MB): {mean} % [{low}, {high}] "
                                                         f"(limit: at least 78.6; the untrained exact model alone has 79.6 % at {UNTRAINED['q17']['megabytes']:.0f} MB)")
    else:
        say("T1", "not run", "t17m on all 500 problems")
    if whole("t17m", "t17p"):
        mean, low, high = g2.interval(right(runs["t17m"], "near4") - right(runs["t17p"], "plain"), rng)
        say("T2", "met" if mean >= 2 else "NOT met", f"the coarse reader with the memory minus the coarse model trained on the problem alone: {mean} points [{low}, {high}] (limit: at least 2)")
    else:
        say("T2", "not run", "t17m and t17p")
    if whole("t17m", "q17m"):
        mean, low, high = g2.interval(right(runs["q17m"], "near4") - right(runs["t17m"], "near4"), rng)
        say("T3", "met" if mean <= 3.3 else "NOT met", f"exact minus coarse, both trained with the memory: {mean} points [{low}, {high}] (limit: at most 3.3; untrained and alone it was 6.6)")
    else:
        say("T3", "not run", "t17m and q17m")


if __name__ == "__main__":
    dict(data=lambda a: data(a[0], a[1:]), train=lambda a: train(a[0], a[1], a[2], a[3:]), table=lambda a: table(a[0], a[1]), limits=lambda a: limits(a[0]))[sys.argv[1]](sys.argv[2:])
