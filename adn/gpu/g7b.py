"""Series G7b on a graphics card: the ladder of the small part that is not sure (the owner's idea of 1 January 2027).
(adn/README.md, chapter 4, question 14; limits in docs/15-adn-r-vyzkumna-vetev.md, chapter 12.)

Series G7 found that the smallest part of a nested family hands most questions to the whole.  The owner's ladder:
before it hands a question over, the small part looks the answer up in a memory; only when it is still not sure
does the whole compute.  Here every rung is one pass of one part over one prompt:

  rung "small"            the smallest part, the question alone
  rung "small + notes"    the smallest part, the question followed by three records that the address found in the memory
  rung "whole + notes"    the whole nest, the same prompt
  (for comparison also "whole", the question alone)

A question stops at the first rung whose answer is sure enough: the gap between the part's two best choices reaches
that rung's threshold (no learning; series G7 showed that a learned head adds nothing over this gap).  The thresholds
of a ladder are the set with the least computation at which, on the threshold questions, the ladder stays within half
a point of its last rung used alone on every question.  They are applied unchanged to the test questions.

Adopted as facts and not measured again (docs/16-plan-stavby.md): looking up only when needed (A8), a memory first and
a stronger model after it (D16, MemBoost), the lossless reuse of the computed start of a prompt (C4).
New and measured here (gap E-9): the ladder inside one jointly trained nest with the cost of every rung counted; the
order of the rungs (look up first, or hand over first); how many of the handed-over questions a look-up settles; why
the small part fails (a missing fact, or reasoning that is too hard).

  g7b.py data   WORK [FOLDER] [limit=N]      the three question sets that come with a supporting text (SciQ, QASC,
                                              OpenBookQA), the memory of each set (every supporting text of the set)
                                              and the three records that the learned address (e5-base-v2) finds
  g7b.py score  WORK NAME MODEL [revision= bits= limit= batch=]
                                              every exit scores every choice of every question, three times: without
                                              notes, with the question's own record ("gold"), with the found records
  g7b.py table  FOLDER CSV                    every ladder for every finished model
  g7b.py limits FOLDER                        the limits Z1-Z8 of docs/15, chapter 12

The memory of a set holds the supporting texts of all its questions.  For a random half of the questions their own
record is taken out of what the address may find ("absent"): the fact is then not in the memory, as for half of the
questions of series G2.

Computation is counted as weights multiplied while the prompt is read: the layers of a part times the words it reads,
the output table of every exit that is asked, the address model times the words of the question, and the comparison
with every record of the memory.  The notes stand after the question, so a part that has read the question alone reads
only the new words when the notes come (the computed start of a prompt is reused, which changes no answer); in the nest
the whole reuses the work of the small part on the same prompt.
"""
import itertools, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g7
from g1 import settings

SETS = {"sciq": ("allenai/sciq", "data", "sciq"), "qasc": ("allenai/qasc", "data", "qasc"), "openbookqa": ("allenai/openbookqa", "additional", "openbookqa_additional")}
CONDITIONS = ("none", "gold", "found")
FOUND, WORDS = 3, 100  # records shown; a record is cut to this many words
ENCODER, WIDTH = 109_482_240, 768  # the address model e5-base-v2: its weights, the length of its vectors
SLACK = g7.SLACK
HEAD, COARSE, REPEAT = "m35", "m35q", "m60"  # the names that the limits read (run7b.sh gives them)


# ---------------------------------------------------------------------------------------------------------- the data

def data(work, args):
    import pandas as pd
    from g2 import dense_tops

    folder = args[0] if args and "=" not in args[0] else None
    c = settings([a for a in args if "=" in a], dict(limit=0, seed=0))

    def table(repo, path, local):
        if folder:
            return pd.read_parquet(f"{folder}/{local}")
        from huggingface_hub import hf_hub_download

        return pd.read_parquet(hf_hub_download(repo, path, repo_type="dataset"))

    cut = lambda s: " ".join(str(s or "").split()[:WORDS])
    rng, out = np.random.default_rng(c["seed"]), dict(sets={}, store={}, hit={})
    for name, (repo, sub, local) in SETS.items():
        got, store = {}, {}
        for split in ("train", "validation") if name == "qasc" else ("train", "validation", "test"):
            rows = []
            for r in table(repo, f"{sub}/{split}-00000-of-00001.parquet", f"{local}_{split}.parquet").to_dict("records"):
                own = [cut(r["support"])] if name == "sciq" else [cut(r["fact1"]), cut(r["fact2"])] if name == "qasc" else [cut(r["fact1"])]
                own = [x for x in own if x]
                q = g7.question(name, r, rng)
                if q and own and q[0] and all(q[1]):  # a question without a supporting text is left out: there is nothing to look up
                    rows.append(dict(q=" ".join(str(q[0]).split()), choices=[" ".join(x.split()) for x in q[1]], answer=q[2], own=own))
            got[split] = rows
        if name == "qasc":  # its test answers are not public: validation serves as the test, 1,000 training questions for the thresholds
            order = rng.permutation(len(got["train"]))
            parts = dict(dev=[got["train"][i] for i in order[:1000]], test=got["validation"])
        else:
            parts = dict(dev=got["validation"], test=got["test"])
        if c["limit"]:
            parts = {k: v[: c["limit"]] for k, v in parts.items()}
        for x in (x for rows in parts.values() for x in rows):  # the questions' own records first, so that a tiny trial keeps them
            for text in x["own"]:
                store.setdefault(text, len(store))
        for x in (x for rows in got.values() for x in rows):
            if not c["limit"] or len(store) < 40 * c["limit"]:
                for text in x["own"]:
                    store.setdefault(text, len(store))
        texts, asked = list(store), [x for rows in parts.values() for x in rows]
        tops = dense_tops(texts, [x["q"] for x in asked], k=min(FOUND + 2, len(texts)))
        for x, top in zip(asked, tops):
            x["present"] = bool(rng.random() < 0.5)
            x["found"] = [texts[i] for i in top if x["present"] or texts[i] not in x["own"]][:FOUND]
        here = [any(t in x["own"] for t in x["found"]) for x in asked if x["present"]]
        out["sets"][name], out["store"][name], out["hit"][name] = parts, len(texts), round(100 * float(np.mean(here)), 1) if here else None
        print(name, {k: len(v) for k, v in parts.items()}, "| records in the memory", len(texts), "| own record among the found ones (where it is in the memory):", out["hit"][name], "%",
              "| e.g.", json.dumps([parts["test"][0]["q"][:80], parts["test"][0]["present"], [t[:60] for t in parts["test"][0]["found"]]]), flush=True)
    json.dump(out, open(f"{work}/g7bdata.json", "w"))


# ------------------------------------------------------------------------------------------------ the model's answers

def prompt(x, condition):
    """what stands between "Question: " and "\\nAnswer:": the question, and after it the notes"""
    notes = dict(none=[], gold=x["own"], found=x["found"])[condition]
    return x["q"] + ("\nNotes: " + " ".join(notes) if notes else "")


def score(work, name, model_name, args):
    import torch as t

    c = settings(args, dict(revision="", bits=0, pair="", limit=0, batch=0))
    d, began = json.load(open(f"{work}/g7bdata.json")), time.time()
    tok, models, device = g7.load(model_name, c)
    if c["bits"] == 4:
        print("weights made coarse:", sum(g7.coarse(m, t) for m in models), flush=True)
    elif c["bits"]:
        raise SystemExit("bits: only 4 (the 4.5-bit scheme) is built")
    exits = [dict(tag=tag, layers=sum(p.numel() for p in lm.model.layers.parameters()), head=lm.lm_head.weight.numel(),
                  weights=sum(p.numel() for p in lm.parameters())) for tag, lm in g7.parts_of(models)]
    weights = sum(sum(p.numel() for p in m.parameters()) for m in models)
    budget, out = c["batch"] or (6000 if device == "cuda" else 600), {}
    count = lambda text: 1 + len(tok(f"Question: {text}\nAnswer:", add_special_tokens=False).input_ids)
    for s, parts in d["sets"].items():
        out[s] = {}
        for split, questions in parts.items():
            questions = questions[: c["limit"]] if c["limit"] else questions
            answer = [x["answer"] for x in questions]
            got = dict(answer=answer, present=[x["present"] for x in questions], scores={}, words={})
            for condition in CONDITIONS:
                asked, t0 = [dict(q=prompt(x, condition), choices=x["choices"]) for x in questions], time.time()
                scores, _, _, _, pieces = g7.score_questions(tok, models, device, asked, budget)
                got["scores"][condition], got["words"][condition] = scores, [count(a["q"]) for a in asked]
                ok = [round(100 * float(np.mean([int(np.argmax(v)) == a for v, a in zip(sc, answer)])), 1) for sc in scores]
                print(time.strftime("%H:%M:%S"), s, split, condition, len(questions), "questions | right per exit", ok, "| words per question", round(float(np.mean(got["words"][condition])), 1),
                      "| words per second", round(pieces / max(time.time() - t0, 1e-9)), "| e.g.", json.dumps([asked[0]["q"][:140], questions[0]["choices"][int(np.argmax(scores[-1][0]))][:30],
                                                                                                           questions[0]["choices"][answer[0]][:30]]), flush=True)
            out[s][split] = got
    tail = len(tok("\nAnswer:", add_special_tokens=False).input_ids)
    json.dump(dict(name=name, model=model_name, revision=c["revision"], nested=len(models) == 1, bits=4.5 if c["bits"] == 4 else 16, weights=weights,
                   megabytes=round(weights * (4.5 if c["bits"] == 4 else 16) / 8e6, 1), exits=exits, tail=tail, store=d["store"], hit=d["hit"],
                   minutes=round((time.time() - began) / 60, 1), sets=out), open(f"{work}/g7b_{name}.json", "w"))


# ------------------------------------------------------------------------------------------------------- the analysis

def gap(scores):
    """the gap between the two best choices, per question"""
    top = [np.sort(np.asarray(v, dtype=float))[::-1] for v in scores]
    return np.array([v[0] - v[1] if len(v) > 1 else 0.0 for v in top])


def pooled(R, split):
    """the questions of all sets in one row of arrays: per (condition, exit) whether the answer is right and how sure
    it is; per condition the words of the prompt; whether the own record is in the memory; the set; its memory's size"""
    sets, P = list(R["sets"]), dict(ok={}, sure={}, words={})
    for condition in CONDITIONS:
        for e in range(len(R["exits"])):
            P["ok"][condition, e] = np.concatenate([g7.choice(R["sets"][s][split]["scores"][condition][e]) == np.array(R["sets"][s][split]["answer"]) for s in sets])
            P["sure"][condition, e] = np.concatenate([gap(R["sets"][s][split]["scores"][condition][e]) for s in sets])
        P["words"][condition] = np.concatenate([np.array(R["sets"][s][split]["words"][condition], dtype=float) for s in sets])
    P["present"] = np.concatenate([np.array(R["sets"][s][split]["present"], dtype=bool) for s in sets])
    P["set"] = np.concatenate([[s] * len(R["sets"][s][split]["answer"]) for s in sets])
    P["store"] = np.concatenate([[float(R["store"][s])] * len(R["sets"][s][split]["answer"]) for s in sets])
    return P


def costs(R, P, rungs):
    """Per rung: the computation of a question that stops there.  A layer group that has read the question alone reads
    only the new words when the notes come; a group is never run twice on the same prompt; the address is paid once."""
    E, plain = R["exits"], P["words"]["none"]
    start = plain - R["tail"]  # the words that both prompts share
    total, done, looked, out = np.zeros(len(plain)), {}, False, []
    for e, condition in rungs:
        for g in range(e + 1):
            have = done.setdefault(g, set())
            if condition == "none" and "none" not in have:
                total = total + E[g]["layers"] * (plain if not have else float(R["tail"]))
                have.add("none")
            elif condition != "none" and "notes" not in have:
                total = total + E[g]["layers"] * (P["words"][condition] - (start if "none" in have else 0))
                have.add("notes")
        if condition != "none" and not looked:
            total, looked = total + ENCODER * plain + WIDTH * P["store"], True
        total = total + E[e]["head"]
        out.append(total)
    return out


def stop(sure, limits):
    """the rung at which each question stops: the first whose gap reaches its threshold, else the last"""
    take = np.full(len(sure[0]), len(sure)) if sure else np.zeros(0, int)
    for k in reversed(range(len(sure))):
        take = np.where(sure[k] >= limits[k], k, take)
    return take


def cheapest(sure, ok, cost, grid):
    """the thresholds with the least computation that keep the ladder within SLACK of its last rung alone"""
    cands = [np.unique(np.concatenate([[-np.inf], np.quantile(s, np.linspace(0, 1, grid)), [np.inf]])) for s in sure]
    bound, best = ok[-1].mean() - SLACK, None
    for limits in itertools.product(*cands):
        take = stop(sure, limits)
        if np.choose(take, ok).mean() >= bound:
            spent = np.choose(take, cost).mean()
            if best is None or spent < best[0]:
                best = (spent, limits)
    return best[1]


def ladders(last, text):
    out = {"pyramid": [(0, "none"), (last, "none")],  # series G7 on these questions: no look-up at all
           "ladder": [(0, "none"), (0, text), (last, text)],  # the owner's ladder
           "lookup_always": [(0, text), (last, text)],  # the first rung left out
           "handover_first": [(0, "none"), (last, "none"), (last, text)],  # the other order: the whole first, the look-up after it
           "small_lookup": [(0, "none"), (0, text)]}  # the small part never hands over
    if last == 2:
        out["ladder3"] = [(0, "none"), (0, text), (1, text), (last, text)]  # with the middle part as the older brother
    return out


def judged(P, pick, rungs, take, cost, base, rng):
    ok = [P["ok"][c, e][pick] for e, c in rungs]
    whole = np.choose(take, ok).astype(float)
    diff = g7.interval(whole - ok[-1], rng)
    row = dict(questions=int(pick.sum()), right_whole=round(100 * whole.mean(), 1), right_last_alone=round(100 * float(ok[-1].mean()), 1),
               whole_minus_last=round(100 * diff[0], 2), diff_low=round(100 * diff[1], 2), diff_high=round(100 * diff[2], 2),
               lost=int(round(float((ok[-1] - whole).sum()))))  # right answers lost against the last rung alone: the limits decide on this count
    for k in range(4):
        row[f"share_{k + 1}"] = round(100 * float((take == k).mean()), 1) if k < len(rungs) else None
    spent = float(np.choose(take, [c[pick] for c in cost]).mean())
    for label, alone in base.items():
        row[label] = round(spent / float(alone[pick].mean()), 3)
    return row


def table(folder, csv):
    import pandas as pd

    names = sorted({f[4:].split(".json")[0] for f in os.listdir(folder) if f.startswith("g7b_") and ".json" in f})
    rng, rows = np.random.default_rng(0), []
    for name in names:
        R = g7.opened(g7.found(folder, f"g7b_{name}"))
        last, dev, test = len(R["exits"]) - 1, pooled(R, "dev"), pooled(R, "test")
        scopes = {"all": np.ones(len(test["set"]), bool), "present": test["present"], "absent": ~test["present"], **{s: test["set"] == s for s in R["sets"]}}
        for text in ("found", "gold"):
            base = dict(compute_vs_whole_notes=costs(R, test, [(last, text)])[0], compute_vs_whole=costs(R, test, [(last, "none")])[0])
            for label, rungs in ladders(last, text).items():
                if label == "pyramid" and text == "gold":
                    continue
                sure = lambda P: [P["sure"][c, e] for e, c in rungs[:-1]]
                limits = cheapest(sure(dev), [dev["ok"][c, e] for e, c in rungs], costs(R, dev, rungs), 24 if len(rungs) < 4 else 12)
                cost = costs(R, test, rungs)
                for scope, pick in scopes.items():
                    if not pick.any():
                        continue
                    head = dict(model=name, megabytes=R["megabytes"], bits=R["bits"], set=scope, notes=text, ladder=label, rungs=" > ".join(f"{e + 1}{'+notes' if c != 'none' else ''}" for e, c in rungs),
                                right_small=round(100 * float(test["ok"]["none", 0][pick].mean()), 1), right_small_notes=round(100 * float(test["ok"][text, 0][pick].mean()), 1),
                                right_whole_plain=round(100 * float(test["ok"]["none", last][pick].mean()), 1), right_whole_notes=round(100 * float(test["ok"][text, last][pick].mean()), 1))
                    take = stop([s[pick] for s in sure(test)], limits)
                    rows.append(dict(head, gate="margin", **judged(test, pick, rungs, take, cost, base, rng)))
                    ok = np.array([test["ok"][c, e][pick] for e, c in rungs])
                    knows = np.where(ok.any(0), ok.argmax(0), 0)  # stops at the first rung that is right; where none is, at the first
                    rows.append(dict(head, gate="oracle", **judged(test, pick, rungs, knows, cost, base, rng)))
            for scope, pick in scopes.items():  # why the small part fails: what a look-up repairs
                wrong = pick & ~test["ok"]["none", 0]
                if wrong.any():
                    small, whole = test["ok"][text, 0][wrong], test["ok"][text, last][wrong]
                    rows.append(dict(model=name, megabytes=R["megabytes"], bits=R["bits"], set=scope, notes=text, ladder="causes", gate="", questions=int(pick.sum()),
                                     small_wrong=round(100 * float(wrong.sum() / pick.sum()), 1), notes_repair=round(100 * float(small.mean()), 1),
                                     only_whole_repairs=round(100 * float((~small & whole).mean()), 1), nothing_repairs=round(100 * float((~small & ~whole).mean()), 1),
                                     whole_plain_repairs=round(100 * float(test["ok"]["none", last][wrong].mean()), 1)))
    if not rows:
        raise SystemExit("no model has finished: there is nothing to put in the table")
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    short = frame[(frame.set == "all") & (frame.ladder != "causes")][["model", "notes", "ladder", "gate", "share_1", "share_2", "share_3", "right_small", "right_small_notes", "right_whole_plain",
                                                                    "right_whole_notes", "right_whole", "whole_minus_last", "compute_vs_whole_notes", "compute_vs_whole"]]
    print("==== TABLE ====")
    print(short.to_string(index=False))
    print(frame[frame.ladder == "causes"][["model", "notes", "set", "questions", "small_wrong", "notes_repair", "only_whole_repairs", "nothing_repairs", "whole_plain_repairs"]].to_string(index=False))
    print("==== END ====")


def limits(folder):
    import pandas as pd

    if not os.path.exists(f"{folder}/g7b.csv"):
        table(folder, f"{folder}/g7b.csv")
    frame = pd.read_csv(f"{folder}/g7b.csv")

    def row(model, ladder, gate="margin", scope="all", notes="found"):
        f = frame[(frame.model == model) & (frame.ladder == ladder) & (frame.set == scope) & (frame.notes == notes)]
        f = f if ladder == "causes" else f[f.gate == gate]
        return {k: (None if pd.isna(v) else v) for k, v in f.iloc[0].items()} if len(f) else None

    def say(label, verdict, text):
        print(f"{label}: {'not run' if verdict is None else 'met' if verdict else 'NOT met'}. {text}")

    # on the test questions the ladder loses at most one point against its last rung alone; decided on the whole count of
    # answers, not on a rounded percentage (the opponent's finding of 1 January 2027 on the limit P5 of series G7)
    held = lambda r: int(r["lost"]) <= r["questions"] / 100
    A, always, other, alone, old = (row(HEAD, x) for x in ("ladder", "lookup_always", "handover_first", "small_lookup", "pyramid"))
    if A is None:
        for label in ("Z1", "Z2", "Z3", "Z4", "Z5", "Z6", "Z7", "Z8"):
            say(label, None, f"the model {HEAD} is not in the table")
        return
    settled = round(A["share_1"] + A["share_2"], 1)
    say("Z1 (the small part that looks up is at least as good as the whole that does not)", bool(A["right_small_notes"] >= A["right_whole_plain"]),
        f"small part with the found records {A['right_small_notes']} % right, the whole without notes {A['right_whole_plain']} % (small part alone {A['right_small']} %, the whole with notes {A['right_whole_notes']} %)")
    say("Z2 (the ladder lets the small part settle at least half of the questions at the quality of the whole with notes)", bool(settled >= 50 and held(A)),
        f"the small part settles {settled} % ({A['share_1']} % without a look-up, {A['share_2']} % after it); the ladder is right in {A['right_whole']} %, the whole with notes alone in "
        f"{A['right_last_alone']} % (difference {A['whole_minus_last']}, interval {A['diff_low']} to {A['diff_high']}); without any look-up the pyramid gives the small part {old and old['share_1']} %")
    say("Z3 (the ladder needs at most 0.6 of the computation of the whole with notes)", bool(A["compute_vs_whole_notes"] <= 0.6 and held(A)),
        f"computation {A['compute_vs_whole_notes']} of the whole with notes on every question; {A['compute_vs_whole']} of the whole without notes")
    rest = 100 - A["share_1"]
    say("Z4 (a look-up settles at least a third of what the small part cannot settle alone)", None if rest <= 0 else bool(A["share_2"] / rest >= 1 / 3 and held(A)),
        f"of the {round(rest, 1)} % of questions that go past the first rung the look-up settles {A['share_2']} %: a share of {round(A['share_2'] / rest, 2) if rest > 0 else None}")
    say("Z5 (look up first, then hand over, is cheaper than the other order)", None if other is None else bool(held(A) and A["compute_vs_whole"] <= 0.9 * other["compute_vs_whole"]),
        f"look up first {A['compute_vs_whole']}, the whole first {other and other['compute_vs_whole']} (of the whole without notes; its difference from the last rung: {other and other['whole_minus_last']})")
    say("Z6 (answering without a look-up when sure pays: the ladder is cheaper than looking up always)", None if always is None else bool(held(A) and A["compute_vs_whole_notes"] <= 0.9 * always["compute_vs_whole_notes"]),
        f"the ladder {A['compute_vs_whole_notes']}, a look-up for every question {always and always['compute_vs_whole_notes']} (its difference from the last rung: {always and always['whole_minus_last']})")
    gone = row(HEAD, "ladder", scope="absent")
    say("Z7 (a memory without the fact does not mislead: there the ladder is at most a point under the whole without notes)", None if gone is None else bool(gone["right_whole"] >= gone["right_whole_plain"] - 1),
        f"questions whose record is not in the memory: the ladder {gone and gone['right_whole']} %, the whole without notes {gone and gone['right_whole_plain']} %, the small part with the found records "
        f"{gone and gone['right_small_notes']} %, alone {gone and gone['right_small']} %")
    why = row(HEAD, "causes", notes="gold")
    say("Z8 (most failures of the small part are a missing fact: its own record repairs at least half of them)", None if why is None else bool(why["notes_repair"] >= 50),
        f"the small part alone is wrong in {why and why['small_wrong']} % of the questions; of those its own record repairs {why and why['notes_repair']} %, only the whole with the record "
        f"{why and why['only_whole_repairs']} %, nothing {why and why['nothing_repairs']} %; the whole without notes repairs {why and why['whole_plain_repairs']} %")
    for label, r in (("the small part that never hands over", alone), ("the ladder with the middle part as the older brother", row(HEAD, "ladder3")), ("the ladder with the question's own record (ceiling of the look-up)", row(HEAD, "ladder", notes="gold")),
                     ("a hand-over that knows which rung is right", row(HEAD, "ladder", "oracle"))):
        if r:
            print(f"{label} [{r['rungs']}]: shares per rung {r['share_1']} / {r['share_2']} / {r['share_3']} / {r['share_4']} %, right {r['right_whole']} % (last rung alone {r['right_last_alone']} %), "
                  f"computation {r['compute_vs_whole_notes']} of the whole with notes, {r['compute_vs_whole']} of the whole without")
    for other_model, what in ((COARSE, "4.5 bits a weight"), (REPEAT, "the same family trained longer")):
        r = row(other_model, "ladder")
        if r:
            print(f"repeat with {what} ({other_model}): the small part settles {round(r['share_1'] + r['share_2'], 1)} % ({r['share_1']} + {r['share_2']}), right {r['right_whole']} % (whole with notes {r['right_last_alone']} %, "
                  f"small with notes {r['right_small_notes']} %, whole without {r['right_whole_plain']} %), computation {r['compute_vs_whole_notes']} / {r['compute_vs_whole']}")


if __name__ == "__main__":
    command, rest = sys.argv[1], sys.argv[2:]
    if command == "data":
        data(rest[0], rest[1:])
    elif command == "score":
        score(rest[0], rest[1], rest[2], rest[3:])
    elif command == "table":
        table(rest[0], rest[1])
    elif command == "limits":
        limits(rest[0])
    else:
        raise SystemExit(__doc__)
