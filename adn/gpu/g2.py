"""Series G2 on a graphics card: the heap of adopted parts on public models, measured as a whole
(adn/README.md, chapters 4, 5b and 8; limits in docs/15-adn-r-vyzkumna-vetev.md, chapter 7).

Adopted and only put together here (docs/16-plan-stavby.md): a public model with three values of a weight (B3), a
larger model with coarse weights in place of a smaller exact one (B2), a memory with a learned address (A2), a
small model trained to answer from supplied text (A3).  Nothing is trained: every model is a public one, used as
it is.  The usual 4-bit weights are not run: that they keep the answers of the exact model is adopted (B1).

New and measured here (questions 1 and 2 of chapter 4 of the plan):
  1. does the memory give back to a model with coarse weights the knowledge that the coarse weights cost it?
  2. what does the whole heap give against an ordinary model, and what changes when one part is taken out?

  g2.py data  WORK [NQ_DIR HOTPOT_PARQUET GSM_PARQUET] [key=value ...]    question sets and the addresses into the memory
        keys, for a trial run: limit (only so many questions of a set)   store (only so many memory paragraphs
              besides the needed ones)
  g2.py run   WORK NAME MODEL [key=value ...]
        keys: weight_bits (how many bits a weight takes in the model's own packed file; 0 = 16, as loaded)
              style (chat, or occ: the input format of the OCC models)   limit (fewer questions)   batch
  g2.py table WORK CSV                                                     every finished run in one table, then the differences
  g2.py limits FOLDER                                                      the limits M1-M6 of docs/15, chapter 7, from the results
                                                                           in FOLDER (g2_*.json, or g2_*.json.gz as exported)

Question sets.  All answers are checked the same way, as in series G1: the right answer must stand in the first line
of the reply ("right").  Beside it the table gives the usual overlap of words between the reply and the right answer
(F1, columns *_f1), which does not favour a long reply over a short one:
  nq      real Google queries with short answers (Natural Questions, the 2,000 test questions of series G1)
            closed  no memory
            word    the one paragraph found by word counting (the address of series G1)
            dense   the three paragraphs found by a learned address (e5-base-v2)
            gold    the paragraph that belongs to the question
          For half of the questions the paragraph with the answer was taken out of the memory (column "kept").
  hotpot  questions that need two facts (HotpotQA, 1,000 validation questions, ten paragraphs come with each)
            closed  no paragraphs          given  the ten paragraphs
  gsm     school arithmetic in words (GSM8K, 500 test problems): a check of reasoning that needs no memory
"""

import json, os, re, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from g1 import norm, right, settings  # the same check of an answer as in series G1

SHORT, LONG, TRACE, PARA = 24, 400, 768, 700
DENSE = os.environ.get("G2_DENSE", "intfloat/e5-base-v2")  # G2_DENSE: a folder with the same model, for a run without the network
ASK = "Answer the question with the short answer only: a few words, no sentence."
ASK_MEMORY = ASK + " Use the memory when it holds the answer."
SOLVE = "Solve the problem step by step. End with a line of the form 'Answer: <number>'."


PAIRS = (("q17", "t17"), ("q4", "t4"), ("q8", "t8"))  # the exact model and the model with three values of a weight, the same size
ORDER = ("q06", "q17", "q4", "q8", "t17", "t4", "t8", "occ06", "occ17")
CONDITIONS = ("nq_closed", "nq_word", "nq_dense", "nq_gold", "hotpot_closed", "hotpot_given", "gsm")


def dense_tops(store, queries, k=3, batch=256):
    """the learned address: the k paragraphs whose vectors lie closest to the vector of the question"""
    import torch as t
    from transformers import AutoModel, AutoTokenizer

    device = "cuda" if t.cuda.is_available() else "cpu"
    tok, enc = AutoTokenizer.from_pretrained(DENSE), AutoModel.from_pretrained(DENSE).to(device).eval()

    def vectors(texts, prefix):
        out = []
        for a in range(0, len(texts), batch):
            x = tok([prefix + s for s in texts[a : a + batch]], return_tensors="pt", padding=True, truncation=True, max_length=320).to(device)
            with t.no_grad(), t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
                h = enc(**x).last_hidden_state.float()
            m = x.attention_mask.unsqueeze(-1)
            out.append(t.nn.functional.normalize((h * m).sum(1) / m.sum(1), dim=-1).cpu())
            if a % (batch * 40) == 0:
                print(time.strftime("%H:%M:%S"), "vectors", a, "of", len(texts), flush=True)
        return t.cat(out)

    return (vectors(queries, "query: ") @ vectors(store, "passage: ").T).topk(k, dim=1).indices.tolist()


def data(work, args):
    import pandas as pd

    paths, keys = [a for a in args if "=" not in a], [a for a in args if "=" in a]
    c = settings(keys, dict(store=0, limit=0))
    if not os.path.exists(f"{work}/data.json"):  # the questions and the memory of series G1
        import g1

        g1.data(work, *paths[:1])
    d = json.load(open(f"{work}/data.json"))
    items, store = [it for it in d["items"] if it["part"] == "test"][: c["limit"] or None], d["store"]
    if c["store"]:  # a trial run: a small memory that still holds what the questions need
        held = {s: i for i, s in enumerate(store)}
        need = sorted({it["top"] for it in items} | {held[it["gold"]] for it in items if it["gold"] in held} | set(range(c["store"])))
        renumber = {old: new for new, old in enumerate(need)}
        store = [store[i] for i in need]
        for it in items:
            it["top"] = renumber[it["top"]]
    found = dense_tops(store, [it["question"] for it in items])
    nq = [dict(id=it["id"], question=it["question"], answers=it["answers"], kept=it["kept"], gold=it["gold"], word=store[it["top"]],
               dense=[store[i] for i in top]) for it, top in zip(items, found)]
    if len(paths) >= 3:
        hot, gsm = pd.read_parquet(paths[1]), pd.read_parquet(paths[2])
    else:
        from huggingface_hub import hf_hub_download

        hot = pd.read_parquet(hf_hub_download("hotpotqa/hotpot_qa", "distractor/validation-00000-of-00001.parquet", repo_type="dataset"))
        gsm = pd.read_parquet(hf_hub_download("openai/gsm8k", "main/test-00000-of-00001.parquet", repo_type="dataset"))
    hotpot = [dict(id=f"h{i}", question=str(r.question).strip().rstrip("?"), answers=[str(r.answer)], level=str(r.level), kind=str(r.type),
                   given=[f"{title}: {''.join(sents)}"[:PARA] for title, sents in zip(r.context["title"], r.context["sentences"])])
              for i, r in enumerate(hot.head(c["limit"] or 1000).itertuples())]
    number = lambda s: s.split("####")[-1].strip().replace(",", "")
    sums = [dict(id=f"g{i}", question=str(r.question), answers=[number(str(r.answer))]) for i, r in enumerate(gsm.head(c["limit"] or 500).itertuples())]
    json.dump(dict(nq=nq, hotpot=hotpot, gsm=sums), open(f"{work}/g2data.json", "w"))
    has = lambda texts, answers: any(right(x, answers) for x in texts)
    print("nq", len(nq), "| the answer stands in: word", sum(has([q["word"].replace("\n", " ")], q["answers"]) for q in nq),
          "| dense (any of three)", sum(has([x.replace("\n", " ") for x in q["dense"]], q["answers"]) for q in nq),
          "| memory paragraphs", len(store), "| hotpot", len(hotpot), "| gsm", len(sums), flush=True)


def load(name):
    import torch as t
    from transformers import AutoModelForCausalLM, AutoTokenizer

    device = "cuda" if t.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(name)
    tok.pad_token = tok.pad_token or tok.eos_token
    kind = t.bfloat16 if device == "cuda" or os.environ.get("G1_HALF") else t.float32
    model = AutoModelForCausalLM.from_pretrained(name, dtype=kind).to(device)
    model.requires_grad_(False)
    return tok, model.eval(), device


def write(model, tok, device, prompts, batch, most, raw=False):
    """greedy replies to the prompts; returns the texts and how many pieces were written"""
    import torch as t

    tok.padding_side = "left"
    order, texts, pieces = np.argsort([-len(p) for p in prompts]), [None] * len(prompts), 0
    a = 0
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
            ids = [x for x in new[j].tolist() if x != tok.pad_token_id]
            pieces += len(ids)
            texts[i] = tok.decode(ids, skip_special_tokens=not raw)
        a += len(rows)
    return texts, pieces


def chat(tok, system, user):
    return tok.apply_chat_template([{"role": "system", "content": system}, {"role": "user", "content": user}], tokenize=False, add_generation_prompt=True,
                                   enable_thinking=False)


def memory(paragraphs):
    return "Memory:\n" + "\n".join(f"[{i + 1}] {p}" for i, p in enumerate(paragraphs)) + "\n\n"


def sets(d, limit):
    """name of the condition -> (questions, paragraphs for each question or None)"""
    nq, hot, gsm = (d[k][:limit] if limit else d[k] for k in ("nq", "hotpot", "gsm"))
    return dict(nq_closed=(nq, None), nq_word=(nq, [[q["word"]] for q in nq]), nq_dense=(nq, [q["dense"] for q in nq]), nq_gold=(nq, [[q["gold"]] for q in nq]),
                hotpot_closed=(hot, None), hotpot_given=(hot, [q["given"] for q in hot]), gsm=(gsm, None))


def last_number(text):
    tail = text.split("Answer:")[-1] if "Answer:" in text else text
    found = re.findall(r"-?\d[\d,]*\.?\d*", tail)
    return found[0 if "Answer:" in text else -1].replace(",", "").rstrip(".") if found else ""


def overlap(reply, golds):
    """the usual F1 of words shared by the reply and the right answer (the best of the right answers)"""
    best, r = 0.0, norm(reply.split("\n")[0]).split()
    for g in (norm(x).split() for x in golds):
        left, same = list(g), 0
        for w in r:
            if w in left:
                left.remove(w)
                same += 1
        if same:
            best = max(best, 2 * same / (len(r) + len(g)))
    return best


def same_number(a, b):
    try:
        return abs(float(a) - float(b)) < 1e-6
    except ValueError:
        return False


def run(work, name, model_name, args):
    c = settings(args, dict(weight_bits=0.0, style="chat", limit=0, batch=0))
    d = json.load(open(f"{work}/g2data.json"))
    tok, model, device = load(model_name)
    weights, began, got, speed, written = sum(p.numel() for p in model.parameters()), time.time(), {}, {}, {}
    batch = c["batch"] or (32 if model.config.hidden_size <= 2100 else 12)
    for cond, (questions, paragraphs) in sets(d, c["limit"]).items():
        sums, t0 = cond == "gsm", time.time()
        if c["style"] == "occ":  # a model trained only to answer from supplied text: nothing to measure without a text
            if paragraphs is None or cond == "nq_word":
                continue
            prompts = [tok.apply_chat_template([{"role": "user", "content": q["question"] + "?"}], documents=[{"text": p} for p in ps], tokenize=False,
                                               add_generation_prompt=True, enable_thinking=False) for q, ps in zip(questions, paragraphs)]
            texts, pieces = write(model, tok, device, prompts, max(1, batch // 2), TRACE, raw=True)
            done = ["<|answer_start|>" in x for x in texts]  # False: the reply was cut before the model came to its answer
            replies = [re.split(r"<\|answer_end\|>|<\|im_end\|>|<\|endoftext\|>", x.split("<|answer_start|>")[-1])[0].strip().split("\n")[0] if ok else ""
                       for x, ok in zip(texts, done)]
        else:
            if sums:
                prompts = [chat(tok, SOLVE, q["question"]) for q in questions]
            elif paragraphs is None:
                prompts = [chat(tok, ASK, f"Question: {q['question']}?") for q in questions]
            else:
                prompts = [chat(tok, ASK_MEMORY, memory(ps) + f"Question: {q['question']}?") for q, ps in zip(questions, paragraphs)]
            texts, pieces = write(model, tok, device, prompts, max(1, batch // (1 if paragraphs is None else 4 if len(paragraphs[0]) > 3 else 2)), LONG if sums else SHORT)
            done = [True] * len(texts)
            replies = [last_number(x) if sums else x.strip().split("\n")[0] for x in texts]
        rows = [dict(id=q["id"], reply=r[:120], ok=bool(same_number(r, q["answers"][0]) if sums else right(r, q["answers"])), kept=q.get("kept"),
                     f1=round(float(same_number(r, q["answers"][0])) if sums else overlap(r, q["answers"]), 3),
                     refused="not enough information" in r.lower(), cut=not ok) for q, r, ok in zip(questions, replies, done)]
        got[cond], speed[cond], written[cond] = rows, round(pieces / max(time.time() - t0, 1e-9), 1), round(pieces / len(rows), 1)
        print(time.strftime("%H:%M:%S"), cond, len(rows), "right", round(100 * np.mean([r["ok"] for r in rows]), 1), "| pieces per second", speed[cond],
              "| e.g.", json.dumps([(q["question"][:50], r[:50], q["answers"][0][:30]) for q, r in list(zip(questions, replies))[:2]]), flush=True)
    megabytes = weights * (c["weight_bits"] or 16) / 8e6
    json.dump(dict(name=name, model=model_name, style=c["style"], weights=weights, megabytes=round(megabytes, 1), megabytes_as_run=round(model.get_memory_footprint() / 1e6, 1),
                   seconds=round(time.time() - began), speed=speed, written=written, sets=got), open(f"{work}/g2_{name}.json", "w"))


def interval(x, rng, n=2000):
    """mean of x and its 95 % interval from drawing the questions again"""
    x = np.asarray(x, float)
    means = x[rng.integers(0, len(x), (n, len(x)))].mean(1)
    return round(100 * x.mean(), 1), round(100 * np.quantile(means, 0.025), 1), round(100 * np.quantile(means, 0.975), 1)


def finished(folder):
    """name -> result of every finished run in the folder (plain files, or gzipped as the export writes them)"""
    import gzip

    runs = {}
    for f in sorted(os.listdir(folder)):
        if f.startswith("g2_") and f.endswith((".json", ".json.gz")):
            r = json.load(gzip.open(f"{folder}/{f}", "rt") if f.endswith(".gz") else open(f"{folder}/{f}"))
            if "sets" in r:
                runs[r["name"]] = r
    return runs


def limits(folder):
    """The limits written down before the first run (docs/15-adn-r-vyzkumna-vetev.md, chapter 7), one line each."""
    runs, rng = finished(folder), np.random.default_rng(0)
    ok = lambda name, cond: np.array([x["ok"] for x in runs[name]["sets"][cond]], float)
    has = lambda *pairs: all(n in runs and c in runs[n]["sets"] for n, c in pairs)

    def say(limit, verdict, text):
        print(f"{limit:3s} {verdict:14s} {text}", flush=True)

    def minus(a, b):  # right answers of a minus right answers of b, in points, with the 95 % interval
        return interval(ok(*a) - ok(*b), rng)

    def memory_returns(limit, exact, coarse):  # M1: the loss from coarse weights with the memory against the loss without it
        if not has((exact, "nq_closed"), (coarse, "nq_closed"), (exact, "nq_dense"), (coarse, "nq_dense")):
            return say(limit, "not run", f"{exact} and {coarse}")
        (closed, c_low, c_high), (dense, d_low, d_high) = minus((exact, "nq_closed"), (coarse, "nq_closed")), minus((exact, "nq_dense"), (coarse, "nq_dense"))
        gold = minus((exact, "nq_gold"), (coarse, "nq_gold"))[0] if has((exact, "nq_gold"), (coarse, "nq_gold")) else None
        text = (f"{exact} minus {coarse}: loss without memory {closed} points [{c_low}, {c_high}], with memory {dense} [{d_low}, {d_high}]"
                f", with the paragraph that belongs to the question {gold}")
        say(limit, "does not decide" if closed < 3 else "met" if dense <= closed / 2 else "NOT met", text + ("" if closed < 3 else f"; {round(100 * dense / closed)} % of the loss is left"))

    def replaces(limit, small, large, conditions):  # small with memory at least as often right as large without: the lower edge is not under zero
        for with_memory, without in conditions:
            if not has((small, with_memory), (large, without)):
                say(limit, "not run", f"{small} {with_memory} against {large} {without}")
                continue
            mean, low, high = minus((small, with_memory), (large, without))
            say(limit, "met" if low >= 0 else "NOT met", f"{small} {with_memory} ({runs[small]['megabytes']:.0f} MB) minus {large} {without} ({runs[large]['megabytes']:.0f} MB): {mean} points [{low}, {high}]")

    knowledge = (("nq_dense", "nq_closed"), ("hotpot_given", "hotpot_closed"))
    memory_returns("M1", "q8", "t8")
    replaces("M2", "t8", "q8", knowledge)
    for exact, coarse in (("q4", "t4"), ("q17", "t17")):
        memory_returns("M3", exact, coarse)
        replaces("M3", coarse, exact, knowledge)
    if has(("q8", "gsm"), ("t8", "gsm")):
        mean, low, high = minus(("q8", "gsm"), ("t8", "gsm"))
        say("M4", "met" if mean <= 3 else "NOT met", f"q8 minus t8 on the arithmetic problems: {mean} points [{low}, {high}] (limit 3)")
    else:
        say("M4", "not run", "q8 and t8")
    replaces("M5", "t8", "q4", (("nq_dense", "nq_dense"), ("hotpot_given", "hotpot_given"), ("gsm", "gsm")))
    replaces("M6", "occ17", "q8", knowledge)
    if has(("occ17", "nq_dense"), ("q17", "nq_dense")):
        wrong = lambda name: float(np.mean([not x["ok"] and not x["refused"] and not x["cut"] for x in runs[name]["sets"]["nq_dense"] if x["kept"] is False] or [0]))
        reader, general = wrong("occ17"), wrong("q17")
        say("M6", "met" if reader <= general / 2 else "NOT met", f"paragraph taken out of the memory, answered and wrong: occ17 {round(100 * reader, 1)} %, q17 {round(100 * general, 1)} % (limit: half)")
    else:
        say("M6", "not run", "occ17 and q17 with the memory")


def table(work, csv):
    import pandas as pd

    runs = finished(work)
    share = lambda rows, what: round(100 * float(np.mean([what(x) for x in rows])), 1) if rows else None
    rows = []
    for name in sorted(runs, key=lambda n: (ORDER.index(n) if n in ORDER else len(ORDER), n)):
        r = runs[name]
        row = dict(name=name, model=r["model"], megabytes=r["megabytes"], megabytes_as_run=r["megabytes_as_run"])
        for cond in CONDITIONS:
            row[cond] = share(r["sets"].get(cond, []), lambda x: x["ok"])
        for cond in ("nq_word", "nq_dense"):
            for kept in (True, False):
                row[f"{cond}_{'in_memory' if kept else 'taken_out'}"] = share([x for x in r["sets"].get(cond, []) if x["kept"] == kept], lambda x: x["ok"])
        for kept in (True, False):  # with the learned address: answered and wrong, and "the memory does not say"
            part = [x for x in r["sets"].get("nq_dense", []) if x["kept"] == kept]
            row[f"wrong_{'in_memory' if kept else 'taken_out'}"] = share(part, lambda x: not x["ok"] and not x["refused"] and not x["cut"])
            row[f"refused_{'in_memory' if kept else 'taken_out'}"] = share(part, lambda x: x["refused"])
        for cond in CONDITIONS[:-1]:
            row[cond + "_f1"] = share(r["sets"].get(cond, []), lambda x: x["f1"])
        row["cut"] = share([x for got in r["sets"].values() for x in got], lambda x: x["cut"])
        row.update(pieces_per_second=r["speed"].get("nq_dense"), pieces_per_answer=r["written"].get("nq_dense"), minutes=round(r["seconds"] / 60))
        rows.append(row)
    out = pd.DataFrame(rows)
    out.to_csv(csv, index=False)
    print("=== G2 RESULTS BEGIN ===")
    print(out.to_csv(index=False).strip())
    rng, ok = np.random.default_rng(0), lambda name, cond, what="ok": np.array([x[what] for x in runs[name]["sets"][cond]], float)
    lines = []

    def compare(label, a, b):  # a and b are (run, condition): right answers of a minus right answers of b, on the same questions
        if a[0] in runs and b[0] in runs and a[1] in runs[a[0]]["sets"] and b[1] in runs[b[0]]["sets"] and len(ok(*a)) == len(ok(*b)):
            (mean, low, high), (mean_f1, low_f1, high_f1) = interval(ok(*a) - ok(*b), rng), interval(ok(*a, "f1") - ok(*b, "f1"), rng)
            lines.append(dict(comparison=label, first=f"{a[0]} {a[1]}", second=f"{b[0]} {b[1]}", first_megabytes=runs[a[0]]["megabytes"], second_megabytes=runs[b[0]]["megabytes"],
                              first_right=round(100 * ok(*a).mean(), 1), second_right=round(100 * ok(*b).mean(), 1), difference=mean, low=low, high=high,
                              difference_f1=mean_f1, low_f1=low_f1, high_f1=high_f1))

    for exact, coarse in PAIRS:
        for cond in CONDITIONS:
            compare("exact minus coarse weights", (exact, cond), (coarse, cond))
        for with_memory, without in (("nq_dense", "nq_closed"), ("hotpot_given", "hotpot_closed")):
            compare("coarse with memory minus exact without", (coarse, with_memory), (exact, without))
            compare("what the memory adds", (exact, with_memory), (exact, without))
            compare("what the memory adds", (coarse, with_memory), (coarse, without))
    for large, small in (("t8", "q4"), ("t8", "q17"), ("t4", "q17"), ("t4", "q06"), ("t17", "q06")):
        for cond in ("nq_closed", "nq_dense", "hotpot_given", "gsm"):
            compare("large coarse minus small exact", (large, cond), (small, cond))
    for reader, general in (("occ17", "q17"), ("occ06", "q06"), ("occ17", "q8"), ("occ06", "q17")):
        for cond in ("nq_dense", "nq_gold", "hotpot_given"):
            compare("trained reader minus general model", (reader, cond), (general, cond))
    for reader in ("occ17", "occ06"):
        for with_memory, without in (("nq_dense", "nq_closed"), ("hotpot_given", "hotpot_closed")):
            compare("small reader with memory minus large model without", (reader, with_memory), ("q8", without))
    if lines:
        print("--- differences in points of right answers, with the 95 % interval (questions drawn again) ---")
        print(pd.DataFrame(lines).to_csv(index=False).strip())
        pd.DataFrame(lines).to_csv(csv.replace(".csv", "_differences.csv"), index=False)
    print("=== G2 RESULTS END ===")


if __name__ == "__main__":
    kind, work = sys.argv[1], sys.argv[2]
    if kind == "data":
        data(work, sys.argv[3:])
    elif kind == "run":
        run(work, sys.argv[3], sys.argv[4], sys.argv[5:])
    elif kind == "limits":
        limits(work)
    else:
        table(work, sys.argv[3])
