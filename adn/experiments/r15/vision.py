"""Small trained encoders. Use 32-d codes as input to a shared associative store."""

import torch as t, numpy as np
from pathlib import Path
from torch import nn
import csv

t.set_num_threads(3)
t.manual_seed(1501)
data = Path("../r04/data")
sets = t.load(data / "sets.pt", weights_only=True, map_location="cpu")


def emit(tag, x, y, z, u, epochs):
    classes = int(y.max() + 1)
    m = nn.Sequential(
        nn.Linear(x.shape[1], 160),
        nn.ReLU(),
        nn.Linear(160, 32),
        nn.Tanh(),
        nn.Linear(32, classes),
    )
    opt = t.optim.AdamW(m.parameters(), lr=0.004)
    for epoch in range(epochs):
        for idx in t.randperm(len(x)).split(256):
            opt.zero_grad()
            loss = nn.functional.cross_entropy(m(x[idx]), y[idx].long())
            loss.backward()
            opt.step()
    with t.inference_mode():

        def encode(v):
            return t.cat([m[:4](part) for part in v.split(1024)])

        a, b = encode(x), encode(z)
        acc = (m[-1](b).argmax(-1) == u).float().mean().item()
        print(
            tag,
            len(x),
            len(z),
            classes,
            epochs,
            sum(p.numel() for p in m.parameters()),
            acc,
            flush=True,
        )
        np.savez(
            "data/" + tag + ".npz", x=a.numpy(), y=y.numpy(), z=b.numpy(), u=u.numpy()
        )
        t.save(m.state_dict(), "data/" + tag + ".pt")


for i, name in enumerate(["digits", "fashion", "letters", "activity"]):
    emit(name, *sets[i], 12)
