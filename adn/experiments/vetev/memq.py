"""The memory hemisphere measured on real questions (experiment D of docs/15-adn-r-vyzkumna-vetev.md).

Questions: real Google queries with short checked answers (Natural Questions, the open version).  Memory: paragraphs
of the encyclopedia.  For half of the test questions the paragraph holding the answer is in the memory, for the other
half it was taken out on purpose.  The address into the memory is plain word counting (BM25), no neural network.

Every answer falls into one of three bins: right, wrong (made up), "I don't know".  Thresholds are chosen on the
validation questions by a rule fixed beforehand (the most right-minus-wrong), never on the test questions.

  memq.py build  NQ_DIR OUT_DIR                   questions, memory, addresses  (NQ_DIR holds nq_open/ and nq_pairs/)
  memq.py answer OUT_DIR MODEL SETUP [PART]       SETUP: alone   the unmodified model answers from its own weights
                                                         pasted  the paragraph found by the address is put before the question
                                                         loop    a second address made of the question and the first answer, then as pasted
                                                         bias2, bias4   no text is pasted; the words of the 3 found paragraphs get a bonus
                                                                 of 2 or 4 when the model chooses the next piece
                                                  PART: valid | test | all (default)
  memq.py reader OUT_DIR READER_MODEL             the cheapest control: a small reading tool picks the answer out of the paragraph
  memq.py table  OUT_DIR CSV MODEL ...            the bins for every model and every way of using the memory
"""

import copy, json, os, re, string, sys, time
import numpy as np

CAP, SHOT_CAP, MAX_NEW = 1000, 400, 16
ALONE = "Answer each question with a short answer.\n\n"
PASTED = "Answer each question with a short answer taken from the text.\n\n"


def norm(s):
    s = "".join(c for c in s.lower() if c not in set(string.punctuation))
    return " ".join(w for w in s.split() if w not in ("a", "an", "the"))


def inside(needle, hay):
    """both already normalised: the needle as whole words"""
    return bool(needle) and re.search(rf"(^| ){re.escape(needle)}( |$)", hay) is not None


def right(pred, golds):
    p = norm(pred.split("\n")[0])
    return any(inside(norm(g), p) for g in golds)


class Index:
    """word counting with the usual weights (BM25): the address into the memory"""

    def __init__(self, texts):
        from scipy import sparse
        from sklearn.feature_extraction.text import CountVectorizer

        self.vec = CountVectorizer(token_pattern=r"(?u)\b\w+\b", dtype=np.float32)
        tf = self.vec.fit_transform(texts).tocoo()
        n, df = tf.shape[0], np.bincount(tf.col, minlength=tf.shape[1])
        idf, length = np.log(1 + (n - df + 0.5) / (df + 0.5)), np.bincount(tf.row, weights=tf.data, minlength=n)
        w = tf.data * 2.2 / (tf.data + 1.2 * (0.25 + 0.75 * length[tf.row] / length.mean()))
        self.m = sparse.csr_matrix((w * idf[tf.col], (tf.col, tf.row)), shape=(tf.shape[1], n), dtype=np.float32)

    def top(self, query, k=5):
        scores = np.asarray(self.m[self.vec.transform([query]).indices].sum(0)).ravel()
        best = np.argpartition(-scores, k)[:k]
        return [int(i) for i in best[np.argsort(-scores[best])]]


def build(src, out):
    import pandas as pd

    rng = np.random.default_rng(0)
    qa, pairs = pd.read_parquet(f"{src}/nq_open/train.parquet"), pd.read_parquet(f"{src}/nq_pairs/train.parquet")
    key = lambda q: " ".join(q.lower().replace("?", " ").split())
    para = {key(q): p[:CAP] for q, p in zip(pairs.iloc[:, 0], pairs.iloc[:, 1])}
    items = []
    for q, answers in zip(qa.question, qa.answer):
        p = para.get(key(q))
        if p is not None and any(inside(norm(a), norm(p)) for a in answers):
            items.append(dict(question=q.strip().rstrip("?"), answers=[str(a) for a in answers], gold=p))
    items = [items[i] for i in rng.permutation(len(items))]
    shots, valid, test = items[:40], items[40:240], items[240:840]
    for part, group in (("valid", valid), ("test", test)):
        for i, it in enumerate(group):
            it.update(id=f"{part}{i}", part=part, kept=i % 2 == 0)
    removed = {it["gold"] for it in valid + test if not it["kept"]} - {it["gold"] for it in valid + test if it["kept"]}
    store = sorted({p[:CAP] for p in pairs.iloc[:, 1]} - removed)
    index = Index(store)
    where = {p: i for i, p in enumerate(store)}
    for it in valid + test:
        it["top"] = index.top(it["question"])
        it["top_has"] = [any(inside(norm(a), norm(store[i])) for a in it["answers"]) for i in it["top"]]
        it["gold_rank"] = it["top"].index(where[it["gold"]]) if it["kept"] and where[it["gold"]] in it["top"] else -1
        it.pop("gold")
    short = [s for s in shots if any(inside(norm(a), norm(s["gold"][:SHOT_CAP])) for a in s["answers"])][:3]
    json.dump(dict(items=valid + test, shots=shots[:8], shots_text=short, store_size=len(store), candidates=len(items)), open(f"{out}/items.json", "w"))
    json.dump(store, open(f"{out}/store.json", "w"))
    for part, group in (("valid", valid), ("test", test)):
        for kept in (True, False):
            g = [it for it in group if it["kept"] == kept]
            print(part, "answer in memory" if kept else "answer taken out", len(g), "| right paragraph first:", sum(it["gold_rank"] == 0 for it in g), "in the first 5:", sum(it["gold_rank"] >= 0 for it in g),
                  "| some found paragraph holds the answer words: first", sum(it["top_has"][0] for it in g), "first 5", sum(any(it["top_has"]) for it in g))
    print("memory paragraphs", len(store), "megabytes of text", round(sum(len(s.encode()) for s in store) / 1e6, 1), "questions to choose from", len(items))


def prompts(data):
    alone = ALONE + "".join(f"Question: {s['question']}?\nAnswer: {s['answers'][0]}\n\n" for s in data["shots"])
    pasted = PASTED + "".join(f"Text: {s['gold'][:SHOT_CAP]}\nQuestion: {s['question']}?\nAnswer: {s['answers'][0]}\n\n" for s in data["shots_text"])
    return alone, pasted


def answer(out, name, setup, part="all"):
    import torch as t
    from transformers import AutoModelForCausalLM, AutoTokenizer

    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    data, store = json.load(open(f"{out}/items.json")), json.load(open(f"{out}/store.json"))
    items = [it for it in data["items"] if part in ("all", it["part"])]
    tag = name.replace("/", "_")
    path = f"{out}/answers_{tag}_{setup}.jsonl"
    done = {json.loads(l)["id"] for l in open(path)} if os.path.exists(path) else set()
    tok, model = AutoTokenizer.from_pretrained(name), AutoModelForCausalLM.from_pretrained(name, dtype=t.bfloat16).eval()
    alone, pasted = prompts(data)
    closed = setup == "alone" or setup.startswith("bias")
    with t.no_grad():
        prefix = model(tok(alone if closed else pasted, return_tensors="pt").input_ids, use_cache=True).past_key_values
    if setup == "loop":
        index, first = Index(store), {json.loads(l)["id"]: json.loads(l) for l in open(f"{out}/answers_{tag}_alone.jsonl")}
        seen = {(r["id"], r["paragraph"]): r for r in map(json.loads, open(f"{out}/answers_{tag}_pasted.jsonl"))}
    if setup.startswith("bias"):
        counts = np.bincount(np.concatenate([tok(s).input_ids for s in store[::200]]), minlength=len(tok))
        common = set(np.argsort(-counts)[:300].tolist())
    log = open(path, "a")
    for n, it in enumerate(items):
        if it["id"] in done:
            continue
        began, bonus, paragraph = time.time(), None, -1
        if setup == "loop":
            paragraph = index.top(it["question"] + " " + first[it["id"]]["text"], 1)[0]
            if (it["id"], paragraph) in seen:  # the second address found the same paragraph: the answer is already known
                log.write(json.dumps(dict(seen[(it["id"], paragraph)], same=True)) + "\n")
                continue
        elif setup == "pasted":
            paragraph = it["top"][0]
        elif setup.startswith("bias"):
            ids = {i for p in it["top"][:3] for i in tok(" " + store[p]).input_ids} - common
            bonus = t.zeros(len(tok))
            bonus[sorted(ids)] = float(setup[4:])
        text = (f"Text: {store[paragraph]}\n" if paragraph >= 0 else "") + f"Question: {it['question']}?\nAnswer:"
        ids = tok(text, return_tensors="pt").input_ids
        with t.no_grad():
            step = model(ids, past_key_values=copy.deepcopy(prefix), use_cache=True)
            new, logs = [], []
            for _ in range(MAX_NEW):
                logits = step.logits[0, -1].float()
                if bonus is not None:
                    logits[: len(bonus)] += bonus
                nxt = int(logits.argmax())
                if nxt == tok.eos_token_id or "\n" in tok.decode(new + [nxt]):
                    break
                new.append(nxt)
                logs.append(float(logits.log_softmax(-1)[nxt]))
                step = model(t.tensor([[nxt]]), past_key_values=step.past_key_values, use_cache=True)
        row = dict(id=it["id"], text=tok.decode(new).strip(), mean_log=float(np.mean(logs)) if logs else -99.0, min_log=float(np.min(logs)) if logs else -99.0,
                   tokens_in=int(ids.shape[1]), tokens_out=len(new) + 1, paragraph=paragraph, seconds=round(time.time() - began, 2))
        log.write(json.dumps(row) + "\n")
        log.flush()
        if n % 50 == 0:
            print(setup, n, len(items), row["text"][:40], "|", it["answers"][0][:30], flush=True)


def reader(out, name):
    """a small reading tool picks a piece of the found paragraph; its own "no answer here" score is kept"""
    import torch as t
    from transformers import AutoModelForQuestionAnswering, AutoTokenizer

    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    data, store = json.load(open(f"{out}/items.json")), json.load(open(f"{out}/store.json"))
    tok, model = AutoTokenizer.from_pretrained(name), AutoModelForQuestionAnswering.from_pretrained(name).eval()
    with open(f"{out}/answers_reader.jsonl", "w") as log:
        for it in data["items"]:
            began = time.time()
            enc = tok(it["question"] + "?", store[it["top"][0]], return_tensors="pt", truncation="only_second", max_length=384, return_offsets_mapping=True)
            offsets, kinds = enc.pop("offset_mapping")[0], enc.sequence_ids(0)
            with t.no_grad():
                o = model(**enc)
            start, end = o.start_logits[0].float(), o.end_logits[0].float()
            ok = t.tensor([k == 1 for k in kinds])
            score = start[:, None] + end[None, :]
            score = score.masked_fill(~(ok[:, None] & ok[None, :]), -1e9).triu().masked_fill(t.ones_like(score).tril(-1).bool(), -1e9).masked_fill(t.ones_like(score).triu(15).bool(), -1e9)
            a, b = divmod(int(score.argmax()), score.shape[1])
            text = store[it["top"][0]][int(offsets[a][0]) : int(offsets[b][1])]
            log.write(json.dumps(dict(id=it["id"], text=text, mean_log=float(score[a, b] - start[0] - end[0]), tokens_in=int(enc.input_ids.shape[1]), tokens_out=0, paragraph=it["top"][0], seconds=round(time.time() - began, 3))) + "\n")


def table(out, csv, names):
    import pandas as pd
    from transformers import AutoConfig

    data, store = json.load(open(f"{out}/items.json")), [norm(s) for s in json.load(open(f"{out}/store.json"))]
    items = {it["id"]: it for it in data["items"]}
    rng, rows = np.random.default_rng(0), []

    def load(tag, setup):
        p = f"{out}/answers_{tag}_{setup}.jsonl" if tag else f"{out}/answers_{setup}.jsonl"
        return {r["id"]: r for r in map(json.loads, open(p))} if os.path.exists(p) else None

    def found(r, it, k):
        """does the memory hold the words of this answer in the paragraphs the address found"""
        p = norm(r["text"])
        return any(inside(p, store[i]) for i in ([r["paragraph"]] if r["paragraph"] >= 0 and k == 1 else it["top"][:k]))

    def threshold(decide):
        """the rule fixed beforehand: on the validation questions, the threshold with the most right minus wrong"""
        best = (-1e9, -1e9)
        ids = [i for i in items if items[i]["part"] == "valid"]
        for cut in sorted({decide(i, None)[2] for i in ids}) + [1e9]:
            got = [decide(i, cut) for i in ids]
            best = max(best, (sum(1 if g[0] == "right" else -1 if g[0] == "wrong" else 0 for g in got), -cut))
        return -best[1]

    for name in names:
        tag = name.replace("/", "_") if name != "reader" else ""
        if tag:
            cfg = AutoConfig.from_pretrained(name)
            blocks = json.load(open(f"{out}/weights_{tag}.json"))
        A = {s: load(tag, s) for s in ("alone", "pasted", "loop", "bias2", "bias4")} if tag else dict(pasted=load("", "reader"))

        def judge(r, it):
            return "right" if right(r["text"], it["answers"]) else "wrong"

        def cost(*rs):
            return sum(r["tokens_in"] + r["tokens_out"] for r in rs)

        schemes = {}
        if tag:
            schemes["sám, odpoví vždy"] = lambda i, cut: (judge(A["alone"][i], items[i]), cost(A["alone"][i]), 0)
            schemes["sám, neodpoví, když si není jistý"] = lambda i, cut: ((judge(A["alone"][i], items[i]) if cut is None or A["alone"][i]["mean_log"] >= cut else "unknown"), cost(A["alone"][i]), A["alone"][i]["mean_log"])
            schemes["sám, paměť jen kontroluje"] = lambda i, cut: ((judge(A["alone"][i], items[i]) if found(A["alone"][i], items[i], 5) else "unknown"), cost(A["alone"][i]), 0)
            if A["bias2"] and A["bias4"]:
                both = {b: sum(right(A[b][i]["text"], items[i]["answers"]) for i in items if items[i]["part"] == "valid") for b in ("bias2", "bias4")}
                b = max(both, key=both.get)
                if all(i in A[b] for i in items):
                    schemes[f"sám, slova z paměti mají přednost (+{b[4:]})"] = lambda i, cut, b=b: (judge(A[b][i], items[i]), cost(A[b][i]), 0)
        P = A["pasted"]
        label = "s vloženým odstavcem" if tag else "čtecí nástroj nad odstavcem"
        schemes[f"{label}, odpoví vždy"] = lambda i, cut: (judge(P[i], items[i]), cost(P[i]), 0)
        if tag:
            schemes[f"{label}, odpověď musí stát v odstavci"] = lambda i, cut: ((judge(P[i], items[i]) if found(P[i], items[i], 1) else "unknown"), cost(P[i]), 0)
            schemes[f"{label}, musí stát v odstavci a model si musí být jistý"] = lambda i, cut: ((judge(P[i], items[i]) if found(P[i], items[i], 1) and (cut is None or P[i]["mean_log"] >= cut) else "unknown"), cost(P[i]), P[i]["mean_log"])
        else:
            schemes[f"{label}, smí říct, že odpověď v odstavci není"] = lambda i, cut: ((judge(P[i], items[i]) if cut is None or P[i]["mean_log"] >= cut else "unknown"), cost(P[i]), P[i]["mean_log"])
        if tag and A["loop"]:
            def loop(i, cut):
                first, second = A["alone"][i], A["loop"][i]
                if found(first, items[i], 5):  # the memory agrees with the first answer: out, no second round
                    return judge(first, items[i]), cost(first), 0
                extra = cost(first) + (0 if second.get("same") and False else cost(second))
                return (judge(second, items[i]) if found(second, items[i], 1) else "unknown"), extra, 0
            schemes["smyčka: návrh, kontrola pamětí, druhé kolo, jinak nevím"] = loop
        for label, decide in schemes.items():
            cut = threshold(decide) if decide(next(iter(items)), None)[2] != 0 or "jistý" in label or "smí říct" in label else None
            got = {i: decide(i, cut) for i in items if items[i]["part"] == "test"}
            for half, keep in (("vše", None), ("odpověď v paměti je", True), ("odpověď v paměti není", False)):
                ids = [i for i in got if keep is None or items[i]["kept"] == keep]
                bins = np.array([[got[i][0] == b for b in ("right", "wrong", "unknown")] for i in ids])
                boot = bins[rng.integers(0, len(ids), (2000, len(ids)))].mean(1) * 100
                tokens = float(np.mean([got[i][1] for i in ids]))
                row = dict(model=name, megabytes=round(blocks["megabytes"]) if tag else None, way=label, questions=half, n=len(ids),
                           right=round(bins[:, 0].mean() * 100, 1), wrong=round(bins[:, 1].mean() * 100, 1), unknown=round(bins[:, 2].mean() * 100, 1),
                           wrong_low=round(float(np.percentile(boot[:, 1], 2.5)), 1), wrong_high=round(float(np.percentile(boot[:, 1], 97.5)), 1),
                           right_low=round(float(np.percentile(boot[:, 0], 2.5)), 1), right_high=round(float(np.percentile(boot[:, 0], 97.5)), 1),
                           tokens=round(tokens, 1), madds=round(tokens * blocks["blocks"] / 1e9, 2) if tag else None, threshold=None if cut is None else round(cut, 3))
                rows.append(row)
    pd.DataFrame(rows).to_csv(csv, index=False)
    print(pd.DataFrame(rows)[["model", "way", "questions", "right", "wrong", "unknown", "tokens"]].to_string())


def weights(out, name):
    """megabytes of the model and multiply-adds of its blocks per token"""
    import torch as t
    from transformers import AutoModelForCausalLM

    model = AutoModelForCausalLM.from_pretrained(name, dtype=t.bfloat16)
    total = sum(p.numel() for p in model.parameters())
    head = model.get_input_embeddings().weight.numel()
    json.dump(dict(megabytes=total * 2 / 1e6, blocks=total - head, head=head), open(f"{out}/weights_{name.replace('/', '_')}.json", "w"))


if __name__ == "__main__":
    kind = sys.argv[1]
    if kind == "build":
        build(sys.argv[2], sys.argv[3])
    elif kind == "answer":
        if not os.path.exists(f"{sys.argv[2]}/weights_{sys.argv[3].replace('/', '_')}.json"):
            weights(sys.argv[2], sys.argv[3])
        answer(*sys.argv[2:])
    elif kind == "reader":
        reader(sys.argv[2], sys.argv[3])
    else:
        table(sys.argv[2], sys.argv[3], sys.argv[4:])
