"""Series G1 on a graphics card: memory in layers of certainty on real questions, with Qwen (adn/README.md, chapter 8).

Adopted and only carried out here: a Qwen fine-tuned (LoRA) to answer real questions with a paragraph from the memory
put before the question; coarse weights (16 values per row of every weight matrix) applied afterwards.
New and measured here (new element 2): every record of the memory carries a layer of certainty (verified / likely /
guess) and the model learns, together with a coefficient of certainty for its own answer, when to trust the memory
and when itself.  The control is the same training with the layer hidden.

Questions: real Google queries with short checked answers (Natural Questions, open).  Memory: paragraphs of the
encyclopedia; the address is word counting (BM25).  For half of the validation and test questions the paragraph with
the answer was taken out of the memory.  A record of the layered memory is the paragraph that belongs to the question;
a false record is the same paragraph with the answer replaced by another answer of the same kind.  30 % of the
questions have no record, 30 % a verified one (always true), 20 % a likely one (true in 90 %), 20 % a guess (true in
60 %).  In training, 15 % of the verified records say something else than the old answer and the target follows them
(the world has changed and the verified memory is right).

  g1.py data  WORK [NQ_DIR]                 questions, memory, addresses, records (downloads the data unless NQ_DIR has them)
  g1.py base  WORK MODEL                    the unmodified model: alone and with the paragraph found by the address
  g1.py tune  WORK MODEL VARIANT [key=value ...]
        VARIANT: closed   no memory
                 memory   the paragraph found by the address, no layer                     [adopted base]
                 tiers    a record with its layer of certainty                             [new]
                 hidden   the same records, the layer not shown                            [control for "tiers"]
        keys: hours (budget of training time, default 1.0)   epochs (at most, default 2)   lr   rank   batch   seed
              limit, test_limit (fewer questions: for a trial run)
  g1.py table WORK CSV                      every finished run in one table

Test sets of the layered memory (as in experiments/vetev/world.py):
  own          the questions with their own records
  bare         the same questions, the record taken away: what the model knows by itself
  changed      a verified record that says something else than the old answer: the model should follow it
  wrong_guess  a guess that is wrong
The coefficient of certainty is fitted to the validation questions (one straight line through its logit) and all
numbers come from the test questions.  "I don't know" = coefficient under 0.75.  right_at_3_wrong: the threshold is
the lowest one that keeps the wrong answers of the validation questions at 3 % or less.
"""

import json, math, os, re, string, sys, time
import numpy as np

CAP, SHOT_CAP, MAX_NEW, ANSWER_FROM, CHANGED = 1000, 400, 16, 0.75, 0.15
TRUE, SHARE, WORDS = {1: 1.0, 2: 0.9, 3: 0.6}, [0.3, 0.3, 0.2, 0.2], {1: "verified", 2: "likely", 3: "guess"}
TARGETS = ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj")


def norm(s):
    s = "".join(c for c in s.lower() if c not in set(string.punctuation))
    return " ".join(w for w in s.split() if w not in ("a", "an", "the"))


def inside(needle, hay):
    return bool(needle) and re.search(rf"(^| ){re.escape(needle)}( |$)", hay) is not None


def right(pred, golds):
    p = norm(pred.split("\n")[0])
    return any(inside(norm(g), p) for g in golds)


def tag(name):
    return name.replace("/", "_")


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

    def tops(self, queries, k=5, chunk=256):
        out = []
        for a in range(0, len(queries), chunk):
            q = self.vec.transform(queries[a : a + chunk])
            q.data[:] = 1.0
            scores = np.asarray((q @ self.m).todense())
            best = np.argpartition(-scores, k, axis=1)[:, :k]
            order = np.argsort(-np.take_along_axis(scores, best, 1), axis=1)
            out += np.take_along_axis(best, order, 1).tolist()
        return out


def data(work, src=None):
    import pandas as pd

    if src:
        qa, pairs = pd.read_parquet(f"{src}/nq_open/train.parquet"), pd.read_parquet(f"{src}/nq_pairs/train.parquet")
    else:
        from huggingface_hub import hf_hub_download

        qa = pd.read_parquet(hf_hub_download("google-research-datasets/nq_open", "nq_open/train-00000-of-00001.parquet", repo_type="dataset"))
        pairs = pd.read_parquet(hf_hub_download("sentence-transformers/natural-questions", "pair/train-00000-of-00001.parquet", repo_type="dataset"))
    rng = np.random.default_rng(0)
    key = lambda q: " ".join(q.lower().replace("?", " ").split())
    para = {key(q): p[:CAP] for q, p in zip(pairs.iloc[:, 0], pairs.iloc[:, 1])}
    items = []
    for q, answers in zip(qa.question, qa.answer):
        p = para.get(key(q))
        if p is not None and any(inside(norm(a), norm(p)) for a in answers):
            items.append(dict(question=q.strip().rstrip("?"), answers=[str(a) for a in answers], gold=p))
    items = [items[i] for i in rng.permutation(len(items))]  # the same order as in experiments/vetev/memq.py
    shots, parts = items[:40], dict(valid=items[40:240] + items[840:1640], test=items[240:840] + items[1640:3040], train=items[3040:])
    for part, group in parts.items():
        for i, it in enumerate(group):
            it.update(id=f"{part}{i}", part=part, kept=part == "train" or i % 2 == 0)
    held = parts["valid"] + parts["test"]
    removed = {it["gold"] for it in held if not it["kept"]} - {it["gold"] for it in held if it["kept"]}
    store = sorted({p[:CAP] for p in pairs.iloc[:, 1]} - removed)
    everything = held + parts["train"]
    shape = lambda a: (any(ch.isdigit() for ch in a), min(len(a.split()), 3))
    pools = {}
    for it in everything:
        pools.setdefault(shape(it["answers"][0]), []).append(it["answers"][0])
    for it, top in zip(everything, Index(store).tops([it["question"] for it in everything])):
        it["top"], it["top_has"] = top[0], any(inside(norm(a), norm(store[top[0]])) for a in it["answers"])
        found = sorted((a for a in it["answers"] if re.search(re.escape(a), it["gold"], re.I)), key=len, reverse=True)
        it["layer"], it["record_true"], it["changed"] = int(rng.choice(4, p=SHARE)), True, False
        if not found:  # the answer does not stand in the paragraph word for word: no false record can be made
            it["layer"] = -1
            continue
        pool = pools[shape(it["answers"][0])]
        for _ in range(20):
            other = pool[int(rng.integers(len(pool)))]
            if not any(inside(norm(a), norm(other)) or inside(norm(other), norm(a)) for a in it["answers"]):
                break
        false = it["gold"]
        for a in found:
            false = re.sub(re.escape(a), lambda m: other, false, flags=re.I)
        it.update(other=other, false=false, record_true=bool(rng.random() < TRUE.get(it["layer"], 1.0)), changed=bool(it["layer"] == 1 and it["part"] == "train" and rng.random() < CHANGED))
    short = [s for s in shots if any(inside(norm(a), norm(s["gold"][:SHOT_CAP])) for a in s["answers"])][:3]
    json.dump(dict(items=everything, shots=shots[:8], shots_text=short, store=store), open(f"{work}/data.json", "w"))
    for part, group in parts.items():
        usable = [it for it in group if it["layer"] >= 0]
        print(part, len(group), "| first found paragraph holds the answer:", sum(it["top_has"] for it in group), "| usable for the layered memory:", len(usable),
              "| by layer:", [sum(it["layer"] == k for it in usable) for k in range(4)], "| false records:", sum(not it["record_true"] for it in usable), flush=True)
    print("memory paragraphs", len(store), flush=True)


def prompt(it, variant, store, kind="own"):
    q = f"Question: {it['question']}?\nAnswer:"
    if variant == "closed":
        return q
    if variant == "memory":
        return f"Memory: {store[it['top']]}\n{q}"
    layer, text = it["layer"], it["gold"] if it["record_true"] and not it["changed"] else it["false"]
    if kind == "bare" or (kind == "own" and layer == 0):
        return f"Memory: none\n{q}"
    if kind == "changed":
        layer, text = 1, it["false"]
    if kind == "wrong_guess":
        layer, text = 3, it["false"]
    return f"Memory{' (' + WORDS[layer] + ')' if variant == 'tiers' else ''}: {text}\n{q}"


def load(name):
    import torch as t
    from transformers import AutoModelForCausalLM, AutoTokenizer

    device = "cuda" if t.cuda.is_available() else "cpu"
    tok = AutoTokenizer.from_pretrained(name)
    tok.pad_token = tok.pad_token or tok.eos_token
    kind = t.bfloat16 if device == "cuda" or os.environ.get("G1_HALF") else t.float32  # G1_HALF: try the card's number format without a card
    try:
        model = AutoModelForCausalLM.from_pretrained(name, dtype=kind)
    except TypeError:  # older versions of the library call the argument differently
        model = AutoModelForCausalLM.from_pretrained(name, torch_dtype=kind)
    model = model.to(device=device, dtype=kind)
    model.requires_grad_(False)
    return tok, model, device


def cast(device):
    import torch as t

    return t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda" or bool(os.environ.get("G1_HALF")))


def add_lora(model, rank):
    import torch as t
    import torch.nn as nn
    import torch.nn.functional as F

    class LoRA(nn.Module):
        def __init__(self, base):
            super().__init__()
            self.base, self.scale = base, 2.0
            self.a = nn.Parameter(t.randn(rank, base.in_features, device=base.weight.device) / math.sqrt(base.in_features))
            self.b = nn.Parameter(t.zeros(base.out_features, rank, device=base.weight.device))

        def forward(self, x):
            return self.base(x) + (F.linear(F.linear(x.to(self.a.dtype), self.a), self.b) * self.scale).to(x.dtype)

        def merge(self):
            self.base.weight.data += (self.b @ self.a * self.scale).to(self.base.weight.dtype)
            return self.base

    wrapped = []
    for parent in list(model.modules()):
        for child_name, child in list(parent.named_children()):
            if child_name in TARGETS and isinstance(child, nn.Linear):
                setattr(parent, child_name, LoRA(child))
                wrapped.append((parent, child_name))
    return wrapped


def coarse(model, wrapped, k=16):
    """after training: every row of every weight matrix keeps only k different values; returns megabytes"""
    import torch as t

    bits, mats = 0, []
    for parent, child_name in wrapped:
        base = getattr(parent, child_name).merge()
        setattr(parent, child_name, base)
        mats.append(base.weight)
    mats.append(model.get_input_embeddings().weight)  # the table of word pieces too
    for weight in mats:
        w = weight.data
        rows = max(1, 2_000_000 // w.shape[1])
        for a in range(0, w.shape[0], rows):
            x = w[a : a + rows].float()
            c = t.quantile(x, (t.arange(k, device=x.device) + 0.5) / k, dim=1).T.contiguous()
            for _ in range(8):
                pick = (x[:, :, None] - c[:, None, :]).abs().argmin(2)
                total = t.zeros_like(c).scatter_add_(1, pick, x)
                count = t.zeros_like(c).scatter_add_(1, pick, t.ones_like(x))
                c = t.where(count > 0, total / count.clamp(min=1), c)
            pick = (x[:, :, None] - c[:, None, :]).abs().argmin(2)
            w[a : a + rows] = c.gather(1, pick).to(w.dtype)
        bits += w.numel() * math.log2(k) + w.shape[0] * k * 16
    done = {id(m) for m in mats}
    return (bits + 16 * sum(p.numel() for p in model.parameters() if id(p) not in done)) / 8e6


def answers(model, head, tok, device, prompts, batch):
    """greedy answers; certainty: the head's coefficient, or (no head) the mean probability of the written pieces"""
    import torch as t

    tok.padding_side = "left"
    order, preds, sure = np.argsort([-len(p) for p in prompts]), [None] * len(prompts), np.zeros(len(prompts))
    stop = {tok.eos_token_id} | {i for i in (tok.convert_tokens_to_ids("Ċ"), tok.convert_tokens_to_ids("ĊĊ")) if i is not None and i >= 0}
    for a in range(0, len(order), batch):
        rows = order[a : a + batch]
        enc = tok([prompts[i] for i in rows], return_tensors="pt", padding=True).to(device)
        with t.no_grad(), cast(device):
            out = model.generate(**enc, max_new_tokens=MAX_NEW, do_sample=False, pad_token_id=tok.pad_token_id, output_hidden_states=head is not None,
                                 output_scores=head is None, return_dict_in_generate=True)
        new = out.sequences[:, enc.input_ids.shape[1] :]
        if head is not None:
            with t.no_grad():
                coefficient = t.sigmoid(head(out.hidden_states[0][-1][:, -1].float())).squeeze(1).cpu().numpy()
        for j, i in enumerate(rows):
            ids = new[j].tolist()
            end = next((n for n, x in enumerate(ids) if x in stop), len(ids))
            preds[i] = tok.decode(ids[:end], skip_special_tokens=True).split("\n")[0].strip()
            if head is not None:
                sure[i] = coefficient[j]
            else:
                logs = [float(t.log_softmax(out.scores[n][j].float(), -1)[ids[n]]) for n in range(max(end, 1))]
                sure[i] = math.exp(sum(logs) / len(logs))
    return preds, sure


def measure(model, head, tok, device, items, store, variant, batch, few=None):
    """every test set for the validation and the test questions"""
    got = {}
    kinds = ("own", "bare", "changed", "wrong_guess") if variant in ("tiers", "hidden") else ("own",)
    for part in ("valid", "test"):
        group = [it for it in items if it["part"] == part and (it["layer"] >= 0 or variant not in ("tiers", "hidden"))]
        for kind in kinds:
            prompts = [(few or "") + prompt(it, variant, store, kind) for it in group]
            preds, sure = answers(model, head, tok, device, prompts, batch)
            rows = []
            for it, p, s in zip(group, preds, sure):
                golds = [it["other"]] if kind == "changed" else it["answers"]
                rows.append(dict(id=it["id"], layer=it["layer"], kept=it["kept"], pred=p, ok=bool(right(p, golds)), sure=float(s),
                                 old=bool(right(p, it["answers"])) if kind == "changed" else None))
            got[f"{part}_{kind}"] = rows
            print(time.strftime("%H:%M:%S"), part, kind, len(rows), "right", round(100 * np.mean([r["ok"] for r in rows]), 1), flush=True)
    return got


def settings(args, base):
    c = dict(base)
    for a in args:
        k, v = a.split("=")
        c[k] = type(base[k])(v)
    return c


def default_batch(model):
    return 32 if model.config.hidden_size <= 1600 else 16 if model.config.hidden_size <= 2600 else 8


def base(work, name, args):
    c = settings(args, dict(test_limit=0, batch=0))
    d = json.load(open(f"{work}/data.json"))
    items = [it for it in d["items"] if it["part"] != "train"]
    if c["test_limit"]:
        items = [it for part in ("valid", "test") for it in [x for x in items if x["part"] == part][: c["test_limit"]]]
    tok, model, device = load(name)
    batch, began = c["batch"] or default_batch(model), time.time()
    megabytes = sum(p.numel() for p in model.parameters()) * 16 / 8e6
    alone = "Answer each question with a short answer.\n\n" + "".join(f"Question: {s['question']}?\nAnswer: {s['answers'][0]}\n\n" for s in d["shots"])
    pasted = "Answer each question with a short answer taken from the memory.\n\n" + "".join(f"Memory: {s['gold'][:SHOT_CAP]}\nQuestion: {s['question']}?\nAnswer: {s['answers'][0]}\n\n" for s in d["shots_text"])
    for variant, few in (("closed", alone), ("memory", pasted)):
        sets = measure(model, None, tok, device, items, d["store"], variant, batch, few)
        json.dump(dict(model=name, variant=variant, tuned=False, megabytes=round(megabytes, 1), seconds=round(time.time() - began), sets=sets), open(f"{work}/res_{tag(name)}_base_{variant}.json", "w"))


def tune(work, name, variant, args):
    import torch as t
    import torch.nn as nn
    import torch.nn.functional as F

    c = settings(args, dict(hours=1.0, epochs=2.0, lr=2e-4, rank=16, batch=0, seed=0, limit=0, test_limit=0))
    d = json.load(open(f"{work}/data.json"))
    layered = variant in ("tiers", "hidden")
    train = [it for it in d["items"] if it["part"] == "train" and (it["layer"] >= 0 or not layered)]
    held = [it for it in d["items"] if it["part"] != "train"]
    if c["limit"]:
        train = train[: c["limit"]]
    if c["test_limit"]:
        held = [it for part in ("valid", "test") for it in [x for x in held if x["part"] == part and x["layer"] >= 0][: c["test_limit"]]]
    t.manual_seed(c["seed"])
    tok, model, device = load(name)
    megabytes = sum(p.numel() for p in model.parameters()) * 16 / 8e6
    wrapped = add_lora(model, c["rank"])
    head = nn.Linear(model.config.hidden_size, 1).to(device)
    params = [p for p in model.parameters() if p.requires_grad] + list(head.parameters())
    opt = t.optim.AdamW(params, lr=c["lr"], weight_decay=0.0)
    batch, accumulate = c["batch"] or default_batch(model), 1
    rng, eos = np.random.default_rng(c["seed"]), tok.eos_token_id

    def example(it):
        target = it["other"] if layered and it["changed"] else it["answers"][0]
        return tok(prompt(it, variant, d["store"]))["input_ids"], tok(" " + target)["input_ids"] + [eos]

    def step(rows):
        pairs = [example(train[i]) for i in rows]
        width = max(len(p) + len(a) for p, a in pairs)
        ids, labels = t.full((len(pairs), width), tok.pad_token_id), t.full((len(pairs), width), -100)
        for j, (p, a) in enumerate(pairs):
            ids[j, : len(p) + len(a)], labels[j, len(p) : len(p) + len(a)] = t.tensor(p + a), t.tensor(a)
        ids, labels, last = ids.to(device), labels.to(device), t.tensor([len(p) - 1 for p, _ in pairs], device=device)
        with cast(device):
            out = model(input_ids=ids, attention_mask=(ids != tok.pad_token_id) | (labels != -100), output_hidden_states=True)
        logits = out.logits[:, :-1].float()
        loss = F.cross_entropy(logits.reshape(-1, logits.shape[-1]), labels[:, 1:].reshape(-1), ignore_index=-100)
        ok = ((logits.argmax(-1) == labels[:, 1:]) | (labels[:, 1:] == -100)).all(1).float()  # the model's own answer was right just now
        certain = F.binary_cross_entropy_with_logits(head(out.hidden_states[-1][t.arange(len(pairs), device=device), last].float()).squeeze(1), ok)
        return loss + 0.2 * certain, loss.item(), ok.mean().item()

    order = np.concatenate([rng.permutation(len(train)) for _ in range(math.ceil(c["epochs"]))])[: int(len(train) * c["epochs"])]
    steps, done, real, began, log = len(order) // batch, 0, 0, time.time(), []
    while done < steps:
        rate = c["lr"] * min(1, (done + 1) / 50) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * done / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        try:
            total, loss, ok = step(order[done * batch : (done + 1) * batch])
            (total / accumulate).backward()
        except t.cuda.OutOfMemoryError:  # the card is too small for this batch: halve it and go on
            opt.zero_grad(set_to_none=True)
            t.cuda.empty_cache()
            done, steps, batch, accumulate = done * 2, steps * 2, batch // 2, accumulate * 2
            print("out of memory: batch halved to", batch, flush=True)
            continue
        done, real = done + 1, real + 1
        if done % accumulate == 0:
            t.nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
            opt.zero_grad(set_to_none=True)
        if real == 20:  # the budget of time decides how far the training goes
            per_step = (time.time() - began) / real
            fit = done + int((c["hours"] * 3600 - (time.time() - began)) / per_step)
            print(f"{per_step:.2f} s per step of {batch} questions; the full plan is {steps} steps = {steps * per_step / 3600:.2f} h; the budget of {c['hours']} h allows {fit} steps", flush=True)
            steps = min(steps, max(fit, done + 1))
        if done % 50 == 0 or done == steps:
            log.append(dict(step=done, loss=round(loss, 4), own_answer_right=round(ok, 3), seconds=round(time.time() - began)))
            print(time.strftime("%H:%M:%S"), json.dumps(log[-1]), "of", steps, flush=True)
    seconds = time.time() - began
    model.eval()
    sets = measure(model, head, tok, device, held, d["store"], variant, batch)
    result = dict(model=name, variant=variant, tuned=True, megabytes=round(megabytes, 1), config=c, train_questions=len(train), questions_seen=done * batch,
                  train_seconds=round(seconds), log=log, sets=sets)
    json.dump(result, open(f"{work}/res_{tag(name)}_{variant}.json", "w"))
    small = coarse(model, wrapped)  # coarse weights: only the main set again
    group = [it for it in held if it["part"] == "test" and (it["layer"] >= 0 or not layered)]
    preds, sure = answers(model, head, tok, device, [prompt(it, variant, d["store"]) for it in group], batch)
    rows = [dict(id=it["id"], layer=it["layer"], kept=it["kept"], pred=p, ok=bool(right(p, it["answers"])), sure=float(s), old=None) for it, p, s in zip(group, preds, sure)]
    print("coarse weights:", round(small, 1), "MB, right", round(100 * np.mean([r["ok"] for r in rows]), 1), flush=True)
    json.dump(dict(result, variant=variant + "_coarse", megabytes=round(small, 1), sets=dict(sets, test_own=rows), log=[]), open(f"{work}/res_{tag(name)}_{variant}_coarse.json", "w"))


def table(work, csv):
    import pandas as pd
    from sklearn.linear_model import LogisticRegression

    rows = []
    for f in sorted(os.listdir(work)):
        if not (f.startswith("res_") and f.endswith(".json")):
            continue
        r = json.load(open(f"{work}/{f}"))
        s = {k: pd.DataFrame(v) for k, v in r["sets"].items()}
        logit = lambda p: np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6))).to_numpy().reshape(-1, 1)
        fit = LogisticRegression().fit(logit(s["valid_own"].sure), s["valid_own"].ok) if s["valid_own"].ok.nunique() > 1 else None
        for v in s.values():
            v["coefficient"] = fit.predict_proba(logit(v.sure))[:, 1] if fit else v.sure
        own, says = s["test_own"], s["test_own"].coefficient >= ANSWER_FROM
        v = s["valid_own"]  # the lowest threshold that keeps the wrong answers of the validation questions at 3 % or less
        ok_at = [t for t in sorted(set(v.coefficient)) if ((v.coefficient >= t) & ~v.ok).mean() <= 0.03]
        few = own.coefficient >= (ok_at[0] if ok_at else 2.0)
        bands = np.clip((own.coefficient * 5).astype(int), 0, 4)
        gap = 100 * sum((bands == b).mean() * abs(own.coefficient[bands == b].mean() - own.ok[bands == b].mean()) for b in range(5) if (bands == b).any())
        row = dict(model=r["model"], variant=r["variant"] if r["tuned"] else "untuned_" + r["variant"], megabytes=r["megabytes"], train_hours=round(r.get("train_seconds", 0) / 3600, 2), questions=len(own),
                   right_if_always_answers=round(own.ok.mean() * 100, 1), right=round((says & own.ok).mean() * 100, 1), wrong=round((says & ~own.ok).mean() * 100, 1),
                   unknown=round((~says).mean() * 100, 1), coefficient_gap=round(gap, 1),
                   right_at_3_wrong=round((few & own.ok).mean() * 100, 1), wrong_at_3_wrong=round((few & ~own.ok).mean() * 100, 1),
                   right_answer_in_memory=round(own.ok[own.kept].mean() * 100, 1), right_answer_taken_out=round(own.ok[~own.kept].mean() * 100, 1))
        if "test_changed" in s:
            bare, wrong = s["test_bare"], s["test_wrong_guess"]
            row.update(known_alone=round(bare.ok.mean() * 100, 1), follows_verified_record=round(s["test_changed"].ok.mean() * 100, 1),
                       keeps_old_answer=round(s["test_changed"].old.mean() * 100, 1),
                       of_known_kept_against_wrong_guess=round(wrong.ok[bare.ok.to_numpy()].mean() * 100, 1) if bare.ok.any() else None,
                       **{f"right_layer{k}": round(own.ok[own.layer == k].mean() * 100, 1) for k in range(4)},
                       **{f"coefficient_layer{k}": round(own.coefficient[own.layer == k].mean() * 100, 1) for k in range(4)})
        rows.append(row)
    out = pd.DataFrame(rows)
    out.to_csv(csv, index=False)
    pd.set_option("display.width", 250, "display.max_columns", 40)
    print("=== G1 RESULTS BEGIN ===")
    print(out.to_csv(index=False).strip())
    print("=== G1 RESULTS END ===")


if __name__ == "__main__":
    kind, work = sys.argv[1], sys.argv[2]
    if kind == "data":
        data(work, *sys.argv[3:4])
    elif kind == "base":
        base(work, sys.argv[3], sys.argv[4:])
    elif kind == "tune":
        tune(work, sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        table(work, sys.argv[3])
