import torch as t, numpy as np, sys, csv, time
from torch import nn

t.set_num_threads(2)
seed = int(sys.argv[1])
t.manual_seed(seed)


def load(p):
    out = []
    for line in open(p + ".txt"):
        task, q, b, y, l, *v = map(int, line.split())
        out.append((task, q, b, y - 7, t.tensor(v).view(-1, 3)))
    return out


train = load("train")
test = load("test")


def batch(rows):
    tasks, q, b, y, e = zip(*rows)
    n = max(map(len, e))
    x = nn.utils.rnn.pad_sequence(e, batch_first=True, padding_value=13)
    l = t.tensor(list(map(len, e)))
    token = t.stack((t.tensor(q), t.full_like(l, 12), t.tensor(b).remainder(15)), 1)
    x = t.cat((x, t.full_like(token[:, None], 13)), dim=1)
    x[t.arange(len(l)), l] = token
    return x, l, t.tensor(y)


class Net(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.kind = kind
        self.embed = nn.ModuleList([nn.Embedding(15, 48) for _ in range(3)])
        self.pos = nn.Embedding(300, 48)
        self.core = (
            nn.GRU(48, 48, batch_first=True)
            if kind == "gru"
            else nn.TransformerEncoder(
                nn.TransformerEncoderLayer(48, 4, 96, 0.0, batch_first=True),
                2,
                enable_nested_tensor=False,
            )
        )
        self.out = nn.Linear(48, 6)

    def forward(self, x, l):
        v = sum(emb(x[:, :, i]) for i, emb in enumerate(self.embed))
        if self.kind == "gru":
            z = self.core(v)[0]
        else:
            relative = l[:, None] - t.arange(x.size(1))
            z = self.core(
                v + self.pos(relative.clamp(min=0)), src_key_padding_mask=relative < 0
            )
        return self.out(z[t.arange(len(l)), l])


def groups(data):
    a = sorted(data, key=lambda d: len(d[-1]))
    return [a[i : i + 64] for i in range(0, len(a), 64)]


extended = "--extended" in sys.argv
filetag = "extended" if extended else "neural"
with open(f"{filetag}{seed}.csv", "w") as f:
    wr = csv.writer(f)
    wr.writerow(
        [
            "model",
            "seed",
            "epoch",
            "params",
            "seconds",
            "qa1",
            "qa2",
            "qa3",
            "qa11",
            "qa12",
            "qa13",
            "all",
        ]
    )
    for kind in (["transformer"] if extended else ["transformer", "gru"]):
        m = Net(kind)
        if kind == "gru":
            del m.pos
        opt = t.optim.AdamW(m.parameters(), lr=0.003)
        start = time.time()
        for ep in range(1, 37 if extended else 13):
            m.train()
            buckets = groups([train[i] for i in t.randperm(len(train))])
            for j in t.randperm(len(buckets)):
                x, l, y = batch(buckets[j])
                opt.zero_grad()
                loss = nn.functional.cross_entropy(m(x, l), y)
                loss.backward()
                nn.utils.clip_grad_norm_(m.parameters(), 1)
                opt.step()
            if ep in [1, 6, 12, 24, 36]:
                m.eval()
                scores = []
                with t.inference_mode():
                    for task in (1, 2, 3, 11, 12, 13):
                        ok = 0
                        for rows in groups([r for r in test if r[0] == task]):
                            x, l, y = batch(rows)
                            ok += int((m(x, l).argmax(1) == y).sum())
                        scores.append(ok / 10)
                wr.writerow(
                    [
                        kind,
                        seed,
                        ep,
                        sum(a.numel() for a in m.parameters()),
                        time.time() - start,
                        *scores,
                        np.mean(scores),
                    ]
                )
                f.flush()
