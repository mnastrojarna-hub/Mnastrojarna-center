"""A small world of rules: does a network whose facts lie in a memory use the freed room for deriving?
The experiment with the new element 4 of adn/README.md (docs/15-adn-r-vyzkumna-vetev.md, chapter 6, part A).

The world (keys things, rules; below the defaults).
  facts    60 000 things, each has two properties with a value 0..15       (480 000 bits)
  rules    200 hidden rules; a rule is a table that turns the two properties of a thing into a derived value 0..15.
           The rules are written nowhere: the network has to find them from examples.                (204 800 bits)
Questions.
  fact       "property P of thing N"                 the answer is one value
  one step   "rule R on thing N"                     the network writes both properties, then the derived value
  two steps  "rule R, then rule S, on thing N"       ... then rule S applied to the first result and property b
Both variants of the network write the same things; the only difference is the memory.
The memory holds facts only (both properties of the thing asked about).  A derived answer is never in it.
  memory=0   the place of the record is always empty: the facts have to go into the weights
  memory=1   the record is shown
  hard=H     share of things whose record is verified (layer 1, always true).  The rest have a guess (layer 3): in
             40 % of the questions one of its two properties is wrong, drawn anew in every question.
Kept apart (never asked in training): 20 % of the pairs (thing, rule) and 20 % of the pairs (rule, rule after it).
Deriving is measured on them.

  world2.py train OUT_DIR NAME [key=value ...]
        keys: memory hard  things rules apart  questions (millions)  mix_fact mix_one (the rest: two steps)
              d layers heads hidden  batch lr seed (of the training)  world (seed of the world)
              init=NAME    start from the finished network of another run in OUT_DIR (NAME.pt)
              split=1      a generator of its own for the names, the facts, the rules, the pairs kept apart and the
                           layers: the rules stay the same when the number of things changes, and the things of a
                           smaller world are the first things of a larger one (opponent's review, part 2; series G1d).
                           split=0 (the default) is the world of the earlier series, draw for draw.
              areas=N alike=A   with split=1: the rules are cut into N areas of uneven size; the rules of one area
                           share the share A of the cells of their tables (the kind of question; series G17 and G14)
              sets set_by set_soft   the direction coefficient chosen by the query (net.py; series G17).  With
                           set_by=cell the set is the area of the rule being applied, as if the address that found the
                           memory cell also set the weights (sets must equal areas).
              even=W       weight of the term that spreads the tokens over the sets (or over the parts); 0 = none
              plain=P      with split=1: the share of things whose two properties follow from the two pieces of the
                           name by a simple rule (one small list for each piece); the rest are random.  The spread of
                           the values is the same; only how much there is to remember changes.
              until=0.99   stop as soon as this share of the fact questions is answered right (0: never)
              group codes parts shared table_start   the chessboard of net.py: weights as sums of entries of a table
                    (group=4 codes=256: 2 bits a weight; group=1 codes=3: three values of a weight), learned with the
                    network from the share table_start of the training on (0 = from the first step)
        a stopped run continues from OUT_DIR/NAME.ckpt; uses a graphics card when there is one
  world2.py table OUT_DIR CSV NAME ...
        one row per run, and two controls without any network built from the same training questions as the first
        name: "exact_table" (the opponent's control: remembers every answer it has seen) and "rule_table" (a program
        that knows how the world is built and fills in the rule tables from the examples: the ceiling).
  world2.py split FOLDER CSV
        from the saved answers of finished runs (FOLDER/NAME.npz): how often the derived value is right among the
        questions where the network wrote both properties right, and among the others.  Needs no network and no card.

Test sets (3000 questions each):
  fact                    a fact, with the thing's own (true) record
  one_seen, one_apart     one step; the pair (thing, rule) was / was not asked in training
  two_seen, two_apart     two steps; the pair of rules was / was not asked in training
  fact_bare, one_apart_bare     the record taken away: what the network knows by itself
  fact_wrong, one_apart_wrong   a record of layer 3 with a wrong property (for a fact: the one asked about)
Beside "right" (the network writes everything itself) every set with a rule is also asked with the right values put in
place of what the network wrote before (the opponent's check of 1 January 2027: is it the facts, or the deriving?):
  given    both properties are put in right; the network only derives
  step2    two steps: the properties and the first result are put in right; the network only does the second step
"""

import json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn as nn
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import net

# WORLD_MAXRULES: room for more than 256 rules (the breadth run of series G14 with 64 areas has 384); the default layout is unchanged
V, PIECES, MAXRULES = 16, 256, int(os.environ.get("WORLD_MAXRULES", 256))
NAME, RULE = V, V + PIECES  # values 0..15, pieces of names, rules
ATTR = RULE + MAXRULES
NONE, TIER, ANS, PAD, KIND = ATTR + 2, ATTR + 3, ATTR + 7, ATTR + 8, ATTR + 9
VOCAB, LENGTH, WRONG = KIND + 3, 13, 0.4
BITS_PER_WEIGHT = 3.6  # adopted: arxiv.org/abs/2505.24832
DEFAULT = dict(memory=1, hard=1.0, things=60_000, rules=200, apart=0.2, questions=8.0, mix_fact=0.3, mix_one=0.4,
               d=64, layers=3, heads=4, hidden=0, groups=0, active=0, table=0, table_start=0.0, group=0, codes=256, parts=1, shared=1, batch=512, lr=2e-3, seed=0, world=0,
               init="", until=0.0, split=0, plain=0.0, areas=0, alike=0.5, sets=0, set_by="each", set_soft=0, even=0.0)
SETS = ("fact", "one_seen", "one_apart", "two_seen", "two_apart", "fact_bare", "one_apart_bare", "fact_wrong", "one_apart_wrong")


class World:
    def __init__(self, c):
        self.E, self.R = E, R = c["things"], c["rules"]
        if c.get("split"):
            gen = lambda part: np.random.default_rng([1000 + c["world"], part])
            codes = gen(0).permutation(PIECES * PIECES)[:E]
            self.name = np.stack([codes // PIECES, codes % PIECES], 1)
            g = gen(1)
            self.fact = g.integers(0, V, (E, 2))
            by_piece = np.stack([g.permutation(PIECES) % V for _ in range(2)])  # every value for the same number of pieces
            simple = g.random(E) < c.get("plain", 0.0)
            self.fact[simple] = np.stack([by_piece[0][self.name[simple, 0]], by_piece[1][self.name[simple, 1]]], 1)
            g = gen(2)
            self.table, self.apart2 = g.integers(0, V, (R, V, V)), g.random((R, R)) < c["apart"]
            if c.get("areas"):
                g, n = gen(5), c["areas"]
                share = 1.0 + np.arange(n) % 4  # areas of uneven size: 1, 2, 3, 4, 1, 2 ...
                self.area = np.sort(g.choice(n, R, p=share / share.sum()))  # the area of every rule
                self.table = np.where(g.random((R, V, V)) < c["alike"], g.integers(0, V, (n, V, V))[self.area], self.table)
            self.apart = gen(3).random((E, R)) < c["apart"]
            self.tier = np.where(gen(4).random(E) < c["hard"], 1, 3)
        else:  # one generator for everything, as in the series before G1d: the rules change with the number of things
            rng = np.random.default_rng(1000 + c["world"])
            codes = rng.permutation(PIECES * PIECES)[:E]
            self.name = np.stack([codes // PIECES, codes % PIECES], 1)
            self.fact = rng.integers(0, V, (E, 2))
            self.table = rng.integers(0, V, (R, V, V))
            self.apart = rng.random((E, R)) < c["apart"]  # pairs (thing, rule) never asked in training
            self.apart2 = rng.random((R, R)) < c["apart"]  # pairs of rules never asked one after the other
            self.tier = np.where(rng.random(E) < c["hard"], 1, 3)
        self.mix = [c["mix_fact"], c["mix_one"], 1 - c["mix_fact"] - c["mix_one"]]

    def draw(self, rng, n):
        """training questions: kind (0 fact, 1 one step, 2 two steps), thing, rules, property, and the spoiling of guesses"""
        kind, e, attr = rng.choice(3, n, p=self.mix), rng.integers(0, self.E, n), rng.integers(0, 2, n)
        r1, r2 = rng.integers(0, self.R, n), rng.integers(0, self.R, n)
        for _ in range(12):
            bad = ((kind > 0) & self.apart[e, r1]) | ((kind == 2) & self.apart2[r1, r2])
            if not bad.any():
                break
            r1[bad], r2[bad] = rng.integers(0, self.R, int(bad.sum())), rng.integers(0, self.R, int(bad.sum()))
        kind[((kind > 0) & self.apart[e, r1]) | ((kind == 2) & self.apart2[r1, r2])] = 0
        spoil = np.where((self.tier[e] == 3) & (rng.random(n) < WRONG), rng.integers(0, 2, n), -1)
        return kind, e, r1, r2, attr, spoil, rng.integers(1, V, n)

    def truth(self, kind, e, r1, r2, attr):
        """the four things the network writes (PAD where nothing is asked) and which of them is the answer"""
        a, b = self.fact[e, 0], self.fact[e, 1]
        d1 = self.table[r1, a, b]
        out = np.full((len(e), 4), PAD, np.int64)
        out[:, 0] = np.where(kind == 0, self.fact[e, attr], a)
        out[:, 1], out[:, 2] = np.where(kind > 0, b, PAD), np.where(kind > 0, d1, PAD)
        out[:, 3] = np.where(kind == 2, self.table[r2, d1, b], PAD)
        return out, np.array([0, 2, 3])[kind]

    def rows(self, kind, e, r1, r2, attr, memory=True, spoil=None, shift=None, tier=None):
        n, rec = len(e), self.fact[e].copy()
        tier = self.tier[e] if tier is None else tier
        if spoil is not None:
            for k in (0, 1):
                rec[spoil == k, k] = (rec[spoil == k, k] + shift[spoil == k]) % V
        has = (tier > 0) & bool(memory)
        seq = np.full((n, LENGTH), PAD, np.int64)
        seq[:, 0], seq[:, 1:3] = KIND + kind, NAME + self.name[e]
        seq[:, 3], seq[:, 4] = np.where(kind == 0, ATTR + attr, RULE + r1), np.where(kind == 2, RULE + r2, PAD)
        seq[:, 5:7], seq[:, 7], seq[:, 8] = np.where(has[:, None], rec, NONE), TIER + np.where(has, tier, 0), ANS
        seq[:, 9:13] = self.truth(kind, e, r1, r2, attr)[0]
        return seq

    def tests(self, n=3000):
        """the same for every variant"""
        rng, sets = np.random.default_rng(123), {}

        def pick(kind, first_apart, second_apart=None):
            got = [np.empty(0, int)] * 4
            while len(got[0]) < n:
                e, r1, r2, attr = rng.integers(0, self.E, 4 * n), rng.integers(0, self.R, 4 * n), rng.integers(0, self.R, 4 * n), rng.integers(0, 2, 4 * n)
                ok = np.ones(4 * n, bool) if kind == 0 else self.apart[e, r1] == first_apart
                if second_apart is not None:
                    ok &= self.apart2[r1, r2] == second_apart
                got = [np.concatenate([g, x[ok]]) for g, x in zip(got, (e, r1, r2, attr))]
            return dict(kind=np.full(n, kind), e=got[0][:n], r1=got[1][:n], r2=got[2][:n], attr=got[3][:n], spoil=None, shift=None, tier=None)

        sets["fact"], sets["one_seen"], sets["one_apart"] = pick(0, None), pick(1, False), pick(1, True)
        sets["two_seen"], sets["two_apart"] = pick(2, False, False), pick(2, False, True)
        for k in ("fact", "one_apart"):
            s = sets[k]
            sets[k + "_bare"] = dict(s, tier=np.zeros(n, int))
            sets[k + "_wrong"] = dict(s, tier=np.full(n, 3), spoil=s["attr"] if k == "fact" else rng.integers(0, 2, n), shift=rng.integers(1, V, n))
        return sets


def make(c, device):
    net.VOCAB, net.CTX = VOCAB, LENGTH - 1
    t.manual_seed(c["seed"])
    c = dict(c, hidden=c["hidden"] or 4 * c["d"])
    return net.Net(c).to(device), nn.Linear(c["d"], 1).to(device)


@t.no_grad()
def answer(model, head, seq, device, force=0):
    """greedy: the four things written one after another, and the coefficient of certainty given before writing.
    force=N: the network reads the right first N things in place of what it wrote itself (what it wrote is still returned)"""
    out, sure = [], []
    for i in range(0, len(seq), 4096):
        x = t.from_numpy(seq[i : i + 4096, : LENGTH - 1]).clone().to(device)
        true = x[:, 9:].clone()
        x[:, 9:] = PAD
        w, got = model.words.get(), []
        for pos in range(8, 12):
            h = model.hidden(x, w)
            if pos == 8:
                sure.append(t.sigmoid(head(h[:, 8])).squeeze(1).cpu().numpy())
            got.append((h[:, pos] @ w.T).argmax(-1))
            if pos < 11:
                x[:, pos + 1] = true[:, pos - 8] if pos - 8 < force else got[-1]
        out.append(t.stack(got, 1).cpu().numpy())
    return np.concatenate(out), np.concatenate(sure)


def settings(args):
    c = dict(DEFAULT)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    return c


def train(out, name, args):
    c = settings(args)
    device = "cuda" if t.cuda.is_available() else "cpu"
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    world, (model, head) = World(c), make(c, device)
    if c["sets"] and c["set_by"] == "cell":
        assert c["sets"] == c["areas"] and c["split"], "set_by=cell: one set for each area of the world (split=1 areas=sets)"
        area = t.full((VOCAB,), -1, dtype=t.long)
        area[RULE : RULE + world.R] = t.from_numpy(world.area)
        area = area.to(device)

        def cells(ids):  # the area of the rule being applied: the first rule's from its place on, the second rule's at its own step
            a1, a2 = area[ids[:, 3]], area[ids[:, 4]]
            cell = a1[:, None].repeat(1, ids.shape[1])
            cell[:, :3] = -1
            if ids.shape[1] > 11:
                cell[:, 11] = t.where(a2 >= 0, a2, a1)
            return cell

        model.cells = cells
    tests = world.tests()
    params = list(model.parameters()) + list(head.parameters())
    opt = t.optim.AdamW([dict(params=[p for p in params if p.ndim == 2], weight_decay=0.01), dict(params=[p for p in params if p.ndim != 2], weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    steps, curve, first, spent, keep = int(c["questions"] * 1e6 / c["batch"]), [], 0, 0.0, f"{out}/{name}.ckpt"
    marks = {int(steps * f): f for f in (0.0625, 0.125, 0.25, 0.5, 0.75, 1.0)}
    log = open(f"{out}/{name}.log", "a")
    if os.path.exists(keep):
        saved = t.load(keep, map_location=device)
        model.load_state_dict(saved["state"]), head.load_state_dict(saved["head"]), opt.load_state_dict(saved["opt"])
        first, spent, curve = saved["step"], saved["seconds"], saved["curve"]
    elif c["init"]:
        saved = t.load(f"{out}/{c['init']}.pt", map_location=device)
        model.load_state_dict(saved["state"]), head.load_state_dict(saved["head"])
    began = time.time() - spent

    def measure():
        got = {}
        for key, s in tests.items():
            ans, sure = answer(model, head, world.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], c["memory"], s["spoil"], s["shift"], s["tier"]), device)
            want, last = world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"])
            rows = np.arange(len(ans))
            facts = ans[:, 0] == want[:, 0] if s["kind"][0] == 0 else (ans[:, :2] == want[:, :2]).all(1)
            got[key] = dict(right=ans[rows, last] == want[rows, last], facts=facts, sure=sure)
            if s["kind"][0] > 0:  # the same questions with the right values put in: what is the deriving alone worth
                seq = world.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], c["memory"], s["spoil"], s["shift"], s["tier"])
                got[key]["given"] = answer(model, head, seq, device, force=2)[0][rows, last] == want[rows, last]
                if s["kind"][0] == 2:
                    got[key]["step2"] = answer(model, head, seq, device, force=3)[0][:, 3] == want[:, 3]
        return got

    def point(share, step):
        got = measure()
        curve.append(dict(share=share, questions_million=round((step + 1) * c["batch"] / 1e6, 3), **{k: round(float(g["right"].mean()), 4) for k, g in got.items()},
                          **{f"{f}_{k}": round(float(g[f].mean()), 4) for k, g in got.items() for f in ("given", "step2") if f in g},
                          facts_one_apart=round(float(got["one_apart"]["facts"].mean()), 4)))
        print(json.dumps(curve[-1]), file=log, flush=True)
        return got

    switch, moved, done = int(c["table_start"] * steps), 0, steps
    for step in range(first, steps):
        if c["group"] and step >= switch and not all(bool(b.on) for b, _ in model.books()):
            model.start_books()  # the chessboard is switched on (after a stop the saved state already has it on)
        elif c["group"] and step > switch and step % 2000 == 0:
            moved += model.refresh_books()
        rate = c["lr"] * min(1, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        rng = np.random.default_rng([c["seed"] + 1, step])
        kind, e, r1, r2, attr, spoil, shift = world.draw(rng, c["batch"])
        seq = t.from_numpy(world.rows(kind, e, r1, r2, attr, c["memory"], spoil, shift)).to(device)
        w = model.words.get()
        h = model.hidden(seq[:, : LENGTH - 1], w)
        logits, want = h[:, 8:12] @ w.T, seq[:, 9:13]
        asked = want != PAD
        loss = F.cross_entropy(logits[asked], want[asked])
        ok = ((logits.argmax(-1) == want) | ~asked).all(1).float()  # was everything the network wrote right just now
        certain = F.binary_cross_entropy_with_logits(head(h[:, 8]).squeeze(1), ok)
        opt.zero_grad(set_to_none=True)
        (loss + 0.2 * certain + c["even"] * sum(b.extra for b in model.blocks)).backward()  # even=0: as before
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        if step % 200 == 0 or step == steps - 1:
            print(f"step {step} of {steps} loss {loss.item():.4f} right {ok.mean().item():.3f} seconds {time.time() - began:.0f}", file=log, flush=True)
        if step + 1 in marks:
            got = point(marks[step + 1], step)
        elif c["until"] and (step + 1) % 500 == 0:
            s = tests["fact"]
            known = answer(model, head, world.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], c["memory"]), device)[0][:, 0] == world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"])[0][:, 0]
            if known.mean() >= c["until"]:
                got, done = point(round((step + 1) / steps, 4), step), step + 1
                break
        if (step + 1) % 1000 == 0 and step + 1 < steps:
            t.save(dict(state=model.state_dict(), head=head.state_dict(), opt=opt.state_dict(), step=step + 1, seconds=time.time() - began, curve=curve), keep)
    skip = ("values", "scale") if c["group"] else ()  # the chessboard: the table and the scales of rows are not weights of the network
    weights = sum(p.numel() for n, p in model.named_parameters() if not n.endswith(skip))
    np.savez(f"{out}/{name}.npz", **{f"{k}_{f}": v for k, g in got.items() for f, v in g.items()})
    t.save(dict(state=model.state_dict(), head=head.state_dict()), f"{out}/{name}.pt")  # the finished network: another run can start from it
    # what the run really took (the owner and the opponent, 1 January 2027): time, memory of the card and of the computer, speed of answering
    import resource

    s, clock = tests["one_apart"], time.time()
    answer(model, head, world.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], c["memory"]), device)
    took = dict(seconds=round(time.time() - began), questions_done=round(done * c["batch"] / 1e6, 3), answers_per_second=round(len(s["e"]) / max(time.time() - clock, 1e-9)),
                peak_card_megabytes=round(t.cuda.max_memory_allocated() / 1e6, 1) if device == "cuda" else None,
                peak_computer_megabytes=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1))
    # how full the table is (the owner, 1 January 2027: a part that is 80 % full asks for a new part): the share of table
    # entries some group points to, the share of the possible combinations of entries in use, and how evenly they are used
    fill = {}
    if c["group"]:
        with t.no_grad():
            used = entries = distinct = possible = 0
            spread, weight = 0.0, 0
            for book, mats in model.books():
                x = t.cat([m.groups() for m in mats]).detach()
                idx, codes = book.point(x), book.values.shape[1]
                used += sum(int((t.bincount(i, minlength=codes) > 0).sum()) for i in idx)
                entries += len(idx) * codes
                count = t.unique(t.stack(idx, 1), dim=0, return_counts=True)[1].double()
                most = min(len(x), codes ** len(idx))
                distinct += len(count)
                possible += most
                share = count / count.sum()
                spread += float(-(share * share.log()).sum() / max(math.log(most), 1e-9)) * len(x)
                weight += len(x)
        fill = dict(entries_used=round(100 * used / entries, 1), combinations_used=round(100 * distinct / possible, 1), addresses_even=round(100 * spread / weight, 1))
    if c["sets"] and c["areas"] and c["split"]:  # do the chosen sets follow the areas?  (one step, at the place where the rule is applied)
        s = tests["one_apart"]
        with t.no_grad():
            model.hidden(t.from_numpy(world.rows(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], c["memory"])[:, : LENGTH - 1]).to(device))
        for n, b in enumerate(model.blocks):
            chosen = b.picked.argmax(1).reshape(len(s["e"]), LENGTH - 1)[:, 10].cpu().numpy()
            both = np.zeros((c["sets"], c["areas"]))
            np.add.at(both, (chosen, world.area[s["r1"]]), 1)
            fill[f"sets_follow_areas_{n}"] = round(100 * float(both.max(1).sum() / both.sum()), 1)  # share of questions in the main area of their set
            fill[f"sets_in_use_{n}"] = int((both.sum(1) >= 0.01 * both.sum()).sum())
    row = dict(name=name, **c, weights=weights, megabytes=round(model.bill()[0], 4), madds=round(model.bill()[1]), **fill, room_kilobits=round(weights * BITS_PER_WEIGHT / 1000),
               facts_kilobits=c["things"] * 8 // 1000, rules_kilobits=c["rules"] * V * V * 4 // 1000, device=device, curve=curve, **took,
               **{f"right_{k}": round(float(g["right"].mean()) * 100, 1) for k, g in got.items()}, **{f"facts_{k}": round(float(g["facts"].mean()) * 100, 1) for k, g in got.items()},
               **{f"sure_{k}": round(float(g["sure"].mean()) * 100, 1) for k, g in got.items()},
               **{f"{f}_{k}": round(float(g[f].mean()) * 100, 1) for k, g in got.items() for f in ("given", "step2") if f in g})
    json.dump(row, open(f"{out}/{name}.json", "w"))
    print(json.dumps({k: v for k, v in row.items() if k != "curve"}), flush=True)
    if os.path.exists(keep):
        os.remove(keep)


def controls(c):
    """two programs without a network, fed the same training questions as the networks"""
    world, steps = World(c), int(c["questions"] * 1e6 / c["batch"])
    seen_pair = np.zeros((world.E, world.R), bool)
    cell = np.zeros((world.R, V, V), bool)  # which cells of the rule tables an example has shown
    two = []  # the questions with two steps that were asked (thing, rule, rule), as one number each
    for step in range(steps):
        kind, e, r1, r2, attr, _, _ = world.draw(np.random.default_rng([c["seed"] + 1, step]), c["batch"])
        a, b = world.fact[e, 0], world.fact[e, 1]
        one, both = kind > 0, kind == 2
        seen_pair[e[one], r1[one]] = True
        cell[r1[one], a[one], b[one]] = True
        d1 = world.table[r1[both], a[both], b[both]]
        cell[r2[both], d1, b[both]] = True
        two.append((e[both].astype(np.int64) * world.R + r1[both]) * world.R + r2[both])
    two = np.unique(np.concatenate(two))
    rows = []
    for name in ("exact_table", "rule_table"):
        row = dict(name=name, memory=1, hard=c["hard"], world=c["world"], questions=c["questions"], weights=0)
        for key, s in world.tests().items():
            a, b = world.fact[s["e"], 0], world.fact[s["e"], 1]
            if s["kind"][0] == 0:  # a fact: both programs keep every fact they were shown, and the memory has it too
                ok = np.ones(len(a), bool)
            elif name == "exact_table":  # knows an answer only when this very question was asked before
                ok = seen_pair[s["e"], s["r1"]] if s["kind"][0] == 1 else np.isin((s["e"].astype(np.int64) * world.R + s["r1"]) * world.R + s["r2"], two)
            else:  # knows the build of the world: the answer follows when the needed cells were shown
                ok = cell[s["r1"], a, b]
                if s["kind"][0] == 2:
                    ok = ok & cell[s["r2"], world.table[s["r1"], a, b], b]
            row[f"right_{key}"] = round(float(ok.mean()) * 100, 1)
        kept = int(seen_pair.sum()) + len(two) if name == "exact_table" else int(cell.sum())
        row["megabytes"] = round((world.E * 2 * 4 + kept * (4 if name == "rule_table" else 36)) / 8e6, 4)  # facts + 4 bits a cell, or 36 bits a remembered question
        rows.append(row)
    return rows


def table(out, csv, names):
    import pandas as pd

    runs = [json.load(open(f"{out}/{n}.json")) for n in names]
    keep = ["name", "memory", "hard", "world", "d", "group", "codes", "parts", "shared", "weights", "megabytes", "room_kilobits", "questions"] + [f"right_{k}" for k in SETS] + ["facts_one_apart", "sure_one_apart", "sure_one_apart_wrong"]
    keep += ["things", "rules", "init", "questions_done", "given_one_seen", "given_one_apart", "given_two_seen", "given_two_apart", "step2_two_seen", "step2_two_apart", "facts_two_apart",
             "seconds", "answers_per_second", "peak_card_megabytes", "peak_computer_megabytes", "entries_used", "combinations_used", "addresses_even"]
    keep += ["split", "plain", "areas", "alike", "sets", "set_by", "set_soft", "groups", "active", "hidden", "madds", "sets_follow_areas_0", "sets_in_use_0"]
    rows = controls(runs[0]) + [{k: r.get(k) for k in keep} for r in runs]
    frame = pd.DataFrame(rows).reindex(columns=keep)
    frame.to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(frame.to_string(index=False))
    curves = pd.DataFrame([dict(name=r["name"], memory=r["memory"], d=r["d"], world=r["world"], **p) for r in runs for p in r["curve"]])
    curves.to_csv(csv.replace(".csv", "_curves.csv"), index=False)


def split(folder, csv):
    """Is a wrong derived value only a wrong fact?  For every finished run: the share of questions with both properties
    written right, and the share of right derived values among those questions and among the others."""
    import glob
    import pandas as pd

    rows = []
    for f in sorted(glob.glob(f"{folder}/*.npz")):
        z, r = np.load(f, allow_pickle=False), dict(name=os.path.basename(f)[:-4])
        for k in ("one_seen", "one_apart", "two_seen", "two_apart"):
            if f"{k}_facts" not in z.files:
                continue
            right, facts = z[f"{k}_right"], z[f"{k}_facts"]
            r.update({f"{k}_questions_with_facts_right": int(facts.sum()), f"{k}_facts_right": round(100 * float(facts.mean()), 1),
                      f"{k}_right": round(100 * float(right.mean()), 1),
                      f"{k}_right_where_facts_right": round(100 * float(right[facts].mean()), 1) if facts.sum() >= 30 else None,
                      f"{k}_right_where_facts_wrong": round(100 * float(right[~facts].mean()), 1) if (~facts).sum() >= 30 else None})
        rows.append(r)
    frame = pd.DataFrame(rows)
    frame.to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(frame[[c for c in frame.columns if c == "name" or c.startswith("one_")]].to_string(index=False))


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif sys.argv[1] == "split":
        split(sys.argv[2], sys.argv[3])
    else:
        table(sys.argv[2], sys.argv[3], sys.argv[4:])
