"""Series G13 on a graphics card: a pyramid whose levels were taught to say "I am sure / I am not" (adn/README.md, chapter 8).

Adopted and only carried out here (Self-REF, arXiv 2410.13284): a finished model is fine-tuned with small added weights
(LoRA) on its own answers; after the answer it emits one of two new signs, "sure" or "unsure"; a wrong answer is not
taught, only its "unsure".  The two signs are written here as a small output head on the state after the answer: the
certainty P(sure) / (P(sure) + P(unsure)) depends only on the difference of their two output rows, which is this head.
New and measured here: every level of one family of models from 0.5 to 14 billion weights gets this taught signal and is
put under tops of 14 to 110 billion weights whose answers are public records.  The table and the limits are made without
a card by adn/experiments/vetev/pyramid_trained.py.

Questions: MMLU, 14,042 test questions with four choices in 57 subjects.  Clean training: the test questions are cut into
two halves inside every subject; the model tuned on one half answers the other.  The 285 development questions go into
both trainings; the curve of learning is watched on validation questions, which are in neither.

    python g13.py data WORK [limit=N] [folder=DIR]       questions and halves (DIR: parquet files already on this machine)
    python g13.py base WORK NAME MODEL [keys]            the unmodified model: answers, scores, a head on its frozen state
    python g13.py tune WORK NAME MODEL fold=K [keys]     tuned on half K (and the development questions), answers the other half
"""
import json, math, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from g1 import add_lora, cast, load, settings  # noqa: E402

LETTERS, MAX_TOKENS, TAIL = "ABCD", 1536, 160


def text(it):
    c = it["choices"]
    return (f"The following are multiple choice questions (with answers) about {it['subject'].replace('_', ' ')}.\n\n"
            f"{it['question'].strip()}\nA. {c[0]}\nB. {c[1]}\nC. {c[2]}\nD. {c[3]}\nAnswer:")


def tail(it):
    """the end of the question as the public records keep it (they store the last characters of their prompt): the key
    that pairs our questions with theirs"""
    c = it["choices"]
    return " ".join(f"{it['question'].strip()}\nA. {c[0]}\nB. {c[1]}\nC. {c[2]}\nD. {c[3]}\nAnswer:".split())[-TAIL:]


def data(work, args):
    import pandas as pd

    c = settings(args, dict(limit=0, folder=""))
    items = []
    for split in ("test", "validation", "dev"):
        if c["folder"]:
            path = f"{c['folder']}/{split}.parquet"
        else:
            from huggingface_hub import hf_hub_download

            path = hf_hub_download("cais/mmlu", f"all/{split}-00000-of-00001.parquet", repo_type="dataset")
        rows = [dict(split=split, subject=str(r.subject), question=str(r.question), choices=[str(x) for x in r.choices], answer=int(r.answer), fold=-1)
                for r in pd.read_parquet(path).itertuples()]
        if c["limit"]:  # a small trial: questions spread over all subjects
            want = c["limit"] if split == "test" else max(8, c["limit"] // 4)
            rows = rows[:: max(1, len(rows) // want)][:want]
        items += rows
    rng = np.random.default_rng(13)
    for s in sorted({it["subject"] for it in items}):  # two halves inside every subject
        mine = [i for i, it in enumerate(items) if it["split"] == "test" and it["subject"] == s]
        for place, i in enumerate(rng.permutation(mine)):
            items[int(i)]["fold"] = place % 2
    json.dump(dict(items=items), open(f"{work}/g13data.json", "w"))
    test = [it for it in items if it["split"] == "test"]
    json.dump(dict(subject=[it["subject"] for it in test], tail=[tail(it) for it in test], gold=[it["answer"] for it in test], fold=[it["fold"] for it in test]),
              open(f"{work}/g13_questions.json", "w"))
    print("questions:", {s: sum(it["split"] == s for it in items) for s in ("test", "validation", "dev")}, "| halves of the test:",
          [sum(it["fold"] == k for it in items) for k in (0, 1)], "| subjects:", len({it["subject"] for it in test}), flush=True)


def encode(tok, items):
    tok.truncation_side = "left"  # a question that is too long keeps its end: the choices
    return [tok(text(it), truncation=True, max_length=MAX_TOKENS)["input_ids"] for it in items]


def letters(tok):
    ids = [tok.encode(" " + x, add_special_tokens=False) for x in LETTERS]
    assert all(len(i) == 1 for i in ids), ("a letter with a space in front is not one token here", ids)
    return [i[0] for i in ids]


def budget(model, train):
    """tokens in one batch (rows x the longest row), by the width of the model; a quarter of it when gradients are kept"""
    h = model.config.hidden_size
    whole = 24000 if h <= 1100 else 12000 if h <= 2100 else 8000 if h <= 2700 else 6000 if h <= 4200 else 4000
    return whole // 4 if train else whole


def batches(lengths, order, limit, most=64):
    out, cur, longest = [], [], 0
    for i in order:
        new = max(longest, lengths[i])
        if cur and (new * (len(cur) + 1) > limit or len(cur) >= most):
            out.append(cur)
            cur, new = [], lengths[i]
        cur.append(int(i))
        longest = new
    if cur:
        out.append(cur)
    return out


def states(model, tok, device, rows):
    """the state after the last layer at every place; rows are padded on the left, so the last place is the last token"""
    import torch as t

    width = max(len(r) for r in rows)
    ids, mask = t.full((len(rows), width), tok.pad_token_id), t.zeros((len(rows), width), dtype=t.long)
    for j, r in enumerate(rows):
        ids[j, width - len(r):], mask[j, width - len(r):] = t.tensor(r), 1
    with cast(device):
        return model.model(input_ids=ids.to(device), attention_mask=mask.to(device)).last_hidden_state


def auroc(score, good):
    """how often a right answer has a higher certainty than a wrong one (0.5: the certainty says nothing)"""
    score, good = np.asarray(score, float), np.asarray(good, bool)
    if good.all() or not good.any():
        return None
    order = score.argsort()
    rank = np.empty(len(score))
    rank[order] = np.arange(1, len(score) + 1)
    ordered = score[order]
    for v in np.unique(ordered[np.r_[False, np.diff(ordered) == 0]]):  # ties share their mean rank
        rank[score == v] = rank[score == v].mean()
    return round(float((rank[good].sum() - good.sum() * (good.sum() + 1) / 2) / (good.sum() * (~good).sum())), 4)


def margin(scores):
    ordered = np.sort(np.asarray(scores), 1)
    return ordered[:, -1] - ordered[:, -2]


def probe(state, right, split, fold, device):
    """A linear head on the frozen state that says whether the model's own answer is right.  Every test question gets the
    head fitted on the other half and the development questions; the strength of its penalty is chosen on the validation
    questions.  The model itself is not changed."""
    import torch as t
    import torch.nn.functional as F

    x = t.tensor(state.astype(np.float32), device=device)
    x = (x - x.mean(0)) / (x.std(0) + 1e-6)
    y = t.tensor(right.astype(np.float32), device=device)
    valid, out, chosen = split == "validation", np.full(len(right), np.nan, np.float32), []
    for k in (0, 1):
        train = t.tensor(((split == "test") & (fold == k)) | (split == "dev"), device=device)
        best = None
        for decay in (1.0, 0.1, 0.01, 0.001):
            w, b = t.zeros(x.shape[1], device=device, requires_grad=True), t.zeros(1, device=device, requires_grad=True)
            opt = t.optim.Adam([w, b], lr=0.01)
            for _ in range(400):
                loss = F.binary_cross_entropy_with_logits(x[train] @ w + b, y[train]) + decay * (w * w).sum()
                opt.zero_grad()
                loss.backward()
                opt.step()
            score = (x @ w + b).detach().cpu().numpy()
            seen = auroc(score[valid], right[valid]) or 0.5
            if best is None or seen > best[0]:
                best = (seen, decay, score)
        other = (split == "test") & (fold == 1 - k)
        out[other] = best[2][other]
        chosen.append(dict(fitted_on_half=k, penalty=best[1], validation_auroc=best[0]))
    return out, chosen


def base(work, name, model_name, args):
    import torch as t

    c = settings(args, dict(budget=0))
    items = json.load(open(f"{work}/g13data.json"))["items"]
    tok, model, device = load(model_name)
    model.eval()
    rows, let, began = encode(tok, items), letters(tok), time.time()
    lengths = [len(r) for r in rows]
    megabytes = sum(p.numel() for p in model.parameters()) * 16 / 8e6
    scores, state = np.zeros((len(rows), 4), np.float32), np.zeros((len(rows), model.config.hidden_size), np.float16)
    plan = batches(lengths, sorted(range(len(rows)), key=lambda i: -lengths[i]), c["budget"] or budget(model, False))  # longest first: too little memory shows at once
    with t.no_grad():
        for n, group in enumerate(plan):
            h = states(model, tok, device, [rows[i] for i in group])[:, -1]
            scores[group] = t.log_softmax(model.lm_head(h).float(), -1)[:, let].cpu().numpy()
            state[group] = h.float().cpu().numpy()
            if n % 50 == 0:
                print(time.strftime("%H:%M:%S"), "batch", n, "of", len(plan), flush=True)
    seconds = time.time() - began
    gold, split, fold = np.array([it["answer"] for it in items]), np.array([it["split"] for it in items]), np.array([it["fold"] for it in items])
    right = scores.argmax(1) == gold
    head, chosen = probe(state, right, split, fold, device)
    test = split == "test"
    result = dict(model=model_name, megabytes=round(megabytes, 1), seconds=round(seconds), tokens_mean=round(float(np.mean(lengths)), 1), tokens_longest=int(max(lengths)),
                  right_test=round(100 * float(right[test].mean()), 2), right_validation=round(100 * float(right[split == "validation"].mean()), 2),
                  auroc_margin_test=auroc(margin(scores)[test], right[test]), auroc_head_test=auroc(head[test], right[test]), head=chosen,
                  answer=[int(a) for a in scores.argmax(1)], scores=[[round(float(v), 4) for v in row] for row in scores],
                  head_score=[None if math.isnan(v) else round(float(v), 4) for v in head])
    json.dump(result, open(f"{work}/g13_base_{name}.json", "w"))
    print(f"{name} unmodified: right {result['right_test']} % of the test ({result['right_validation']} % of the validation) | how well the certainty sorts right from wrong: "
          f"margin {result['auroc_margin_test']}, head on the frozen state {result['auroc_head_test']} | {result['tokens_mean']} tokens a question | {seconds / 60:.1f} min", flush=True)


def tune(work, name, model_name, args):
    import torch as t
    import torch.nn as nn
    import torch.nn.functional as F

    c = settings(args, dict(fold=0, epochs=2.0, lr=1e-4, rank=8, seed=0, budget=0, watch=600, looks=6, rows=16))
    items = json.load(open(f"{work}/g13data.json"))["items"]
    own = np.array(json.load(open(f"{work}/g13_base_{name}.json"))["answer"])  # the unmodified model's own answers
    gold, split, fold = np.array([it["answer"] for it in items]), np.array([it["split"] for it in items]), np.array([it["fold"] for it in items])
    good = own == gold
    rng = np.random.default_rng(c["seed"])
    train = np.flatnonzero(((split == "test") & (fold == c["fold"])) | (split == "dev"))
    held = np.flatnonzero((split == "test") & (fold == 1 - c["fold"]))
    watch = np.sort(rng.permutation(np.flatnonzero(split == "validation"))[: c["watch"]])
    t.manual_seed(c["seed"])
    tok, model, device = load(model_name)
    megabytes = sum(p.numel() for p in model.parameters()) * 16 / 8e6
    add_lora(model, c["rank"])
    head = nn.Linear(model.config.hidden_size, 1).to(device)
    params = [p for p in model.parameters() if p.requires_grad] + list(head.parameters())
    opt = t.optim.AdamW(params, lr=c["lr"], weight_decay=0.0)
    rows, let = encode(tok, items), letters(tok)
    lengths = [len(r) for r in rows]
    letter = t.tensor(let, device=device)
    balance = float((1 - good[train].mean()) / max(good[train].mean(), 1e-6))  # "sure" and "unsure" weigh the same in the training

    def loss_of(group):
        h = states(model, tok, device, [rows[i] + [let[own[i]]] for i in group])
        fine = t.tensor(good[group], device=device)
        answer = F.cross_entropy(model.lm_head(h[:, -2]).float(), letter[t.tensor(own[group], device=device)], reduction="none")
        answer = (answer * fine).sum() / len(group)  # a wrong answer is not taught, only its "unsure"
        sign = head(h[:, -1].float()).squeeze(1)
        sure = F.binary_cross_entropy_with_logits(sign, fine.float(), weight=t.where(fine, balance, 1.0))
        return answer + sure

    def answer_all(idx):
        """answers of the tuned model, its certainty about them, and its certainty about the unmodified model's answers"""
        idx = np.asarray(idx)
        limit = c["budget"] or budget(model, False)
        scores, sure, sure_own = np.zeros((len(idx), 4), np.float32), np.zeros(len(idx), np.float32), np.zeros(len(idx), np.float32)
        model.eval()
        with t.no_grad():
            def signs(places, answers, into):
                for group in batches([lengths[idx[p]] for p in places], sorted(range(len(places)), key=lambda j: -lengths[idx[places[j]]]), limit):
                    here = [places[j] for j in group]
                    h = states(model, tok, device, [rows[idx[p]] + [let[answers[p]]] for p in here])[:, -1]
                    into[here] = t.sigmoid(head(h.float()).squeeze(1)).cpu().numpy()

            for group in batches([lengths[i] for i in idx], sorted(range(len(idx)), key=lambda j: -lengths[idx[j]]), limit):
                h = states(model, tok, device, [rows[idx[j]] for j in group])[:, -1]
                scores[group] = t.log_softmax(model.lm_head(h).float(), -1)[:, let].cpu().numpy()
            mine = scores.argmax(1)
            signs(list(range(len(idx))), mine, sure)
            sure_own[:] = sure
            differ = [p for p in range(len(idx)) if mine[p] != own[idx[p]]]
            if differ:
                signs(differ, own[idx], sure_own)
        model.train()
        return scores, sure, sure_own

    def look(step, seconds):
        scores, sure, _ = answer_all(watch)
        fine = scores.argmax(1) == gold[watch]
        row = dict(step=step, seconds=round(seconds), right=round(100 * float(fine.mean()), 1), auroc_sign=auroc(sure, fine), auroc_margin=auroc(margin(scores), fine))
        print(time.strftime("%H:%M:%S"), "curve", json.dumps(row), flush=True)
        return row

    plan = []
    for _ in range(math.ceil(c["epochs"])):  # rows of a like length go together; the batches come in a random order
        order = rng.permutation(train)
        groups = [g for k in range(0, len(order), 256) for g in batches(lengths, sorted(order[k : k + 256], key=lambda i: lengths[i]), c["budget"] or budget(model, True), most=c["rows"])]
        plan += [groups[j] for j in rng.permutation(len(groups))]
    plan = plan[: max(1, int(len(plan) * c["epochs"] / math.ceil(c["epochs"])))]
    accumulate = max(1, round(c["rows"] / (sum(len(g) for g in plan) / len(plan))))
    warm, parts, began = max(1, min(50 * accumulate, len(plan) // 10)), 1, time.time()
    curve, at = [look(0, 0)], {len(plan) * k // c["looks"] for k in range(1, c["looks"] + 1)}
    print(f"{name} half {c['fold']}: {len(train)} training questions (own answer right in {100 * good[train].mean():.1f} %), {len(plan)} batches, "
          f"weights change every {accumulate} batches, answers the other {len(held)} questions", flush=True)
    model.train()
    for s, group in enumerate(plan):
        rate = c["lr"] * min(1, (s + 1) / warm) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * s / len(plan))))
        for g in opt.param_groups:
            g["lr"] = rate
        todo, total = [group[k::parts] for k in range(parts) if group[k::parts]], 0.0
        while todo:
            piece = todo.pop()
            try:
                loss = loss_of(piece) * len(piece) / len(group)
                (loss / accumulate).backward()
                total += loss.item()
            except t.cuda.OutOfMemoryError:  # the card is too small for this batch: cut it, and the later ones too
                if len(piece) == 1:
                    raise
                opt.zero_grad(set_to_none=True)
                t.cuda.empty_cache()
                parts, todo = parts * 2, [group[k :: parts * 2] for k in range(parts * 2) if group[k :: parts * 2]]
                total = 0.0
                print("out of memory: batches are now cut into", parts, "parts", flush=True)
        if (s + 1) % accumulate == 0 or s + 1 == len(plan):
            t.nn.utils.clip_grad_norm_(params, 1.0)
            opt.step()
            opt.zero_grad(set_to_none=True)
        if s + 1 == 20:
            per = (time.time() - began) / 20
            print(f"{per:.2f} s a batch; the whole training is {len(plan)} batches = {len(plan) * per / 3600:.2f} h (without the looks at the curve)", flush=True)
        if (s + 1) % 100 == 0:
            print(time.strftime("%H:%M:%S"), "batch", s + 1, "of", len(plan), "loss", round(total, 4), flush=True)
        if s + 1 in at:
            curve.append(look(s + 1, time.time() - began))
    seconds = time.time() - began
    scores, sure, sure_own = answer_all(held)
    fine, plain = scores.argmax(1) == gold[held], good[held]
    result = dict(model=model_name, fold=c["fold"], config=c, megabytes=round(megabytes, 1), train_questions=int(len(train)), train_seconds=round(seconds), curve=curve,
                  right=round(100 * float(fine.mean()), 2), right_unmodified=round(100 * float(plain.mean()), 2),
                  auroc_sign=auroc(sure, fine), auroc_margin=auroc(margin(scores), fine), auroc_sign_on_unmodified_answers=auroc(sure_own, plain),
                  index=[int(i) for i in held], scores=[[round(float(v), 4) for v in row] for row in scores],
                  sure=[round(float(v), 4) for v in sure], sure_own=[round(float(v), 4) for v in sure_own])
    json.dump(result, open(f"{work}/g13_tune_{name}_{c['fold']}.json", "w"))
    print(f"{name} tuned on half {c['fold']}: right {result['right']} % (unmodified {result['right_unmodified']} %) | how well the certainty sorts right from wrong: "
          f"taught sign {result['auroc_sign']}, margin of the tuned model {result['auroc_margin']}, taught sign on the unmodified answers "
          f"{result['auroc_sign_on_unmodified_answers']} | training {seconds / 60:.1f} min", flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "data":
        data(sys.argv[2], sys.argv[3:])
    elif sys.argv[1] == "base":
        base(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    elif sys.argv[1] == "tune":
        tune(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        raise SystemExit(__doc__)
