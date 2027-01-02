"""Laws in the memory: when the network reads the rules from a memory too, how small and how coarse can it be?
Series G18 (docs/15-adn-r-vyzkumna-vetev.md, chapter 21).  The owner's second layer of the memory: laws that can be rewritten.

The world is the world of rules of world2.py (split=1): things with two properties 0..15, and hidden rules, each a
table that turns the two properties into a derived value.  In the series before, the rule tables were written nowhere:
the network had to hold them in its weights (200 rules x 256 cells x 4 bits = 204 800 bits).  Here the memory holds the
laws as well.  A question is answered in steps, and each step is one reading of the memory:

  place  0      kind of question (fact, one step, two steps)
         1-2    name of the thing
         3-4    the property asked about, or the first rule and the second rule
         5-7    reading 1: the record of the thing (both properties) and its layer
         8      "answer"
         9-10   the network writes both properties            (a fact question ends after place 9)
         11-26  reading 2: the row of the first rule for the first property THE NETWORK WROTE (16 cells, one for
                each value of the second property).  The address is the rule named in the question and the network's
                own output; a wrong property fetches a wrong row.
         27     the network writes the derived value: it has to pick the cell of the second property
         28-43  reading 3: the row of the second rule for the derived value the network wrote
         44     the network writes the second derived value

  laws=1   the rows are shown
  laws=0   the places of the rows are empty: the rules have to go into the weights (the earlier series, same length)

The finding of the address is not learned (as for the facts).  What is learned: how to read.
Kept apart: the share `new` of the rules (the last ones) is NEVER asked in training: they are laws written into the
memory after the training.  Of the other rules, 20 % of the pairs (thing, rule) and 20 % of the pairs (rule, rule after
it) are never asked either, as in world2.py.

  laws.py train OUT_DIR NAME [key=value ...]
        keys: laws things rules new apart  questions (millions)  mix_fact mix_one (the rest: two steps)
              d layers heads hidden  batch lr seed world   group codes parts shared table_start (coarse weights, net.py)
        a stopped run continues from OUT_DIR/NAME.ckpt
  laws.py table OUT_DIR [NAME ...]

Test sets (3000 questions each; the network writes everything itself, its own outputs address the memory):
  fact
  one_apart        one step, a trained rule, the pair (thing, rule) never asked
  one_new          one step, a rule never asked in training (a law written after the training)
  one_rewritten    one step, a trained rule whose row in the memory shows OTHER values (the law was rewritten after
                   the training).  Right = the answer by the row in the memory.  "old" = the share answered by the
                   law as it was in training.
  one_bare         one_apart with the rows taken away: what the network holds by itself
  two_apart        two steps, trained rules, the pair of rules never asked one after the other
  two_new          two steps, both rules never asked in training
"""

import json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import net
import world2 as w2
from world2 import V, NAME, RULE, ATTR, NONE, TIER, ANS, PAD, KIND, VOCAB

LENGTH, ROW1, ROW2 = 45, 11, 28
OUT = (9, 10, 27, 44)  # the places the network writes
DEFAULT = dict(laws=1, things=5000, rules=200, new=0.2, apart=0.2, questions=4.0, mix_fact=0.2, mix_one=0.4, d=64, layers=3, heads=4, hidden=0, groups=0, active=0, table=0,
               table_start=0.0, group=0, codes=256, parts=1, shared=1, batch=512, lr=2e-3, seed=0, world=0)
WORLD = dict(split=1, plain=0.0, areas=0, alike=0.5, hard=1.0, mix_fact=0.2, mix_one=0.4)  # what world2.World reads beside things, rules, apart, world
SETS = ("fact", "one_apart", "one_new", "one_rewritten", "one_bare", "two_apart", "two_new")


class World:
    def __init__(self, c):
        self.w = w2.World(dict(WORLD, things=c["things"], rules=c["rules"], apart=c["apart"], world=c["world"]))
        self.E, self.R = self.w.E, self.w.R
        self.old = self.R - int(round(c["new"] * self.R))  # rules 0..old-1 are trained; the rest are written afterwards
        self.table = self.w.table
        self.other = np.random.default_rng([1000 + c["world"], 9]).integers(0, V, self.table.shape)  # the rewritten laws
        self.mix = [c["mix_fact"], c["mix_one"], 1 - c["mix_fact"] - c["mix_one"]]

    def draw(self, rng, n):
        kind, e, attr = rng.choice(3, n, p=self.mix), rng.integers(0, self.E, n), rng.integers(0, 2, n)
        r1, r2 = rng.integers(0, self.old, n), rng.integers(0, self.old, n)
        bad = lambda: ((kind > 0) & self.w.apart[e, r1]) | ((kind == 2) & self.w.apart2[r1, r2])
        for _ in range(12):
            b = bad()
            if not b.any():
                break
            r1[b], r2[b] = rng.integers(0, self.old, int(b.sum())), rng.integers(0, self.old, int(b.sum()))
        kind[bad()] = 0
        return kind, e, r1, r2, attr

    def truth(self, kind, e, r1, r2, attr, table=None):
        """what the network writes at the four places (PAD where nothing is asked) and which one is the answer"""
        table = self.table if table is None else table
        a, b = self.w.fact[e, 0], self.w.fact[e, 1]
        d1 = table[r1, a, b]
        out = np.full((len(e), 4), PAD, np.int64)
        out[:, 0] = np.where(kind == 0, self.w.fact[e, attr], a)
        out[:, 1], out[:, 2] = np.where(kind > 0, b, PAD), np.where(kind > 0, d1, PAD)
        out[:, 3] = np.where(kind == 2, table[r2, d1, b], PAD)
        return out, np.array([0, 2, 3])[kind]

    def head(self, kind, e, r1, r2, attr):
        """the question and the record of the thing; the rest of the row is empty"""
        seq = np.full((len(e), LENGTH), PAD, np.int64)
        seq[:, 0], seq[:, 1:3] = KIND + kind, NAME + self.w.name[e]
        seq[:, 3], seq[:, 4] = np.where(kind == 0, ATTR + attr, RULE + r1), np.where(kind == 2, RULE + r2, PAD)
        seq[:, 5:7], seq[:, 7], seq[:, 8] = self.w.fact[e], TIER + 1, ANS
        return seq

    def row(self, rule, value, laws, table=None):
        """one reading of the memory of laws: the row of the rule for the value (16 cells); empty without the memory or for a value that is no value"""
        table = self.table if table is None else table
        ok = (value >= 0) & (value < V)
        cells = table[rule, np.where(ok, value, 0)]
        return np.where(ok[:, None] & bool(laws), cells, NONE)

    def rows(self, kind, e, r1, r2, attr, laws):
        """training rows: the readings are made with the right values (the network is shown what it should have written)"""
        seq, (want, _) = self.head(kind, e, r1, r2, attr), self.truth(kind, e, r1, r2, attr)
        seq[:, 9], seq[:, 10], seq[:, 27], seq[:, 44] = want.T
        one, two = kind > 0, kind == 2
        seq[one, ROW1 : ROW1 + V] = self.row(r1[one], want[one, 0], laws)
        seq[two, ROW2 : ROW2 + V] = self.row(r2[two], want[two, 2], laws)
        return seq

    def tests(self, n=3000):
        rng, sets = np.random.default_rng(123), {}

        def pick(kind, new, first_apart=True, second_apart=None):
            lo, hi = (self.old, self.R) if new else (0, self.old)
            got = [np.empty(0, int)] * 4
            while len(got[0]) < n:
                e, r1, r2, attr = rng.integers(0, self.E, 4 * n), rng.integers(lo, hi, 4 * n), rng.integers(lo, hi, 4 * n), rng.integers(0, 2, 4 * n)
                ok = np.ones(4 * n, bool)
                if kind > 0 and not new:
                    ok &= self.w.apart[e, r1] == first_apart
                if second_apart is not None and not new:
                    ok &= self.w.apart2[r1, r2] == second_apart
                got = [np.concatenate([g, x[ok]]) for g, x in zip(got, (e, r1, r2, attr))]
            return dict(kind=np.full(n, kind), e=got[0][:n], r1=got[1][:n], r2=got[2][:n], attr=got[3][:n])

        sets["fact"], sets["one_apart"], sets["one_new"] = pick(0, False), pick(1, False), pick(1, True)
        sets["one_rewritten"], sets["one_bare"] = dict(sets["one_apart"], rewritten=True), dict(sets["one_apart"], bare=True)
        sets["two_apart"], sets["two_new"] = pick(2, False, False, True), pick(2, True)
        return sets


@t.no_grad()
def answer(model, world, s, laws, device):
    """greedy; the rows of the laws are fetched with what the network itself wrote"""
    table = world.other if s.get("rewritten") else world.table
    laws = laws and not s.get("bare")
    seq, got = world.head(s["kind"], s["e"], s["r1"], s["r2"], s["attr"]), []
    one, two = s["kind"] > 0, s["kind"] == 2
    w = model.words.get()
    for step, place in enumerate(OUT):
        out = []
        for i in range(0, len(seq), 2048):
            x = t.from_numpy(seq[i : i + 2048, :place]).to(device)
            out.append((model.hidden(x, w)[:, -1] @ w.T).argmax(-1).cpu().numpy())
        got.append(np.concatenate(out))
        seq[:, place] = got[-1]
        if step == 1:
            seq[one, ROW1 : ROW1 + V] = world.row(s["r1"][one], got[0][one], laws, table)
        if step == 2:
            seq[two, ROW2 : ROW2 + V] = world.row(s["r2"][two], got[2][two], laws, table)
    return np.stack(got, 1)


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
    net.VOCAB, net.CTX = VOCAB, LENGTH - 1
    t.manual_seed(c["seed"])
    c = dict(c, hidden=c["hidden"] or 4 * c["d"])
    world, model = World(c), net.Net(c).to(device)
    tests = world.tests()
    params = list(model.parameters())
    opt = t.optim.AdamW([dict(params=[p for p in params if p.ndim == 2], weight_decay=0.01), dict(params=[p for p in params if p.ndim != 2], weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    steps, curve, first, spent, keep = int(c["questions"] * 1e6 / c["batch"]), [], 0, 0.0, f"{out}/{name}.ckpt"
    marks = {int(steps * f): f for f in (0.0625, 0.125, 0.25, 0.5, 0.75, 1.0)}
    log = open(f"{out}/{name}.log", "a")
    if os.path.exists(keep):
        saved = t.load(keep, map_location=device)
        model.load_state_dict(saved["state"]), opt.load_state_dict(saved["opt"])  # the saved state says whether the coarse weights are already on
        first, spent, curve = saved["step"], saved["seconds"], saved["curve"]
    began = time.time() - spent
    places = t.tensor(OUT, device=device)

    def measure():
        got = {}
        for key, s in tests.items():
            ans = answer(model, world, s, c["laws"], device)
            want, last = world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], world.other if s.get("rewritten") else None)
            rows = np.arange(len(ans))
            got[key] = float((ans[rows, last] == want[rows, last]).mean())
            if s.get("rewritten"):  # how often the network answers by the law as it was in training (where the two differ)
                was = world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"])[0]
                differ = was[rows, last] != want[rows, last]
                got["one_rewritten_old"] = float((ans[rows, last] == was[rows, last])[differ].mean())
        return got

    switch = int(c["table_start"] * steps)
    for step in range(first, steps):
        if c["group"] and step >= switch and not all(bool(b.on) for b, _ in model.books()):
            model.start_books()
        elif c["group"] and step > switch and step % 2000 == 0:
            model.refresh_books()
        rate = c["lr"] * min(1, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        rng = np.random.default_rng([c["seed"] + 1, step])
        seq = t.from_numpy(world.rows(*world.draw(rng, c["batch"]), c["laws"])).to(device)
        w = model.words.get()
        h = model.hidden(seq[:, : LENGTH - 1], w)
        logits, want = h[:, places - 1] @ w.T, seq[:, places]
        asked = want != PAD
        loss = F.cross_entropy(logits[asked], want[asked])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        if step % 200 == 0 or step == steps - 1:
            ok = ((logits.argmax(-1) == want) | ~asked).all(1).float().mean().item()
            print(f"step {step} of {steps} loss {loss.item():.4f} right {ok:.3f} seconds {time.time() - began:.0f}", file=log, flush=True)
        if step + 1 in marks:
            got = measure()
            curve.append(dict(share=marks[step + 1], questions_million=round((step + 1) * c["batch"] / 1e6, 3), **{k: round(v, 4) for k, v in got.items()}))
            print(json.dumps(curve[-1]), file=log, flush=True)
        if (step + 1) % 1000 == 0 and step + 1 < steps:
            t.save(dict(state=model.state_dict(), opt=opt.state_dict(), step=step + 1, seconds=time.time() - began, curve=curve), keep)
    megabytes, madds = model.bill()
    skip = ("values", "scale") if c["group"] else ()
    weights = sum(p.numel() for n, p in model.named_parameters() if not n.endswith(skip))
    law_bits, fact_bits = world.R * V * V * 4, world.E * 2 * 4
    row = dict(name=name, **c, weights=weights, megabytes=round(megabytes, 4), madds_a_piece=round(madds), pieces_a_two_step_question=LENGTH - 1,
               memory_of_laws_megabytes=round(law_bits / 8e6, 4) if c["laws"] else 0.0, memory_of_facts_megabytes=round(fact_bits / 8e6, 4),
               **{f"right_{k}": round(100 * v, 1) for k, v in curve[-1].items() if k not in ("share", "questions_million")},
               questions_done=round(steps * c["batch"] / 1e6, 3), seconds=round(time.time() - began), curve=curve)
    json.dump(row, open(f"{out}/{name}.json", "w"))
    t.save(dict(state=model.state_dict()), f"{out}/{name}.pt")
    if os.path.exists(keep):
        os.remove(keep)
    print(json.dumps({k: v for k, v in row.items() if k != "curve"}), flush=True)


def table(out, names):
    names = names or sorted(f[:-5] for f in os.listdir(out) if f.endswith(".json"))
    rows = [json.load(open(f"{out}/{n}.json")) for n in names if os.path.exists(f"{out}/{n}.json")]
    form = lambda r: "exact" if not r["group"] else f"{math.log2(r['codes']) / r['group']:.3g} bits"
    print("=== G18 RESULTS BEGIN ===")
    print(f"{'name':24s} {'laws':>4s} {'d':>3s} {'weights':>8s} {'form':>9s} {'megabytes':>9s} {'fact':>5s} {'apart':>6s} {'new':>5s} {'rewr.':>6s} {'(old)':>6s} {'bare':>5s} {'2 apart':>7s} {'2 new':>6s} {'mil.q':>6s}")
    for r in rows:
        g = lambda k: f"{r.get('right_' + k, float('nan')):.1f}"
        print(f"{r['name']:24s} {r['laws']:4d} {r['d']:3d} {r['weights']:8d} {form(r):>9s} {r['megabytes']:9.4f} {g('fact'):>5s} {g('one_apart'):>6s} {g('one_new'):>5s} {g('one_rewritten'):>6s} "
              f"{g('one_rewritten_old'):>6s} {g('one_bare'):>5s} {g('two_apart'):>7s} {g('two_new'):>6s} {r['questions_done']:6.1f}")
    print("curves (one step apart, per cent, at 1/16, 1/8, 1/4, 1/2, 3/4 and the whole of the training):")
    for r in rows:
        print(f"  {r['name']:24s} " + " ".join(f"{100 * p['one_apart']:5.1f}" for p in r["curve"]))
    print("=== G18 RESULTS END ===")


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(sys.argv[2], sys.argv[3], sys.argv[4:])
    else:
        table(sys.argv[2], sys.argv[3:])
