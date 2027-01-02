"""Series G19t, second wave ("G19u"): the memory of procedures and the targets of the training are the model's OWN
VERIFIED solutions, not the short worked solutions that come with the data set.
(adn/README.md, chapter 8; limits W0-W4 in docs/15-adn-r-vyzkumna-vetev.md, chapter 23.)

The first wave showed that training the coarse model on the short worked solutions of GSM8K makes it worse
(73.0 -> 57.4 per cent), and series G19 that the same short solutions as memory records make it worse too
(73.0 -> 68.2).  Here a teacher (the exact twin, or the coarse model itself) solves the training problems with the very
prompt of the test; only the solutions that end in the right number are kept ("verified").  They are the memory.

Adopted (docs/16-plan-stavby.md, B21, B22): a coarse model is tuned on the exact model's own reasoning; training on the
model's own verified solutions; a memory of own solved problems read at the question.
New and measured here: such a memory READ by a model with three values of a weight (untrained, and trained to read it),
against the exact twin, in megabytes.

  g19u.py teach  WORK NAME MODEL [key=value ...]   MODEL solves the training problems of WORK/g19data.json; -> WORK/g19u_teach_NAME.json
        keys: batch   limit (only so many problems)   most (longest written solution)
  g19u.py data   WORK NAME OUT [key=value ...]     the verified solutions of teacher NAME become the memory: OUT/g19data.json and
                                                   OUT/g19tdata.json (the forms of g19.py data and g19t.py data), and the small
                                                   summary WORK/g19t_u_teach_NAME.json
        keys: k (examples shown)   cap (longest kept solution, characters)
  g19u.py limits FOLDER [TEACHER]                  the limits W0-W4 from the results in FOLDER

The untrained runs are then made by "g19.py run OUT ..." and the trained ones by "g19t.py train OUT ...", unchanged.
"""

import json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2
from g1 import norm, settings

ALONE, SHORT_MEMORY, TWIN = 73.0, 68.2, 79.6  # the coarse model alone / with the short worked solutions as memory / its exact twin alone (series G2, G19)


def teach(work, name, model_name, args):
    c = settings(args, dict(batch=0, limit=0, most=g2.LONG))
    store = json.load(open(f"{work}/g19data.json"))["store"]
    store, path = store[: c["limit"] or None], f"{work}/g19u_teach_{name}.json"
    rows = json.load(open(path))["rows"] if os.path.exists(path) else []  # started again after a stop: goes on where it was
    rows = rows if all(r["question"] == s["question"] for r, s in zip(rows, store)) else []
    tok, model, device = g2.load(model_name)
    batch, began = c["batch"] or (128 if model.config.hidden_size <= 2100 else 48), time.time()
    while len(rows) < len(store):
        part = store[len(rows) : len(rows) + 8 * batch]
        texts, pieces = g2.write(model, tok, device, [g2.chat(tok, g2.SOLVE, s["question"]) for s in part], batch, c["most"])  # exactly the prompt of the test
        rows += [dict(question=s["question"], text=x.strip(), answer=s["answer"], ok=bool(g2.same_number(g2.last_number(x), s["answer"])), ended="Answer:" in x)
                 for s, x in zip(part, texts)]
        json.dump(dict(name=name, model=model_name, of=len(store), rows=rows), open(path + ".tmp", "w"))
        os.replace(path + ".tmp", path)
        print(time.strftime("%H:%M:%S"), "solved", len(rows), "of", len(store), "| right", round(100 * np.mean([r["ok"] for r in rows]), 1), "| seconds", round(time.time() - began), flush=True)
    print("teacher", name, "problems", len(rows), "right", round(100 * np.mean([r["ok"] for r in rows]), 1), "| e.g.", json.dumps(rows[0]["text"][-160:]), flush=True)


def data(work, name, out, args):
    c = settings(args, dict(k=4, cap=1200))
    d, t = json.load(open(f"{work}/g19data.json")), json.load(open(f"{work}/g19u_teach_{name}.json"))
    asked, store, long = {norm(p["question"]) for p in d["problems"]}, [], 0
    for r in t["rows"]:
        steps = r["text"].rsplit("Answer:", 1)[0].strip().rstrip("*# \n") if r["ended"] else ""
        if not (r["ok"] and steps):
            continue
        assert norm(r["question"]) not in asked  # an asked problem is never in the memory
        if len(steps) > c["cap"]:
            long += 1
            continue
        store.append(dict(question=r["question"], steps=steps, answer=r["answer"]))
    k = min(c["k"], len(store) - 1)
    rng, questions = np.random.default_rng(19), [s["question"] for s in store]
    problems = [dict(p) for p in d["problems"]]
    for p, top in zip(problems, g2.dense_tops(questions, [p["question"] for p in problems], k=k)):
        p["near"], p["rand"] = [int(i) for i in top], [int(i) for i in rng.choice(len(store), k, replace=False)]
    tops = g2.dense_tops(questions, questions, k=k + 1)
    near = [[int(j) for j in top if j != i][:k] for i, top in enumerate(tops)]  # a solved problem is never its own example
    os.makedirs(out, exist_ok=True)
    json.dump(dict(problems=problems, store=store, k=k), open(f"{out}/g19data.json", "w"))
    json.dump(dict(problems=problems, store=store, k=k, store_near=near), open(f"{out}/g19tdata.json", "w"))
    same = lambda key: round(100 * float(np.mean([any(store[i]["answer"] == p["answers"][0] for i in p[key]) for p in problems])), 1)
    summary = dict(teacher=name, model=t["model"], problems=len(t["rows"]), right=round(100 * float(np.mean([r["ok"] for r in t["rows"]])), 1),
                   ended=round(100 * float(np.mean([r["ended"] for r in t["rows"]])), 1), kept=len(store), left_out_as_too_long=long,
                   characters_of_a_kept_solution=round(float(np.mean([len(s["steps"]) for s in store]))), right_number_among_shown_near=same("near"),
                   right_number_among_shown_random=same("rand"))
    json.dump(summary, open(f"{work}/g19t_u_teach_{name}.json", "w"))
    print("memory of verified solutions:", json.dumps(summary), flush=True)
    print("e.g.", json.dumps([store[0]["question"][:100], store[0]["steps"][-200:], store[0]["answer"]]), flush=True)


def load(folder, name):
    import gzip

    for f in (f"{folder}/{name}.json", f"{folder}/{name}.json.gz"):
        if os.path.exists(f):
            return json.load(gzip.open(f, "rt") if f.endswith(".gz") else open(f))
    return None


def limits(folder, teacher="q17"):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 23, second wave), one line each."""
    rng = np.random.default_rng(0)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:10s} {text}", flush=True)

    def rows(name, cond, trained):
        r = load(folder, name)
        if r is None:
            return None
        got = r["sets"].get(f"round{r['rounds']}", {}).get(cond) if trained else r["sets"].get(cond)
        return None if got is None or len(got) != 500 else np.array([x["ok"] for x in got], float)

    summary, plain, near = load(folder, f"g19t_u_teach_{teacher}"), rows("g19t_u_t17", "plain", False), rows("g19t_u_t17", "near4", False)
    if summary is not None and plain is not None:
        mean = round(100 * float(plain.mean()), 1)
        ok = 65 <= summary["right"] <= 95 and summary["kept"] >= 4000 and abs(mean - ALONE) <= 2
        say("W0", "met" if ok else "NOT met", f"the teacher solved {summary['right']} % of {summary['problems']} training problems (limit 65 to 95), the memory holds {summary['kept']} "
                                               f"verified solutions (limit: at least 4000); the coarse model untrained and alone here: {mean} % (limit: {ALONE} within 2)")
    else:
        say("W0", "not run", "the teacher's summary and the untrained coarse model")
    if near is not None:
        mean, low, high = g2.interval(near, rng)
        beside = "" if plain is None else f"; against itself alone here: {g2.interval(near - plain, rng)[0]} points"
        say("W1", "met" if mean >= 75.0 else "NOT met", f"the coarse model untrained, with the four most similar verified solutions: {mean} % [{low}, {high}] (limit: at least 75.0; "
                                                         f"alone {ALONE}, with the short worked solutions {SHORT_MEMORY}){beside}")
    else:
        say("W1", "not run", "the untrained coarse model with the memory")
    reader, tuned = rows("g19t_t17w", "near4", True), rows("g19t_t17v", "plain", True)
    if reader is not None:
        mean, low, high = g2.interval(reader, rng)
        megabytes = load(folder, "g19t_t17w")["megabytes"]
        say("W2", "met" if mean >= 78.6 else "NOT met", f"the coarse reader trained to read the memory, asked with it ({megabytes:.0f} MB): {mean} % [{low}, {high}] "
                                                         f"(limit: at least 78.6; the untrained exact twin alone has {TWIN} % at 3441 MB)")
    else:
        say("W2", "not run", "t17w on all 500 problems")
    if reader is not None and tuned is not None:
        mean, low, high = g2.interval(reader - tuned, rng)
        say("W3", "met" if mean >= 2 else "NOT met", f"the reader with the memory minus the coarse model tuned on the verified solutions and asked alone: {mean} points [{low}, {high}] (limit: at least 2)")
    else:
        say("W3", "not run", "t17w and t17v")
    if tuned is not None:
        mean, low, high = g2.interval(tuned, rng)
        say("W4", "met" if mean >= ALONE else "NOT met", f"the coarse model tuned on the verified solutions, asked alone: {mean} % [{low}, {high}] (limit: at least {ALONE}, the untrained one)")
    else:
        say("W4", "not run", "t17v on all 500 problems")
    for name, what in (("g19t_u_q17", "the exact twin untrained"), ("g19t_u_t17", "the coarse model untrained"), ("g19t_uo_t17", "the coarse model untrained, memory of ITS OWN verified solutions")):
        got = {cond: rows(name, cond, False) for cond in ("plain", "rand4", "near4")}
        if all(v is not None for v in got.values()):
            print("beside:", what, "| alone / four random / four most similar:", " / ".join(str(round(100 * float(v.mean()), 1)) for v in got.values()), flush=True)
    for name, own, other in (("g19t_t17v", "plain", "near4"), ("g19t_t17w", "near4", "plain")):
        a, b = rows(name, own, True), rows(name, other, True)
        if a is not None and b is not None:
            print("beside:", name[5:], f"asked {own}: {round(100 * float(a.mean()), 1)} | asked {other}: {round(100 * float(b.mean()), 1)} | loss of the training {load(folder, name)['curve'][-1]['loss']}", flush=True)


if __name__ == "__main__":
    dict(teach=lambda a: teach(a[0], a[1], a[2], a[3:]), data=lambda a: data(a[0], a[1], a[2], a[3:]), limits=lambda a: limits(*a))[sys.argv[1]](sys.argv[2:])
