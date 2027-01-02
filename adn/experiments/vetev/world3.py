"""Series G14: a pyramid by areas that grows (docs/15-adn-r-vyzkumna-vetev.md, chapter 16; the owner, 1 January 2027).

The world of rules of world2.py with the facts in memory, and the rules cut into AREAS: the rules of one area share
`alike` of the cells of their tables, so an area is something a part of the network can specialise in.  The last
`fresh` areas are new knowledge: nothing asks them in the first phase.

The network: the middle layer of every block is `groups` PARTS of `part` neurons; a learned pointer picks the parts
a token is computed with (net.py).  Here the number of parts is not fixed: every training step draws it from the
ladder 1, 2, 4 ... all, so the same network answers with any number of parts, and its certainty output says whether
the answer it gave with that many is right.  When answering it starts with one part and takes more only while the
certainty stays under a threshold (the ladder by certainty).

Growth: `grow` takes a finished network, measures the load of every part (the share of the questions it is the first
choice for, and the share of the wrong answers among them), adds `add` parts to every block and trains on.
  how=rule     the owner's rule: the most loaded part gets help.  If its nearest neighbour (the part with the most
               alike pointer) is loaded too (at least `limit` of its load), the new part is put BETWEEN them (the mean
               of both, a field splitting off); else the new part is put BELOW it (its copy with a nudged pointer).
               A part that got help counts half as loaded from then on.
  how=usage    as the rule, but the load of a part is only how often it is the first choice (not how wrong it is)
  how=random   new parts with fresh random weights and pointers
  how=double   every part gets one copy below it (add must equal groups)
lock=1: everything the network had is frozen; only the new parts, their pointers, the certainty output and the word
vectors of the rules of the fresh areas learn.  lock=0: everything learns.
replay=P (with phase=new): the share P of the training questions is drawn from the OLD areas.  Locking the old parts
does not keep the old routing: without old questions the pointers of the new parts pull the old questions to the new
parts too (the trial of the code, chapter 19 of the diary).  With replay the new pointers learn to leave them alone.

Usage: world3.py train OUT NAME [key=value ...]
       world3.py grow  OUT NAME FROM how=rule|random|double add=N [key=value ...]
       world3.py table OUT out.csv
keys: those of world2.py and areas alike fresh phase(old|new|all) part lock limit replay
Environment: THREADS = processor threads for this run (default 4).
"""

import json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn as nn
import torch.nn.functional as F

import net, world2
from world2 import V, PAD, LENGTH, RULE, ANS, World, answer

DEFAULT = dict(world2.DEFAULT, things=20_000, rules=96, areas=8, alike=0.5, fresh=0, phase="old", groups=8, part=32, lock=1, limit=0.8, how="", add=0, even=0.01, replay=0.0)


class Areas(World):
    def __init__(self, c):
        assert c["rules"] <= world2.MAXRULES, f"{c['rules']} rules do not fit the vocabulary of {world2.MAXRULES}: start with WORLD_MAXRULES=512"
        super().__init__(c)
        n = c["areas"]
        if not c.get("split"):  # with split=1 the world of world2.py has made the areas itself
            rng = np.random.default_rng(5000 + c["world"])
            share = 1.0 + np.arange(n) % 4  # areas of uneven size: 1, 2, 3, 4, 1, 2 ...
            self.area = np.sort(rng.choice(n, self.R, p=share / share.sum()))  # the area of every rule
            base = rng.integers(0, V, (n, V, V))
            self.table = np.where(rng.random((self.R, V, V)) < c["alike"], base[self.area], self.table)
        self.fresh = self.area >= n - c["fresh"]
        self.pool = dict(old=np.nonzero(~self.fresh)[0], new=np.nonzero(self.fresh)[0], all=np.arange(self.R))

    def draw(self, rng, n, phase="old", replay=0.0):
        pool = self.pool[phase]
        kind, e, attr = rng.choice(3, n, p=self.mix), rng.integers(0, self.E, n), rng.integers(0, 2, n)
        if replay and phase == "new":  # a share of the questions comes from the old areas (both rules of a question from one side)
            back, old = rng.random(n) < replay, self.pool["old"]
            pick = lambda rows: np.where(back[rows], old[rng.integers(0, len(old), len(rows))], pool[rng.integers(0, len(pool), len(rows))])
        else:
            pick = lambda rows: pool[rng.integers(0, len(pool), len(rows))]
        rows = np.arange(n)
        r1, r2 = pick(rows), pick(rows)
        for _ in range(12):
            bad = ((kind > 0) & self.apart[e, r1]) | ((kind == 2) & self.apart2[r1, r2])
            if not bad.any():
                break
            r1[bad], r2[bad] = pick(rows[bad]), pick(rows[bad])
        kind[((kind > 0) & self.apart[e, r1]) | ((kind == 2) & self.apart2[r1, r2])] = 0
        return kind, e, r1, r2, attr

    def tests(self, n=2000):
        """the same for every variant: pairs (thing, rule) no training asked; rules of the old and of the fresh areas;
        two steps inside one area and across two areas (pairs of rules the training may ask)"""
        rng, sets = np.random.default_rng(321), {}

        def pick(kind, pool, cross=None):
            got = [np.empty(0, int)] * 4
            for _ in range(200):
                e, attr = rng.integers(0, self.E, 8 * n), rng.integers(0, 2, 8 * n)
                r1, r2 = pool[rng.integers(0, len(pool), 8 * n)], pool[rng.integers(0, len(pool), 8 * n)]
                ok = np.ones(8 * n, bool) if kind == 0 else self.apart[e, r1]
                if kind == 2:
                    ok &= ~self.apart2[r1, r2] & ((self.area[r1] != self.area[r2]) == cross)
                got = [np.concatenate([g, x[ok]]) for g, x in zip(got, (e, r1, r2, attr))]
                if len(got[0]) >= n:
                    break
            return dict(kind=np.full(len(got[0][:n]), kind), e=got[0][:n], r1=got[1][:n], r2=got[2][:n], attr=got[3][:n])

        sets["fact"], sets["one_old"] = pick(0, self.pool["old"]), pick(1, self.pool["old"])
        sets["two_same"], sets["two_cross"] = pick(2, self.pool["old"], False), pick(2, self.pool["old"], True)
        if len(self.pool["new"]):
            sets["one_new"] = pick(1, self.pool["new"])
        return {k: s for k, s in sets.items() if len(s["e"])}

    def seq(self, s, memory=1):
        return self.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], memory)


def ladder(g):
    return sorted({min(2**k, g) for k in range(g.bit_length() + 1)})


def settings(args):
    c = dict(DEFAULT)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    return dict(c, hidden=c["groups"] * c["part"], active=c["groups"])


@t.no_grad()
def measure(world, tests, model, head, c, device):
    """for every test set and every number of parts of the ladder: right or wrong, and the certainty given"""
    got = {}
    for key, s in tests.items():
        seq, (want, last) = world.seq(s, c["memory"]), world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"])
        rows, right, sure = np.arange(len(seq)), [], []
        for a in ladder(c["groups"]):
            model.c["active"] = a
            ans, p = answer(model, head, seq, device)
            right.append(ans[rows, last] == want[rows, last])
            sure.append(p)
        got[key] = dict(right=np.stack(right), sure=np.stack(sure))
    model.c["active"] = c["groups"]
    return got


@t.no_grad()
def load(world, model, c, device, phase, n=20_000):
    """the load of every part of every block, measured with one part a token on questions of one step of `phase`, at
    the place where the rule is applied: traffic = the share of the questions the part is the first choice for,
    wrong = the share of those answered wrong.  -> [blocks][parts] of both, and how wrong the network is in all"""
    rng = np.random.default_rng(99)
    kind, e, r1, r2, attr = world.draw(rng, n, phase)
    keep = kind == 1
    s = dict(kind=kind[keep], e=e[keep], r1=r1[keep], r2=r2[keep], attr=attr[keep])
    seq, g = t.from_numpy(world.seq(s, c["memory"])).to(device), c["groups"]
    model.c["active"] = 1
    w = model.words.get()
    h = model.hidden(seq[:, : LENGTH - 1], w)
    bad = ((h[:, 10] @ w.T).argmax(-1) != seq[:, 11]).float().cpu()  # the result of the rule is written after place 10
    traffic, wrong = [], []
    for b in model.blocks:
        first = b.seen.reshape(len(seq), LENGTH - 1, -1)[:, 10, 0].cpu()
        count = t.bincount(first, minlength=g).float()
        traffic.append((count / len(seq)).tolist())
        wrong.append((t.bincount(first, weights=bad, minlength=g) / count.clamp(min=1)).tolist())
    model.c["active"] = g
    return traffic, wrong, float(bad.mean())


def fit(model, head, world, c, device, out, name, frozen=(), first_curve=()):
    """the training of one phase, with the number of parts drawn anew at every step"""
    tests, steps = world.tests(), int(c["questions"] * 1e6 / c["batch"])
    params = [p for p in list(model.parameters()) + list(head.parameters())]
    opt = t.optim.AdamW([dict(params=[p for p in params if p.ndim == 2], weight_decay=0.01), dict(params=[p for p in params if p.ndim != 2], weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    marks, curve, began, lad = {int(steps * f): f for f in (0.125, 0.25, 0.5, 0.75, 1.0)}, list(first_curve), time.time(), ladder(c["groups"])
    log = open(f"{out}/{name}.log", "a")
    for step in range(steps):
        rate = c["lr"] * min(1, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        rng = np.random.default_rng([c["seed"] + 1, step])
        model.c["active"] = lad[rng.integers(len(lad))]
        kind, e, r1, r2, attr = world.draw(rng, c["batch"], c["phase"], c["replay"])
        seq = t.from_numpy(world.rows(kind, e, r1, r2, attr, c["memory"])).to(device)
        w = model.words.get()
        h = model.hidden(seq[:, : LENGTH - 1], w)
        logits, want = h[:, 8:12] @ w.T, seq[:, 9:13]
        asked = want != PAD
        loss = F.cross_entropy(logits[asked], want[asked])
        ok = ((logits.argmax(-1) == want) | ~asked).all(1).float()
        certain = F.binary_cross_entropy_with_logits(head(h[:, 8]).squeeze(1), ok)
        opt.zero_grad(set_to_none=True)
        (loss + 0.2 * certain + c["even"] * sum(b.extra for b in model.blocks)).backward()
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        with t.no_grad():
            for p, mask, old in frozen:  # what is locked goes back to what it was
                p.copy_(t.where(mask, old, p))
        if step % 200 == 0 or step == steps - 1:
            print(f"step {step} of {steps} loss {loss.item():.4f} right {ok.mean().item():.3f} parts {model.c['active']} seconds {time.time() - began:.0f}", file=log, flush=True)
        if step + 1 in marks:
            got = measure(world, tests, model, head, c, device)
            curve.append(dict(phase=c["phase"], share=marks[step + 1], questions_million=round((step + 1) * c["batch"] / 1e6, 3),
                              **{f"{k}_{a}": round(float(g["right"][i].mean()), 4) for k, g in got.items() for i, a in enumerate(lad)}))
            print(json.dumps(curve[-1]), file=log, flush=True)
    traffic, wrong, bad = load(world, model, c, device, c["phase"])
    np.savez(f"{out}/{name}.npz", **{f"{k}_{f}": v for k, g in got.items() for f, v in g.items()})
    t.save(dict(state=model.state_dict(), head=head.state_dict(), c=c), f"{out}/{name}.pt")
    weights = sum(p.numel() for p in model.parameters())
    row = dict(name=name, **c, ladder=lad, weights=weights, megabytes=round(model.bill()[0], 4), room_kilobits=round(weights * world2.BITS_PER_WEIGHT / 1000),
               rules_kilobits=int((~world.fresh).sum() if c["phase"] == "old" else world.R) * V * V * 4 // 1000, device=device, seconds=round(time.time() - began),
               traffic=traffic, wrong=wrong, wrong_all=round(bad, 4), curve=curve,
               **{f"right_{k}": [round(float(x) * 100, 1) for x in g["right"].mean(1)] for k, g in got.items()},
               **{f"sure_{k}": [round(float(x) * 100, 1) for x in g["sure"].mean(1)] for k, g in got.items()})
    json.dump(row, open(f"{out}/{name}.json", "w"))
    print(json.dumps({k: v for k, v in row.items() if k not in ("curve", "traffic", "wrong")}), flush=True)


def train(out, name, args):
    c = settings(args)
    device = "cuda" if t.cuda.is_available() else "cpu"
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    world, (model, head) = Areas(c), world2.make(c, device)
    if c["init"]:
        saved = t.load(f"{out}/{c['init']}.pt", map_location=device)
        model.load_state_dict(saved["state"]), head.load_state_dict(saved["head"])
    fit(model, head, world, c, device, out, name)


def place(pointer, traffic, wrong, add, how, limit, rng):
    """where the new parts of one block go: [(kind, i, j)] with kind 'side' (between parts i and j), 'down' (below i)
    or 'new' (fresh weights)"""
    g = len(traffic)
    if how == "random":
        return [("new", -1, -1)] * add
    if how == "double":
        assert add == g, "how=double needs add equal to groups"
        return [("down", i, -1) for i in range(g)]
    mass = np.array(traffic) * (1.0 if how == "usage" else np.array(wrong)) + 1e-9  # the wrong answers a part is the first choice for (usage: all of them)
    p = F.normalize(pointer, dim=1)
    near = (p @ p.T - 2 * t.eye(g, device=p.device)).argmax(1).tolist()
    plan = []
    for _ in range(add):
        i = int(mass.argmax())
        j = near[i]
        if mass[j] >= limit * mass[i]:
            plan.append(("side", i, j))
            mass[i], mass[j] = mass[i] / 2, mass[j] / 2
        else:
            plan.append(("down", i, -1))
            mass[i] = mass[i] / 2
    return plan


def grow(out, name, source, args):
    saved = t.load(f"{out}/{source}.pt", map_location="cpu")
    old = saved["c"]
    c = settings([f"{k}={v}" for k, v in old.items() if k in DEFAULT and k not in ("groups", "init")] + args)
    c.update(groups=old["groups"] + c["add"], hidden=(old["groups"] + c["add"]) * old["part"], active=old["groups"] + c["add"], init=source)
    device = "cuda" if t.cuda.is_available() else "cpu"
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    world = Areas(c)
    small, small_head = world2.make(old, device)
    small.load_state_dict(saved["state"]), small_head.load_state_dict(saved["head"])
    traffic, wrong, bad = load(world, small, old, device, c["phase"])  # the load the coming questions put on the parts
    model, head = world2.make(c, device)
    head.load_state_dict(saved["head"])
    rng, g, size, plans, frozen = np.random.default_rng(c["seed"] + 7), old["groups"], old["part"], [], []
    with t.no_grad():
        state, new = small.state_dict(), model.state_dict()
        for k, v in state.items():
            if v.shape == new[k].shape:
                new[k].copy_(v)
        for n, (a, b) in enumerate(zip(small.blocks, model.blocks)):
            plan = place(a.pointer, traffic[n], wrong[n], c["add"], c["how"], c["limit"], rng)
            plans.append(plan)
            w1, w2 = a.w1.weight.reshape(g, size, -1), a.w2.weight.reshape(-1, g, size)
            b.w1.weight[: g * size], b.w2.weight[:, : g * size], b.b1[: g * size], b.pointer[:g] = a.w1.weight, a.w2.weight, a.b1, a.pointer
            for m, (kind, i, j) in enumerate(plan):
                rows = slice((g + m) * size, (g + m + 1) * size)
                if kind == "side":
                    b.w1.weight[rows], b.w2.weight[:, rows] = (w1[i] + w1[j]) / 2, (w2[:, i] + w2[:, j]) / 2
                    b.b1[rows], b.pointer[g + m] = (a.b1.reshape(g, size)[i] + a.b1.reshape(g, size)[j]) / 2, (a.pointer[i] + a.pointer[j]) / 2
                elif kind == "down":
                    b.w1.weight[rows], b.w2.weight[:, rows], b.b1[rows] = w1[i], w2[:, i], a.b1.reshape(g, size)[i]
                    b.pointer[g + m] = a.pointer[i] + 0.1 * a.pointer[i].norm() * F.normalize(t.randn_like(a.pointer[i]), dim=0)
        if c["lock"]:  # all the network had is frozen, but the word vectors of the rules of the fresh areas
            learn = {id(head.weight), id(head.bias)}
            for p in model.parameters():
                if id(p) in learn:
                    continue
                mask = t.ones_like(p, dtype=t.bool)
                for b in model.blocks:
                    if p is b.w1.weight or p is b.b1:
                        mask[g * size :] = False
                    elif p is b.w2.weight:
                        mask[:, g * size :] = False
                    elif p is b.pointer:
                        mask[g:] = False
                if p is model.words.weight:
                    mask[RULE + t.from_numpy(world.pool["new"]).to(device)] = False
                frozen.append((p, mask, p.detach().clone()))
    curve = [dict(phase="grown", how=c["how"], plan=[[f"{kind}:{i}:{j}" for kind, i, j in plan] for plan in plans], wrong_before=round(bad, 4))]
    fit(model, head, world, c, device, out, name, frozen, curve)


def cost(c, a):
    """multiply-adds of the blocks for one token with `a` parts (attention 4 d d, the parts, the pointer)"""
    return c["layers"] * (4 * c["d"] ** 2 + 2 * c["d"] * c["part"] * a + c["groups"] * c["d"])


def table(out, csv):
    """for every run: what the whole network gets, and the ladder by certainty with thresholds set on one half of the
    questions and read on the other (it may lose 1 point against the whole network)"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import pyramid_records as pr

    rows = []
    for f in sorted(os.listdir(out)):
        if not f.endswith(".json"):
            continue
        r, z = json.load(open(f"{out}/{f}")), np.load(f"{out}/{f[:-5]}.npz")
        lad, levels = r["ladder"], list(range(len(r["ladder"])))
        price = np.array([cost(r, a) for a in lad], float) / cost(r, lad[-1])
        row = dict(name=r["name"], how=r["how"], groups=r["groups"], areas=r["areas"], fresh=r["fresh"], phase=r["phase"], lock=r["lock"], replay=r.get("replay", 0.0), megabytes=r["megabytes"], wrong_all=r["wrong_all"])
        for key in ("one_old", "one_new", "two_same", "two_cross"):
            if f"{key}_right" not in z:
                continue
            ok, sure = z[f"{key}_right"], z[f"{key}_sure"]
            half = np.arange(ok.shape[1]) % 2 == 0
            limits, _ = pr.fit(levels, sure, ok, price, half, 1.0)
            take = pr.run(levels, limits, sure[:, ~half])
            got = ok[:, ~half][take, np.arange((~half).sum())].mean()
            paid = pr.price(levels, take, price)[0]
            fixed = max((ok[i, ~half].mean() for i in levels if price[i] <= paid), default=float("nan"))  # the best fixed number of parts that costs no more
            row.update({f"{key}_whole": round(100 * ok[-1, ~half].mean(), 1), f"{key}_one_part": round(100 * ok[0, ~half].mean(), 1), f"{key}_ladder": round(100 * got, 1),
                        f"{key}_ladder_cost": round(paid, 3), f"{key}_fixed_same_cost": round(100 * fixed, 1), f"{key}_parts": round(float(np.array(lad)[take].mean()), 2)})
        rows.append(row)
    keys = sorted({k for r in rows for k in r}, key=lambda k: (k not in ("name", "how", "groups"), k))
    with open(csv, "w") as f:
        f.write(",".join(keys) + "\n")
        for r in rows:
            f.write(",".join(str(r.get(k, "")) for k in keys) + "\n")
            print(json.dumps(r))


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif sys.argv[1] == "grow":
        grow(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        table(sys.argv[2], sys.argv[3])
