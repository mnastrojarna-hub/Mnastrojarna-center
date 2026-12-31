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
    for j in sorted(set([g, *top])):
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
            pred[i, j] = (
                float(m[l, r]),
                decode(l + lo, r + lo),
                decode(one + lo, one + lo),
                bool(a.overflowing),
            )
        if at % 200 == 0:
            print(at, len(jobs), time.time() - start, flush=True)
with open("reader.csv", "w") as f:
    wr = csv.writer(f)
    wr.writerow(
        "id,oracle,first,first_one,top4,top4_oracle_hit,first_truncated,oracle_truncated,chosen_rank".split(
            ","
        )
    )
    for i, (q, g, ans, top, sim) in enumerate(data):

        def hit(j):
            return int(pred[i, j][1] in ans)

        j = max(top, key=lambda j: pred[i, j][0])
        wr.writerow(
            [
                i,
                hit(g),
                hit(top[0]),
                int(pred[i, top[0]][2] in ans),
                hit(j),
                max(map(hit, top)),
                int(pred[i, top[0]][3]),
                int(pred[i, g][3]),
                list(top).index(j),
            ]
        )
pickle.dump(pred, open("pred.pkl", "wb"))
