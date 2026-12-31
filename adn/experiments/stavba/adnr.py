"""Shared parts of the ADN-R build: public models, the two thermometers and the two bills.

Thermometers (the same for every model and every variant):
  mmlu  multiple-choice questions from the MMLU test split, N per subject (57 subjects), fixed sample, no examples in
        the prompt; the answer is the letter with the highest score.  Reported: share of correct answers and the mean
        probability given to the correct letter among the four.
  bpb   bits per byte on fixed pieces of the WikiText-2 test split (every piece is the same characters for every model).
Bills:
  bytes   stored numbers x bits per number (16 bits for an untouched model), tables counted separately
  madds   multiply-adds needed for one generated token = weights touched in the blocks + the output layer

Models run in bfloat16, the precision their weights are published in (3.6x faster than float32 on this processor,
the same results to three digits).  Run one job at a time: two jobs on the same cores slow each other many times over.

DATA_DIR holds mmlu/all/*.parquet (cais/mmlu) and wikitext/wikitext-2-raw-v1/*.parquet (Salesforce/wikitext).
"""

import numpy as np
import pandas as pd
import torch as t
from transformers import AutoModelForCausalLM, AutoTokenizer

LETTERS = "ABCD"


def load(name, dtype=t.bfloat16):
    tok = AutoTokenizer.from_pretrained(name)
    model = AutoModelForCausalLM.from_pretrained(name, dtype=dtype).eval()
    return tok, model


def mmlu_items(data_dir, per_subject, split="test", seed=0, max_chars=1200):
    """The same questions for every model: per subject the first `per_subject` of a seeded shuffle, long ones left out."""
    df = pd.read_parquet(f"{data_dir}/mmlu/all/{split}-00000-of-00001.parquet")
    rng, items = np.random.default_rng(seed), []
    for subject, g in df.groupby("subject", sort=True):
        taken = 0
        for i in rng.permutation(len(g)):
            r = g.iloc[int(i)]
            prompt = (f"The following are multiple choice questions (with answers) about {subject.replace('_', ' ')}.\n\n{r.question.strip()}\n"
                      + "".join(f"{l}. {c}\n" for l, c in zip(LETTERS, r.choices)) + "Answer:")
            if len(prompt) <= max_chars:
                items.append((subject, prompt, int(r.answer)))
                taken += 1
                if taken == per_subject:
                    break
    return items


def wikitext_pieces(data_dir, n, chars=1000, split="test", seed=0):
    """`n` pieces of running text, `chars` characters each, spread evenly over the split."""
    text = "".join(pd.read_parquet(f"{data_dir}/wikitext/wikitext-2-raw-v1/{split}-00000-of-00001.parquet").text)
    starts = np.linspace(0, len(text) - chars - 1, n).astype(int)
    return [text[s : s + chars] for s in starts]


def batches(seqs, size, pad):
    order = np.argsort([len(s) for s in seqs])
    for a in range(0, len(seqs), size):
        idx = order[a : a + size]
        x = t.full((len(idx), max(len(seqs[i]) for i in idx)), pad)
        for r, i in enumerate(idx):
            x[r, : len(seqs[i])] = t.tensor(seqs[i])
        yield idx, x, t.tensor([len(seqs[i]) for i in idx])


def run(model, x, n, state=None, idx=None):
    """One forward pass; `state` (if given) is told which positions are real tokens, the tokens and which items they are."""
    if state is not None:
        state["len"], state["tokens"], state["items"] = n, x, idx
    mask = (t.arange(x.shape[1])[None] < n[:, None]).long()
    return model(input_ids=x, attention_mask=mask).logits


def mmlu(model, tok, items, state=None, batch=8, four=None):
    """-> per question: 1/0 correct, probability of the correct letter among the four.
    `four` (a list, if given) receives per question the probabilities of the four letters."""
    letters = [tok.encode(" " + l, add_special_tokens=False) for l in LETTERS]
    assert all(len(l) == 1 for l in letters), letters
    letters = t.tensor([l[0] for l in letters])
    seqs = [tok.encode(p) for _, p, _ in items]
    right, prob = np.zeros(len(items)), np.zeros(len(items))
    with t.inference_mode():
        for idx, x, n in batches(seqs, batch, tok.pad_token_id or 0):
            logits = run(model, x, n, state, idx)[t.arange(len(idx)), n - 1][:, letters].float()
            p = logits.softmax(-1)
            for r, i in enumerate(idx):
                right[i], prob[i] = float(p[r].argmax() == items[i][2]), float(p[r, items[i][2]])
                if four is not None:
                    four.append((i, p[r].numpy()))
    return right, prob


def bpb(model, tok, pieces, state=None, batch=8):
    """-> per piece: bits, bytes.  The first token of a piece has no context and is not scored."""
    seqs = [tok.encode(p, add_special_tokens=False) for p in pieces]
    bits, size = np.zeros(len(pieces)), np.zeros(len(pieces))
    with t.inference_mode():
        for idx, x, n in batches(seqs, batch, tok.pad_token_id or 0):
            lp = run(model, x, n, state, idx)[:, :-1].float().log_softmax(-1).gather(-1, x[:, 1:, None]).squeeze(-1)
            for r, i in enumerate(idx):
                bits[i] = -float(lp[r, : n[r] - 1].sum()) / np.log(2)
                size[i] = len(tok.decode(seqs[i][1:]).encode())
    return bits, size


def bill(model):
    """-> stored numbers, multiply-adds per generated token (block weights + output layer), of an untouched model."""
    stored = sum(p.numel() for p in model.parameters())
    emb = model.get_input_embeddings().weight
    blocks = sum(p.numel() for name, p in model.named_parameters() if p.ndim == 2 and p is not emb and "lm_head" not in name)
    return stored, blocks + emb.numel(), blocks
