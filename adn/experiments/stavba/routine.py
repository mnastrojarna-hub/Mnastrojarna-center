"""Routine work: experience instead of computing (a small core with a memory of solved cases against a bigger model).

Tasks (the kind of sorting an office system does all day):
  news      a news item into one of four classes (AG News: World, Sports, Business, Science/Technology)
  spam      an e-mail: spam or a normal e-mail (Enron)
  requests  a customer's message into one of 77 kinds of request (Banking77)
Rows:
  alone     a model answers from the instruction only (no examples); the class whose word gets the highest score.
            "evened" = the scores are first evened out so that no class word is preferred on average over the test
            items (needs no right answers; contextual calibration, arXiv:2102.09690).  Not for "requests" (77 names).
  memory    the model only reads the item; the direction vector it has at the moment it would answer is the address
            into a memory of N solved items (their vectors and classes).  The 16 nearest stored cases vote.
            Nothing in the model is trained.  "short 64" = the address cut to 64 numbers (principal directions of
            the store).  A model gets a memory when its name ends with @N (N = the most cases it is given).
  reader    a learned reader of the direction vector instead of the vote: a linear layer (classes x width) fitted on
            the same N solved cases (logistic regression on the whole vector).  The core itself is still not trained.
  pyramid   the memory answers when at least A of the 16 nearest cases agree; the other items go to the last model
            (its evened answer; for "requests" its own memory answer)
  taught    as memory, but nobody gave the right classes of the stored cases: the last model answered them (evened)
            and its answers are stored.  The small core learns the routine from the big model, with no human labels.
Bills: multiply-adds per item relative to the last model alone: the model's blocks for every token of the item, its
output layer once per item and only in the rows "alone" (reading the direction vector needs none), the search
N x numbers of the address once per item, the reader classes x width.  Attention over the tokens, padding and sorting
are not counted; time and memory of a running program are measured by speed.py.  (Until the review of 1 January 2027
the output layer was charged for every token; rebill.py recomputed the tables.)  Megabytes of the model (with the
table of weights if given) + the memory (2 bytes per number of an address + 1 byte for the class).

Usage: routine.py TASK DATA_DIR TASK_DIR OUT_CSV WORK_DIR N_TEST N[,N...] MODEL[=K:KIND][@N] [...]
"""

import csv, os, sys, time
import numpy as np
import pandas as pd
import torch as t
import adnr, weight_table

NEAR = 16


def shuffled(frame, n, seed=0):
    return frame.sample(frac=1, random_state=seed).head(n)


def load_task(task, folder, raw=False):
    """-> the class words (None when the classes have no single word) and items(name, n) -> prompts, classes.
    raw: the bare text of the item without the instruction around it (for models that only read)."""
    if task == "news":
        words = [" World", " Sports", " Business", " Science"]
        prompt = "{}" if raw else "Classify the news article as World, Sports, Business or Science.\n\nArticle: {}\nCategory:"

        def items(name, n):
            rows = shuffled(pd.read_csv(f"{folder}/{name}.csv", header=None), n)
            return [prompt.format(f"{a} {b}") for a, b in zip(rows[1], rows[2])], rows[0].to_numpy() - 1
    elif task == "spam":
        words = [" Normal", " Spam"]
        prompt = "{}" if raw else "Is this e-mail spam or a normal e-mail?\n\nE-mail: {}\nAnswer (Spam or Normal):"

        def items(name, n):
            rows = shuffled(pd.read_json(f"{folder}/{name}.jsonl", lines=True), n)
            return [prompt.format(" ".join(f"{a} {b}".split())[:400]) for a, b in zip(rows["subject"], rows["message"])], rows["label"].to_numpy()
    elif task == "requests":
        words = None
        prompt = "{}" if raw else "Customer message: {}\nKind of request:"

        def items(name, n):
            rows = shuffled(pd.read_parquet(f"{folder}/{name}-00000-of-00001.parquet"), n)
            return [prompt.format(x) for x in rows["text"]], rows["label"].to_numpy()
    return words, items


def load(spec, data, work):
    name, _, table = spec.partition("=")
    tok, model = adnr.load(name)
    stored, madds, blocks = adnr.bill(model)
    megabytes = stored * 16 / 8e6
    if table:
        k, kind = table.split(":")
        where = f"{work}/{name.split('/')[-1]}"
        os.makedirs(where, exist_ok=True)
        megabytes = weight_table.apply(model, tok, data, k, kind, where) * stored / 8e6
    return tok, model, blocks, madds - blocks, megabytes


def read(tok, model, prompts, answer=None):
    """-> the direction vector at the last position (items x width), the probabilities of the class words `answer` if given, tokens per item."""
    seqs = [tok.encode(p) for p in prompts]
    vec, probs = [None] * len(seqs), None
    if answer:
        words = t.tensor([tok.encode(w, add_special_tokens=False)[0] for w in answer])
        assert len(set(words.tolist())) == len(answer)
        probs = np.zeros((len(seqs), len(answer)), dtype=np.float32)
    with t.inference_mode():
        for idx, x, n in adnr.batches(seqs, 16, tok.pad_token_id or 0):
            h = model.model(input_ids=x, attention_mask=(t.arange(x.shape[1])[None] < n[:, None]).long()).last_hidden_state[t.arange(len(idx)), n - 1]
            if answer:
                p = model.lm_head(h)[:, words].float().softmax(-1).numpy()
            for r, i in enumerate(idx):
                vec[i] = h[r].float()
                if answer:
                    probs[i] = p[r]
    return t.stack(vec), probs, float(np.mean([len(s) for s in seqs]))


def vote(keys, labels, queries, classes):
    """-> the class the nearest stored cases vote for and how many of them agree."""
    a, b = keys / keys.norm(dim=1, keepdim=True), queries / queries.norm(dim=1, keepdim=True)
    near = (b @ a.T).topk(min(NEAR, len(a)), dim=1).indices.numpy()
    votes = np.stack([(labels[near] == c).sum(1) for c in range(classes)], 1)
    return votes.argmax(1), votes.max(1)


def reader(keys, labels, queries):
    """-> the classes a linear reader fitted on the stored cases gives to the queries."""
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    return make_pipeline(StandardScaler(), LogisticRegression(max_iter=300)).fit(keys.numpy(), labels).predict(queries.numpy())


def ci(acc):
    return round(196 * acc.std(ddof=1) / np.sqrt(len(acc)), 2)


if __name__ == "__main__":
    task, data, folder, out, work, n_test = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], int(sys.argv[6])
    sizes = [int(x) for x in sys.argv[7].split(",")]
    WORDS, items = load_task(task, folder)
    test, test_y = items("test", n_test)
    store, store_y = items("train", max(sizes))
    classes = int(max(store_y.max(), test_y.max())) + 1
    rows, cores, last = [], [], None
    for spec in sys.argv[8:]:
        spec, _, most = spec.partition("@")
        start = time.time()
        tok, model, blocks, head, megabytes = load(spec, data, work)
        vec, probs, tokens = read(tok, model, test, WORDS)
        cost = blocks * tokens                                        # reading one item; the output layer is added where it is used
        last = dict(spec=spec, cost=cost + head, megabytes=megabytes)
        if WORDS:
            evened = np.log(probs + 1e-9) - np.log(probs + 1e-9).mean(0)
            last["answer"] = evened.argmax(1)
            for label, choice in (("alone", probs.argmax(1)), ("alone, evened", evened.argmax(1))):
                acc = choice == test_y
                rows.append([task, spec, label, "", round(megabytes, 1), n_test, round(100 * acc.mean(), 2), ci(acc), cost + head, "",
                             "answers per class " + " ".join(str(int((choice == c).sum())) for c in range(classes)), round(time.time() - start)])
                print(*rows[-1], f"tokens per item {tokens:.0f}", flush=True)
        if most:
            keys, store_probs, _ = read(tok, model, store[: int(most)], WORDS)
            if WORDS:
                last["taught"] = (np.log(store_probs + 1e-9) - np.log(store_probs + 1e-9).mean(0)).argmax(1)
            core = dict(spec=spec, cost=cost, megabytes=megabytes, found=[], keys=keys, vec=vec)
            for n in [n for n in sizes if n <= int(most)]:
                k, y = keys[:n], store_y[:n]
                mean = k.mean(0)
                turn = t.linalg.eigh(((k - mean).T @ (k - mean)) / n)[1].flip(1)
                for label, r in (("whole vector", k.shape[1]), ("short 64", 64)):
                    if label == "short 64" and r > min(n, k.shape[1]):
                        continue
                    cut = (lambda v: v - mean) if label == "whole vector" else (lambda v: (v - mean) @ turn[:, :r])
                    choice, agree = vote(cut(k), y, cut(vec), classes)
                    acc = choice == test_y
                    store_mb = n * (2 * r + 1) / 1e6
                    core["found"].append(dict(label=label, n=n, choice=choice, agree=agree, cost=cost + n * r, megabytes=megabytes + store_mb))
                    rows.append([task, spec, f"memory {label}", n, round(megabytes + store_mb, 1), n_test, round(100 * acc.mean(), 2), ci(acc), cost + n * r, "", "", round(time.time() - start)])
                    print(*rows[-1], flush=True)
                if n >= 1000:
                    acc = reader(k, y, vec) == test_y
                    rows.append([task, spec, "reader", n, round(megabytes + classes * k.shape[1] * 2 / 1e6, 1), n_test, round(100 * acc.mean(), 2), ci(acc), cost + classes * k.shape[1], "", "", round(time.time() - start)])
                    print(*rows[-1], flush=True)
            np.savez(f"{out[:-4]}_{spec.replace('/', '_').replace(':', '_').replace('=', '_')}.npz", keys=keys.numpy().astype(np.float16), vec=vec.numpy().astype(np.float16),
                     store_y=store_y[: int(most)], test_y=test_y, cost=cost, megabytes=megabytes)
            cores.append(core)
            if not WORDS:
                best = [f for f in core["found"] if f["label"] == "whole vector"][-1]                # whole vector, most cases
                last["answer"], last["cost"], last["megabytes"] = best["choice"], best["cost"], best["megabytes"]
        del model

    for row in rows:                                                  # the bill relative to the last model
        row[9] = round(last["cost"] / row[8], 2)
        row[8] = round(row[8] / last["cost"], 3)
    for core in cores:
        if core["spec"] == last["spec"]:
            continue
        for found in core["found"]:
            if found["label"] != "short 64" and found["n"] >= 64:
                continue
            for need in (16, 14, 12, 10):
                own = found["agree"] >= need
                mixed = np.where(own, found["choice"], last["answer"]) == test_y
                bill = (found["cost"] + (1 - own.mean()) * last["cost"]) / last["cost"]
                rows.append([task, f"{core['spec']} -> {last['spec']}", f"pyramid, memory {found['label']}, {need} of {NEAR} agree", found["n"], round(found["megabytes"] + last["megabytes"], 1), n_test,
                             round(100 * mixed.mean(), 2), ci(mixed), round(bill, 3), round(1 / bill, 2),
                             f"memory answers {100 * own.mean():.1f} % of items" + (f", right in {100 * (found['choice'] == test_y)[own].mean():.1f} % of them" if own.any() else ""), ""])
                print(*rows[-1], flush=True)
    for core in cores:                                                # the stored cases answered by the last model instead of a person
        if core["spec"] == last["spec"] or "taught" not in last:
            continue
        teacher = last["taught"]
        agree_with_truth = 100 * (teacher == store_y[: len(teacher)]).mean()
        for n in [n for n in sizes if 64 <= n <= min(len(teacher), len(core["keys"]))]:
            k = core["keys"][:n]
            mean = k.mean(0)
            turn = t.linalg.eigh(((k - mean).T @ (k - mean)) / n)[1].flip(1)[:, :64]
            choice, agree = vote((k - mean) @ turn, teacher[:n], (core["vec"] - mean) @ turn, classes)
            acc = choice == test_y
            cost, megabytes = core["cost"] + n * 64, core["megabytes"] + n * 129 / 1e6
            rows.append([task, core["spec"], "taught by the last model, memory short 64", n, round(megabytes, 1), n_test, round(100 * acc.mean(), 2), ci(acc), round(cost / last["cost"], 3),
                         round(last["cost"] / cost, 2), f"the last model is right on {agree_with_truth:.1f} % of the stored cases; same answer as the last model on {100 * (choice == last['answer']).mean():.1f} % of test items", ""])
            print(*rows[-1], flush=True)
            for need in (16, 12):
                own = agree >= need
                mixed = np.where(own, choice, last["answer"]) == test_y
                bill = (cost + (1 - own.mean()) * last["cost"]) / last["cost"]
                rows.append([task, f"{core['spec']} -> {last['spec']}", f"pyramid, taught by the last model, {need} of {NEAR} agree", n, round(megabytes + last["megabytes"], 1), n_test,
                             round(100 * mixed.mean(), 2), ci(mixed), round(bill, 3), round(1 / bill, 2), f"memory answers {100 * own.mean():.1f} % of items", ""])
                print(*rows[-1], flush=True)
    with open(out, "w") as f:
        w = csv.writer(f)
        w.writerow("task model what stored_cases megabytes items correct_pct ci95_points bill_vs_last_model times_cheaper note seconds".split())
        w.writerows(rows)
