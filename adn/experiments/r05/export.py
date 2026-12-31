"""Reconstruct the split readout from a balanced R05 checkpoint and export inference weights."""

from lifelong import *
import lifelong as l


class Split(Net):
    def __init__(self, mode, d, D):
        super().__init__(mode, d, D)
        self.head.append(copy.deepcopy(self.head[8]))

    def predict(self, i, x):
        if i >= 8:
            x = F.pad(x, (0, 1), value=1.0 if i == 9 else -1.0)
        return self.head[i](self.core(self.enc[min(i, 8)](x)))


def export(seed=201):
    mode, d, D = "fixed", 256, 16
    bundle = t.load(ROOT / "weights" / f"{mode}-{d}-{D}-{seed}.pt", weights_only=True)
    m = Split(mode, d, D)
    state = m.load_state_dict(bundle["model"], strict=False)
    assert (
        set(state.missing_keys) == {"head.9.weight", "head.9.bias"}
        and not state.unexpected_keys
    )
    m.head[9].load_state_dict(m.head[8].state_dict())
    m.eval()
    samples = dict(bundle["memory"])
    bank = []
    with t.no_grad():
        for i in [8, 9]:
            x, y = synthetic(i, 5300 + i, 16000)
            z = m.core(
                m.enc[8](F.pad(x[samples[i]], (0, 1), value=1.0 if i == 9 else -1.0))
            )
            bank.append((z, y[samples[i]]))
    heads = m.head[8:]
    opt = t.optim.AdamW(heads.parameters(), lr=0.004)
    g = t.Generator().manual_seed(seed + 135)
    for _ in range(80):
        opt.zero_grad(set_to_none=True)
        losses = []
        for j, (x, y) in enumerate(bank):
            ix = t.randint(len(x), (48,), generator=g)
            losses.append(F.cross_entropy(heads[j](x[ix]), y[ix]))
        t.stack(losses).mean().backward()
        opt.step()
    t.save(m.state_dict(), ROOT / "weights" / f"fixed-split-{seed}.pt")


@t.no_grad()
def replay(seed=201):
    m = Split("fixed", 256, 16)
    m.load_state_dict(
        t.load(ROOT / "weights" / f"fixed-split-{seed}.pt", weights_only=True)
    )
    m.eval()
    with open(ROOT / "fresh.csv") as f:
        row = next(
            r
            for r in csv.DictReader(f)
            if r["mode"] == "fixed" and int(r["seed"]) == seed and r["arm"] == "split"
        )
    for i, k in [(8, "old"), (9, "changed")]:
        x, y = synthetic(i, 958123, 8192)
        acc = (m.predict(i, x).argmax(1) == y).float().mean().item()
        assert abs(float(row[k]) - acc) < 0.0002
        print("PASS", seed, k, acc)


if __name__ == "__main__":
    for s in range(201, 207):
        if "--build" in sys.argv:
            export(s)
        replay(s)
