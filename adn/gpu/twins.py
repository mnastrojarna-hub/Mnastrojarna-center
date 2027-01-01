"""Two public models of the same size and the same training text: one pre-trained with a memory of facts (LMLM),
one without (Standard).  Which of them learns to compose facts better?
New element 4 of adn/README.md, part B (docs/15-adn-r-vyzkumna-vetev.md, chapter 6).

Both models are tuned for the same number of steps on made-up questions that need several steps:

    Facts: The coach of Velomi is Tarin. The rival of Dasu is Kepo. The boss of Tarin is Sudake. ...
    Question: Who is the friend of the boss of the coach of Velomi?
    Answer: Rilo

All names are invented anew for every question and the facts stand in the question itself, so there is nothing to
remember: the model has to follow the chain.  20 % of the orders of relations are kept apart and never trained;
the test uses only those.  "Right" = every word piece of the answer is the model's first choice.

  twins.py run OUT_DIR NAME MODEL [steps=3000 batch=16 lr=5e-5 seed=0 hops=3 chains=3 test=1000]
        MODEL: a name on the Hugging Face hub, a folder, or tiny:TOKENIZER for a trial with a small untrained network
        hops: how many steps a question needs; chains: how many chains of facts stand in it (one is asked about)
        the test is measured before the tuning and after 100, 250, 500, 1000, 2000 and `steps` steps;
        right_during = the average of those measurements after the start (how fast the model learns)
  twins.py table OUT_DIR CSV NAME ...
"""

import json, math, os, sys, time
import numpy as np
import torch as t

RELATIONS = ["boss", "friend", "teacher", "neighbor", "doctor", "coach", "cousin", "lawyer", "landlord", "mentor", "partner", "rival"]
SYLLABLES = [c + v for c in "bdfgklmnprstvz" for v in "aeiou"]
MARKS = (0, 100, 250, 500, 1000, 2000)
DEFAULT = dict(steps=3000, batch=16, lr=5e-5, seed=0, hops=3, chains=3, test=1000)


def apart(order):
    """a fixed fifth of the orders of relations is never trained"""
    return (sum((i + 1) * 7919 * (RELATIONS.index(r) + 3) for i, r in enumerate(order)) * 2654435761 % 2**32) % 5 == 0


def example(rng, c, test):
    while True:
        order = [RELATIONS[i] for i in rng.integers(0, len(RELATIONS), c["hops"])]
        if apart(order) == test:
            break
    names = set()
    while len(names) < c["chains"] * (c["hops"] + 1):
        names.add("".join(SYLLABLES[i] for i in rng.integers(0, len(SYLLABLES), rng.integers(2, 4))).capitalize())
    names = list(names)
    rng.shuffle(names)
    chains = [names[i * (c["hops"] + 1) : (i + 1) * (c["hops"] + 1)] for i in range(c["chains"])]
    facts = []
    for n, chain in enumerate(chains):  # the first chain is the one asked about; the others use the same relations and only mislead
        rels = order if n == 0 else [order[i] for i in rng.permutation(c["hops"])]
        facts += [f"The {r} of {a} is {b}." for r, a, b in zip(rels, chain, chain[1:])]
    rng.shuffle(facts)
    asked = chains[0][0]
    for r in order:
        asked = f"the {r} of {asked}"
    return f"Facts: {' '.join(facts)}\nQuestion: Who is {asked}?\nAnswer:", " " + chains[0][-1]


def batch(tok, rng, c, n, test, device):
    rows = []
    for _ in range(n):
        prompt, ans = example(rng, c, test)
        whole, head = tok(prompt + ans)["input_ids"], tok(prompt)["input_ids"]
        rows.append((whole, len(head) if whole[: len(head)] == head else len(whole) - len(tok(ans, add_special_tokens=False)["input_ids"])))
    width = max(len(w) for w, _ in rows)
    ids, mask, labels = np.full((n, width), tok.pad_token_id), np.zeros((n, width), int), np.full((n, width), -100)
    for i, (w, start) in enumerate(rows):
        ids[i, : len(w)], mask[i, : len(w)], labels[i, start : len(w)] = w, 1, w[start:]
    return [t.from_numpy(x).to(device) for x in (ids, mask, labels)]


def load(model, device):
    from transformers import AutoModelForCausalLM, AutoTokenizer, LlamaConfig, LlamaForCausalLM

    if model.startswith("tiny:"):  # a trial of the script: a small untrained network with a borrowed tokenizer
        tok = AutoTokenizer.from_pretrained(model[5:])
        net = LlamaForCausalLM(LlamaConfig(vocab_size=len(tok), hidden_size=64, intermediate_size=128, num_hidden_layers=2, num_attention_heads=4))
    else:
        tok, net = AutoTokenizer.from_pretrained(model), AutoModelForCausalLM.from_pretrained(model, torch_dtype=t.float32)
    if tok.pad_token_id is None:
        tok.pad_token = tok.eos_token
    return tok, net.to(device)


@t.no_grad()
def measure(net, tok, c, device):
    """the same test questions every time: orders of relations that were never trained"""
    rng, right, first, loss, n = np.random.default_rng(777), 0, 0, 0.0, 0
    net.eval()
    while n < c["test"]:
        ids, mask, labels = batch(tok, rng, c, 50, True, device)
        with t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
            logits = net(input_ids=ids, attention_mask=mask).logits[:, :-1].float()
        want = labels[:, 1:]
        asked = want != -100
        hit = (logits.argmax(-1) == want) | ~asked
        right, n = right + int(hit.all(1).sum()), n + len(ids)
        first += int(hit[t.arange(len(ids)), asked.int().argmax(1)].sum())
        loss += float(t.nn.functional.cross_entropy(logits[asked], want[asked])) * len(ids)
    net.train()
    return dict(right=round(100 * right / n, 1), first_piece_right=round(100 * first / n, 1), loss=round(loss / n, 4))


def run(out, name, model, args):
    c = dict(DEFAULT)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    device = "cuda" if t.cuda.is_available() else "cpu"
    t.manual_seed(c["seed"])
    tok, net = load(model, device)
    opt = t.optim.AdamW(net.parameters(), lr=c["lr"], weight_decay=0.0)
    rng, curve, began = np.random.default_rng(1000 + c["seed"]), [], time.time()
    log = open(f"{out}/{name}.log", "a")
    for step in range(c["steps"] + 1):
        if step in MARKS or step == c["steps"]:
            curve.append(dict(step=step, **measure(net, tok, c, device)))
            print(json.dumps(curve[-1]), file=log, flush=True)
        if step == c["steps"]:
            break
        for group in opt.param_groups:
            group["lr"] = c["lr"] * min(1, (step + 1) / 50) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / c["steps"])))
        ids, mask, labels = batch(tok, rng, c, c["batch"], False, device)
        with t.autocast(device, dtype=t.bfloat16, enabled=device == "cuda"):
            loss = net(input_ids=ids, attention_mask=mask, labels=labels).loss
        opt.zero_grad(set_to_none=True)
        loss.backward()
        t.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step()
        if step % 50 == 0:
            print(f"step {step} loss {loss.item():.4f} seconds {time.time() - began:.0f}", file=log, flush=True)
    during = [p["right"] for p in curve if p["step"] > 0]
    row = dict(name=name, model=model, **c, weights=sum(p.numel() for p in net.parameters()), device=device, seconds=round(time.time() - began),
               right_before=curve[0]["right"], right_end=curve[-1]["right"], right_during=round(sum(during) / max(len(during), 1), 1), curve=curve)
    json.dump(row, open(f"{out}/{name}.json", "w"))
    print(json.dumps({k: v for k, v in row.items() if k != "curve"}), flush=True)


def table(out, csv, names):
    import pandas as pd

    rows = []
    for n in names:
        r = json.load(open(f"{out}/{n}.json"))
        rows.append(dict(name=n, model=r["model"], hops=r["hops"], seed=r["seed"], weights=r["weights"], steps=r["steps"], right_before=r["right_before"],
                         **{f"right_at_{p['step']}": p["right"] for p in r["curve"]}, right_during=r["right_during"], seconds=r["seconds"]))
    frame = pd.DataFrame(rows).sort_values(["hops", "seed", "model"])
    frame.to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(frame.to_string(index=False))


if __name__ == "__main__":
    if sys.argv[1] == "run":
        run(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        table(sys.argv[2], sys.argv[3], sys.argv[4:])
