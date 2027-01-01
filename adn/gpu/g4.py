"""Series G4 on a graphics card: does a small model whose memory grows in use need the larger model less and less?
(adn/README.md, chapter 4, questions 5 and 7; limits in docs/15-adn-r-vyzkumna-vetev.md, chapter 8.)

Nothing is trained: every model is a public one, used as it is.  By rule 12 of the plan this is therefore the cheap
first form of the question; the form with a reader trained to use the memory follows it.

Adopted (docs/16-plan-stavby.md): a memory of earlier questions and their answers (A13, D17-D19), the gate by the
closeness of the nearest record (D19), the models with three values of a weight (B3).  Known: about 30 % of the test
questions of these sets have a near copy among the training questions (arXiv 2008.02637).
New and measured here: the curve over the size of the memory for open questions and a student of 4 billion weights
or fewer whose memory is filled with the answers of a larger model (gap D-3); what the growth comes from, the
student's own answers that an evaluator confirmed or the answers supplied by the larger model (gap D-6); a memory
that holds only confirmed records against one that holds everything (gap D-8); a student with three values of a
weight (gap D-2).

  g4.py data   WORK [NQ_DIR TRIVIA_TRAIN TRIVIA_VALID] [limit=N]     the two streams, the probe questions and, for every
                                                                     size of the memory, the nearest stored questions
  g4.py answer WORK NAME MODEL [weight_bits= batch= limit= only=]    the model's own answers, without any memory
  g4.py read   WORK NAME MODEL teacher=NAME [weight_bits= batch= limit= only=]   the student answers the probe with the memory
                                                                     (only=nq or only=trivia: one stream, for two machines at once)
  g4.py table  FOLDER CSV                                            every finished student in one table
  g4.py limits FOLDER                                                the limits S1-S5 of docs/15, chapter 8

Streams (the questions arrive in one fixed shuffled order; the memory after N questions holds the first N):
  nq      real Google queries with short answers (Natural Questions): the training questions of series G1
  trivia  quiz questions (TriviaQA, unfiltered, 87,622 training questions)
Probe: 2,000 questions that are never in the stream (the test questions of G1; TriviaQA validation), asked at every
size of the memory.  Gate questions: 1,000 further ones (the validation questions of G1; TriviaQA validation), asked
only at the last size; the gates are chosen on them, never on the probe.
An answer is right when a right answer stands in its first line, as in series G1 and G2.

The memory is shown to the student as earlier turns of the conversation: the three nearest stored questions (by the
address model of series G2), each with its answer.

What the memory holds for a stored question (the "arm"):
  own      the student's own answer, kept only when the evaluator confirmed it (here: it matches the right answer)
  teacher  the larger model's answer, unchecked
  trusted  the larger model's answer, kept only when confirmed
  gold     the right answer itself (the best that any source of corrections could do)
  both     teacher, and the student's own confirmed answer where there is one   (last size only)
  random   three stored questions drawn at random, with the teacher's answers   (last size only; a control)
"""

import functools, gzip, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g2
from g1 import norm, right, settings

MARKS, K = (300, 1000, 3000, 10000, 30000), 3  # sizes of the memory (the whole stream is added as the last one); records shown
ARMS = ("own", "teacher", "trusted", "gold")
HEAD, PAIR = "t4", (("q17", "t17"), ("q4", "t4"))  # the student the limits are set on; exact model and three-valued model of one size
ORDER = ("q06", "q17", "q4", "t17", "t4")


def embedder():
    """questions -> vectors of unit length (the same address model as in series G2)"""
    import torch as t
    from transformers import AutoModel, AutoTokenizer

    device = "cuda" if t.cuda.is_available() else "cpu"
    tok, enc = AutoTokenizer.from_pretrained(g2.DENSE), AutoModel.from_pretrained(g2.DENSE).to(device).eval()

    def vectors(texts, batch=512):
        out = []
        for a in range(0, len(texts), batch):
            x = tok(["query: " + s for s in texts[a : a + batch]], return_tensors="pt", padding=True, truncation=True, max_length=64).to(device)
            with t.no_grad(), t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
                h = enc(**x).last_hidden_state.float()
            m = x.attention_mask.unsqueeze(-1)
            out.append(t.nn.functional.normalize((h * m).sum(1) / m.sum(1), dim=-1).cpu())
            if a % (batch * 40) == 0:
                print(time.strftime("%H:%M:%S"), "vectors", a, "of", len(texts), flush=True)
        return t.cat(out)

    return vectors


def first(D):
    """how many of the questions are probe questions (they come first; the gate questions follow)"""
    return sum(x["part"] == "probe" for x in D["probe"])


def one_set(stream, probe, gate, vectors, limit):
    """stream, probe, gate: lists of (question, right answers).  For every probe and gate question and every size of the
    memory: the K nearest stored questions.  Two more orders of the stream give only the closeness of the nearest one."""
    import torch as t

    stream = [stream[i] for i in np.random.default_rng(0).permutation(len(stream))]  # the order in which the questions arrive
    if limit:
        stream, probe, gate = stream[: limit * 60], probe[:limit], gate[:limit]
    half, probe = len(probe), probe + gate
    marks = [m for m in MARKS if m < len(stream)] + [len(stream)]
    sims = vectors([q for q, _ in probe]) @ vectors([q for q, _ in stream]).T
    near, other = None, []
    for order in range(3):
        place = t.arange(len(stream)) if order == 0 else t.from_numpy(np.random.default_rng(order).permutation(len(stream)))
        tops = [sims.masked_fill(place[None, :] >= m, -1.0).topk(min(K, m), dim=1) for m in marks]
        if order == 0:
            near = [[[[int(i), round(float(v), 4)] for i, v in zip(top.indices[q], top.values[q])] for top in tops] for q in range(len(probe))]
        else:
            other.append([[round(float(top.values[q, 0]), 4) for top in tops] for q in range(len(probe))])
    rand = np.random.default_rng(7).integers(0, len(stream), (half, K)).tolist()
    need = {i for q in range(half) for at in near[q] for i, _ in at} | {i for q in range(half, len(probe)) for i, _ in near[q][-1]} | {i for r in rand for i in r}
    return dict(size=len(stream), marks=marks, probe=[dict(q=q, a=a, part="probe" if i < half else "gate") for i, (q, a) in enumerate(probe)],
                stream={str(i): dict(q=stream[i][0], a=stream[i][1]) for i in sorted(need)}, near=near, other=other, rand=rand)


def data(work, args):
    import pandas as pd

    paths, keys = [a for a in args if "=" not in a], [a for a in args if "=" in a]
    c = settings(keys, dict(limit=0))
    if not os.path.exists(f"{work}/data.json"):  # the questions of series G1
        import g1

        g1.data(work, *paths[:1])
    d = json.load(open(f"{work}/data.json"))
    pick = lambda part: [(it["question"], it["answers"]) for it in d["items"] if it["part"] == part]
    if len(paths) >= 3:
        train, valid = pd.read_parquet(paths[1]), pd.read_parquet(paths[2])
    else:
        from huggingface_hub import hf_hub_download

        get = lambda part: pd.read_parquet(hf_hub_download("mandarjoshi/trivia_qa", f"unfiltered.nocontext/{part}-00000-of-00001.parquet", repo_type="dataset"))
        train, valid = get("train"), get("validation")

    def quiz(frame):
        out = []
        for question, a in zip(frame["question"], frame["answer"]):
            names = [str(a["value"])] + [str(x) for x in a["aliases"]]
            out.append((str(question).strip().rstrip("?"), [x for i, x in enumerate(names) if norm(x) and x not in names[:i]][:40]))
        return out

    held = quiz(valid.iloc[np.random.default_rng(0).permutation(len(valid))[:3000]])
    vectors = embedder()
    sets = dict(nq=one_set(pick("train"), pick("test"), pick("valid"), vectors, c["limit"]), trivia=one_set(quiz(train), held[:2000], held[2000:], vectors, c["limit"]))
    json.dump(sets, open(f"{work}/g4data.json", "w"))
    for name, s in sets.items():
        last = np.array([s["near"][q][-1][0][1] for q in range(len(s["probe"]))])
        print(name, "| stream", s["size"], "| sizes of the memory", s["marks"], "| probe", first(s), "| gate questions", len(s["probe"]) - first(s), "| stored questions that any model must answer", len(s["stream"]),
              "| share of probe questions whose nearest stored question is closer than 0.95 / 0.90 / 0.85:", *(round(float((last >= x).mean()), 3) for x in (0.95, 0.9, 0.85)), flush=True)


@functools.lru_cache(maxsize=None)
def confirmed(reply, answers):
    """the evaluator of this series: does the reply hold one of the right answers (a tuple)?  Kept, the same record is asked often."""
    return right(reply, list(answers))


def first_line(text):
    return text.strip().split("\n")[0][:100]


def chosen(d, only):
    """the streams a run covers: both, or the one named"""
    if only and only not in d:
        raise SystemExit(f"only= must be one of {sorted(d)}")
    return {s: D for s, D in d.items() if not only or s == only}


def asked(D, limit):
    """which questions a run covers: all, or with limit the first few probe questions and the first few gate questions"""
    half = first(D)
    return list(range(len(D["probe"]))) if not limit else list(range(min(limit, half))) + list(range(half, min(half + limit, len(D["probe"]))))


def answer(work, name, model_name, args):
    c = settings(args, dict(weight_bits=0.0, batch=0, limit=0, only=""))
    d, began = chosen(json.load(open(f"{work}/g4data.json")), c["only"]), time.time()
    tok, model, device = g2.load(model_name)
    weights, width = sum(p.numel() for p in model.parameters()), model.config.hidden_size
    batch, out = c["batch"] or (64 if width <= 2100 else 32 if width <= 4100 else 16), {}
    for s, D in d.items():
        rows = asked(D, c["limit"])
        half = first(D)  # with limit: only the stored questions that the covered questions have near them (gate questions: at the last size)
        some = {i for q in rows for at in (D["near"][q] if q < half else D["near"][q][-1:]) for i, _ in at} | {i for q in rows if q < half for i in D["rand"][q]}
        keys = sorted(D["stream"], key=int) if not c["limit"] else sorted((str(i) for i in some), key=int)
        questions = [D["probe"][q]["q"] for q in rows] + [D["stream"][k]["q"] for k in keys]
        t0 = time.time()
        texts, pieces = g2.write(model, tok, device, [g2.chat(tok, g2.ASK, f"Question: {q}?") for q in questions], batch, g2.SHORT)
        replies = [first_line(x) for x in texts]
        out[s] = dict(probe={str(q): r for q, r in zip(rows, replies)}, stream=dict(zip(keys, replies[len(rows) :])))
        ok_probe = [right(out[s]["probe"][str(q)], D["probe"][q]["a"]) for q in rows]
        ok_stream = [right(out[s]["stream"][k], D["stream"][k]["a"]) for k in keys]
        print(time.strftime("%H:%M:%S"), s, "no memory: probe", len(rows), "right", round(100 * float(np.mean(ok_probe)), 1), "| stored questions", len(keys), "right",
              round(100 * float(np.mean(ok_stream)), 1), "| pieces per second", round(pieces / max(time.time() - t0, 1e-9), 1),
              "| e.g.", json.dumps([(questions[i][:50], replies[i][:40], D["probe"][rows[i]]["a"][0][:30]) for i in range(min(2, len(rows)))]), flush=True)
    json.dump(dict(name=name, model=model_name, weights=weights, megabytes=round(weights * (c["weight_bits"] or 16) / 8e6, 1), sets=out,
                   minutes=round((time.time() - began) / 60, 1)), open(f"{work}/g4_ans_{name}.json", "w"))


def shown(D, q, at, arm, mine, teach):
    """the records put before probe question q: (stored question, answer, closeness), the nearest first"""
    if arm == "random":
        return [(D["stream"][str(i)]["q"], teach["stream"][str(i)], 0.0) for i in D["rand"][q]]
    out = []
    for i, sim in D["near"][q][at]:
        rec = D["stream"][str(i)]
        t_reply, own = teach["stream"][str(i)], mine["stream"][str(i)] if mine else ""
        t_ok, own_ok = confirmed(t_reply, tuple(rec["a"])), bool(mine) and confirmed(own, tuple(rec["a"]))
        reply = dict(teacher=t_reply, trusted=t_reply if t_ok else "", own=own if own_ok else "", gold=rec["a"][0], both=own if own_ok else t_reply)[arm]
        if reply.strip():
            out.append((rec["q"], reply, sim))
    return out


def with_memory(tok, question, recs):
    """The records stand before the question as earlier turns of the same conversation, the nearest one last (the way of
    docs/16, D18).  Of three wordings tried with the smallest model before the first run, this one made it repeat the
    instruction least."""
    turns = [{"role": "system", "content": g2.ASK}]
    for x, a, _ in reversed(recs):
        turns += [{"role": "user", "content": f"Question: {x}?"}, {"role": "assistant", "content": a}]
    return tok.apply_chat_template(turns + [{"role": "user", "content": f"Question: {question}?"}], tokenize=False, add_generation_prompt=True, enable_thinking=False)


def jobs(D, rows):
    """(probe question, index of the memory size, arm) for everything a student is asked"""
    half, last = first(D), len(D["marks"]) - 1
    out = [(q, at, arm) for q in rows if q < half for at in range(last + 1) for arm in ARMS]
    out += [(q, last, arm) for q in rows if q < half for arm in ("both", "random")]
    return out + [(q, last, arm) for q in rows if q >= half for arm in ARMS]


def read(work, name, model_name, args):
    c = settings(args, dict(teacher="", weight_bits=0.0, batch=0, limit=0, only=""))
    d, began = chosen(json.load(open(f"{work}/g4data.json")), c["only"]), time.time()
    mine, teach = (json.load(open(f"{work}/g4_ans_{x}.json"))["sets"] for x in (name, c["teacher"]))
    tok, model, device = g2.load(model_name)
    weights, width = sum(p.numel() for p in model.parameters()), model.config.hidden_size
    batch, out = c["batch"] or (32 if width <= 2100 else 16 if width <= 4100 else 8), {}
    for s, D in d.items():
        todo, prompts = jobs(D, asked(D, c["limit"])), {}
        for q, at, arm in todo:
            recs = shown(D, q, at, arm, mine[s], teach[s])
            if recs:
                prompts[(q, at, arm)] = with_memory(tok, D["probe"][q]["q"], recs)
        unique, t0 = sorted(set(prompts.values())), time.time()
        texts, pieces = g2.write(model, tok, device, unique, batch, g2.SHORT)
        reply = dict(zip(unique, (first_line(x) for x in texts)))
        # a question with no record under an arm is answered as without any memory: that reply is reused, not written again
        got = {f"{q}|{at}|{arm}": reply[prompts[(q, at, arm)]] if (q, at, arm) in prompts else mine[s]["probe"][str(q)] for q, at, arm in todo}
        out[s] = got
        last, half = len(D["marks"]) - 1, first(D)
        share = lambda arm: round(100 * float(np.mean([right(got[f"{q}|{last}|{arm}"], D["probe"][q]["a"]) for q, at, a in todo if at == last and a == arm and q < half])), 1)
        print(time.strftime("%H:%M:%S"), s, "with the whole memory, right:", " ".join(f"{arm} {share(arm)}" for arm in ARMS + ("both", "random")), "| replies written", len(unique),
              "of", len(todo), "| pieces per second", round(pieces / max(time.time() - t0, 1e-9), 1), "| e.g.", json.dumps([(k, v[:40]) for k, v in list(got.items())[:2]]), flush=True)
    json.dump(dict(name=name, model=model_name, teacher=c["teacher"], weights=weights, megabytes=round(weights * (c["weight_bits"] or 16) / 8e6, 1), sets=out,
                   minutes=round((time.time() - began) / 60, 1)), open(f"{work}/g4_read_{name}.json", "w"))


def opened(path):
    return json.load(gzip.open(path, "rt") if path.endswith(".gz") else open(path))


def finished(folder):
    """the data, the answers without memory (name -> file) and the students' readings (name -> file)"""
    find = lambda stem: next((f"{folder}/{stem}{e}" for e in (".json", ".json.gz") if os.path.exists(f"{folder}/{stem}{e}")), None)
    names = sorted({f.split(".json")[0] for f in os.listdir(folder) if f.startswith("g4_") and ".json" in f})
    ans = {n[7:]: opened(find(n)) for n in names if n.startswith("g4_ans_")}
    return opened(find("g4data")), ans, {n[8:]: opened(find(n)) for n in names if n.startswith("g4_read_")}


def interval(values, rng, rounds=2000):
    """mean and the 95 % interval of the mean, by drawing the questions again"""
    v = np.asarray(values, dtype=float)
    if not len(v):
        return float("nan"), float("nan"), float("nan")
    means = v[rng.integers(0, len(v), (rounds, len(v)))].mean(1)
    return float(v.mean()), float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


def view(D, s, student, teach, mine, arm, at):
    """for the probe half at one size of the memory: per question, is the student with the memory right, is the teacher
    right, the closeness of the nearest record the arm holds, and is that record's answer right when returned as it is"""
    rows = [q for q in range(first(D)) if f"{q}|{at}|{arm}" in student["sets"][s]]
    ok = np.array([right(student["sets"][s][f"{q}|{at}|{arm}"], D["probe"][q]["a"]) for q in rows])
    big = np.array([right(teach[s]["probe"][str(q)], D["probe"][q]["a"]) for q in rows])
    recs = [shown(D, q, at, arm, mine[s], teach[s]) for q in rows]
    return rows, ok, big, np.array([r[0][2] if r else -1.0 for r in recs]), np.array([bool(r) and right(r[0][1], D["probe"][q]["a"]) for q, r in zip(rows, recs)])


def gates(D, s, student, teach, mine, arm):
    """Chosen on the gate questions, at the last size of the memory.  even: the loosest gate at which the student with the
    memory is right as often as the teacher on the questions it takes (two points of slack for chance).  sure: the
    loosest gate at which nine of ten answers it takes are right.  A gate is the least closeness of the nearest record
    that the memory holds; None: no such gate."""
    half, last = first(D), len(D["marks"]) - 1
    rows = [q for q in range(half, len(D["probe"])) if f"{q}|{last}|{arm}" in student["sets"][s]]
    ok = np.array([right(student["sets"][s][f"{q}|{last}|{arm}"], D["probe"][q]["a"]) for q in rows])
    big = np.array([right(teach[s]["probe"][str(q)], D["probe"][q]["a"]) for q in rows])
    recs = [shown(D, q, last, arm, mine[s], teach[s]) for q in rows]
    sim, even, sure = np.array([r[0][2] if r else -1.0 for r in recs]), None, None
    for gate in np.arange(0.98, 0.699, -0.01):
        hit = sim >= gate
        if hit.sum() >= max(10, len(rows) // 50):
            if ok[hit].mean() >= big[hit].mean() - 0.02:
                even = round(float(gate), 2)
            if ok[hit].mean() >= 0.9:
                sure = round(float(gate), 2)
    return even, sure


def table(folder, csv):
    import pandas as pd

    d, ans, reads = finished(folder)
    rng, rows = np.random.default_rng(0), []
    for name in [n for n in ORDER if n in reads] + sorted(set(reads) - set(ORDER)):
        student, teach, mine = reads[name], ans[reads[name]["teacher"]]["sets"], ans[name]["sets"]
        for s, D in d.items():
            if s not in student["sets"]:  # a machine that ran one stream only
                continue
            last = len(D["marks"]) - 1
            for arm in ARMS + ("both", "random"):
                even, sure = gates(D, s, student, teach, mine, arm) if arm in ARMS else (None, None)
                for at in range(last + 1) if arm in ARMS else [last]:
                    q, ok, big, sim, copied = view(D, s, student, teach, mine, arm, at)
                    if not len(q):
                        continue
                    alone = np.array([right(mine[s]["probe"][str(x)], D["probe"][x]["a"]) for x in q])
                    row = dict(student=name, megabytes=student["megabytes"], teacher=student["teacher"], set=s, memory=arm, stored=D["marks"][at], questions=len(q),
                               student_alone=round(100 * alone.mean(), 1), teacher_alone=round(100 * big.mean(), 1), with_memory=round(100 * ok.mean(), 1),
                               nearest_answer_as_it_is=round(100 * copied.mean(), 1))
                    gain = interval(ok.astype(float) - alone, rng)
                    row.update(gain=round(100 * gain[0], 1), gain_low=round(100 * gain[1], 1), gain_high=round(100 * gain[2], 1))
                    for label, gate in (("even", even), ("sure", sure)):
                        hit = sim >= gate if gate is not None else np.zeros(len(q), bool)
                        whole = np.where(hit, ok, big)  # the student answers what the gate lets through, the teacher the rest
                        diff = interval(whole.astype(float) - big, rng)
                        row.update({f"{label}_gate": gate, f"{label}_small_takes": round(100 * hit.mean(), 1),
                                    f"{label}_right_of_taken": round(100 * ok[hit].mean(), 1) if hit.any() else None,
                                    f"{label}_teacher_on_same": round(100 * big[hit].mean(), 1) if hit.any() else None,
                                    f"{label}_whole": round(100 * whole.mean(), 1), f"{label}_whole_minus_teacher": round(100 * diff[0], 1),
                                    f"{label}_low": round(100 * diff[1], 1), f"{label}_high": round(100 * diff[2], 1)})
                        if label == "sure":
                            row.update(sure_right_low=round(100 * interval(ok[hit], rng)[1], 1) if hit.any() else None)
                        if arm == "teacher" and gate is not None:  # the same gate under two other orders of the stream
                            row[f"{label}_takes_other_orders"] = "/".join(str(round(100 * float(np.mean([o[x][at] >= gate for x in q])), 1)) for o in D["other"])
                    rows.append(row)
    for exact, coarse in PAIR:  # the gain from the memory of the three-valued model minus that of the exact one, on the same questions
        if exact in reads and coarse in reads:
            for s, D in d.items():
                if s not in reads[exact]["sets"] or s not in reads[coarse]["sets"]:
                    continue
                last, gains = len(D["marks"]) - 1, []
                for name in (coarse, exact):
                    q, ok, _, _, _ = view(D, s, reads[name], ans[reads[name]["teacher"]]["sets"], ans[name]["sets"], "teacher", last)
                    gains.append(ok.astype(float) - np.array([right(ans[name]["sets"][s]["probe"][str(x)], D["probe"][x]["a"]) for x in q]))
                diff = interval(gains[0] - gains[1], rng)
                for row in rows:
                    if row["student"] == coarse and row["set"] == s and row["memory"] == "teacher" and row["stored"] == D["marks"][last]:
                        row.update(gain_minus_exact=round(100 * diff[0], 1), gain_minus_exact_low=round(100 * diff[1], 1), gain_minus_exact_high=round(100 * diff[2], 1))
    if not rows:
        raise SystemExit("no student has finished: there is nothing to put in the table")
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    short = frame[(frame.memory.isin(["teacher", "trusted"]))][["student", "megabytes", "set", "memory", "stored", "student_alone", "teacher_alone", "with_memory", "even_small_takes",
                                                                 "even_whole_minus_teacher", "sure_small_takes", "sure_right_of_taken"]]
    print("==== TABLE ====")
    print(short.to_string(index=False))
    print("==== END ====")


def limits(folder):
    import pandas as pd

    if not os.path.exists(f"{folder}/g4.csv"):
        table(folder, f"{folder}/g4.csv")
    frame = pd.read_csv(f"{folder}/g4.csv")

    def row(student, s, memory, stored=None):
        """one row of the table as a dict (a missing number is None), at the largest memory unless a size is given"""
        f = frame[(frame.student == student) & (frame.set == s) & (frame.memory == memory)]
        if not len(f):
            return None
        f = f[f.stored == (f.stored.max() if stored is None else stored)]
        return {k: (None if pd.isna(v) else v) for k, v in f.iloc[0].items()} if len(f) else None

    def say(label, parts, text):
        verdict = "not run" if not parts or any(p is None for p in parts) else "met" if all(parts) else "NOT met"
        print(f"{label}: {verdict}. {text}")

    s1, s2, s3, s4, s5, notes = [], [], [], [], [], {k: [] for k in "12345"}
    for s in sorted(frame.set.unique()):
        r, own, sure, rnd = (row(HEAD, s, m) for m in ("teacher", "own", "trusted", "random"))
        if r is None:
            s1, s2, s3, s5 = s1 + [None], s2 + [None], s3 + [None], s5 + [None]
        else:
            early = row(HEAD, s, "teacher", min(3000, int(frame[frame.set == s].stored.max())))
            took, took_early = r["even_small_takes"] or 0.0, (early["even_small_takes"] or 0.0) if early else 0.0
            s1.append(bool(took >= 15 and r["even_low"] >= -2.5 and took >= 2 * took_early))
            notes["1"].append(f"{s}: the small model takes {took} % of the questions (at 3,000 stored: {took_early} %), the whole is {r['even_whole_minus_teacher']} points "
                              f"from the teacher alone (interval from {r['even_low']})")
            s2.append(None if own is None else bool(r["gain_low"] > 0 and own["gain"] <= r["gain"] / 2))
            notes["2"].append(f"{s}: gain from the teacher's answers {r['gain']} points (interval from {r['gain_low']}), from its own confirmed answers {own and own['gain']}")
            s3.append(None if sure is None else bool((sure["sure_small_takes"] or 0) >= 5 and (sure["sure_right_low"] or 0) >= 85))
            notes["3"].append(f"{s}: with confirmed records the small model takes {sure and sure['sure_small_takes']} % and is right in {sure and sure['sure_right_of_taken']} % of them "
                              f"(interval from {sure and sure['sure_right_low']}); with unchecked records {r['sure_small_takes']} % taken, {r['sure_right_of_taken']} % right")
            s5.append(None if rnd is None else bool(r["with_memory"] - r["nearest_answer_as_it_is"] >= 10 and rnd["gain_low"] >= -2))
            notes["5"].append(f"{s}: student with the memory {r['with_memory']} %, the nearest stored answer as it is {r['nearest_answer_as_it_is']} %; random records change the student "
                              f"by {rnd and rnd['gain']} points (interval from {rnd and rnd['gain_low']})")
        for exact, coarse in PAIR:
            a, b = row(exact, s, "teacher"), row(coarse, s, "teacher")
            s4.append(None if a is None or b is None or b.get("gain_minus_exact_low") is None else bool(b["gain_minus_exact_low"] >= -3))
            notes["4"].append(f"{s}: gain from the memory {exact} {a and a['gain']}, {coarse} {b and b['gain']}, difference {b and b.get('gain_minus_exact')} "
                              f"(interval from {b and b.get('gain_minus_exact_low')})")
    say("S1 (the larger model is needed less as the memory grows)", s1, "; ".join(notes["1"]))
    say("S2 (the growth comes from supplied answers, not from verdicts)", s2, "; ".join(notes["2"]))
    say("S3 (a memory of confirmed records serves answers that can be trusted)", s3, "; ".join(notes["3"]))
    say("S4 (a student with three values of a weight uses the memory as well as the exact one)", s4, "; ".join(notes["4"]))
    say("S5 (the student adds to a bare store of answers and random records do not harm it)", s5, "; ".join(notes["5"]))


if __name__ == "__main__":
    command, rest = sys.argv[1], sys.argv[2:]
    if command == "data":
        data(rest[0], rest[1:])
    elif command == "answer":
        answer(rest[0], rest[1], rest[2], rest[3:])
    elif command == "read":
        read(rest[0], rest[1], rest[2], rest[3:])
    elif command == "table":
        table(rest[0], rest[1])
    elif command == "limits":
        limits(rest[0])
    else:
        raise SystemExit(__doc__)
