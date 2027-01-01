"""Text for the small network: a vocabulary of 4096 word pieces learned on the encyclopedia text (WikiText-103) and
the text turned into numbers.

The pieces are made from bytes, so every text can be written with them and turned back exactly; "bits per byte" is
then the bits the network needs for the test text divided by the bytes of that text.

Usage: prep.py WIKITEXT103_DIR OUT_DIR [VOCAB]      (reads *.parquet, writes train.npy valid.npy test.npy tokenizer.json sizes.json)
"""

import json, sys
import numpy as np
import pandas as pd
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

src, out = sys.argv[1], sys.argv[2]
vocab = int(sys.argv[3]) if len(sys.argv) > 3 else 4096
LIMIT = 200_000_000  # characters of the training text the vocabulary is learned on


def text(name):
    parts = sorted(__import__("glob").glob(f"{src}/{name}-*.parquet"))
    return "".join("".join(pd.read_parquet(p)["text"]) for p in parts)


import os

train, valid, test = text("train"), text("validation"), text("test")
if os.path.exists(f"{out}/tokenizer.json"):
    tok = Tokenizer.from_file(f"{out}/tokenizer.json")
else:
    tok = Tokenizer(models.BPE())
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tok.decoder = decoders.ByteLevel()
    step = 200_000
    tok.train_from_iterator((train[i : i + step] for i in range(0, LIMIT, step)), trainers.BpeTrainer(vocab_size=vocab, initial_alphabet=pre_tokenizers.ByteLevel.alphabet(), show_progress=False))
    tok.save(f"{out}/tokenizer.json")
sizes = {}
for name, t in (("valid", valid), ("test", test), ("train", train)):
    cuts, a = [], 0
    while a < len(t):  # cut at a line end so that pieces never straddle a cut
        b = min(len(t), a + 500_000)
        b = t.rfind("\n", a, b) + 1 if b < len(t) else b
        cuts.append(t[a:b])
        a = b
    ids = np.concatenate([np.array(e.ids, dtype=np.uint16) for i in range(0, len(cuts), 8) for e in tok.encode_batch(cuts[i : i + 8])])
    np.save(f"{out}/{name}.npy", ids)
    sizes[name] = dict(tokens=int(len(ids)), bytes=len(t.encode()))
    print(name, sizes[name], flush=True)
json.dump(sizes, open(f"{out}/sizes.json", "w"))
