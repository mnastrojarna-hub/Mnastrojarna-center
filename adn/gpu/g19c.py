"""Series G19c on a graphics card: does the public model with three values of a weight LOSE school arithmetic, or does it
only fail to FINISH its replies?  (adn/README.md, chapter 6, direction S3; limits D0-D6 in
docs/15-adn-r-vyzkumna-vetev.md, chapter 27; the finding behind it: docs/19-zpetna-kontrola-vysledku.md.)

Series G2 and G19 cut every reply after 400 pieces.  The check of their stored results showed that 32 of the 35 problems
that separate the coarse model with 4 billion weights from its exact twin are replies that did not finish, and that
asking again with four solved problems only where the reply did not finish would have gained 1.6 to 3.8 points
(a look afterwards, on the 500 problems that were used).  Here both are measured with limits written before the run,
on the 819 test problems of GSM8K that no series has used.

Nothing is trained.  Adopted (docs/16-plan-stavby.md): the models (B3), the memory of solved problems and its address
(series G19, A2).  New: the cause of the loss (cut replies or lost reasoning), and the rule "ask again with solved
problems only when the reply did not finish" for a coarse model.

  g19.py  data WORK limit=1319      the problems (the first 500 are those of G2 and G19), the memory and the addresses
  g19c.py run    WORK NAME MODEL [key=value ...]
        keys: weight_bits   limit   batch   cut (the old cap, 400)   most (the new cap, 1024)
  g19c.py again  WORK NAME MODEL [key=value ...]   the addendum after the opponent's review, part 6 (limits D7, D8)
  g19c.py table  WORK CSV
  g19c.py limits FOLDER

Every reply is written twice at most: first with the old cap (exactly the call of G2 and G19), and only a reply that
did not stop by itself is written again with the new cap.  Decoding is greedy, so a reply that stopped within the old
cap is the same under both.  A row keeps both outcomes, the number of pieces and the whole text.
"""

import gzip, json, os, re, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2, g19
from g1 import settings

CONDITIONS = ("plain", "near4")
OLD = int(os.environ.get("G19C_OLD", 500))  # so many first problems were asked in G2 and G19; the limits read the rest
PAIRS = (("q17", "t17"), ("q4", "t4"))
ORDER = ("q06", "q17", "t17", "q4", "t4")


def write(model, tok, device, prompts, batch, most):
    """greedy replies -> for every prompt the list of written pieces (padding left out); the call of g2.write"""
    import torch as t

    tok.padding_side = "left"
    order, ids, a = np.argsort([-len(p) for p in prompts]), [None] * len(prompts), 0
    while a < len(order):
        rows = order[a : a + batch]
        try:
            enc = tok([prompts[i] for i in rows], return_tensors="pt", padding=True, add_special_tokens=False).to(device)
            with t.no_grad(), t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
                out = model.generate(**enc, max_new_tokens=most, do_sample=False, pad_token_id=tok.pad_token_id)
        except t.OutOfMemoryError:
            if batch == 1:
                raise
            t.cuda.empty_cache()
            batch = max(1, batch // 2)
            print("out of memory: batch halved to", batch, flush=True)
            continue
        new = out[:, enc.input_ids.shape[1] :]
        for j, i in enumerate(rows):
            ids[i] = [x for x in new[j].tolist() if x != tok.pad_token_id]
        a += len(rows)
    return ids


def run(work, name, model_name, args):
    c = settings(args, dict(weight_bits=0.0, limit=0, batch=0, cut=400, most=1024))
    d = json.load(open(f"{work}/g19data.json"))
    tok, model, device = g2.load(model_name)
    weights, began, got, seconds = sum(p.numel() for p in model.parameters()), time.time(), {}, {}
    batch = c["batch"] or (32 if model.config.hidden_size <= 2100 else 12)
    for cond in CONDITIONS:
        problems, prompts = g19.prompts_of(tok, d, cond, c["limit"])
        t0 = time.time()
        first = write(model, tok, device, prompts, batch, c["cut"])          # the old cap: the call of G2 and G19
        again = [i for i, x in enumerate(first) if len(x) >= c["cut"]]        # did not stop by itself within the old cap
        longer = dict(zip(again, write(model, tok, device, [prompts[i] for i in again], batch, c["most"]))) if again else {}
        seconds[cond], rows = round(time.time() - t0), []
        for i, p in enumerate(problems):
            text_cut, ids = tok.decode(first[i], skip_special_tokens=True), longer.get(i, first[i])
            text = tok.decode(ids, skip_special_tokens=True)
            reply_cut, reply = g2.last_number(text_cut), g2.last_number(text)
            shown = [] if cond == "plain" else [d["store"][k]["answer"] for k in p["near"]]
            rows.append(dict(id=p["id"], read=len(tok(prompts[i], add_special_tokens=False).input_ids),
                             pieces_cut=len(first[i]), ok_cut=bool(g2.same_number(reply_cut, p["answers"][0])), ended_cut="Answer:" in text_cut,
                             pieces=len(ids), ok=bool(g2.same_number(reply, p["answers"][0])), ended="Answer:" in text, stopped=len(ids) < c["most"],
                             copied=bool(any(g2.same_number(reply, a) for a in shown)), reply=reply[:40], text=text))
        got[cond] = rows
        share = lambda key: round(100 * float(np.mean([r[key] for r in rows])), 1)
        print(time.strftime("%H:%M:%S"), cond, len(rows), "right", share("ok"), "| right under the old cap", share("ok_cut"), "| written again", len(again),
              "| ended", share("ended"), "| ended under the old cap", share("ended_cut"), "| seconds", seconds[cond],
              "| e.g.", json.dumps([(p["question"][:50], r["reply"][:20], p["answers"][0]) for p, r in list(zip(problems, rows))[:2]]), flush=True)
    card = 0
    if device == "cuda":
        import torch as t

        card = round(t.cuda.max_memory_allocated() / 1e6)
    megabytes = weights * (c["weight_bits"] or 16) / 8e6
    json.dump(dict(name=name, model=model_name, weights=weights, megabytes=round(megabytes, 1), megabytes_are="computed from the number of weights",
                   card_megabytes_at_peak=card, cut=c["cut"], most=c["most"], batch=batch, seconds=seconds, total_seconds=round(time.time() - began), sets=got),
              open(f"{work}/g19c_{name}.json", "w"))


STRICT = re.compile(r"Answer:\s*\$?\s*-?\d")  # an answer line that really holds a number
BRIEF = g2.SOLVE + " Be brief: at most six short steps, no explanations."
WAYS_AGAIN = ("short", "near4", "rand4", "fixed4", "brief")


def again(work, name, model_name, args):
    """Addendum (chapter 27, written 2 Jan 2027 11:09 UTC, before these numbers): only the problems whose reply under the
    old cap has no answer line are asked again under the old cap in four ways: the four nearest solved problems, four
    random ones, the SAME four for everybody, and no solved problems at all, only the instruction to be brief.  'short'
    writes the first reply once more and keeps its whole text (the check that the long reply begins the same)."""
    c = settings(args, dict(batch=0, cut=400))
    d, r = json.load(open(f"{work}/g19data.json")), json.load(open(f"{work}/g19c_{name}.json"))
    tok, model, device = g2.load(model_name)
    batch = c["batch"] or (32 if model.config.hidden_size <= 2100 else 12)
    pick = [i for i, x in enumerate(r["sets"]["plain"]) if not x["ended_cut"]]
    problems, store = [d["problems"][i] for i in pick], d["store"]
    fixed = [store[int(i)] for i in np.random.default_rng(7).choice(len(store), 4, replace=False)]
    ask = dict(
        short=lambda p: g2.chat(tok, g2.SOLVE, p["question"]),
        near4=lambda p: g2.chat(tok, g19.SOLVE_MEMORY, g19.shown([store[i] for i in p["near"]]) + "Problem: " + p["question"]),
        rand4=lambda p: g2.chat(tok, g19.SOLVE_MEMORY, g19.shown([store[i] for i in p["rand"]]) + "Problem: " + p["question"]),
        fixed4=lambda p: g2.chat(tok, g19.SOLVE_MEMORY, g19.shown(fixed) + "Problem: " + p["question"]),
        brief=lambda p: g2.chat(tok, BRIEF, p["question"]))
    got, seconds = {}, {}
    for way in WAYS_AGAIN:
        prompts, t0 = [ask[way](p) for p in problems], time.time()
        ids = write(model, tok, device, prompts, batch, c["cut"]) if prompts else []
        rows = []
        for i, p, q, x in zip(pick, problems, prompts, ids):
            text = tok.decode(x, skip_special_tokens=True)
            rows.append(dict(index=i, id=p["id"], read=len(tok(q, add_special_tokens=False).input_ids), pieces=len(x), ended="Answer:" in text,
                             strict=bool(STRICT.search(text)), ok=bool(g2.same_number(g2.last_number(text), p["answers"][0])), text=text))
        got[way], seconds[way] = rows, round(time.time() - t0)
        print(time.strftime("%H:%M:%S"), "again", way, len(rows), "right", round(100 * float(np.mean([x["ok"] for x in rows] or [0])), 1),
              "| ended", round(100 * float(np.mean([x["ended"] for x in rows] or [0])), 1), "| seconds", seconds[way], flush=True)
    whole = r["sets"]["plain"]
    same = [bool(whole[x["index"]]["text"].startswith(x["text"][: max(1, len(x["text"]) - 40)])) for x in got["short"]]
    print("the first reply written once more begins as the whole reply in", sum(same), "of", len(same), flush=True)
    json.dump(dict(name=name, model=model_name, cut=c["cut"], asked=len(pick), of=len(whole), fixed=[f["question"][:80] for f in fixed], seconds=seconds,
                   begins_the_same=sum(same), sets=got), open(f"{work}/g19c_again_{name}.json", "w"))


def finished(folder):
    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g19c_") and not f.startswith("g19c_again_") and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            if "sets" in r:
                runs[r["name"]] = r
    return runs


def columns(r):
    """per problem, for one run: right answers and pieces (read + written) of every way of asking"""
    p, n = r["sets"]["plain"], r["sets"]["near4"]
    v = lambda rows, key: np.array([x[key] for x in rows], float)
    cut = lambda rows: np.minimum(v(rows, "pieces_cut"), r["cut"])
    miss_cut, miss = 1 - v(p, "ended_cut"), 1 - v(p, "ended")  # the reply has no answer line: ask again with the four solved problems
    return dict(
        plain_cut=(v(p, "ok_cut"), v(p, "read") + cut(p)),
        plain=(v(p, "ok"), v(p, "read") + v(p, "pieces")),
        near_cut=(v(n, "ok_cut"), v(n, "read") + cut(n)),
        near=(v(n, "ok"), v(n, "read") + v(n, "pieces")),
        rule_cut=(np.where(miss_cut > 0, v(n, "ok_cut"), v(p, "ok_cut")), v(p, "read") + cut(p) + miss_cut * (v(n, "read") + cut(n))),
        rule=(np.where(miss > 0, v(n, "ok"), v(p, "ok")), v(p, "read") + v(p, "pieces") + miss * (v(n, "read") + v(n, "pieces"))),
        asked_again_cut=(miss_cut, miss_cut), asked_again=(miss, miss))


WAYS = ("plain_cut", "plain", "near_cut", "near", "rule_cut", "rule")


def table(work, csv):
    import pandas as pd

    runs, rng, rows = finished(work), np.random.default_rng(0), []
    for name in [n for n in ORDER if n in runs] + sorted(set(runs) - set(ORDER)):
        r = runs[name]
        col = columns(r)
        for part, pick in (("first 500 (used before)", slice(0, OLD)), ("fresh", slice(OLD, None))):
            if not len(col["plain"][0][pick]):
                continue
            row = dict(run=name, megabytes=r["megabytes"], problems=part, n=len(col["plain"][0][pick]))
            for way in WAYS:
                mean, low, high = g2.interval(col[way][0][pick], rng)
                row[way], row[way + "_low"], row[way + "_high"], row[way + "_pieces"] = mean, low, high, round(float(col[way][1][pick].mean()), 1)
            row["asked_again_cut"], row["asked_again"] = round(100 * float(col["asked_again_cut"][0][pick].mean()), 1), round(100 * float(col["asked_again"][0][pick].mean()), 1)
            rows.append(row)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    print(frame[["run", "megabytes", "problems", "n"] + list(WAYS) + ["asked_again_cut", "asked_again"]].to_string(index=False))


def limits(folder):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 27), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)
    col = {name: columns(r) for name, r in runs.items()}
    fresh = slice(OLD, None)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:16s} {text}", flush=True)

    def minus(a, b, pick=fresh):  # right answers of (run, way) a minus those of b, in points, 95 % interval, and the paired counts
        x, y = col[a[0]][a[1]][0][pick], col[b[0]][b[1]][0][pick]
        mean, low, high = g2.interval(x - y, rng)
        return mean, f"{mean} points [{low}, {high}] (better in {int(((x - y) > 0).sum())}, worse in {int(((x - y) < 0).sum())} of {len(x)})"

    for name, was in g19.G2_RIGHT.items():  # D0: the old cap on the first 500 problems gives the numbers of G2 and G19 again
        if name not in runs or len(col[name]["plain"][0]) < OLD:
            say("D0", "not run", name)
            continue
        now = round(100 * float(col[name]["plain_cut"][0][:OLD].mean()), 1)
        say("D0", "met" if abs(now - was) <= 2 else "NOT met", f"{name}, the first {OLD} problems under the old cap: {now} % here, {was} % in series G2 (limit: within 2 points)")
    need = lambda *names: all(n in runs and len(col[n]["plain"][0]) > OLD for n in names)
    if need("q4", "t4"):
        mean, text = minus(("q4", "plain"), ("t4", "plain"))
        old, old_text = minus(("q4", "plain_cut"), ("t4", "plain_cut"))
        say("D1", "met" if mean <= 3 else "NOT met", f"exact minus coarse, 4 billion weights, fresh problems, whole replies: {text} (limit: at most 3); under the old cap: {old_text}")
        mean, text = minus(("t4", "plain"), ("t4", "plain_cut"))
        exact, exact_text = minus(("q4", "plain"), ("q4", "plain_cut"))
        say("D2", "met" if mean >= 3 else "NOT met", f"coarse 4 billion, whole replies minus the old cap: {text} (limit: at least 3); exact: {exact_text}")
    else:
        say("D1", "not run", "q4 and t4"), say("D2", "not run", "q4 and t4")
    gains = {n: minus((n, "rule_cut"), (n, "plain_cut")) for n in ("q17", "t17", "q4", "t4") if need(n)}
    if len(gains) == 4:
        say("D3", "met" if gains["t4"][0] >= 2 and min(g[0] for g in gains.values()) >= 0 else "NOT met",
            "asking again with four solved problems where the reply has no answer line, old cap, minus asking once: "
            + "; ".join(f"{n} {g[1]}" for n, g in gains.items()) + " (limit: coarse 4 billion at least 2, none below 0)")
    else:
        say("D3", "not run", "all four runs")
    for name in [n for n in ORDER if need(n)]:  # D4: no limit, the whole picture with its cost
        say("D4", "reported", f"{name} fresh: " + " | ".join(
            f"{way} {round(100 * float(col[name][way][0][fresh].mean()), 1)} % at {round(float(col[name][way][1][fresh].mean()))} pieces" for way in WAYS)
            + f" | asked again: old cap {round(100 * float(col[name]['asked_again_cut'][0][fresh].mean()), 1)} %, whole replies {round(100 * float(col[name]['asked_again'][0][fresh].mean()), 1)} %")
    if need("q17", "t4"):
        mean, text = minus(("t4", "plain"), ("q17", "plain"))
        say("D5", "met" if mean >= 4 else "NOT met", f"coarse 4 billion ({runs['t4']['megabytes']:.0f} MB, computed) minus exact 1.7 billion ({runs['q17']['megabytes']:.0f} MB), "
                                                      f"whole replies: {text} (limit: at least 4)")
    else:
        say("D5", "not run", "q17 and t4")
    if need("q17", "t17"):
        mean, text = minus(("q17", "plain"), ("t17", "plain"))
        old, old_text = minus(("q17", "plain_cut"), ("t17", "plain_cut"))
        say("D6", "met" if mean <= 3.3 else "NOT met", f"exact minus coarse, 1.7 billion weights, fresh problems, whole replies: {text} (limit: at most 3.3); under the old cap: {old_text}")
    else:
        say("D6", "not run", "q17 and t17")


def addendum(folder):
    """Lines added after the opponent's review, part 6 (chapter 27, addendum of 2 Jan 2027 11:09 UTC).  The limits D0-D6
    above stay as they were written; these lines are an addendum and say so."""
    runs, rng = finished(folder), np.random.default_rng(0)
    col, fresh = {name: columns(r) for name, r in runs.items()}, slice(OLD, None)
    extra = {}
    for name in runs:
        for f in (f"{folder}/g19c_again_{name}.json", f"{folder}/g19c_again_{name}.json.gz"):
            if os.path.exists(f):
                extra[name] = json.load(gzip.open(f, "rt") if f.endswith(".gz") else open(f))
    need = lambda *names: all(n in runs and len(col[n]["plain"][0]) > OLD for n in names)

    def say(limit, verdict, text):
        print(f"{limit:4s} {verdict:22s} {text}", flush=True)

    def exact(x, least=None, most=None):  # unrounded mean and interval; 'confirmed' when the far end of the interval keeps the limit too
        means = x[rng.integers(0, len(x), (4000, len(x)))].mean(1)
        mean, low, high = 100 * x.mean(), 100 * np.quantile(means, 0.025), 100 * np.quantile(means, 0.975)
        point = (least is None or mean >= least) and (most is None or mean <= most)
        sure = (least is None or low >= least) and (most is None or high <= most)
        return mean, ("confirmed" if sure else "met in the point only" if point else "NOT met"), f"{mean:+.2f} points [{low:+.2f}, {high:+.2f}]"

    v = lambda name, way: col[name][way][0][fresh]
    two = []  # the limits written before the run, again from unrounded numbers and with the second stage
    if need("q4", "t4"):
        two += [("D1", v("q4", "plain") - v("t4", "plain"), None, 3.0), ("D2", v("t4", "plain") - v("t4", "plain_cut"), 3.0, None)]
    if need("t4"):
        two += [("D3", v("t4", "rule_cut") - v("t4", "plain_cut"), 2.0, None)]
    if need("q17", "t4"):
        two += [("D5", v("t4", "plain") - v("q17", "plain"), 4.0, None)]
    if need("q17", "t17"):
        two += [("D6", v("q17", "plain") - v("t17", "plain"), None, 3.3)]
    for limit, x, least, most in two:
        _, verdict, text = exact(x, least, most)
        say(limit + "+", verdict, f"{text} (two stages; limit: {'at least ' + str(least) if least is not None else 'at most ' + str(most)})")
    for big, small in PAIRS:  # D2b: did the cut hurt the coarse model MORE than the exact one?
        if need(big, small):
            _, verdict, text = exact((v(small, "plain") - v(small, "plain_cut")) - (v(big, "plain") - v(big, "plain_cut")), 2.0)
            say("D2b", verdict, f"{small} gains from whole replies minus what {big} gains: {text} (addendum; limit: at least 2)")
    for name in [n for n in ORDER if n in extra and need(n)]:
        e, plain = extra[name], runs[name]["sets"]["plain"]
        base, cost = col[name]["plain_cut"][0].copy(), col[name]["plain_cut"][1].copy()
        rule, pieces = {}, {}
        for way in WAYS_AGAIN[1:]:
            ok, used = base.copy(), cost.copy()
            for x in e["sets"][way]:
                ok[x["index"]], used[x["index"]] = float(x["ok"]), used[x["index"]] + x["read"] + x["pieces"]
            rule[way], pieces[way] = ok[fresh], used[fresh]
        _, verdict, text = exact(rule["near4"] - rule["rand4"], 1.0)
        say("D7", verdict if name == "t4" else "reported", f"{name} fresh, asking again where the reply has no answer line: nearest minus random {text} "
                                                           f"(addendum; limit for t4: at least 1)")
        say("D8", "reported", f"{name} fresh: once {100 * base[fresh].mean():.2f} % at {cost[fresh].mean():.0f} pieces | " + " | ".join(
            f"again {way} {100 * rule[way].mean():.2f} % at {pieces[way].mean():.0f}" for way in WAYS_AGAIN[1:])
            + f" | whole replies {100 * v(name, 'plain').mean():.2f} % at {col[name]['plain'][1][fresh].mean():.0f} (addendum, no limit)")
        say("V", "reported", f"{name}: asked again {e['asked']} of {e['of']}; the first reply written once more begins as the whole reply in "
                             f"{e['begins_the_same']} of {e['asked']}")
    for name in [n for n in ORDER if n in runs]:
        rows = runs[name]["sets"]["plain"]
        strict = [bool(STRICT.search(x["text"])) for x in rows]
        say("V", "reported", f"{name} plain, all {len(rows)}: answer line with a number {sum(strict)} | 'Answer:' anywhere {sum(x['ended'] for x in rows)} | "
                             f"right without an answer line (a number in the text was taken) {sum(x['ok'] and not s for x, s in zip(rows, strict))} | "
                             f"used up the new cap too {sum(not x['stopped'] for x in rows)}")
    for name, was in g19.G2_RIGHT.items():  # D0, per problem: the same outcome as in G19 on the first 500
        old = f"{folder}/../../g19/w0/g19_{name}.json"
        if name in runs and os.path.exists(old):
            before, now = [x["ok"] for x in json.load(open(old))["sets"]["plain"]], [x["ok_cut"] for x in runs[name]["sets"]["plain"][:OLD]]
            say("V", "reported", f"{name}: the first {len(before)} problems under the old cap have the same outcome as in G19 in {sum(a == b for a, b in zip(before, now))}")


if __name__ == "__main__":
    dict(run=lambda a: run(a[0], a[1], a[2], a[3:]), again=lambda a: again(a[0], a[1], a[2], a[3:]), table=lambda a: table(a[0], a[1]),
         limits=lambda a: (limits(a[0]), addendum(a[0])))[sys.argv[1]](sys.argv[2:])
