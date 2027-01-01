"""Series G4t on a graphics card: the trained form of series G4 (rule 12 of adn/README.md).  A small model meets a
stream of questions that a larger model answers.  Is the traffic better kept in a memory that the small model is
trained to read, or trained into its weights?  And how much of the traffic can the small model then take over?
(adn/README.md, chapter 4, questions 5 and 7; limits in docs/15-adn-r-vyzkumna-vetev.md, chapter 10.)

Adopted (docs/16-plan-stavby.md): a memory of earlier questions with a stronger model's answers, shown as earlier
turns (D16-D20); the gate by the closeness of the nearest record (D19); training a small model on a larger model's
answers; a reader trained on what the memory returns; small added matrices for training (LoRA).
New and measured here: the curve over the traffic for open questions with a TRAINED reader of 4 billion weights or
fewer (gap D-3), the memory against the weights on one stream (gap D-9), and a student with three values of a weight
(gap D-2).

  g4t.py data   WORK [NQ_DIR TRIVIA_TRAIN TRIVIA_VALID] [limit=N]   the traffic, the probe and gate questions, the neighbours
  g4t.py answer WORK NAME MODEL [traffic=1 weight_bits= batch=]    a model's answers without memory (the larger model: also to the traffic)
  g4t.py base   WORK NAME MODEL teacher=NAME [weight_bits= batch=] the untrained student with the memory at every size
  g4t.py tune   WORK NAME MODEL teacher=NAME mode=read|weights size=N [epochs= hours= lr= rank= batch= seed= weight_bits=]
  g4t.py table  FOLDER CSV
  g4t.py limits FOLDER

The two streams, their order and the probe and gate questions are those of series G4 (search queries; quiz questions).
The traffic is the first 10,000 questions of each stream.  At size N the system has seen the first N of them, each with
the larger model's answer (unchecked: that is what a running system has).
  mode=read     the student is trained on those N questions of both streams, each shown with the three nearest questions
                that arrived BEFORE it and their answers, to give the larger model's answer.  Asked with the memory of N.
  mode=weights  the same questions and answers, no memory shown: the traffic goes into the weights.  Asked without memory.
Each trained student is also asked the other way (reader without memory; weights with memory), the reader also with
records drawn at random and with the right answers in the records (the best any source of answers could do).
An answer is right when a right answer stands in its first line, as in series G1, G2 and G4.
"""

import gzip, json, math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import g1, g2, g4
from g1 import norm, right, settings

SIZES, K = (1000, 3000, 10000), 3   # how much traffic the system has seen; records shown
HEAD, COARSE = "q17", "t4"          # the student the limits are set on; the student with three values of a weight
SLACK, NEED = 0.02, 5               # the gate's slack for chance; a limit on a difference needs it to be this many points


def one_set(stream, probe, gate, vectors, limit):
    """stream, probe, gate: lists of (question, right answers).  Keeps the first questions of the stream in the order of
    series G4; for every probe and gate question and every size the K nearest of the traffic; for every question of the
    traffic the K nearest among those that arrived before it."""
    import torch as t

    stream = [stream[i] for i in np.random.default_rng(0).permutation(len(stream))]  # the order of arrival, as in g4.one_set
    sizes = list(SIZES) if not limit else [limit * 4, limit * 12]
    if limit:
        probe, gate = probe[:limit], gate[:limit]
    traffic, half, probe = stream[: sizes[-1]], len(probe), probe + gate
    tv, pv = vectors([q for q, _ in traffic]), vectors([q for q, _ in probe])
    sims = pv @ tv.T
    tops = [sims[:, :m].topk(min(K, m), dim=1) for m in sizes]
    near = [[[[int(i), round(float(v), 4)] for i, v in zip(top.indices[q], top.values[q])] for top in tops] for q in range(len(probe))]
    own = tv @ tv.T
    own = own.masked_fill(t.triu(t.ones_like(own, dtype=t.bool)), -1.0)  # only the questions that arrived earlier
    top = own.topk(K, dim=1)
    before = [[[int(j), round(float(v), 4)] for j, v in zip(top.indices[i], top.values[i]) if v > -1.0] for i in range(len(traffic))]
    rand = np.random.default_rng(7).integers(0, len(traffic), (len(probe), K)).tolist()
    return dict(sizes=sizes, probe=[dict(q=q, a=a, part="probe" if i < half else "gate") for i, (q, a) in enumerate(probe)],
                traffic=[dict(q=q, a=a) for q, a in traffic], near=near, before=before, rand=rand)


def data(work, args):
    import pandas as pd

    paths, keys = [a for a in args if "=" not in a], [a for a in args if "=" in a]
    c = settings(keys, dict(limit=0))
    if not os.path.exists(f"{work}/data.json"):  # the questions of series G1
        g1.data(work, *paths[:1])
    d = json.load(open(f"{work}/data.json"))
    pick = lambda part: [(it["question"], it["answers"]) for it in d["items"] if it["part"] == part]
    if len(paths) >= 3:
        train, valid = pd.read_parquet(paths[1]), pd.read_parquet(paths[2])
    else:
        from huggingface_hub import hf_hub_download

        get = lambda part: pd.read_parquet(hf_hub_download("mandarjoshi/trivia_qa", f"unfiltered.nocontext/{part}-00000-of-00001.parquet", repo_type="dataset"))
        train, valid = get("train"), get("validation")

    def quiz(frame):  # as in g4.data, so that the streams are the same
        out = []
        for question, a in zip(frame["question"], frame["answer"]):
            names = [str(a["value"])] + [str(x) for x in a["aliases"]]
            out.append((str(question).strip().rstrip("?"), [x for i, x in enumerate(names) if norm(x) and x not in names[:i]][:40]))
        return out

    held = quiz(valid.iloc[np.random.default_rng(0).permutation(len(valid))[:3000]])
    vectors = g4.embedder()
    sets = dict(nq=one_set(pick("train"), pick("test"), pick("valid"), vectors, c["limit"]), trivia=one_set(quiz(train), held[:2000], held[2000:], vectors, c["limit"]))
    json.dump(sets, open(f"{work}/g4tdata.json", "w"))
    for name, s in sets.items():
        half = g4.first(s)
        close = lambda at: [round(float(np.mean([s["near"][q][at][0][1] >= x for q in range(half)])), 3) for x in (0.95, 0.9, 0.85)]
        print(name, "| traffic", len(s["traffic"]), "| sizes", s["sizes"], "| probe", half, "| gate questions", len(s["probe"]) - half,
              "| share of probe questions whose nearest stored question is closer than 0.95 / 0.90 / 0.85, by size:", [close(at) for at in range(len(s["sizes"]))],
              "| the same for the questions of the traffic against those before them:", [round(float(np.mean([bool(b) and b[0][1] >= x for b in s["before"]])), 3) for x in (0.95, 0.9, 0.85)], flush=True)


def records(D, teach, picked, gold=False):
    """(stored question, its answer, closeness) for the picked questions of the traffic, in the order given.  The answer is
    the larger model's (or, gold, the right one); a question the larger model gave no answer to is left out."""
    out = []
    for i, sim in picked:
        reply = D["traffic"][i]["a"][0] if gold else teach["traffic"][i]
        if reply.strip():
            out.append((D["traffic"][i]["q"], reply, sim))
    return out


def replies(model, tok, device, D, teach, at, batch, arms, rows=None):
    """first lines of the student's replies to the listed probe and gate questions (all of them by default) under every arm:
    plain (no memory), memory (the nearest records of the first sizes[at] questions), random (records drawn from them),
    gold (the nearest records with the right answers)"""
    rows, size, prompts = list(range(len(D["probe"]))) if rows is None else rows, D["sizes"][at], {}
    for arm in arms:
        for q in rows:
            recs = [] if arm == "plain" else records(D, teach, [(i % size, 0.0) for i in D["rand"][q]]) if arm == "random" else records(D, teach, D["near"][q][at], gold=arm == "gold")
            prompts[(arm, q)] = g4.with_memory(tok, D["probe"][q]["q"], recs)
    unique = sorted(set(prompts.values()))
    texts, pieces = g2.write(model, tok, device, unique, batch, g2.SHORT)
    reply = dict(zip(unique, (g4.first_line(x) for x in texts)))
    return {arm: [reply[prompts[(arm, q)]] for q in rows] for arm in arms}, pieces


def share(D, got, rows=None):
    rows = list(range(len(D["probe"]))) if rows is None else rows
    return round(100 * float(np.mean([right(r, D["probe"][q]["a"]) for q, r in zip(rows, got)])), 1)


def width_batch(model, given, small, middle, large):
    width = model.config.hidden_size
    return given or (small if width <= 2100 else middle if width <= 4100 else large)


def answer(work, name, model_name, args):
    c = settings(args, dict(traffic=0, weight_bits=0.0, batch=0))
    d, began, out = json.load(open(f"{work}/g4tdata.json")), time.time(), {}
    tok, model, device = g2.load(model_name)
    weights, batch = sum(p.numel() for p in model.parameters()), width_batch(model, c["batch"], 64, 32, 16)
    for s, D in d.items():
        questions, t0 = [x["q"] for x in D["probe"]] + ([x["q"] for x in D["traffic"]] if c["traffic"] else []), time.time()
        texts, pieces = g2.write(model, tok, device, [g4.with_memory(tok, q, []) for q in questions], batch, g2.SHORT)
        got, n = [g4.first_line(x) for x in texts], len(D["probe"])
        out[s] = dict(probe=got[:n], traffic=got[n:])
        stored = round(100 * float(np.mean([right(r, x["a"]) for r, x in zip(got[n:], D["traffic"])])), 1) if c["traffic"] else None
        print(time.strftime("%H:%M:%S"), s, "no memory: probe and gate questions", n, "right", share(D, got[:n]), "| traffic", len(got) - n, "right", stored, "| left unanswered",
              sum(not r.strip() for r in got[n:]), "| pieces per second", round(pieces / max(time.time() - t0, 1e-9), 1), "| e.g.", json.dumps([(questions[i][:50], got[i][:40], D["probe"][i]["a"][0][:30]) for i in range(2)]), flush=True)
    json.dump(dict(name=name, model=model_name, weights=weights, megabytes=round(weights * (c["weight_bits"] or 16) / 8e6, 1), sets=out, minutes=round((time.time() - began) / 60, 1)),
              open(f"{work}/g4t_ans_{name}.json", "w"))


def base(work, name, model_name, args):
    c = settings(args, dict(teacher="", weight_bits=0.0, batch=0))
    d, began, out = json.load(open(f"{work}/g4tdata.json")), time.time(), {}
    teach = json.load(open(f"{work}/g4t_ans_{c['teacher']}.json"))["sets"]
    tok, model, device = g2.load(model_name)
    weights, batch = sum(p.numel() for p in model.parameters()), width_batch(model, c["batch"], 32, 16, 8)
    for s, D in d.items():
        out[s], last = {}, len(D["sizes"]) - 1
        for at, size in enumerate(D["sizes"]):
            got, _ = replies(model, tok, device, D, teach[s], at, batch, ("plain", "memory", "random", "gold") if at == last else ("memory",))
            out[s].update({f"{arm}|{size}" if arm != "plain" else "plain": r for arm, r in got.items()})
        print(time.strftime("%H:%M:%S"), s, "untrained, right on probe and gate questions:", " ".join(f"{k} {share(D, r)}" for k, r in out[s].items()), flush=True)
    json.dump(dict(name=name, model=model_name, teacher=c["teacher"], weights=weights, megabytes=round(weights * (c["weight_bits"] or 16) / 8e6, 1), sets=out,
                   minutes=round((time.time() - began) / 60, 1)), open(f"{work}/g4t_base_{name}.json", "w"))


def tune(work, name, model_name, args):
    import torch as t
    import torch.nn.functional as F

    c = settings(args, dict(teacher="", mode="read", size=0, weight_bits=0.0, hours=1.5, epochs=3.0, lr=2e-4, rank=16, batch=0, seed=0))
    if c["mode"] not in ("read", "weights"):
        raise SystemExit("mode= must be read or weights")
    d, began = json.load(open(f"{work}/g4tdata.json")), time.time()
    teach = json.load(open(f"{work}/g4t_ans_{c['teacher']}.json"))["sets"]
    t.manual_seed(c["seed"])
    tok, model, device = g2.load(model_name)
    weights = sum(p.numel() for p in model.parameters())
    g1.add_lora(model, c["rank"])
    params = [p for p in model.parameters() if p.requires_grad]
    opt = t.optim.AdamW(params, lr=c["lr"], weight_decay=0.0)
    batch, accumulate, rng = width_batch(model, c["batch"], 32, 16, 8), 1, np.random.default_rng(c["seed"])
    body, head, at = model.base_model, model.get_output_embeddings(), {s: D["sizes"].index(c["size"] or D["sizes"][-1]) for s, D in d.items()}
    train = []
    for s, D in d.items():
        for i in range(D["sizes"][at[s]]):
            target = teach[s]["traffic"][i]
            if target.strip():  # what the larger model left unanswered teaches nothing
                recs = records(D, teach[s], D["before"][i]) if c["mode"] == "read" else []
                train.append((tok(g4.with_memory(tok, D["traffic"][i]["q"], recs), add_special_tokens=False)["input_ids"], tok(target, add_special_tokens=False)["input_ids"] + [tok.eos_token_id]))
    print(time.strftime("%H:%M:%S"), "examples", len(train), "| mean length of a prompt in pieces", round(float(np.mean([len(p) for p, _ in train])), 1), "| batch", batch,
          "| trained numbers", sum(p.numel() for p in params), flush=True)

    def step(rows):
        pairs = [train[i] for i in rows]
        width = max(len(p) + len(a) for p, a in pairs)
        ids, labels, mask = t.full((len(pairs), width), tok.pad_token_id), t.full((len(pairs), width), -100), t.zeros((len(pairs), width), dtype=t.bool)
        for j, (p, a) in enumerate(pairs):
            ids[j, : len(p) + len(a)], labels[j, len(p) : len(p) + len(a)], mask[j, : len(p) + len(a)] = t.tensor(p + a), t.tensor(a), True
        labels = labels.to(device)
        with g1.cast(device):
            hidden = body(input_ids=ids.to(device), attention_mask=mask.to(device)).last_hidden_state
            at_answer = labels[:, 1:] != -100  # the state before each piece of the answer predicts that piece
            logits = head(hidden[:, :-1][at_answer]).float()
        return F.cross_entropy(logits, labels[:, 1:][at_answer])

    def asked_now(arms, rows=None):
        model.eval()
        out = {}
        for s, D in d.items():
            picked = rows(D) if rows else None
            got, _ = replies(model, tok, device, D, teach[s], at[s], max(8, batch), arms, picked)
            out[s] = (got, picked)
        model.train()
        return out

    gate_rows, own = (lambda D: list(range(g4.first(D), len(D["probe"])))), "memory" if c["mode"] == "read" else "plain"
    per_epoch = len(train)
    order = np.concatenate([rng.permutation(len(train)) for _ in range(math.ceil(c["epochs"]))])[: int(len(train) * c["epochs"])]
    steps, done, seen, losses, curve, log, marks = len(order) // batch, 0, 0, [], [], [], 1
    model.train()
    while done < steps and time.time() - began < c["hours"] * 3600:
        rate = c["lr"] * min(1, (done + 1) / 50) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * done / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        try:
            loss = step(order[done * batch : (done + 1) * batch])
            (loss / accumulate).backward()
        except t.cuda.OutOfMemoryError:  # the card is too small for this batch: halve it and go on
            opt.zero_grad(set_to_none=True)
            t.cuda.empty_cache()
            done, steps, batch, accumulate = done * 2, steps * 2, batch // 2, accumulate * 2
            print("out of memory: batch halved to", batch, flush=True)
            continue
        done, seen = done + 1, seen + batch
        losses.append(loss.item())
        if done % accumulate == 0:
            t.nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
            opt.zero_grad(set_to_none=True)
        if done % max(1, steps // 20) == 0:
            log.append(dict(examples=seen, loss=round(float(np.mean(losses[-max(1, steps // 20) :])), 4)))
            print(time.strftime("%H:%M:%S"), "step", done, "of", steps, "| loss", log[-1]["loss"], "| minutes", round((time.time() - began) / 60, 1), flush=True)
        if seen >= marks * per_epoch and done < steps:  # after every pass over the traffic: the gate questions, asked the way this student was trained
            now = asked_now((own,), gate_rows)
            curve.append(dict(passes=marks, **{s: share(d[s], got[own], picked) for s, (got, picked) in now.items()}))
            print(time.strftime("%H:%M:%S"), "after pass", marks, "right on the gate questions:", curve[-1], flush=True)
            marks += 1
    arms = ("memory", "plain", "random", "gold") if c["mode"] == "read" else ("plain", "memory")
    final = asked_now(arms)
    sets = {s: got for s, (got, _) in final.items()}
    curve.append(dict(passes=round(seen / per_epoch, 2), **{s: share(d[s], [sets[s][own][q] for q in gate_rows(d[s])], gate_rows(d[s])) for s in d}))
    for s, D in d.items():
        print(time.strftime("%H:%M:%S"), s, f"trained ({c['mode']}, size {D['sizes'][at[s]]}), right on probe and gate questions:", " ".join(f"{arm} {share(D, r)}" for arm, r in sets[s].items()), flush=True)
    json.dump(dict(name=name, model=model_name, teacher=c["teacher"], mode=c["mode"], size={s: D["sizes"][at[s]] for s, D in d.items()}, weights=weights,
                   megabytes=round(weights * (c["weight_bits"] or 16) / 8e6, 1), added_megabytes=round(sum(p.numel() for p in params) * 16 / 8e6, 1), examples=len(train),
                   passes=round(seen / per_epoch, 2), passes_planned=c["epochs"], loss=log, curve=curve, sets=sets, minutes=round((time.time() - began) / 60, 1)),
              open(f"{work}/g4t_tune_{name}_{c['mode']}_{c['size'] or 'all'}.json", "w"))


def opened(path):
    return json.load(gzip.open(path, "rt") if path.endswith(".gz") else open(path))


def finished(folder):
    """the data, the answers without memory (name -> file), the untrained students and the trained ones"""
    stems = sorted({f.split(".json")[0] for f in os.listdir(folder) if f.startswith("g4t_") and ".json" in f})
    find = lambda stem: opened(next(f"{folder}/{stem}{e}" for e in (".json", ".json.gz") if os.path.exists(f"{folder}/{stem}{e}")))
    return (find("g4tdata"), {n[8:]: find(n) for n in stems if n.startswith("g4t_ans_")}, {n[9:]: find(n) for n in stems if n.startswith("g4t_base_")},
            [find(n) for n in stems if n.startswith("g4t_tune_")])


def interval(values, rng, rounds=2000):
    """mean and the 95 % interval of the mean in points, by drawing the questions again"""
    v = np.asarray(values, dtype=float) * 100
    means = v[rng.integers(0, len(v), (rounds, len(v)))].mean(1)
    return round(float(v.mean()), 2), round(float(np.percentile(means, 2.5)), 2), round(float(np.percentile(means, 97.5)), 2)


def gathered(folder):
    """every variant as one array over the probe and gate questions (was the answer right?):
    (student, stream, size, training, memory shown) -> array; and the larger model the same way: stream -> array"""
    d, ans, bases, tunes = finished(folder)
    ok = lambda D, got: np.array([right(r, x["a"]) for r, x in zip(got, D["probe"])])
    names = {b["teacher"] for b in bases.values()} | {x["teacher"] for x in tunes}
    if len(names) != 1:
        raise SystemExit(f"the folder must hold students of exactly one larger model, found {sorted(names)}")
    teach = ans[names.pop()]
    out, info = {}, {}
    for name, b in bases.items():
        info[name] = b["megabytes"]
        for s, D in d.items():
            for key, got in b["sets"][s].items():
                arm, size = (key.split("|") + [0])[:2]
                for n in D["sizes"] if arm == "plain" else [int(size)]:
                    out[(name, s, n, "untrained", arm)] = ok(D, got)
    for x in tunes:
        info[x["name"]] = x["megabytes"]
        for s, D in d.items():
            for arm, got in x["sets"][s].items():
                out[(x["name"], s, x["size"][s], x["mode"], arm)] = ok(D, got)
    return d, {s: ok(D, teach["sets"][s]["probe"]) for s, D in d.items()}, out, info, tunes


def gate(D, at, mine, big):
    """Chosen on the gate questions, as in series G4: the loosest least closeness of the nearest record at which the student
    is right as often as the larger model on the questions it takes (two points of slack).  None: no such gate."""
    half = g4.first(D)
    sim, found = np.array([D["near"][q][at][0][1] for q in range(half, len(D["probe"]))]), None
    for g in np.arange(0.98, 0.699, -0.01):
        hit = sim >= g
        if hit.sum() >= max(10, len(sim) // 50) and mine[half:][hit].mean() >= big[half:][hit].mean() - SLACK:
            found = round(float(g), 2)
    return found


def rows_of(folder):
    d, big, out, info, tunes = gathered(folder)
    rng, rows = np.random.default_rng(0), []
    for (name, s, size, training, arm), mine in sorted(out.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2], kv[0][3], kv[0][4])):
        D = d[s]
        half, at = g4.first(D), D["sizes"].index(size)
        mean, low, high = interval(mine[:half], rng)
        g = gate(D, at, mine, big[s])
        took = np.array([D["near"][q][at][0][1] >= g for q in range(half)]) if g is not None else np.zeros(half, dtype=bool)
        whole = np.where(took, mine[:half], big[s][:half])
        diff = interval(whole.astype(float) - big[s][:half], rng)
        rows.append(dict(student=name, megabytes=info[name], stream=s, size=size, training=training, memory_shown=arm, right=mean, low=low, high=high,
                         larger_model_right=round(100 * float(big[s][:half].mean()), 2), gate=g, share_taken=round(100 * float(took.mean()), 1),
                         right_on_taken=round(100 * float(mine[:half][took].mean()), 1) if took.any() else None,
                         larger_on_taken=round(100 * float(big[s][:half][took].mean()), 1) if took.any() else None,
                         whole_minus_larger=diff[0], diff_low=diff[1], diff_high=diff[2]))
    return d, big, out, rows, tunes


def table(folder, csv):
    import pandas as pd

    d, big, out, rows, tunes = rows_of(folder)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(frame.to_string(index=False))
    print("\nlearning curves (right on the gate questions after each pass over the traffic):")
    for x in tunes:
        print(" ", x["name"], x["mode"], x["size"], "| examples", x["examples"], "| passes", x["passes"], "of", x["passes_planned"], "|", x["curve"], "| minutes", x["minutes"])


def limits(folder):
    """The limits T1-T6 of docs/15, chapter 10.  Each is judged on both streams; a limit holds when it holds on both."""
    d, big, out, rows, tunes = rows_of(folder)
    rng = np.random.default_rng(1)
    row = {(r["student"], r["stream"], r["size"], r["training"], r["memory_shown"]): r for r in rows}

    def pair(student, s, a, b):
        """difference of two variants of one student on the probe questions, in points, with its interval; None when one is missing"""
        half = g4.first(d[s])
        if (student, s) + a not in out or (student, s) + b not in out:
            return None
        return interval(out[(student, s) + a][:half].astype(float) - out[(student, s) + b][:half], rng)

    def say(label, parts, text):
        verdict = "not run" if any(p is None for p in parts) else "met" if all(parts) else "NOT met"
        print(f"{label}: {verdict}. {text}")

    streams = sorted(d)
    last, least = {s: d[s]["sizes"][-1] for s in streams}, {s: d[s]["sizes"][0] for s in streams}
    for student, tag in ((HEAD, ""), (COARSE, " [the student with three values of a weight]")):
        if not any(k[0] == student for k in out):
            print(f"{student}: not run")
            continue
        got = {s: pair(student, s, (last[s], "read", "memory"), (last[s], "untrained", "memory")) for s in streams}
        say(f"T1{tag} (the trained reader uses the memory better than the untrained one)", [None if g is None else g[0] >= NEED and g[1] > 0 for g in got.values()],
            "; ".join(f"{s}: {g and g[0]} points (interval {g and g[1]} to {g and g[2]})" for s, g in got.items()))
        if student != HEAD:
            continue
        got = {s: pair(student, s, (last[s], "read", "memory"), (last[s], "weights", "plain")) for s in streams}
        say("T2 (the same traffic is worth more in a memory with a trained reader than in the weights)", [None if g is None else g[0] >= 3 and g[1] > 0 for g in got.values()],
            "; ".join(f"{s}: reader with memory minus weights without: {g and g[0]} points (interval {g and g[1]} to {g and g[2]})" for s, g in got.items()))
        got = {s: pair(student, s, (last[s], "read", "memory"), (least[s], "read", "memory")) for s in streams}
        say("T3 (the reader's answers get better as the traffic grows)", [None if g is None else g[0] >= 4 and g[1] > 0 for g in got.values()],
            "; ".join(f"{s}: size {last[s]} minus size {least[s]}: {g and g[0]} points (interval {g and g[1]} to {g and g[2]})" for s, g in got.items()))
        got = {s: row.get((student, s, last[s], "read", "memory")) for s in streams}
        say("T4 (the trained reader takes over part of the traffic at the quality of the larger model)",
            [None if r is None else r["share_taken"] >= 15 and r["diff_low"] >= -2.5 for r in got.values()],
            "; ".join(f"{s}: takes {r and r['share_taken']} % of the questions, the whole minus the larger model alone {r and r['whole_minus_larger']} (interval from {r and r['diff_low']}); "
                      f"untrained with the same memory: {(row.get((student, s, last[s], 'untrained', 'memory')) or {}).get('share_taken')} %" for s, r in got.items()))
        got = {s: (pair(student, s, (last[s], "read", "memory"), (last[s], "read", "random")), pair(student, s, (last[s], "read", "random"), (last[s], "read", "plain"))) for s in streams}
        say("T5 (the reader reads: records drawn at random are worth less than the nearest ones, and do not harm)",
            [None if a is None or b is None else a[0] >= 3 and b[0] >= -2 for a, b in got.values()],
            "; ".join(f"{s}: nearest minus random {a and a[0]} points, random minus no memory {b and b[0]} points" for s, (a, b) in got.items()))
        got = {s: pair(student, s, (last[s], "read", "memory"), (last[s], "weights", "memory")) for s in streams}
        print("to see, no limit - reader with memory minus weights-trained student with the same memory:", "; ".join(f"{s}: {g and g[0]} points" for s, g in got.items()))
        got = {s: pair(student, s, (last[s], "read", "gold"), (last[s], "read", "memory")) for s in streams}
        print("to see, no limit - what right answers in the records would add to the reader:", "; ".join(f"{s}: {g and g[0]} points" for s, g in got.items()))


if __name__ == "__main__":
    command, rest = sys.argv[1], sys.argv[2:]
    if command == "data":
        data(rest[0], rest[1:])
    elif command in ("answer", "base", "tune"):
        dict(answer=answer, base=base, tune=tune)[command](rest[0], rest[1], rest[2], rest[3:])
    elif command == "table":
        table(rest[0], rest[1])
    elif command == "limits":
        limits(rest[0])
    else:
        raise SystemExit(__doc__)
