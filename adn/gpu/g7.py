"""Series G7 on a graphics card: the pyramid learned in one network.
(adn/README.md, chapter 4, question 10; limits in docs/15-adn-r-vyzkumna-vetev.md, chapter 9.)

A public family of three language models nested in one another (0.5 / 1.5 / 3.2 billion weights, trained together
from scratch by its authors) answers a question with its smallest part.  A small head that reads the state of that
part says "enough" or "compute the rest".  Measured: how many questions the small part settles while the answers of
the whole stay as good as those of the full model (within half a point), and how much computation that saves.

Adopted as facts and not measured again (docs/16-plan-stavby.md, E1 and E5): the nested parts are as good as models
of the same size trained apart; the smallest part alone is weaker than the whole.  Known from elsewhere and used as
it is: a learned signal for stopping early or for handing a question to a larger model (CALM, LayerSkip, cascades
and routers of models), also one learned from agreement with the full model, which needs no right answers.
New and measured here (gap E-4): the hand-over inside one jointly trained nest with the saving counted at the quality
of the whole; how the signal learned from the system's own traffic grows with that traffic; three levels against
two; the same with 4.5 bits a weight; the same head between two models trained apart, as a control.

  g7.py data   WORK [FOLDER] [limit=N]                       the question sets and the running text
  g7.py score  WORK NAME MODEL [revision= bits= pair= limit= batch= text=]
                                                             every exit scores every choice of every question and
                                                             predicts the next word of the running text
  g7.py gate   WORK NAME [epochs=]                           the small heads, learned from the stored states
  g7.py table  FOLDER CSV                                    every finished model in one table
  g7.py limits FOLDER                                        the limits P1-P8 of docs/15, chapter 9

Question sets (each with its own training questions for the head, questions for choosing the threshold, and test
questions that nothing is chosen on): ARC easy and challenge, SciQ, OpenBookQA, CommonsenseQA, QASC.  A model answers
a question by the choice to which it gives the highest probability after "Question: ...\\nAnswer:" (the usual way for
a model that was not taught to chat).

The gates (what decides that the small part's answer is enough):
  margin       the gap between the small part's two best choices, no learning (our earlier, untrained form)
  scal_agree   a head on five numbers of the small part's answer (gap, spread, top probability, choices, surprise)
  state_agree  a head on the small part's state alone
  head_agree   a head on the state and the five numbers; learns "the small part chose what the full model chose",
               so it needs no right answers: the system can learn it from its own traffic
  head_right   the same head, learns "the small part is right" (needs right answers)
  head_agree@N the head learned from the first N questions of the traffic only
  wo_SET       the head learned without one question set, judged on that set
  random, oracle   controls: a hand-over by chance, and one that knows where the small part fails and the whole does not
The threshold of every gate is the loosest one at which, on the threshold questions, the whole stays within half a
point of the full model.  It is then applied unchanged to the test questions.

Computation is counted as the weights multiplied for one word: the layers of every part that ran and the output table
of every exit that was asked.  In the nest a handed-over question reuses the small part's work; between two models
trained apart it does not.
"""
import gzip, hashlib, json, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from g1 import settings

SETS = {"arc_easy": ("allenai/ai2_arc", "ARC-Easy"), "arc_challenge": ("allenai/ai2_arc", "ARC-Challenge"), "sciq": ("allenai/sciq", "data"),
        "openbookqa": ("allenai/openbookqa", "main"), "commonsense_qa": ("tau/commonsense_qa", "data"), "qasc": ("allenai/qasc", "data")}
NO_TEST_ANSWERS = ("commonsense_qa", "qasc")  # validation serves as their test; 1,000 training questions serve for the threshold
TEXT = ("Salesforce/wikitext", "wikitext-103-raw-v1")
SLACK = 0.005  # the whole may be half a point under the full model on the threshold questions
TRAFFIC = (300, 1000, 3000, 10000)
HEAD, COARSE, REPEAT, APART = "m35", "m35q", "m60", "pair"  # the names that the limits read (run7.sh gives them)
CHUNK, SKIP = 512, 32  # running text: pieces of 512 words, the first 32 only as context
# The nest brings its own model file, which is run on the machine.  The two versions below were read on 1 Jan 2027 (a
# plain model definition, no files, no network; the second only adds a choice of how a part is joined to the next).  A
# file with any other fingerprint is not run.
REVIEWED = ("c6ada4a80bf7512404ac8c526d1796e54a4b09323f26f97a6c02230544bbbcd1",  # revision 3B_35B, commit a263a785
            "19e3b8b8db22574fbfbefd75414798dfc2c37d1a56d5d896d6f40216b81097c6")  # revision 3B_60B_cd, commit cb78c2de


def opened(path):
    return json.load(gzip.open(path, "rt") if path.endswith(".gz") else open(path))


def found(folder, stem):
    return next((f"{folder}/{stem}{e}" for e in (".json", ".json.gz") if os.path.exists(f"{folder}/{stem}{e}")), None)


# ---------------------------------------------------------------------------------------------------------- the data

def question(name, row, rng):
    """one row of a set as (question, choices, index of the right one); None when the row has no usable answer"""
    if name == "sciq":
        choices = [row["correct_answer"], row["distractor1"], row["distractor2"], row["distractor3"]]
        order = rng.permutation(4)
        return row["question"], [choices[i] for i in order], int(np.flatnonzero(order == 0)[0])
    labels, texts = [str(x) for x in row["choices"]["label"]], [str(x) for x in row["choices"]["text"]]
    if str(row["answerKey"]) not in labels:
        return None
    return row["question_stem" if name == "openbookqa" else "question"], texts, labels.index(str(row["answerKey"]))


def data(work, args):
    import pandas as pd

    folder = args[0] if args and "=" not in args[0] else None
    c = settings([a for a in args if "=" in a], dict(limit=0, seed=0))

    def table(repo, path, local):
        if folder:
            return pd.read_parquet(f"{folder}/{local}")
        from huggingface_hub import hf_hub_download

        return pd.read_parquet(hf_hub_download(repo, path, repo_type="dataset"))

    rng, out = np.random.default_rng(c["seed"]), dict(sets={}, text={})
    for name, (repo, sub) in SETS.items():
        got = {}
        for split in ("train", "validation") if name in NO_TEST_ANSWERS else ("train", "validation", "test"):
            rows = [question(name, r, rng) for r in table(repo, f"{sub}/{split}-00000-of-00001.parquet", f"{name}_{split}.parquet").to_dict("records")]
            got[split] = [dict(q=" ".join(str(q).split()), choices=[" ".join(x.split()) for x in ch], answer=a) for q, ch, a in (r for r in rows if r) if q and all(ch)]
        if name in NO_TEST_ANSWERS:
            order = rng.permutation(len(got["train"]))
            parts = dict(train=[got["train"][i] for i in order[1000:]], dev=[got["train"][i] for i in order[:1000]], test=got["validation"])
        else:
            parts = dict(train=got["train"], dev=got["validation"], test=got["test"])
        if c["limit"]:
            parts = {k: v[: c["limit"] * (4 if k == "train" else 1)] for k, v in parts.items()}
        out["sets"][name] = parts
        print(name, {k: len(v) for k, v in parts.items()}, "| e.g.", json.dumps(parts["test"][0])[:200], flush=True)
    for split, local in (("validation", "wikitext_validation.parquet"), ("test", "wikitext_test.parquet")):
        lines = [x.strip() for x in table(TEXT[0], f"{TEXT[1]}/{split}-00000-of-00001.parquet", local)["text"] if x.strip() and not x.strip().startswith("=")]
        out["text"][split] = " ".join(lines)[: 40000 if c["limit"] else 1200000]
        print("running text", split, len(out["text"][split]), "characters", flush=True)
    json.dump(out, open(f"{work}/g7data.json", "w"))


# ------------------------------------------------------------------------------------------------ the model's answers

def coarse(model, t):
    """Every table of weights gets 16 values per weight in blocks of 32 with one scale a block: 4.5 bits a weight,
    the scheme Q4_0 of llama.cpp (the largest weight of a block lands exactly on the value -8)."""
    done = 0
    with t.no_grad():
        for p in model.parameters():
            if p.dim() != 2:
                continue
            w = p.data.float()
            pad = (-w.shape[1]) % 32
            x = t.nn.functional.pad(w, (0, pad)).reshape(w.shape[0], -1, 32)
            top = x.gather(2, x.abs().argmax(2, keepdim=True))
            d = top / -8
            q = t.where(d == 0, t.zeros_like(x), (x / t.where(d == 0, t.ones_like(d), d)).round().clamp(-8, 7))
            p.data.copy_((q * d).reshape(w.shape[0], -1)[:, : w.shape[1]].to(p.dtype))
            done += p.numel()
    return done


def load(model_name, c):
    """the tokenizer, the models (one nest, or two models trained apart: the smaller first), the device"""
    import torch as t
    from transformers import AutoModelForCausalLM, AutoTokenizer

    device = "cuda" if t.cuda.is_available() else "cpu"
    kind = t.bfloat16 if device == "cuda" else t.float32
    more = dict(revision=c["revision"]) if c["revision"] else {}
    tok = AutoTokenizer.from_pretrained(model_name, **more)
    if c["pair"]:  # two ordinary public models, no code of their own
        models = [AutoModelForCausalLM.from_pretrained(m, dtype=kind).to(device).eval() for m in (model_name, c["pair"])]
    else:  # the nest comes with its own model file (read before the first run; the revision is pinned to a commit)
        if os.path.isdir(model_name):
            code = f"{model_name}/modeling_matriochka.py"
        else:
            from huggingface_hub import hf_hub_download

            code = hf_hub_download(model_name, "modeling_matriochka.py", **more)
        if hashlib.sha256(open(code, "rb").read()).hexdigest() not in REVIEWED:
            raise SystemExit("the nest's model file is not the one that was read: nothing was loaded")
        models = [AutoModelForCausalLM.from_pretrained(model_name, dtype=kind, trust_remote_code=True, **more).to(device).eval()]
    for m in models:
        m.requires_grad_(False)
    return tok, models, device


def parts_of(models):
    """per exit: its tag and the language model behind it (layers, output table)"""
    if len(models) == 1:
        return [(tag, sub.backbone) for tag, sub in models[0].lm_model_dict.items()]
    return [(f"model{i + 1}", m) for i, m in enumerate(models)]


def run(models, ids):
    """per exit: the scores of every word of the vocabulary at every position, and the state there"""
    if len(models) == 1:  # the nest: one pass gives every exit
        return [(o.logits, o.hidden_states[-1]) for o in models[0].forward_all(input_ids=ids).values()]
    return [(o.logits, o.hidden_states[-1]) for o in (m(input_ids=ids, output_hidden_states=True) for m in models)]


def score_questions(tok, models, device, questions, budget):
    """Per exit and question: the log-probability of every choice, and the mean log-probability of the question's own
    words (how surprising the question is to that exit).  Per exit below the last: the state at the end of the question."""
    import torch as t

    bos = tok.bos_token_id if tok.bos_token_id is not None else tok.eos_token_id
    rows = []
    for i, x in enumerate(questions):
        ctx = [bos] + tok(f"Question: {x['q']}\nAnswer:", add_special_tokens=False).input_ids
        rows += [(i, j, ctx, tok(" " + ch, add_special_tokens=False).input_ids) for j, ch in enumerate(x["choices"])]
    rows.sort(key=lambda r: -(len(r[2]) + len(r[3])))
    scores, surprise, states, a, pieces = None, None, None, 0, 0
    while a < len(rows):
        longest = len(rows[a][2]) + len(rows[a][3])
        batch = rows[a : a + max(1, budget // longest)]
        ids = t.zeros((len(batch), longest), dtype=t.long)
        ctx_mask, cho_mask = t.zeros((len(batch), longest - 1)), t.zeros((len(batch), longest - 1))
        for r, (_, _, ctx, cho) in enumerate(batch):
            ids[r, : len(ctx) + len(cho)] = t.tensor(ctx + cho)
            ctx_mask[r, : len(ctx) - 1], cho_mask[r, len(ctx) - 1 : len(ctx) + len(cho) - 1] = 1, 1
        ids, ctx_mask, cho_mask = ids.to(device), ctx_mask.to(device), cho_mask.to(device)
        end = t.tensor([len(r[2]) - 1 for r in batch], device=device)
        try:
            with t.no_grad(), t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
                outs = run(models, ids)
            got = []
            for logits, state in outs:
                lp = logits[:, :-1].float().log_softmax(-1).gather(-1, ids[:, 1:, None])[..., 0]
                got.append(((lp * cho_mask).sum(1).cpu().numpy(), ((lp * ctx_mask).sum(1) / ctx_mask.sum(1)).cpu().numpy(),
                            state[t.arange(len(batch), device=device), end].float().cpu().numpy().astype(np.float16)))
        except t.OutOfMemoryError:
            if budget <= 256:
                raise
            del ids, ctx_mask, cho_mask
            t.cuda.empty_cache()
            budget //= 2
            print("out of memory: words per batch halved to", budget, flush=True)
            continue
        if scores is None:
            scores = [[[0.0] * len(x["choices"]) for x in questions] for _ in got]
            surprise = [[0.0] * len(questions) for _ in got]
            states = [np.zeros((len(questions), g[2].shape[1]), np.float16) for g in got[:-1]]
        for e, (cho, ctx, state) in enumerate(got):
            for r, (i, j, _, _) in enumerate(batch):
                scores[e][i][j] = round(float(cho[r]), 2)
                if j == 0:
                    surprise[e][i] = round(float(ctx[r]), 3)
                    if e < len(got) - 1:
                        states[e][i] = state[r]
        a, pieces = a + len(batch), pieces + len(batch) * longest
    lens = [[0] * len(x["choices"]) for x in questions]
    for i, j, _, cho in rows:
        lens[i][j] = len(cho)
    return scores, surprise, states, lens, pieces


def score_text(tok, models, device, text, most, batch):
    """Next word of a running text, per position: is each exit's first guess the real next word, does each exit below
    the last guess what the last one guesses; the small part's gap between its two best guesses, and its state."""
    import torch as t

    bos = tok.bos_token_id if tok.bos_token_id is not None else tok.eos_token_id
    tok.model_max_length = int(1e9)  # the text is cut into pieces below; the tokenizer need not warn about its length
    words = tok(text, add_special_tokens=False).input_ids
    chunks = [[bos] + words[a : a + CHUNK - 1] for a in range(0, len(words) - CHUNK + 1, CHUNK - 1)][: max(1, -(-most // (CHUNK - SKIP - 1)))]
    right, same, gap, states = None, None, [], []
    for a in range(0, len(chunks), batch):
        ids = t.tensor(chunks[a : a + batch], device=device)
        with t.no_grad(), t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
            outs = run(models, ids)
        tops = [logits[:, SKIP:-1].argmax(-1) for logits, _ in outs]
        real = ids[:, SKIP + 1 :]
        best = outs[0][0][:, SKIP:-1].float().log_softmax(-1).topk(2, -1).values
        if right is None:
            right, same = [[] for _ in outs], [[] for _ in outs[:-1]]
        for e, top in enumerate(tops):
            right[e] += (top == real).flatten().int().tolist()
            if e < len(tops) - 1:
                same[e] += (top == tops[-1]).flatten().int().tolist()
        gap += [round(x, 3) for x in (best[..., 0] - best[..., 1]).flatten().tolist()]
        states.append(outs[0][1][:, SKIP:-1].float().reshape(-1, outs[0][1].shape[-1]).cpu().numpy().astype(np.float16))
    cut = lambda v: v[:most]
    return dict(right=[cut(v) for v in right], same=[cut(v) for v in same], gap=cut(gap)), np.concatenate(states)[:most]


def score(work, name, model_name, args):
    import torch as t

    c = settings(args, dict(revision="", bits=0, pair="", limit=0, batch=0, text=60000))
    d, began = json.load(open(f"{work}/g7data.json")), time.time()
    tok, models, device = load(model_name, c)
    if c["bits"] == 4:
        print("weights made coarse:", sum(coarse(m, t) for m in models), flush=True)
    elif c["bits"]:
        raise SystemExit("bits: only 4 (the 4.5-bit scheme) is built")
    exits = [dict(tag=tag, layers=sum(p.numel() for p in lm.model.layers.parameters()), head=lm.lm_head.weight.numel(),
                  weights=sum(p.numel() for p in lm.parameters())) for tag, lm in parts_of(models)]
    weights = sum(sum(p.numel() for p in m.parameters()) for m in models)
    budget = c["batch"] or (6000 if device == "cuda" else 600)
    out, feats = dict(sets={}, text={}), {}
    for s, parts in d["sets"].items():
        out["sets"][s] = {}
        for split, questions in parts.items():
            questions = questions[: c["limit"] * (4 if split == "train" else 1)] if c["limit"] else questions
            t0 = time.time()
            scores, surprise, states, lens, pieces = score_questions(tok, models, device, questions, budget)
            answer = [x["answer"] for x in questions]
            out["sets"][s][split] = dict(answer=answer, lens=lens, scores=scores, surprise=surprise)
            for e, st in enumerate(states):
                feats[f"q|{s}|{split}|{e}"] = st
            ok = [round(100 * float(np.mean([int(np.argmax(v)) == a for v, a in zip(sc, answer)])), 1) for sc in scores]
            print(time.strftime("%H:%M:%S"), s, split, len(questions), "questions | right per exit", ok, "| words per second", round(pieces / max(time.time() - t0, 1e-9)),
                  "| e.g.", json.dumps([questions[0]["q"][:60], questions[0]["choices"][int(np.argmax(scores[-1][0]))][:30], questions[0]["choices"][answer[0]][:30]]), flush=True)
    # running text: the validation text is cut in two (the head learns on the first three quarters, the threshold is
    # chosen on the rest); the test text is only judged
    most = min(c["text"], 2000) if c["limit"] else c["text"]
    valid, hold = score_text(tok, models, device, d["text"]["validation"], most + most // 3, 2 if device == "cpu" else 8)
    n, cut = len(valid["gap"]), (len(valid["gap"]) * 3) // 4
    take = lambda v, a, b: dict(right=[x[a:b] for x in v["right"]], same=[x[a:b] for x in v["same"]], gap=v["gap"][a:b])
    out["text"]["train"], out["text"]["dev"] = take(valid, 0, cut), take(valid, cut, n)
    feats["t|train"], feats["t|dev"] = hold[:cut], hold[cut:]
    out["text"]["test"], feats["t|test"] = score_text(tok, models, device, d["text"]["test"], most, 2 if device == "cpu" else 8)
    print(time.strftime("%H:%M:%S"), "running text: words", {k: len(v["gap"]) for k, v in out["text"].items()}, "| first guess right per exit (test)",
          [round(100 * float(np.mean(v)), 1) for v in out["text"]["test"]["right"]], flush=True)
    np.savez(f"{work}/feat_{name}.npz", **feats)
    json.dump(dict(name=name, model=model_name, revision=c["revision"], pair=c["pair"], nested=len(models) == 1, bits=4.5 if c["bits"] == 4 else 16,
                   weights=weights, megabytes=round(weights * (4.5 if c["bits"] == 4 else 16) / 8e6, 1), exits=exits, minutes=round((time.time() - began) / 60, 1), **out),
              open(f"{work}/g7_{name}.json", "w"))


# ---------------------------------------------------------------------------------------------------- the small heads

def numbers(scores, surprise):
    """five numbers of one exit's answer to a question: the gap between its two best choices, the spread of its
    probabilities over the choices, its top probability, the number of choices, the surprise of the question"""
    out = np.zeros((len(scores), 5), np.float32)
    for i, v in enumerate(scores):
        v = np.asarray(v, dtype=np.float64)
        p = np.exp(v - v.max())
        p /= p.sum()
        top = np.sort(v)[::-1]
        out[i] = [top[0] - top[1] if len(v) > 1 else 0.0, float(-(p * np.log(p + 1e-12)).sum()), float(p.max()), len(v), surprise[i]]
    return out


def choice(scores):
    return np.array([int(np.argmax(v)) for v in scores])


def fit(x, y, seed=0, epochs=30):
    """A head with one hidden layer of 256 units, learned on nine tenths of the examples and stopped at the best
    loss on the tenth held out.  Returns a function that gives the head's score, and the held-out loss."""
    import torch as t

    t.manual_seed(seed)
    device = "cuda" if t.cuda.is_available() else "cpu"
    x, y = t.tensor(np.asarray(x, dtype=np.float32)), t.tensor(np.asarray(y, dtype=np.float32))
    mean, std = x.mean(0, keepdim=True), x.std(0, keepdim=True) + 1e-6
    order = t.randperm(len(x), generator=t.Generator().manual_seed(seed))
    held, rest = order[: max(1, len(x) // 10)], order[max(1, len(x) // 10) :]
    net = t.nn.Sequential(t.nn.Linear(x.shape[1], 256), t.nn.GELU(), t.nn.Dropout(0.1), t.nn.Linear(256, 1)).to(device)
    opt = t.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=0.01)
    xs, ys, loss_of = ((x - mean) / std).to(device), y.to(device), t.nn.functional.binary_cross_entropy_with_logits
    best, kept = float("inf"), None
    for _ in range(epochs):
        net.train()
        mixed = rest[t.randperm(len(rest))]
        for a in range(0, len(mixed), 256):
            rows = mixed[a : a + 256]
            opt.zero_grad()
            loss_of(net(xs[rows])[:, 0], ys[rows]).backward()
            opt.step()
        net.eval()
        with t.no_grad():
            now = float(loss_of(net(xs[held])[:, 0], ys[held]))
        if now < best:
            best, kept = now, {k: v.clone() for k, v in net.state_dict().items()}
    net.load_state_dict(kept)
    net.eval()

    def give(z):
        with t.no_grad():
            z = ((t.tensor(np.asarray(z, dtype=np.float32)) - mean) / std).to(device)
            return [round(float(v), 4) for v in t.cat([net(z[a : a + 4096])[:, 0] for a in range(0, len(z), 4096)]).cpu()] if len(z) else []

    return give, round(best, 4)


def gate(work, name, args):
    c = settings(args, dict(epochs=30))
    R, F, began = json.load(open(f"{work}/g7_{name}.json")), np.load(f"{work}/feat_{name}.npz"), time.time()
    names, last, rng = list(R["sets"]), len(R["exits"]) - 1, np.random.default_rng(0)
    out, losses = dict(levels=[], text={}), {}
    for e in range(last):  # one set of heads for every exit below the last
        part = lambda s, split: R["sets"][s][split]
        num = {(s, split): numbers(part(s, split)["scores"][e], part(s, split)["surprise"][e]) for s in names for split in ("train", "dev", "test")}
        state = {(s, split): F[f"q|{s}|{split}|{e}"].astype(np.float32) for s in names for split in ("train", "dev", "test")}
        both = {k: np.concatenate([state[k], num[k]], 1) for k in num}
        agree = {s: (choice(part(s, "train")["scores"][e]) == choice(part(s, "train")["scores"][last])).astype(np.float32) for s in names}
        right = {s: (choice(part(s, "train")["scores"][e]) == np.array(part(s, "train")["answer"])).astype(np.float32) for s in names}
        join = lambda table, sets: np.concatenate([table[(s, "train")] if isinstance(table, dict) and (s, "train") in table else table[s] for s in sets])
        heads = {"head_agree": (both, agree, names), "head_right": (both, right, names), "state_agree": (state, agree, names), "scal_agree": (num, agree, names)}
        if e == 0:  # the curve over the traffic and the heads learned without one set: for the smallest part only
            heads.update({f"wo_{s}": (both, agree, [x for x in names if x != s]) for s in names})
        level = {s: {split: {} for split in ("dev", "test")} for s in names}
        for label, (inputs, target, sets) in heads.items():
            give, losses[f"{e}|{label}"] = fit(join(inputs, sets), join(target, sets), 0, c["epochs"])
            for s in names:
                for split in ("dev", "test"):
                    level[s][split][label] = give(inputs[(s, split)])
        if e == 0:
            x, y = join(both, names), join(agree, names)
            order = rng.permutation(len(x))  # the order in which the questions arrive
            for n in [n for n in TRAFFIC if n < len(x)]:
                give, losses[f"{e}|head_agree@{n}"] = fit(x[order[:n]], y[order[:n]], 0, c["epochs"])
                for s in names:
                    for split in ("dev", "test"):
                        level[s][split][f"head_agree@{n}"] = give(both[(s, split)])
        out["levels"].append(level)
        print(time.strftime("%H:%M:%S"), "exit", e, "heads learned on", len(join(agree, names)), "questions | agrees with the last exit", round(100 * float(join(agree, names).mean()), 1),
              "% | right", round(100 * float(join(right, names).mean()), 1), "% | held-out losses", json.dumps({k: v for k, v in losses.items() if k.startswith(f"{e}|")}), flush=True)
    # running text: a head on the smallest part's state at every word
    T = R["text"]
    x = lambda split: np.concatenate([F[f"t|{split}"].astype(np.float32), np.asarray(T[split]["gap"], np.float32)[:, None]], 1)
    for label, target in (("head_agree", T["train"]["same"][0]), ("head_right", T["train"]["right"][0])):
        give, losses[f"t|{label}"] = fit(x("train"), target, 0, max(3, c["epochs"] // 5))
        for split in ("dev", "test"):
            out["text"].setdefault(split, {})[label] = give(x(split))
    print(time.strftime("%H:%M:%S"), "running text: heads learned on", len(T["train"]["gap"]), "words | held-out losses", json.dumps({k: v for k, v in losses.items() if k.startswith("t|")}), flush=True)
    json.dump(dict(name=name, losses=losses, minutes=round((time.time() - began) / 60, 1), **out), open(f"{work}/g7_gate_{name}.json", "w"))


# ------------------------------------------------------------------------------------------------------- the analysis

def interval(values, rng, rounds=2000):
    """mean and the 95 % interval of the mean, by drawing the questions again"""
    v = np.asarray(values, dtype=float)
    means = v[rng.integers(0, len(v), (rounds, len(v)))].mean(1)
    return float(v.mean()), float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


def loosest(score, low_ok, high_ok, slack=SLACK):
    """The loosest threshold at which answering from the lower exit whenever the gate's score reaches it keeps the
    whole within `slack` of the higher exit alone.  Infinity: the lower exit takes nothing."""
    order = np.argsort(-score, kind="stable")
    whole = (np.concatenate([[0], np.cumsum(low_ok[order])]) + high_ok.sum() - np.concatenate([[0], np.cumsum(high_ok[order])])) / len(score)
    k = int(np.flatnonzero(whole >= high_ok.mean() - slack).max())
    return float(score[order[k - 1]]) if k else float("inf")


def paths(R, asked):
    """The computation of a question answered at each of the exits in `asked` (weights multiplied for one written word:
    the layers that ran and the output table of every asked exit on the way), and of the last exit asked alone."""
    E, out = R["exits"], {}
    for e in asked:
        on_the_way = [x for x in asked if x <= e]
        if R["nested"]:  # the layers below are shared: they run once
            out[e] = sum(x["layers"] for x in E[: e + 1]) + sum(E[x]["head"] for x in on_the_way)
        else:  # models trained apart: each asked model runs whole
            out[e] = sum(E[x]["layers"] + E[x]["head"] for x in on_the_way)
    last = len(E) - 1
    alone = (sum(x["layers"] for x in E) if R["nested"] else E[last]["layers"]) + E[last]["head"]
    return [out.get(e, 0) for e in range(len(E))], alone


def pooled(R, G, split, sets):
    """the questions of several sets in one row of arrays: per exit the chosen answer and whether it is right, and
    the gates' scores per level"""
    ok, chosen, gates, where = [], [], [], []
    for e in range(len(R["exits"])):
        ch = [choice(R["sets"][s][split]["scores"][e]) for s in sets]
        chosen.append(np.concatenate(ch))
        ok.append(np.concatenate([c == np.array(R["sets"][s][split]["answer"]) for c, s in zip(ch, sets)]))
    for e in range(len(R["exits"]) - 1):
        level = {"margin": np.concatenate([numbers(R["sets"][s][split]["scores"][e], R["sets"][s][split]["surprise"][e])[:, 0] for s in sets])}
        for label in G["levels"][e][sets[0]][split] if G else []:
            level[label] = np.concatenate([np.asarray(G["levels"][e][s][split][label], dtype=float) for s in sets])
        level["random"] = np.random.default_rng(1 + e).random(len(ok[0]))
        gates.append(level)
    for s in sets:
        where += [s] * len(R["sets"][s][split]["answer"])
    return ok, chosen, gates, np.array(where)


def judged(label, rng, take, ok, chosen, cost, alone, low=0, apart=None):
    """one row of the table: `take` says per question which exit answers"""
    last = len(ok) - 1
    whole = np.choose(take, ok).astype(float)
    picked = np.choose(take, chosen)
    diff = interval(whole - ok[last], rng)
    row = dict(gate=label, questions=len(take), share_small=round(100 * float((take == low).mean()), 1), share_last=round(100 * float((take == last).mean()), 1),
               right_small=round(100 * float(ok[low].mean()), 1), right_full=round(100 * float(ok[last].mean()), 1), right_whole=round(100 * whole.mean(), 1),
               whole_minus_full=round(100 * diff[0], 2), diff_low=round(100 * diff[1], 2), diff_high=round(100 * diff[2], 2), lost=int(round(float((ok[last] - whole).sum()))),
               same_as_full=round(100 * float((picked == chosen[last]).mean()), 1), compute=round(float(np.asarray(cost)[take].mean()) / alone, 3))
    if apart is not None:  # the same hand-over between two models that share nothing
        row["compute_if_apart"] = round(float(np.asarray(apart)[take].mean()) / alone, 3)
    return row


def two_levels(R, G, low, rng, rows, base, sets, wanted=None):
    """the lower exit answers what its gate lets through, the last exit the rest"""
    names, last = list(R["sets"]), len(R["exits"]) - 1
    cost, alone = paths(R, [low, last])
    E = R["exits"]
    own = sum(x["layers"] for x in E[: low + 1]) + E[low]["head"]  # the lower part run as a model of its own
    apart = [own] * (last + 1)
    apart[last] = own + alone
    dev, test = pooled(R, G, "dev", names), pooled(R, G, "test", names)
    thresholds = {}
    for label, s_dev in dev[2][low].items():
        if label.startswith("wo_") or (wanted and label not in wanted):
            continue
        thresholds[label] = loosest(s_dev, dev[0][low], dev[0][last])
    for scope in ["all"] + sets:
        pick = np.ones(len(test[3]), bool) if scope == "all" else test[3] == scope
        ok, chosen = [v[pick] for v in test[0]], [v[pick] for v in test[1]]
        for label, limit in thresholds.items():
            take = np.where(test[2][low][label][pick] >= limit, low, last)
            rows.append(dict(base, set=scope, levels=f"{low + 1}>{last + 1}", **judged(label, rng, take, ok, chosen, cost, alone, low, apart if R["nested"] else None)))
        knows = np.where(~ok[low] & ok[last], last, low)  # hands over exactly where the lower exit fails and the last does not
        rows.append(dict(base, set=scope, levels=f"{low + 1}>{last + 1}", **judged("oracle", rng, knows, ok, chosen, cost, alone, low, apart if R["nested"] else None)))
    if low == 0 and G and f"wo_{names[0]}" in dev[2][0]:  # a head that never saw the set it is judged on; the threshold too comes from the other sets
        takes, parts = [], []
        for s in names:
            others = dev[3] != s
            limit = loosest(dev[2][0][f"wo_{s}"][others], dev[0][0][others], dev[0][last][others])
            pick = test[3] == s
            take = np.where(test[2][0][f"wo_{s}"][pick] >= limit, 0, last)
            rows.append(dict(base, set=s, levels=f"1>{last + 1}", **judged("head_agree_unseen_set", rng, take, [v[pick] for v in test[0]], [v[pick] for v in test[1]], cost, alone, 0)))
            takes.append(take)
            parts.append(np.flatnonzero(pick))
        order = np.concatenate(parts)
        rows.append(dict(base, set="all", levels=f"1>{last + 1}", **judged("head_agree_unseen_set", rng, np.concatenate(takes), [v[order] for v in test[0]], [v[order] for v in test[1]], cost, alone, 0)))


def three_levels(R, G, rng, rows, base, label="head_agree"):
    """exit 1 answers what its gate lets through, exit 2 what its own gate lets through of the rest, exit 3 the rest.
    The two thresholds are the pair with the least computation that keeps the whole within SLACK on the threshold questions."""
    names = list(R["sets"])
    cost, alone = paths(R, [0, 1, 2])
    dev, test = pooled(R, G, "dev", names), pooled(R, G, "test", names)
    if label not in dev[2][0] or label not in dev[2][1]:
        return
    grid = lambda v: [float("inf")] + sorted(set(np.quantile(v, np.linspace(0, 1, 41)).tolist()), reverse=True)
    best, target = None, dev[0][2].mean() - SLACK
    for a in grid(dev[2][0][label]):
        first = dev[2][0][label] >= a
        for b in grid(dev[2][1][label]):
            take = np.where(first, 0, np.where(dev[2][1][label] >= b, 1, 2))
            if np.choose(take, dev[0]).mean() >= target:
                spent = float(np.asarray(cost)[take].mean())
                if best is None or spent < best[0]:
                    best = (spent, a, b)
    _, a, b = best
    for scope in ["all"] + names:
        pick = np.ones(len(test[3]), bool) if scope == "all" else test[3] == scope
        take = np.where(test[2][0][label][pick] >= a, 0, np.where(test[2][1][label][pick] >= b, 1, 2))
        row = judged(label, rng, take, [v[pick] for v in test[0]], [v[pick] for v in test[1]], cost, alone, 0)
        rows.append(dict(base, set=scope, levels="1>2>3", share_middle=round(100 * float((take == 1).mean()), 1), **row))


def words(R, G, rng, rows, base):
    """running text: the smallest part's guess of the next word is kept where its gate lets it through"""
    T, last = R["text"], len(R["exits"]) - 1
    cost, alone = paths(R, [0, last])
    arr = lambda split, key, e: np.asarray(T[split][key][e], dtype=bool)
    gates = lambda split: dict({"margin": np.asarray(T[split]["gap"], dtype=float), "random": np.random.default_rng(7).random(len(T[split]["gap"]))},
                               **{k: np.asarray(v, dtype=float) for k, v in (G["text"].get(split, {}) if G else {}).items()})
    dev, test = gates("dev"), gates("test")
    ok = [arr("test", "right", e) for e in range(last + 1)]
    same = arr("test", "same", 0)
    for label in dev:
        limit = loosest(dev[label], arr("dev", "right", 0), arr("dev", "right", last))
        keep = test[label] >= limit
        whole = np.where(keep, ok[0], ok[last]).astype(float)
        diff = interval(whole - ok[last], rng, 500)
        rows.append(dict(base, set="running text", levels=f"1>{last + 1}", gate=label, questions=len(keep), share_small=round(100 * float(keep.mean()), 1),
                         share_last=round(100 * float((~keep).mean()), 1), right_small=round(100 * float(ok[0].mean()), 1), right_full=round(100 * float(ok[last].mean()), 1),
                         right_whole=round(100 * whole.mean(), 1), whole_minus_full=round(100 * diff[0], 2), diff_low=round(100 * diff[1], 2), diff_high=round(100 * diff[2], 2),
                         same_as_full=round(100 * float(np.where(keep, same, True).mean()), 1), compute=round(float(np.where(keep, cost[0], cost[last]).mean()) / alone, 3)))
    knows = ~(~ok[0] & ok[last])
    rows.append(dict(base, set="running text", levels=f"1>{last + 1}", gate="oracle", questions=len(knows), share_small=round(100 * float(knows.mean()), 1),
                     right_small=round(100 * float(ok[0].mean()), 1), right_full=round(100 * float(ok[last].mean()), 1),
                     right_whole=round(100 * float(np.where(knows, ok[0], ok[last]).mean()), 1), compute=round(float(np.where(knows, cost[0], cost[last]).mean()) / alone, 3)))


def table(folder, csv):
    import pandas as pd

    found_names = sorted({f[3:].split(".json")[0] for f in os.listdir(folder) if f.startswith("g7_") and ".json" in f and not f.startswith("g7_gate_")})
    rng, rows = np.random.default_rng(0), []
    for name in found_names:
        R = opened(found(folder, f"g7_{name}"))
        G = opened(found(folder, f"g7_gate_{name}")) if found(folder, f"g7_gate_{name}") else None
        base = dict(model=name, megabytes=R["megabytes"], bits=R["bits"], nested=R["nested"], exits="/".join(str(round(x["weights"] / 1e9, 2)) for x in R["exits"]))
        for low in range(len(R["exits"]) - 1):
            two_levels(R, G, low, rng, rows, base, list(R["sets"]))
        if len(R["exits"]) == 3 and G:
            three_levels(R, G, rng, rows, base)
        words(R, G, rng, rows, base)
    if not rows:
        raise SystemExit("no model has finished: there is nothing to put in the table")
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    short = frame[(frame.set.isin(["all", "running text"]))][["model", "set", "levels", "gate", "share_small", "right_small", "right_full", "right_whole", "whole_minus_full", "same_as_full", "compute"]]
    print("==== TABLE ====")
    print(short.to_string(index=False))
    print("==== END ====")


def equal(folder, csv):
    """The opponent's check (1 January 2027): every way of handing over at the same allowed loss of quality.  For each
    allowed loss (0.25, 0.5 and 1 point) a gate's threshold is the loosest that keeps the whole within it on the
    threshold questions; it is then frozen and applied to the test questions.  Beside them, three ceilings that know
    the answers: a hand-over that keeps every answer of the full model, one that makes the whole as right as it can be,
    and one that only keeps the whole as right as the full model."""
    import pandas as pd

    names = sorted({f[3:].split(".json")[0] for f in os.listdir(folder) if f.startswith("g7_") and ".json" in f and not f.startswith("g7_gate_")})
    rng, rows = np.random.default_rng(0), []
    for name in names:
        R = opened(found(folder, f"g7_{name}"))
        G = opened(found(folder, f"g7_gate_{name}")) if found(folder, f"g7_gate_{name}") else None
        sets, last = list(R["sets"]), len(R["exits"]) - 1
        dev, test = pooled(R, G, "dev", sets), pooled(R, G, "test", sets)
        for slack in (0.0025, 0.005, 0.01):
            for low in range(last):
                cost, alone = paths(R, [low, last])
                for label, s_dev in dev[2][low].items():
                    if label.startswith("wo_") or "@" in label:
                        continue
                    take = np.where(test[2][low][label] >= loosest(s_dev, dev[0][low], dev[0][last], slack), low, last)
                    rows.append(dict(model=name, allowed=100 * slack, levels=f"{low + 1}>{last + 1}", **judged(label, rng, take, test[0], test[1], cost, alone, low)))
            for label in [x for x in dev[2][0] if last == 2 and x in dev[2][1] and not x.startswith("wo_") and "@" not in x and x != "random"]:
                cost, alone = paths(R, [0, 1, 2])
                grid = lambda v: [float("inf")] + sorted(set(np.quantile(v, np.linspace(0, 1, 41)).tolist()), reverse=True)
                best, target = None, dev[0][2].mean() - slack
                for a in grid(dev[2][0][label]):
                    first = dev[2][0][label] >= a
                    for b in grid(dev[2][1][label]):
                        take = np.where(first, 0, np.where(dev[2][1][label] >= b, 1, 2))
                        if np.choose(take, dev[0]).mean() >= target and (best is None or float(np.asarray(cost)[take].mean()) < best[0]):
                            best = (float(np.asarray(cost)[take].mean()), a, b)
                take = np.where(test[2][0][label] >= best[1], 0, np.where(test[2][1][label] >= best[2], 1, 2))
                rows.append(dict(model=name, allowed=100 * slack, levels="1>2>3", share_middle=round(100 * float((take == 1).mean()), 1), **judged(label, rng, take, test[0], test[1], cost, alone, 0)))
        cost, alone = paths(R, [0, last])
        ok, chosen = test[0], test[1]
        gain = np.flatnonzero(~ok[0] & ok[last])  # where the hand-over turns a wrong answer into a right one
        need = np.zeros(len(ok[0]), bool)
        need[gain[: max(int(ok[last].sum() - ok[0].sum()), 0)]] = True
        for label, take in (("ceiling: every answer of the full model kept", np.where(chosen[0] == chosen[last], 0, last)), ("ceiling: the whole as right as it can be", np.where(~ok[0] & ok[last], last, 0)),
                            ("ceiling: the whole as right as the full model", np.where(need, last, 0))):
            rows.append(dict(model=name, allowed=None, levels=f"1>{last + 1}", **judged(label, rng, take, ok, chosen, cost, alone, 0)))
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(frame[["model", "allowed", "levels", "gate", "share_small", "share_middle", "right_whole", "right_full", "whole_minus_full", "diff_low", "diff_high", "lost", "same_as_full", "compute"]].to_string(index=False))


def limits(folder):
    import pandas as pd

    if not os.path.exists(f"{folder}/g7.csv"):
        table(folder, f"{folder}/g7.csv")
    frame = pd.read_csv(f"{folder}/g7.csv")

    def row(model, gate_name, levels=None, scope="all"):
        f = frame[(frame.model == model) & (frame.gate == gate_name) & (frame.set == scope)]
        f = f[f.levels == levels] if levels else f[f.levels.isin(["1>3", "1>2"])]
        return {k: (None if pd.isna(v) else v) for k, v in f.iloc[0].items()} if len(f) else None

    def say(label, verdict, text, empty="not run"):
        print(f"{label}: {empty if verdict is None else 'met' if verdict else 'NOT met'}. {text}")

    def lost(r):
        """right answers lost against the full model, as a whole number.  The table rounds the difference to two places and a
        verdict must not lean on that (the opponent, 1 January 2027: 72 lost answers of 7 195 are 1.0007 points, shown as 1.0).
        An older table without the count: up to 10 000 questions the rounded difference gives it back exactly."""
        return int(r["lost"]) if r.get("lost") is not None else int(round(-r["whole_minus_full"] * r["questions"] / 100))

    held = lambda r, slack=-1.0: lost(r) <= -slack * r["questions"] / 100  # the whole is not more than a point under the full model on the test questions
    head, margin, right, unseen = (row(HEAD, g) for g in ("head_agree", "margin", "head_right", "head_agree_unseen_set"))
    three, chance, knows = row(HEAD, "head_agree", "1>2>3"), row(HEAD, "random"), row(HEAD, "oracle")
    if head is None:
        for label in ("P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"):
            say(label, None, f"the model {HEAD} with its learned heads is not in the table")
        return
    note = f"the small part answers {head['share_small']} % of the test questions; the whole is right in {head['right_whole']} %, the full model alone in {head['right_full']} % " \
           f"(difference {head['whole_minus_full']}, interval {head['diff_low']} to {head['diff_high']}); the small part alone {head['right_small']} %"
    if chance and knows:
        note += f"; a hand-over by chance: {chance['share_small']} %; one that knows where the small part fails: {knows['share_small']} %"
    # a comparison of two heads says nothing when the learned head takes no more than a hand-over by chance does
    works = chance is None or head["share_small"] >= chance["share_small"] + 5
    idle = "not run" if works else "no verdict (the learned head takes no more than a hand-over by chance)"
    say("P1 (the small part settles at least 40 % of the questions at the quality of the whole)", bool(head["share_small"] >= 40 and held(head)), note)
    say("P2 (the learned head beats the untrained threshold)", None if margin is None else bool(held(head) and (head["share_small"] >= 1.25 * margin["share_small"] or head["share_small"] >= margin["share_small"] + 10)),
        f"learned head {head['share_small']} %, threshold on the gap between the two best choices {margin and margin['share_small']} % (its whole: {margin and margin['whole_minus_full']} from the full model)")
    say("P3 (a head learned without right answers is as good as one learned with them)", None if right is None or not works else bool(head["share_small"] >= right["share_small"] - 5),
        f"learned from agreement with the full model {head['share_small']} %, learned from right answers {right and right['share_small']} % (its whole: {right and right['whole_minus_full']})", idle)
    say("P4 (the pyramid of two levels needs at most 0.75 of the full model's computation)", bool(head["compute"] <= 0.75 and held(head)),
        f"computation {head['compute']} of the full model alone; between two models that share nothing the same hand-over would need {head.get('compute_if_apart')}")
    say("P5 (three levels save at least 0.05 more than two)", None if three is None else bool(held(three) and three["compute"] <= head["compute"] - 0.05),
        f"two levels {head['compute']}, three levels {three and three['compute']} (small part {three and three['share_small']} %, middle {three and three.get('share_middle')} %, "
        f"whole {three and three['whole_minus_full']} from the full model: {three and lost(three)} right answers lost of {three and three['questions']}, allowed {three and int(three['questions'] / 100)})")
    low = row(COARSE, "head_agree")
    say("P6 (with 4.5 bits a weight the small part settles as many questions, within 5 points)", None if low is None or not works else bool(held(low) and low["share_small"] >= head["share_small"] - 5),
        f"exact weights {head['share_small']} %, 4.5 bits {low and low['share_small']} % (its full model is right in {low and low['right_full']} %, the exact one in {head['right_full']} %; "
        f"computation {low and low['compute']})", idle)
    say("P7 (a head that never saw a question set still settles at least half as many of its questions)", None if unseen is None or not works else bool(held(unseen, -1.5) and unseen["share_small"] >= head["share_small"] / 2),
        f"set not seen by the head: {unseen and unseen['share_small']} % (whole {unseen and unseen['whole_minus_full']} from the full model); set seen: {head['share_small']} %", idle)
    curve = [(n, row(HEAD, f"head_agree@{n}")) for n in TRAFFIC]
    curve = [(n, r) for n, r in curve if r is not None]
    say("P8 (the share grows with the traffic the head learned from: at least 5 points from 1,000 questions to all)", None if not any(n == 1000 for n, _ in curve) else
        bool(head["share_small"] >= dict(curve)[1000]["share_small"] + 5),
        "share after N questions of traffic: " + ", ".join(f"{n}: {r['share_small']} % (whole {r['whole_minus_full']})" for n, r in curve) + f", all: {head['share_small']} %")
    for other, what in ((REPEAT, "the same family trained longer"), (APART, "two models trained apart")):
        r, m, k = row(other, "head_agree"), row(other, "margin"), row(other, "oracle")
        if r:
            print(f"repeat on {what} ({other}): the small one answers {r['share_small']} % (untrained threshold {m and m['share_small']} %, knowing hand-over {k and k['share_small']} %), "
                  f"whole {r['whole_minus_full']} from the larger alone ({r['right_whole']} against {r['right_full']} %, the small one alone {r['right_small']} %), computation {r['compute']}")
    text = row(HEAD, "head_agree", scope="running text")
    if text:
        print(f"running text (what a hand-over word by word could reach; the cost of filling in the skipped words' state is not counted): the small part's guess is kept for "
              f"{text['share_small']} % of the words, first guess right {text['right_whole']} % against {text['right_full']} % for the full model, computation {text['compute']}")


if __name__ == "__main__":
    command, rest = sys.argv[1], sys.argv[2:]
    if command == "data":
        data(rest[0], rest[1:])
    elif command == "score":
        score(rest[0], rest[1], rest[2], rest[3:])
    elif command == "gate":
        gate(rest[0], rest[1], rest[2:])
    elif command == "table":
        table(rest[0], rest[1])
    elif command == "limits":
        limits(rest[0])
    elif command == "equal":
        equal(rest[0], rest[1])
    else:
        raise SystemExit(__doc__)
