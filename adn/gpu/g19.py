"""Series G19 on a graphics card: does a memory of solved problems give back to a model with coarse weights the
reasoning that the coarse weights cost it?  (adn/README.md, chapter 8; limits V0-V3 in
docs/15-adn-r-vyzkumna-vetev.md, chapter 22.)

Adopted and only put together here (docs/16-plan-stavby.md): the public model with three values of a weight and the
exact model it was made from (B3; in series G2 the coarse one lost 6.6 and 7.0 points on school arithmetic in words),
solved examples shown before a problem, the learned address of series G2 (A2).  Nothing is trained.

New and measured here (gap E-23): how much of that loss is left when both models read, before the problem, the four
most similar solved problems of a memory of procedures (the 7,473 training problems of GSM8K with their worked
solutions).  A control reads four solved problems drawn at random, so that the gain of the similar ones can be told
from the gain of any examples.

  g19.py data  WORK [GSM_TEST_PARQUET GSM_TRAIN_PARQUET] [key=value ...]   the problems, the memory and the addresses
        keys, for a trial run: limit (only so many problems)   store (only so many solved problems in the memory)
  g19.py run   WORK NAME MODEL [key=value ...]
        keys: weight_bits (bits a weight takes in the model's own packed file; 0 = 16)   limit   batch
              most (how many pieces a reply may have; 400 as in series G2)
  g19.py table WORK CSV                                                    every finished run in one table
  g19.py limits FOLDER                                                     the limits V0-V3 from the results in FOLDER

Conditions (the same 500 test problems as in series G2, the same check of the answer):
  plain   the problem alone, with the prompt of series G2 (so the numbers of G2 must come out again: limit V0)
  rand4   four solved problems drawn at random from the memory, then the problem
  near4   the four solved problems whose questions lie closest to the problem (address: e5-base-v2), then the problem
"""

import json, os, re, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2
from g1 import norm, settings

CONDITIONS = ("plain", "rand4", "near4")
PAIRS = (("q17", "t17"), ("q4", "t4"), ("q8", "t8"))  # the exact model and the model with three values of a weight, the same size
ORDER = ("q06", "q17", "t17", "q4", "t4", "q8", "t8")
# right answers on the same 500 problems with the same prompt in series G2 (docs/15, chapter 7); q8 and t8 were not both run there
G2_RIGHT = dict(q17=79.6, t17=73.0, q4=91.2, t4=84.2)
SOLVE_MEMORY = g2.SOLVE + " The memory holds solved problems: use their way of solving when it fits."


def clean(answer):
    """a worked solution of GSM8K -> (the steps without the calculator marks, the number)"""
    steps, _, number = str(answer).partition("####")
    return re.sub(r"<<[^>]*>>", "", steps).strip(), number.strip().replace(",", "")


def data(work, args):
    import pandas as pd

    paths, keys = [a for a in args if "=" not in a], [a for a in args if "=" in a]
    c = settings(keys, dict(limit=0, store=0, k=4))
    if len(paths) >= 2:
        test, train = pd.read_parquet(paths[0]), pd.read_parquet(paths[1])
    else:
        from huggingface_hub import hf_hub_download

        test = pd.read_parquet(hf_hub_download("openai/gsm8k", "main/test-00000-of-00001.parquet", repo_type="dataset"))
        train = pd.read_parquet(hf_hub_download("openai/gsm8k", "main/train-00000-of-00001.parquet", repo_type="dataset"))
    problems = [dict(id=f"g{i}", question=str(r.question), answers=[clean(r.answer)[1]]) for i, r in enumerate(test.head(c["limit"] or 500).itertuples())]
    asked = {norm(p["question"]) for p in problems}
    store = [dict(question=str(r.question), steps=clean(r.answer)[0], answer=clean(r.answer)[1]) for r in train.head(c["store"] or len(train)).itertuples()]
    before = len(store)
    store = [s for s in store if norm(s["question"]) not in asked]  # a solved problem may never be one of the asked problems
    near, rng = g2.dense_tops([s["question"] for s in store], [p["question"] for p in problems], k=c["k"]), np.random.default_rng(19)
    for p, top in zip(problems, near):
        p["near"], p["rand"] = [int(i) for i in top], [int(i) for i in rng.choice(len(store), c["k"], replace=False)]
    json.dump(dict(problems=problems, store=store, k=c["k"]), open(f"{work}/g19data.json", "w"))
    same = np.mean([any(store[i]["answer"] == p["answers"][0] for i in p["near"]) for p in problems])
    same_rand = np.mean([any(store[i]["answer"] == p["answers"][0] for i in p["rand"]) for p in problems])
    print("problems", len(problems), "| solved problems in the memory", len(store), f"(taken out as asked: {before - len(store)})",
          "| the right number stands among the shown answers: near", round(100 * same, 1), "% random", round(100 * same_rand, 1), "%", flush=True)
    print("e.g.", json.dumps([problems[0]["question"][:120], store[problems[0]["near"][0]]["question"][:120]]), flush=True)


def shown(examples):
    return "Memory of solved problems:\n" + "\n\n".join(f"[{i + 1}] Problem: {e['question']}\nSolution: {e['steps']}\nAnswer: {e['answer']}"
                                                        for i, e in enumerate(examples)) + "\n\n"


def prompts_of(tok, d, cond, limit):
    problems, store = (d["problems"][:limit] if limit else d["problems"]), d["store"]
    if cond == "plain":  # exactly the prompt of series G2
        return problems, [g2.chat(tok, g2.SOLVE, p["question"]) for p in problems]
    key = "near" if cond == "near4" else "rand"
    return problems, [g2.chat(tok, SOLVE_MEMORY, shown([store[i] for i in p[key]]) + "Problem: " + p["question"]) for p in problems]


def run(work, name, model_name, args):
    c = settings(args, dict(weight_bits=0.0, limit=0, batch=0, most=g2.LONG))
    d = json.load(open(f"{work}/g19data.json"))
    tok, model, device = g2.load(model_name)
    weights, began, got, speed, read = sum(p.numel() for p in model.parameters()), time.time(), {}, {}, {}
    batch = c["batch"] or (32 if model.config.hidden_size <= 2100 else 12)
    for cond in CONDITIONS:
        problems, prompts = prompts_of(tok, d, cond, c["limit"])
        t0 = time.time()
        texts, pieces = g2.write(model, tok, device, prompts, batch, c["most"])  # plain: exactly the call of series G2; a too large batch is halved by write()
        replies = [g2.last_number(x) for x in texts]
        shown_answers = [[] if cond == "plain" else [d["store"][i]["answer"] for i in p["near" if cond == "near4" else "rand"]] for p in problems]
        rows = [dict(id=p["id"], reply=r[:40], ok=bool(g2.same_number(r, p["answers"][0])), copied=bool(any(g2.same_number(r, a) for a in s)),
                     ended="Answer:" in x) for p, r, x, s in zip(problems, replies, texts, shown_answers)]
        got[cond], speed[cond] = rows, round(pieces / max(time.time() - t0, 1e-9), 1)
        read[cond] = round(float(np.mean([len(tok(x, add_special_tokens=False).input_ids) for x in prompts[:100]])), 1)  # pieces read before a reply
        print(time.strftime("%H:%M:%S"), cond, len(rows), "right", round(100 * np.mean([r["ok"] for r in rows]), 1), "| pieces read", read[cond], "| pieces per second",
              speed[cond], "| e.g.", json.dumps([(p["question"][:50], r[:20], p["answers"][0]) for p, r in list(zip(problems, replies))[:2]]), flush=True)
    megabytes = weights * (c["weight_bits"] or 16) / 8e6
    json.dump(dict(name=name, model=model_name, weights=weights, megabytes=round(megabytes, 1), seconds=round(time.time() - began), speed=speed, read=read, sets=got),
              open(f"{work}/g19_{name}.json", "w"))


def finished(folder):
    """name -> result of every finished run in the folder (plain files, or gzipped as the export writes them)"""
    import gzip

    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g19_") and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            if "sets" in r:
                runs[r["name"]] = r
    return runs


def table(work, csv):
    import pandas as pd

    runs, rng, rows = finished(work), np.random.default_rng(0), []
    for name in [n for n in ORDER if n in runs] + sorted(set(runs) - set(ORDER)):
        r, row = runs[name], dict(run=name, megabytes=runs[name]["megabytes"])
        for cond in CONDITIONS:
            mean, low, high = g2.interval([x["ok"] for x in r["sets"][cond]], rng)
            row[cond], row[cond + "_low"], row[cond + "_high"] = mean, low, high
            row[cond + "_read"] = r["read"][cond]
        row["near4_copied_wrong"] = round(100 * float(np.mean([x["copied"] and not x["ok"] for x in r["sets"]["near4"]])), 1)
        rows.append(row)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    print(frame.to_string(index=False))


def limits(folder):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 22), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)
    ok = lambda name, cond: np.array([x["ok"] for x in runs[name]["sets"][cond]], float)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:16s} {text}", flush=True)

    def minus(a, b):  # right answers of a minus right answers of b, in points, with the 95 % interval
        return g2.interval(ok(*a) - ok(*b), rng)

    for name, was in G2_RIGHT.items():  # V0: the plain condition gives the numbers of series G2 again
        if name not in runs or len(runs[name]["sets"]["plain"]) != 500:
            say("V0", "not run", f"{name} on all 500 problems")
            continue
        now = round(100 * float(ok(name, "plain").mean()), 1)
        say("V0", "met" if abs(now - was) <= 2 else "NOT met", f"{name} without the memory: {now} % here, {was} % in series G2 (limit: within 2 points)")
    for exact, coarse in PAIRS:
        if exact not in runs or coarse not in runs:
            for v in ("V1", "V2", "V3"):
                say(v, "not run", f"{exact} and {coarse}")
            continue
        mean, low, high = minus((coarse, "near4"), (exact, "plain"))
        say("V1", "met" if mean >= -1 else "NOT met", f"{coarse} with the memory of solved problems ({runs[coarse]['megabytes']:.0f} MB) minus {exact} without it "
                                                       f"({runs[exact]['megabytes']:.0f} MB): {mean} points [{low}, {high}] (limit: at least -1)")
        (plain, p_low, p_high), (near, n_low, n_high) = minus((exact, "plain"), (coarse, "plain")), minus((exact, "near4"), (coarse, "near4"))
        say("V2", "does not decide" if plain < 3 else "met" if near <= plain / 2 else "NOT met",
            f"{exact} minus {coarse}: loss without the memory {plain} points [{p_low}, {p_high}], with it {near} [{n_low}, {n_high}]"
            + ("" if plain < 3 else f"; {round(100 * near / plain)} % of the loss is left (limit: at most half)"))
        mean, low, high = minus((coarse, "near4"), (coarse, "rand4"))
        e_mean, e_low, e_high = minus((exact, "near4"), (exact, "rand4"))
        say("V3", "met" if mean >= 2 else "NOT met", f"{coarse}: similar solved problems minus random ones {mean} points [{low}, {high}] (limit: at least 2); "
                                                      f"{exact}: {e_mean} [{e_low}, {e_high}]")


if __name__ == "__main__":
    dict(data=lambda a: data(a[0], a[1:]), run=lambda a: run(a[0], a[1], a[2], a[3:]), table=lambda a: table(a[0], a[1]), limits=lambda a: limits(a[0]))[sys.argv[1]](sys.argv[2:])
