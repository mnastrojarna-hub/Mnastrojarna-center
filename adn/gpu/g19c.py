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
  g19c.py table  WORK CSV
  g19c.py limits FOLDER

Every reply is written twice at most: first with the old cap (exactly the call of G2 and G19), and only a reply that
did not stop by itself is written again with the new cap.  Decoding is greedy, so a reply that stopped within the old
cap is the same under both.  A row keeps both outcomes, the number of pieces and the whole text.
"""

import gzip, json, os, sys, time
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


def finished(folder):
    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g19c_") and f.endswith((".json", ".json.gz")):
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


if __name__ == "__main__":
    dict(run=lambda a: run(a[0], a[1], a[2], a[3:]), table=lambda a: table(a[0], a[1]), limits=lambda a: limits(a[0]))[sys.argv[1]](sys.argv[2:])
