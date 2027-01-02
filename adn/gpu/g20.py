"""Series G20 on a graphics card: the first heap on a real model across kinds of tasks.
(adn/README.md, chapter 8; limits H0-H4 in docs/15-adn-r-vyzkumna-vetev.md, chapter 24.)

One public model with three values of a weight keeps its weights as they are and gets ONE small added part (a low-rank
addition to every linear layer of the blocks), trained once on a mix of three kinds of tasks, each with its memory in
the prompt:
  nq      real queries, the three paragraphs found by the learned address     -> the short answer      (memory of facts)
  hotpot  questions that need two facts, the ten paragraphs that come with it -> the short answer      (two facts)
  gsm     school arithmetic, the four most similar other solved problems      -> the steps and a number (memory of procedures)
          (solved=FOLDER: the solved problems and the targets are the exact model's OWN VERIFIED solutions, built by
           g19u.py teach + data into FOLDER; the short worked solutions of the data set made a coarse model worse:
           73.0 -> 61.2 %, series G19t, and that is a known effect, docs/16 row B21)
Its exact twin gets the same.  Both are then asked on the unchanged question sets of series G2 (2,000 + 1,000 + 500
questions, every condition of G2) and on the arithmetic with the memory of solved problems (series G19).

Adopted (docs/16-plan-stavby.md): the coarse public model (B2, B3), a model trained to answer from supplied text (A3),
training to read retrieved texts, a short targeted training that gives a coarse model its arithmetic back (B17),
low-rank additions on coarse weights (B18).  The numbers of the untrained models come from series G2 and G19 and are
not measured again (the coarse one is measured once more here, as a check: limit H0).
New and measured here: one coarse model, one added part, both memories, several kinds of tasks, against the exact twin,
in megabytes; and whether the training broke what the model could do without a memory.

  g20.py data  WORK [HOTPOT_TRAIN_PARQUET ...] [key=value ...]    the training mix (needs data.json, g2data.json of g2.py data
                                                                  and g19tdata.json of g19t.py data in WORK)
        keys: nq, hotpot (so many training examples of the kind; 6000)   store (a trial: only so many memory paragraphs)
              solved (folder with g19tdata.json of the solved problems; default WORK)
  g20.py train WORK NAME MODEL [key=value ...]
        keys: weight_bits (bits a weight takes in the model's own packed file; 0 = 16)   rank   rounds   batch   lr
              learn (only so many training examples of each kind)   limit (only so many test questions of each set)
              before (1: the untrained model is asked first on everything)   most (longest written solution)
              solved (folder with g19tdata.json of the solved problems; default WORK)
  g20.py table WORK CSV
  g20.py limits FOLDER                                            the limits H0-H4 from the results in FOLDER

Arms (names): t17s (the coarse model with the heap), q17s (the exact twin with the same).
"""

import json, math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2, g19, g19t
from g1 import inside, norm, settings

HEAD = ("nq_dense", "hotpot_given", "gsm_near4")  # the three main conditions: each kind of task with its memory
CLOSED = ("nq_closed", "hotpot_closed", "gsm")  # the same kinds without any memory
# the number of the untrained exact twin a main condition is held against (limits H1 and H4 as written in docs/15, chapter
# 24: 43.4 / 46.3 / 79.6 - for the arithmetic the twin ALONE on the problem, its better number; with the memory it has 78.4)
BAR = dict(nq_dense="nq_dense", hotpot_given="hotpot_given", gsm_near4="gsm")
CONDITIONS = g2.CONDITIONS + ("gsm_near4",)
# right answers (per cent) of the untrained models on the same questions: series G2 (docs/15, chapter 7) and, for the
# arithmetic with the memory of solved problems, series G19 (chapter 22)
UNTRAINED = dict(
    q17=dict(megabytes=3441.1, nq_closed=10.4, nq_word=29.1, nq_dense=43.4, nq_gold=69.8, hotpot_closed=11.6, hotpot_given=46.3, gsm=79.6, gsm_near4=78.4),
    t17=dict(megabytes=456.9, nq_closed=8.9, nq_word=29.4, nq_dense=42.9, nq_gold=72.0, hotpot_closed=12.0, hotpot_given=44.4, gsm=73.0, gsm_near4=68.2),
    q4=dict(megabytes=8044.9, nq_closed=17.2, nq_word=34.1, nq_dense=47.7, nq_gold=75.7, hotpot_closed=18.3, hotpot_given=59.3, gsm=91.2, gsm_near4=90.0),
    t4=dict(megabytes=1068.3, nq_closed=13.5, nq_word=32.5, nq_dense=46.5, nq_gold=74.0, hotpot_closed=14.8, hotpot_given=53.3, gsm=84.2, gsm_near4=85.6))
TWIN = dict(t17="q17", t4="q4")
ORDER = ("t17s", "q17s", "t4s", "q4s")


def data(work, args):
    import pandas as pd

    paths, keys = [a for a in args if "=" not in a], [a for a in args if "=" in a]
    c = settings(keys, dict(nq=6000, hotpot=6000, store=0, solved=""))
    d1 = json.load(open(f"{work}/data.json"))
    tested = {norm(q["question"]) for q in json.load(open(f"{work}/g2data.json"))["nq"]}
    store = d1["store"][: c["store"] or None]
    # (a) memory of facts: training questions of series G1 (never a test question), three paragraphs by the learned address;
    # only the examples where the answer stands in one of the three paragraphs (the skill trained is reading, not guessing)
    pool = [it for it in d1["items"] if it["part"] == "train" and norm(it["question"]) not in tested][: 3 * c["nq"]]
    found, nq = g2.dense_tops(store, [it["question"] for it in pool]), []
    for it, top in zip(pool, found):
        shown = [store[i] for i in top]
        held = [a for a in it["answers"] if any(inside(norm(a), norm(p)) for p in shown)]
        if held and len(nq) < c["nq"]:
            nq.append(dict(kind="nq", question=it["question"], paragraphs=shown, answer=min(held, key=len)))
    # (b) two facts: the training part of HotpotQA, the ten paragraphs that come with a question, in the form of series G2
    if paths:
        hot = pd.concat([pd.read_parquet(p) for p in paths])
    else:
        from huggingface_hub import hf_hub_download

        hot = pd.read_parquet(hf_hub_download("hotpotqa/hotpot_qa", "distractor/train-00000-of-00002.parquet", repo_type="dataset"))
    asked = {norm(q["question"]) for q in json.load(open(f"{work}/g2data.json"))["hotpot"]}
    hotpot = [dict(kind="hotpot", question=str(r.question).strip().rstrip("?"), answer=str(r.answer),
                   paragraphs=[f"{title}: {''.join(sents)}"[: g2.PARA] for title, sents in zip(r.context["title"], r.context["sentences"])])
              for r in hot.head(2 * c["hotpot"]).itertuples() if norm(str(r.question).strip().rstrip("?")) not in asked][: c["hotpot"]]
    json.dump(dict(nq=nq, hotpot=hotpot), open(f"{work}/g20data.json", "w"))
    print("training examples: nq", len(nq), f"(of {len(pool)} looked at; the answer stands in the three found paragraphs)", "| hotpot", len(hotpot),
          "| gsm", len(json.load(open(f"{c['solved'] or work}/g19tdata.json"))["store"]), "| memory paragraphs", len(store), flush=True)
    print("e.g.", json.dumps([nq[0]["question"][:80], nq[0]["answer"], hotpot[0]["question"][:80], hotpot[0]["answer"]]), flush=True)


def examples(tok, d, d19, learn):
    """the training texts (prompt, what is to be written), the prompts in exactly the form of series G2 and G19"""
    rows = []
    for kind in ("nq", "hotpot"):
        for e in d[kind][: learn or None]:
            rows.append((g2.chat(tok, g2.ASK_MEMORY, g2.memory(e["paragraphs"]) + f"Question: {e['question']}?"), e["answer"] + tok.eos_token, kind))
    rows += [(p, y, "gsm") for p, y in g19t.examples(tok, d19, 1, learn)]
    return rows


def ask(model, tok, device, d2, d19, c, batch):
    """every condition of series G2 (the same prompts and the same check as g2.run) and the arithmetic with the memory of
    solved problems (as g19t.ask); name of the condition -> one row for each question"""
    got = {}
    for cond, (questions, paragraphs) in g2.sets(d2, c["limit"]).items():
        sums, t0 = cond == "gsm", time.time()
        if sums:
            prompts = [g2.chat(tok, g2.SOLVE, q["question"]) for q in questions]
        elif paragraphs is None:
            prompts = [g2.chat(tok, g2.ASK, f"Question: {q['question']}?") for q in questions]
        else:
            prompts = [g2.chat(tok, g2.ASK_MEMORY, g2.memory(ps) + f"Question: {q['question']}?") for q, ps in zip(questions, paragraphs)]
        texts, pieces = g2.write(model, tok, device, prompts, max(1, batch // (1 if paragraphs is None else 4 if len(paragraphs[0]) > 3 else 2)), c["most"] if sums else g2.SHORT)
        replies = [g2.last_number(x) if sums else x.strip().split("\n")[0] for x in texts]
        got[cond] = [dict(id=q["id"], reply=r[:80], ok=bool(g2.same_number(r, q["answers"][0]) if sums else g2.right(r, q["answers"])), kept=q.get("kept"),
                          refused="not enough information" in r.lower()) for q, r in zip(questions, replies)]
        print(time.strftime("%H:%M:%S"), "asked", cond, len(questions), "right", round(100 * np.mean([r["ok"] for r in got[cond]]), 1), "| pieces per second",
              round(pieces / max(time.time() - t0, 1e-9), 1), "| e.g.", json.dumps([(q["question"][:50], r[:50], q["answers"][0][:30]) for q, r in list(zip(questions, replies))[:2]]), flush=True)
    got["gsm_near4"] = g19t.ask(model, tok, device, d19, "near4", c, batch)
    return got


def train(work, name, model_name, args):
    import torch as t

    c = settings(args, dict(weight_bits=0.0, rank=16, rounds=1, batch=8, lr=2e-4, limit=0, learn=0, most=g2.LONG, seed=0, before=0, solved=""))
    d, d2 = (json.load(open(f"{work}/{f}.json")) for f in ("g20data", "g2data"))
    d19 = json.load(open(f"{c['solved'] or work}/g19tdata.json"))  # the solved problems: the memory of procedures and the targets of its kind
    tok, model, device = g2.load(model_name)
    base = sum(p.numel() for p in model.parameters())
    t.manual_seed(c["seed"])
    params, wrapped = g19t.add_parts(model, c["rank"])
    added = sum(p.numel() for p in params)
    megabytes = base * (c["weight_bits"] or 16) / 8e6 + added * 16 / 8e6
    print("model", model_name, "| own weights", base, "(frozen) | added part", added, "numbers on", wrapped, "layers | megabytes", round(megabytes, 1), flush=True)
    rows = examples(tok, d, d19, c["learn"])
    print("training examples", {k: sum(r[2] == k for r in rows) for k in ("nq", "hotpot", "gsm")}, flush=True)
    ask_batch = 32 if model.config.hidden_size <= 2100 else 12
    opt = t.optim.AdamW(params, lr=c["lr"], weight_decay=0.0, betas=(0.9, 0.99))
    batch = c["batch"]
    total, step, began, curve, got, rng = math.ceil(len(rows) / batch) * c["rounds"], 0, time.time(), [], {}, np.random.default_rng(c["seed"])
    keep = lambda: json.dump(dict(name=name, model=model_name, **c, weights=base, added=added, megabytes=round(megabytes, 1), seconds=round(time.time() - began),
                                  curve=curve, sets=got), open(f"{work}/g20_{name}.json", "w"))
    if c["before"]:  # the untrained model with the added part in place (it adds nothing yet): the check against series G2 and G19
        got["round0"] = ask(model, tok, device, d2, d19, c, ask_batch)
        keep()
    for r in range(c["rounds"]):
        model.train()
        tok.padding_side = "right"
        order = rng.permutation(len(rows))
        # chunks of similar length (less padding; a batch is then mostly of one kind), the batches in a random order
        chunks = [sorted(order[a : a + 64 * batch], key=lambda i: len(rows[i][0])) for a in range(0, len(order), 64 * batch)]
        batches = [ch[a : a + batch] for ch in chunks for a in range(0, len(ch), batch)]
        rng.shuffle(batches)
        seen, by_kind = [], {}
        for idx in batches:
            rate = c["lr"] * min(1.0, (step + 1) / 30) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / total)))
            for g in opt.param_groups:
                g["lr"] = rate
            opt.zero_grad(set_to_none=True)
            pairs = [(tok(rows[i][0], add_special_tokens=False).input_ids, tok(rows[i][1], add_special_tokens=False).input_ids) for i in idx]
            loss = g19t.descend(model, tok, device, pairs, sum(len(y) for _, y in pairs))  # the loss of a batch is a mean over its written pieces: no kind outweighs another by its length
            t.nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
            step += 1
            seen.append(loss)
            by_kind.setdefault(max(("nq", "hotpot", "gsm"), key=lambda k: sum(rows[i][2] == k for i in idx)), []).append(loss)
            if step % 25 == 0 or step == total:
                print(time.strftime("%H:%M:%S"), f"round {r + 1} step {step} of {total} loss {np.mean(seen[-25:]):.4f} seconds {time.time() - began:.0f}", flush=True)
        tenth = lambda x: round(float(np.mean(x[-max(1, len(x) // 10):])), 4)
        curve.append(dict(round=r + 1, loss=round(float(np.mean(seen)), 4), loss_last_tenth=tenth(seen), seconds=round(time.time() - began),
                          loss_first_tenth_by_kind={k: round(float(np.mean(v[: max(1, len(v) // 10)])), 4) for k, v in by_kind.items()},
                          loss_last_tenth_by_kind={k: tenth(v) for k, v in by_kind.items()}))
        model.eval()
        got[f"round{r + 1}"] = ask(model, tok, device, d2, d19, c, ask_batch)
        keep()
    t.save({n: p.detach().cpu() for n, p in model.named_parameters() if p.requires_grad}, f"{work}/g20_{name}.added.pt")  # the added part only; not exported


def finished(folder):
    import gzip

    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g20_") and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            if "sets" in r and f"round{r['rounds']}" in r["sets"]:
                runs[r["name"]] = r
    return runs


def right(r, cond, round_=None):
    rows = r["sets"].get(f"round{r['rounds'] if round_ is None else round_}", {}).get(cond)
    return None if rows is None else np.array([x["ok"] for x in rows], float)


def table(work, csv):
    import pandas as pd

    runs, rows = finished(work), []
    for name in [n for n in ORDER if n in runs] + sorted(set(runs) - set(ORDER)):
        r = runs[name]
        for label, k in (("untrained, here", 0), ("with the heap", r["rounds"])):
            if right(r, "gsm", k) is None:
                continue
            row = dict(run=name, what=label, megabytes=r["megabytes"] if k else round(r["megabytes"] - r["added"] * 16 / 8e6, 1))
            row.update({cond: round(100 * float(right(r, cond, k).mean()), 1) for cond in CONDITIONS})
            row["minutes"] = round(r["seconds"] / 60) if k else None
            rows.append(row)
        if name[:-1] in UNTRAINED:
            rows.append(dict(run=name, what="untrained, series G2 and G19", megabytes=UNTRAINED[name[:-1]]["megabytes"], **{cond: UNTRAINED[name[:-1]][cond] for cond in CONDITIONS}))
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    print(frame.to_string(index=False))
    for name, r in runs.items():
        print(name, "loss of the last tenth of the training, by kind:", r["curve"][-1]["loss_last_tenth_by_kind"], "| of the first tenth:", r["curve"][-1]["loss_first_tenth_by_kind"])


def limits(folder, coarse="t17s", exact="q17s"):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 24), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)
    size = dict(nq_closed=2000, nq_word=2000, nq_dense=2000, nq_gold=2000, hotpot_closed=1000, hotpot_given=1000, gsm=500, gsm_near4=500)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:10s} {text}", flush=True)

    def whole(name, k=None, conds=CONDITIONS):
        return name in runs and all(right(runs[name], cond, k) is not None and len(right(runs[name], cond, k)) == size[cond] for cond in conds)

    pct = lambda name, cond, k=None: round(100 * float(right(runs[name], cond, k).mean()), 1)
    was, twin = UNTRAINED[coarse[:-1]], UNTRAINED[TWIN[coarse[:-1]]]
    if whole(coarse, 0):
        off = {cond: round(pct(coarse, cond, 0) - was[cond], 1) for cond in g2.CONDITIONS}  # the conditions of series G2, as the limit is written
        say("H0", "met" if all(abs(v) <= 2 for v in off.values()) else "NOT met", f"the untrained coarse model here minus series G2, points: {off} (limit: within 2 on each)"
            f" | beside: with the four most similar solved problems of this run {pct(coarse, 'gsm_near4', 0)} % (series G19, the short worked solutions of the data set: {was['gsm_near4']} %)")
    else:
        say("H0", "not run", f"{coarse} untrained on every condition")
    if whole(coarse):
        r = runs[coarse]
        gap = {cond: round(pct(coarse, cond) - twin[BAR[cond]], 1) for cond in HEAD}
        ranges = {cond: g2.interval(right(r, cond), rng) for cond in HEAD}
        text = "; ".join(f"{cond} {ranges[cond][0]} % [{ranges[cond][1]}, {ranges[cond][2]}] against {twin[BAR[cond]]} %" for cond in HEAD)
        say("H1", "met" if all(v >= -1 for v in gap.values()) else "NOT met",
            f"the coarse model with the heap ({r['megabytes']:.0f} MB) against the untrained exact twin ({twin['megabytes']:.0f} MB): {text} (limit: at most 1 point under it on each)")
        if whole(coarse, 0, CLOSED):
            lost = {cond: g2.interval(right(r, cond) - right(r, cond, 0), rng) for cond in CLOSED}
            say("H2", "met" if all(v[0] >= -2 for v in lost.values()) else "NOT met",
                "without a memory, the coarse model with the heap minus the same model untrained, points: " + "; ".join(f"{cond} {v[0]} [{v[1]}, {v[2]}]" for cond, v in lost.items()) + " (limit: at least -2 on each)")
        else:
            lost = {cond: round(pct(coarse, cond) - was[cond], 1) for cond in CLOSED}
            say("H2", "met" if all(v >= -2 for v in lost.values()) else "NOT met", f"without a memory, the coarse model with the heap minus the untrained one of series G2, points: {lost} (limit: at least -2 on each)")
        say("H4", "met" if max(gap.values()) >= 5 and min(gap.values()) >= -1 else "NOT met",
            f"the coarse model with the heap minus the untrained exact twin, points: {gap} (limit: at least 5 on one main condition and not more than 1 under on any)")
    else:
        for h in ("H1", "H2", "H4"):
            say(h, "not run", f"{coarse} on every condition")
    if whole(coarse) and whole(exact):
        over = {cond: g2.interval(right(runs[exact], cond) - right(runs[coarse], cond), rng) for cond in HEAD}
        say("H3", "met" if all(v[0] <= 3.3 for v in over.values()) else "NOT met",
            "exact minus coarse, both with the heap, points: " + "; ".join(f"{cond} {v[0]} [{v[1]}, {v[2]}]" for cond, v in over.items()) + " (limit: at most 3.3 on each)")
    else:
        say("H3", "not run", f"{coarse} and {exact}")


if __name__ == "__main__":
    dict(data=lambda a: data(a[0], a[1:]), train=lambda a: train(a[0], a[1], a[2], a[3:]), table=lambda a: table(a[0], a[1]),
         limits=lambda a: limits(a[0], *a[1:]))[sys.argv[1]](sys.argv[2:])
