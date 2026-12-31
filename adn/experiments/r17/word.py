import os, torch as t, torch.nn.functional as F, pickle, re, time, csv
from tokenizers import Tokenizer
from safetensors.torch import load_file

t.set_num_threads(3)
w = load_file("model/model.safetensors")
print("params", sum(x.numel() for x in w.values()), flush=True)
tok = Tokenizer.from_file("model/tokenizer.json")
tok.enable_truncation(max_length=512, strategy="only_second")


def forward(x):
    def ln(x, name):
        return F.layer_norm(x, (768,), w[name + ".weight"], w[name + ".bias"], 1e-12)

    def linear(x, name):
        return F.linear(x, w[name + ".weight"], w[name + ".bias"])

    b, n = x.shape
    mask = (x != 0)[:, None, None, :]
    e = "distilbert.embeddings."
    x = ln(
        w[e + "word_embeddings.weight"][x] + w[e + "position_embeddings.weight"][:n],
        e + "LayerNorm",
    )
    for i in range(6):
        p = f"distilbert.transformer.layer.{i}."
        q, k, v = [
            linear(x, p + "attention." + a + "_lin").view(b, n, 12, 64).transpose(1, 2)
            for a in "qkv"
        ]
        y = (
            F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
            .transpose(1, 2)
            .reshape(b, n, 768)
        )
        x = ln(x + linear(y, p + "attention.out_lin"), p + "sa_layer_norm")
        x = ln(
            x + linear(F.gelu(linear(x, p + "ffn.lin1")), p + "ffn.lin2"),
            p + "output_layer_norm",
        )
    return linear(x, "qa_outputs")


def norm(s):
    return " ".join(re.findall(r"\w+", s.casefold()))


texts, data = pickle.load(open("sample.pkl", "rb"))
jobs = []
for i, (q, g, ans, top, sim) in enumerate(data):
    for j in [top[0]]:
        jobs.append((i, j, tok.encode(q, texts[j])))
jobs.sort(key=lambda t: len(t[2].ids))
pred = {}
start = time.time()
with t.inference_mode():
    for at in range(0, len(jobs), 10):
        batch = jobs[at : at + 10]
        n = len(batch[-1][2].ids)
        x = t.tensor([a.ids + [0] * (n - len(a.ids)) for i, j, a in batch])
        out = forward(x).numpy()
        for (i, j, a), z in zip(batch, out):
            lo = a.sequence_ids.index(1)
            end = len(a.ids) - 1

            def decode(l, r):
                return norm(texts[j][a.offsets[l][0] : a.offsets[r][1]])

            import numpy as np

            s = z[lo:end, 0]
            e = z[lo:end, 1]
            m = s[:, None] + e
            d = np.arange(len(s))
            gap = d[None, :] - d[:, None]
            m[(gap < 0) | (gap >= 30)] = -1e8
            l, r = np.unravel_index(m.argmax(), m.shape)
            one = (s + e).argmax()
            starts = {a.offsets[k][0]: k - lo for k in range(lo, end)}
            ends = {a.offsets[k][1]: k - lo for k in range(lo, end)}
            words = [
                (starts[v.start()], ends[v.end()], v.group().lower())
                for v in re.finditer(r"\w+", texts[j])
                if v.start() in starts and v.end() in ends
            ]
            choice = max(words, key=lambda p: s[p[0]] + e[p[1]])[2] if words else ""
            pred[i] = (
                int(choice in data[i][2]),
                int(decode(l + lo, r + lo) in data[i][2]),
            )
        if at % 200 == 0:
            print(at, len(jobs), time.time() - start, flush=True)
np.savetxt(
    "word.csv",
    [pred[i] for i in range(len(data))],
    fmt="%d",
    delimiter=",",
    header="word,free",
    comments="",
)
