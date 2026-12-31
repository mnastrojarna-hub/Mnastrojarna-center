import sys, time, json, math, resource, statistics

sys.path.insert(0, "../r09")
import lm
import torch as t
from torch.nn import functional as F

t.manual_seed(1101)


def data(name):
    return (
        t.frombuffer(bytearray(open(name + ".bin", "rb").read()), dtype=t.uint8)
        .reshape(-1, 97)
        .long()
    )


m = lm.LM(96, 3, "small")
if sys.argv[1] == "train":
    tr = data("train")
    opt = t.optim.AdamW(m.parameters(), lr=0.002)
    start = time.perf_counter()
    for i, rows in enumerate(tr.split(64)):
        opt.param_groups[0]["lr"] = (
            0.002
            * min((i + 1) / 100, 1)
            * (0.1 + 0.9 * (1 + math.cos(math.pi * i / 1719)) / 2)
        )
        opt.zero_grad()
        z = m(rows[:, :96])[0]
        loss = F.cross_entropy(z.flatten(0, 1), rows[:, 1:].reshape(-1))
        loss.backward()
        t.nn.utils.clip_grad_norm_(m.parameters(), 1.0)
        opt.step()
        if i % 100 == 0:
            print(i, loss.item() / math.log(2), time.perf_counter() - start, flush=True)
    t.save(dict(state=m.state_dict(), seconds=time.perf_counter() - start), "model.pt")
    sys.exit()
from pathlib import Path

ck = t.load("model.pt", map_location="cpu", weights_only=True)
m.load_state_dict(ck["state"])
m.eval()
te = data("test")


def call(x, cache, offset):
    h = m.emb(x) + m.pos[offset : offset + x.shape[1]]
    for i, b in enumerate(m.blocks):
        q, k, v = (
            b.qkv(b.norm(h))
            .view(len(h), h.shape[1], 3, 3, 32)
            .permute(2, 0, 3, 1, 4)
            .unbind()
        )
        if offset:
            k = t.cat((cache[i][0], k), 2)
            v = t.cat((cache[i][1], v), 2)
        cache[i] = (k, v)
        y = F.scaled_dot_product_attention(q, k, v, is_causal=not offset)
        h = h + b.proj(y.transpose(1, 2).reshape_as(h))
        h = h + b.ff(b.ln(h))
    return F.linear(m.end(h[:, -1]), m.emb.weight)


with t.inference_mode():
    cache = [None] * 3
    call(te[:8, :32], cache, 0)
    t.testing.assert_close(
        call(te[:8, 32:33], cache, 32), m(te[:8, :33])[0][:, -1], atol=2e-5, rtol=2e-5
    )
    scores = []
    gens = []
    for rep in range(3):
        start = time.perf_counter()
        loss = right = 0
        for rows in te.split(64):
            z = m(rows[:, :96])[0]
            loss += F.cross_entropy(
                z.flatten(0, 1), rows[:, 1:].reshape(-1), reduction="sum"
            ).item()
            right += (z.argmax(-1) == rows[:, 1:]).sum().item()
        scores.append(time.perf_counter() - start)
        start = time.perf_counter()
        for rows in te[:1024].split(128):
            cache = [None] * 3
            z = call(rows[:, :32], cache, 0)
            for j in range(64):
                x = t.multinomial(z.softmax(-1), 1)
                if j < 63:
                    z = call(x, cache, j + 32)
        gens.append(time.perf_counter() - start)
    result = dict(
        params=sum(x.numel() for x in m.parameters()),
        bytes=Path("model.pt").stat().st_size,
        training=ck["seconds"],
        bpb=loss / 672000 / math.log(2),
        top1=right / 672000,
        score_s=scores,
        gen_s_1024=gens,
        threads=t.get_num_threads(),
        rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
    )
    print(result)
    Path("neural.json").write_text(json.dumps(result, indent=2))
