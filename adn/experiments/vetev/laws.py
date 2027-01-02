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
  shown=K  (second wave) the memory returns K candidate rows for each reading, in a random order: the right one and
           K-1 near misses (the same rule for another value, or another rule for the same value, in turn).  Each row
           then begins with its key (rule, value), and the network has to find the right row itself.  shown=1: one
           row without a key, as in the first wave.
  rules=N  more than 256 rules are allowed with shown=1: the name of a rule is then one of 256 pieces that many rules
           share, so the name alone does not say which rule it is; the memory is addressed by the full number.
  form=1   (third wave) a law is not a table but a RECIPE of three known operations: the world has `prims` primitive
           operations (fixed shufflings of the values 0..15, the same for all laws), and the law (f, g, h) says
           derived = h[(f[first] + g[second]) mod 16].  The memory returns the three names f, g, h (3 pieces in place of
           16 cells); the network has to know the operations itself and carry the recipe out.  No two laws share a
           recipe, so a law that was never asked in training is a combination of operations the network never saw.
           laws=0: the recipes are not shown and the network has to learn each law by its name.
  form=2   (addendum to the third wave) the same recipes, but the network WRITES THE STEPS: after the three names
           it writes f[first], g[second], their sum mod 16, and only then the derived value h[sum] (four written
           pieces for every use of a law in place of one; each is a step the network can learn by itself).

  sure=1   (fourth wave; with form=2) every record the memory shows (the thing, the first law, the second law)
           carries a MARK, one of six: it is right in 100, 95, 85, 70, 50 or 30 per cent of the cases.  A wrong record
           shows one property or one operation changed; the network cannot tell and follows what it is shown.
           After its answer the network writes one more piece, "right" or "wrong"; in training that piece is what
           really came out in the world.  The network's own confidence is the probability it gives to "right".
           43 of the 216 combinations of three marks never appear in a two-step training question.
           Extra test sets: sure_one, sure_two (combinations seen in training), sure_two_held (never seen).

  sure=2   (fifth wave) as sure=1, and the record of the thing is shown TWICE, by two witnesses, each with its own
           mark and each wrong independently.  The network follows the witness with the higher mark (the first when
           the marks are equal).  43 of the 216 combinations (mark of the first witness, of the second, of the law)
           never appear in a training question with a law.  Extra test sets: wit_seen, wit_held (one step),
           wit_two_held (two steps); measured by cells: combination of marks x the witnesses agree / differ.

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

ROW1 = 11  # the first row of laws begins here; the other places depend on how many rows are shown (layout())
DEFAULT = dict(laws=1, shown=1, form=0, sure=0, prims=16, things=5000, rules=200, new=0.2, apart=0.2, questions=4.0, mix_fact=0.2, mix_one=0.4, d=64, layers=3, heads=4, hidden=0, groups=0, active=0, table=0,
               table_start=0.0, group=0, codes=256, parts=1, shared=1, batch=512, lr=2e-3, seed=0, world=0)
WORLD = dict(split=1, plain=0.0, areas=0, alike=0.5, hard=1.0, mix_fact=0.2, mix_one=0.4)  # what world2.World reads beside things, rules, apart, world
SETS = ("fact", "one_apart", "one_new", "one_rewritten", "one_bare", "two_apart", "two_new")


PRIM = VOCAB  # the names of the primitive operations come after the pieces of world2.py
LEVELS = (1.0, 0.95, 0.85, 0.7, 0.5, 0.3)  # sure=1: how often a record with this mark is right


def held(fact, law1, law2):
    """sure=1: the combinations of three marks that never appear in a two-step training question (43 of 216; not 100/100/100)"""
    return (fact * 7 + law1 * 11 + law2 * 13 + 1) % 5 == 0


def layout(shown, form=0, sure=0):
    """length of one row, of one reading, the places the network writes, the start of the second reading, the whole length"""
    row = 3 if form else V if shown == 1 else V + 2
    span = shown * row
    if sure:  # each recipe is followed by its mark; after each derived value comes the place of "right" / "wrong"
        s = 3 if sure == 2 else 0  # sure=2: the second witness's record of the thing and its mark stand before the answer
        first, second = ROW1 + s + 4, ROW1 + s + 4 + 5 + 4
        return 4, 4, (9 + s, 10 + s, *range(first, first + 5), *range(second, second + 5)), first + 5, second + 5
    if form == 2:  # after each recipe the network writes three steps and then the derived value
        first, second = ROW1 + span, ROW1 + 2 * span + 4
        return row, span, (9, 10, *range(first, first + 4), *range(second, second + 4)), first + 4, second + 4
    return row, span, (9, 10, ROW1 + span, ROW1 + 2 * span + 1), ROW1 + span + 1, ROW1 + 2 * span + 2


class World:
    def __init__(self, c):
        self.shown, self.form = c["shown"], c["form"]
        self.sure = c.get("sure", 0)
        self.rowlen, self.span, self.out, self.row2, self.length = layout(self.shown, self.form, self.sure)
        self.d1 = 5 if self.form == 2 else 2  # which of the written places holds the first derived value
        self.v1, self.at2, self.v2 = (6, 7, 11) if self.sure else (-1, 6, -1)  # "right / wrong" after each derived value; where the steps of the second law begin
        self.d2 = len(self.out) - (2 if self.sure else 1)  # which of the written places holds the second derived value
        self.row1 = ROW1 + (3 if self.sure == 2 else 0)  # where the first row of laws begins
        self.mark0 = PRIM + c["prims"]  # the six marks, then the pieces "right" and "wrong"
        self.right = self.mark0 + len(LEVELS)
        assert self.shown == 1 or c["rules"] <= w2.MAXRULES, "candidate rows carry the name of their rule: at most 256 rules"
        assert not (self.form and self.shown > 1), "recipes are shown alone"
        assert not self.sure or self.form == 2, "marks go with recipes whose steps are written (form=2)"
        self.w = w2.World(dict(WORLD, things=c["things"], rules=c["rules"], apart=c["apart"], world=c["world"]))
        self.E, self.R = self.w.E, self.w.R
        self.old = self.R - int(round(c["new"] * self.R))  # rules 0..old-1 are trained; the rest are written afterwards
        self.table = self.w.table
        self.other = np.random.default_rng([1000 + c["world"], 9]).integers(0, V, self.table.shape)  # the rewritten laws
        if self.form:
            g, P = np.random.default_rng([2000 + c["world"], 3]), c["prims"]
            self.prim = np.stack([g.permutation(V) for _ in range(P)])  # the primitive operations
            code = g.choice(P**3, self.R, replace=False)  # no two laws share a recipe
            other = (code + g.integers(1, P**3, self.R)) % P**3  # the rewritten law is another recipe
            unpack = lambda x: np.stack([x // P**2, x // P % P, x % P], 1)
            self.rec, self.rec_other = unpack(code), unpack(other)
            self.table, self.other = self.by_recipe(self.rec), self.by_recipe(self.rec_other)
        self.mix = [c["mix_fact"], c["mix_one"], 1 - c["mix_fact"] - c["mix_one"]]

    def by_recipe(self, rec):
        """the table each recipe stands for: derived = h[(f[first] + g[second]) mod 16]"""
        f, g, h = self.prim[rec[:, 0]], self.prim[rec[:, 1]], self.prim[rec[:, 2]]
        return np.take_along_axis(np.repeat(h[:, None, :], V, 1), (f[:, :, None] + g[:, None, :]) % V, 2)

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
        out = np.full((len(e), len(self.out)), PAD, np.int64)
        out[:, 0] = np.where(kind == 0, self.w.fact[e, attr], a)
        out[:, 1], out[:, self.d1] = np.where(kind > 0, b, PAD), np.where(kind > 0, d1, PAD)
        out[:, self.d2] = np.where(kind == 2, table[r2, d1, b], PAD)
        if self.form == 2:  # the written steps: f[first], g[second], their sum mod 16 (the derived value is h[sum])
            rec = self.rec_other if table is self.other else self.rec
            for at, rule, first, asked in ((2, r1, a, kind > 0), (self.at2, r2, d1, kind == 2)):
                u, v = self.prim[rec[rule, 0], first], self.prim[rec[rule, 1], b]
                for j, step in enumerate((u, v, (u + v) % V)):
                    out[:, at + j] = np.where(asked, step, PAD)
        return out, np.array([0, self.d1, self.d2])[kind]

    def context(self, rng, e, r1, r2, level, rewritten=False):
        """sure=1: the three records as the memory shows them; a record with the mark `level` is wrong with the probability 1 - LEVELS[level]"""
        P, rec = len(self.prim), self.rec_other if rewritten else self.rec
        fact, rec1, rec2 = self.w.fact[e].copy(), rec[r1].copy(), rec[r2].copy()
        bad = rng.random((3, len(e))) >= np.array(LEVELS)[level[:3]]
        for record, wrong, width, size in ((fact, bad[0], 2, V), (rec1, bad[1], 3, P), (rec2, bad[2], 3, P)):
            rows = np.flatnonzero(wrong)
            col = rng.integers(0, width, len(rows))
            record[rows, col] = (record[rows, col] + rng.integers(1, size, len(rows))) % size
        ctx = dict(fact=fact, rec1=rec1, rec2=rec2, level=level)
        if self.sure == 2:  # the second witness, wrong by its own mark (level[3]); the record with the higher mark is followed
            second = self.w.fact[e].copy()
            rows = np.flatnonzero(rng.random(len(e)) >= np.array(LEVELS)[level[3]])
            col = rng.integers(0, 2, len(rows))
            second[rows, col] = (second[rows, col] + rng.integers(1, V, len(rows))) % V
            ctx.update(fact1=fact, fact2=second, fact=np.where((level[3] < level[0])[:, None], second, fact), agree=(fact == second).all(1))
        return ctx

    def chain(self, kind, e, r1, r2, attr, ctx, rewritten=False):
        """sure=1: what the network writes when it follows the records it is shown, with "right" / "wrong" by the world"""
        n, (a, b) = len(e), ctx["fact"].T
        out, first, derived = np.full((n, len(self.out)), PAD, np.int64), a, []
        out[:, 0], out[:, 1] = np.where(kind == 0, ctx["fact"][np.arange(n), attr], a), np.where(kind > 0, b, PAD)
        for at, rec, asked in ((2, ctx["rec1"], kind > 0), (self.at2, ctx["rec2"], kind == 2)):
            u, v = self.prim[rec[:, 0], first], self.prim[rec[:, 1], b]
            first = self.prim[rec[:, 2], (u + v) % V]
            for j, step in enumerate((u, v, (u + v) % V, first)):
                out[:, at + j] = np.where(asked, step, PAD)
            derived.append(first)
        table, (ta, tb) = self.other if rewritten else self.table, self.w.fact[e].T
        t1 = table[r1, ta, tb]
        out[:, self.v1] = np.where(kind == 1, self.right + (derived[0] != t1), PAD)
        out[:, self.v2] = np.where(kind == 2, self.right + (derived[1] != table[r2, t1, tb]), PAD)
        return out

    def head(self, kind, e, r1, r2, attr, ctx=None):
        """the question and the record of the thing; the rest of the row is empty"""
        seq = np.full((len(e), self.length), PAD, np.int64)
        seq[:, 0], seq[:, 1:3] = KIND + kind, NAME + self.w.name[e]
        seq[:, 3], seq[:, 4] = np.where(kind == 0, ATTR + attr, RULE + r1 % w2.MAXRULES), np.where(kind == 2, RULE + r2 % w2.MAXRULES, PAD)
        seq[:, 5:7], seq[:, 7], seq[:, 8] = self.w.fact[e], TIER + 1, ANS
        if ctx is not None:  # the record as the memory shows it, and its mark
            seq[:, 5:7], seq[:, 7] = ctx["fact1" if self.sure == 2 else "fact"], self.mark0 + ctx["level"][0]
            if self.sure == 2:
                seq[:, 8:10], seq[:, 10], seq[:, 11] = ctx["fact2"], self.mark0 + ctx["level"][3], ANS
        return seq

    def row(self, rule, value, laws, table=None, rng=None, shown=None, mark=None):
        """one reading of the memory of laws: the row of the rule for the value (16 cells); empty without the memory or for a value that is no value.
        shown > 1: that row among near misses, in a random order, each row behind its key (rule, value)"""
        table = self.table if table is None else table
        ok = (value >= 0) & (value < V)
        value = np.where(ok, value, 0)
        if shown is not None:  # sure=1: the recipe as the memory shows it, then its mark
            return np.where(ok[:, None] & bool(laws), np.concatenate([PRIM + shown, self.mark0 + mark[:, None]], 1), NONE)
        if self.form:
            return np.where(ok[:, None] & bool(laws), PRIM + (self.rec_other if table is self.other else self.rec)[rule], NONE)
        if self.shown == 1:
            return np.where(ok[:, None] & bool(laws), table[rule, value], NONE)
        n, k = len(rule), self.shown
        rules, values = np.repeat(rule[:, None], k, 1), np.repeat(value[:, None], k, 1)
        for j in range(1, k):  # near misses: the same rule for another value, another rule for the same value, in turn
            if j % 2:
                values[:, j] = (value + rng.integers(1, V, n)) % V
            else:
                rules[:, j] = (rule + rng.integers(1, self.R, n)) % self.R
        order = np.argsort(rng.random((n, k)), 1)
        rules, values = np.take_along_axis(rules, order, 1), np.take_along_axis(values, order, 1)
        out = np.concatenate([RULE + rules[:, :, None] % w2.MAXRULES, values[:, :, None], table[rules, values]], 2).reshape(n, k * self.rowlen)
        return np.where(ok[:, None] & bool(laws), out, NONE)

    def rows(self, kind, e, r1, r2, attr, laws, rng=None):
        """training rows: the readings are made with the right values (the network is shown what it should have written)"""
        one, two, ctx, level = kind > 0, kind == 2, None, None
        if self.sure:
            level = rng.integers(0, len(LEVELS), (4 if self.sure == 2 else 3, len(e)))
            for _ in range(40):  # a held combination of marks never appears in a two-step training question (sure=2: in one with a law)
                again = one & held(level[0], level[3], level[1]) if self.sure == 2 else two & held(*level)
                if not again.any():
                    break
                level[:, again] = rng.integers(0, len(LEVELS), (len(level), int(again.sum())))
            ctx = self.context(rng, e, r1, r2, level)
            seq, want = self.head(kind, e, r1, r2, attr, ctx), self.chain(kind, e, r1, r2, attr, ctx)
        else:
            seq, (want, _) = self.head(kind, e, r1, r2, attr), self.truth(kind, e, r1, r2, attr)
        for place, column in zip(self.out, want.T):
            seq[:, place] = column
        more = lambda which, rows: dict(shown=ctx["rec%d" % which][rows], mark=level[which][rows]) if self.sure else {}
        seq[one, self.row1 : self.row1 + self.span] = self.row(r1[one], want[one, 0], laws, rng=rng, **more(1, one))
        seq[two, self.row2 : self.row2 + self.span] = self.row(r2[two], want[two, self.d1], laws, rng=rng, **more(2, two))
        return seq

    def tests(self, n=3000):
        rng, sets = np.random.default_rng(123), {}

        def pick(kind, new, first_apart=True, second_apart=None, n=n):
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
        if self.sure:  # the usual sets with every record marked 100 per cent; then the sets with marked, sometimes wrong records
            for s in sets.values():
                s["ctx"] = self.context(rng, s["e"], s["r1"], s["r2"], np.zeros((4 if self.sure == 2 else 3, n), int), bool(s.get("rewritten")))
            L, per = len(LEVELS), 800 if self.sure == 2 else 400
            triples = np.array([(a, b, c) for a in range(L) for b in range(L) for c in range(L)])
            pairs, out = triples[triples[:, 2] == 0], held(*triples.T)
            seen = triples[~out][rng.choice(int((~out).sum()), int(out.sum()), replace=False)]
            if self.sure == 2:  # the triples are (first witness, second witness, first law); the second law has one mark for each combination
                for key, kind, combos in (("wit_seen", 1, seen), ("wit_held", 1, triples[out]), ("wit_two_held", 2, triples[out])):
                    s = pick(2, False, False, True, n=per * len(combos)) if kind == 2 else pick(1, False, n=per * len(combos))
                    f1, f2, l1 = np.repeat(combos, per, 0).T
                    l2 = np.repeat(rng.integers(0, L, len(combos)), per) if kind == 2 else np.zeros_like(l1)
                    sets[key] = dict(s, sure=kind, wit=True, ctx=self.context(rng, s["e"], s["r1"], s["r2"], np.stack([f1, l1, l2, f2])))
                return sets
            for key, kind, combos in (("sure_one", 1, pairs), ("sure_two", 2, seen), ("sure_two_held", 2, triples[out])):
                s = pick(2, False, False, True, n=per * len(combos)) if kind == 2 else pick(1, False, n=per * len(combos))
                sets[key] = dict(s, sure=kind, ctx=self.context(rng, s["e"], s["r1"], s["r2"], np.repeat(combos, per, 0).T))
        return sets


@t.no_grad()
def answer(model, world, s, laws, device):
    """greedy; the rows of the laws are fetched with what the network itself wrote"""
    table = world.other if s.get("rewritten") else world.table
    laws = laws and not s.get("bare")
    ctx = s.get("ctx")
    seq, got, sure = world.head(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], ctx), [], {}
    one, two = s["kind"] > 0, s["kind"] == 2
    w, rng = model.words.get(), np.random.default_rng(7)  # the same near misses at every measuring
    more = lambda which, rows: dict(shown=ctx["rec%d" % which][rows], mark=ctx["level"][which][rows]) if ctx else {}
    for step, place in enumerate(world.out):
        out, said = [], []
        for i in range(0, len(seq), 2048):
            x = t.from_numpy(seq[i : i + 2048, :place]).to(device)
            logits = model.hidden(x, w)[:, -1] @ w.T
            out.append(logits.argmax(-1).cpu().numpy())
            if step in (world.v1, world.v2):  # the network's confidence: the probability of "right" against "wrong"
                said.append(t.softmax(logits[:, world.right : world.right + 2].float(), -1)[:, 0].cpu().numpy())
        got.append(np.concatenate(out))
        seq[:, place] = got[-1]
        if said:
            sure[step] = np.concatenate(said)
            if step == world.v1:
                seq[two, place] = PAD  # nothing is written there in a two-step question
        if step == 1:
            seq[one, world.row1 : world.row1 + world.span] = world.row(s["r1"][one], got[0][one], laws, table, rng, **more(1, one))
        if step == world.d1:
            seq[two, world.row2 : world.row2 + world.span] = world.row(s["r2"][two], got[world.d1][two], laws, table, rng, **more(2, two))
    return np.stack(got, 1), sure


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
    net.VOCAB, net.CTX = VOCAB + (c["prims"] if c["form"] else 0) + (len(LEVELS) + 2 if c["sure"] else 0), layout(c["shown"], c["form"], c["sure"])[4] - 1
    t.manual_seed(c["seed"])
    c = dict(c, hidden=c["hidden"] or 4 * c["d"])
    world, model = World(c), net.Net(c).to(device)
    LENGTH = world.length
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
    places = t.tensor(world.out, device=device)

    def measure(detail=None):
        got = {}
        for key, s in tests.items():
            ans, said = answer(model, world, s, c["laws"], device)
            want, last = world.truth(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], world.other if s.get("rewritten") else None)
            rows = np.arange(len(ans))
            got[key] = float((ans[rows, last] == want[rows, last]).mean())
            if s.get("wit"):  # two witnesses: the confidence against how often the answer is right, by cell (combination of marks x agree / differ)
                ctx, P = s["ctx"], np.array(LEVELS)
                lv, agree = ctx["level"], ctx["agree"]
                right = ans[rows, last] == want[rows, last]
                follow = ans[rows, last] == world.chain(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], ctx)[rows, last]
                conf = said[world.v2 if s["sure"] == 2 else world.v1]
                laws_ = P[lv[1]] * (P[lv[2]] if s["sure"] == 2 else 1.0)
                pf, po = P[np.minimum(lv[0], lv[3])], P[np.maximum(lv[0], lv[3])]  # the followed witness has the higher mark
                exact = np.where(agree, pf * po / np.maximum(pf * po + (1 - pf) * (1 - po) / 30, 1e-9),
                                 pf * (1 - po) / np.maximum(pf * (1 - po) + (1 - pf) * po + (1 - pf) * (1 - po) * 29 / 30, 1e-9))
                base = dict(followed=pf * laws_, total=np.minimum(1.0, pf + po) * laws_, exact=exact * laws_)
                cell = ((lv[0] * 6 + lv[3]) * 6 + lv[1]) * 2 + agree
                groups = [cell == g for g in np.unique(cell) if (cell == g).sum() >= 40]
                mean = lambda x: np.array([x[g].mean() for g in groups])
                gap = lambda x: float(np.abs(mean(x) - mean(right)).mean())
                got[key + "_gap"], got[key + "_follow"] = gap(conf), float(follow.mean())
                if detail is not None:
                    low = [g for g in groups if agree[g][0] and po[g][0] <= 0.7 and pf[g][0] <= 0.7]  # both marks at most 70 per cent, the witnesses agree
                    apart = [g for g in groups if not agree[g][0]]
                    over = lambda cells, x: round(100 * float(np.mean([x[g].mean() - base["followed"][g].mean() for g in cells])), 1) if cells else None
                    both = [g for g in groups if right[g].any() and not right[g].all()]
                    keep = conf >= 0.5
                    detail[key] = dict(cells=len(groups), questions=len(ans), right=round(100 * float(right.mean()), 1), follows_the_records=round(100 * float(follow.mean()), 1),
                                       agree=round(100 * float(agree.mean()), 1), gap_network=round(100 * gap(conf), 1), gap_followed_mark=round(100 * gap(base["followed"]), 1),
                                       gap_sum_of_marks=round(100 * gap(base["total"]), 1), gap_exact_count=round(100 * gap(base["exact"]), 1),
                                       agree_low_cells=len(low), network_over_followed_when_agree_low=over(low, conf), real_over_followed_when_agree_low=over(low, right.astype(float)),
                                       differ_cells=len(apart), network_over_followed_when_differ=over(apart, conf), real_over_followed_when_differ=over(apart, right.astype(float)),
                                       more_sure_when_right_inside_a_cell=round(100 * float(np.mean([conf[g][right[g]].mean() - conf[g][~right[g]].mean() for g in both])), 1) if both else 0.0,
                                       kept_at_half=round(100 * float(keep.mean()), 1), right_of_kept=round(100 * float(right[keep].mean()), 1) if keep.any() else None,
                                       right_of_passed_up=round(100 * float(right[~keep].mean()), 1) if (~keep).any() else None,
                                       by_cell=[[[int(100 * P[lv[j][g][0]]) for j in ((0, 3, 1, 2) if s["sure"] == 2 else (0, 3, 1))], bool(agree[g][0]), int(g.sum()), round(100 * float(conf[g].mean()), 1),
                                                 round(100 * float(right[g].mean()), 1)] for g in groups])
            elif s.get("sure"):  # marked records: the network's confidence against how often its answer is right, by combination of marks
                right, used = ans[rows, last] == want[rows, last], s["ctx"]["level"][: s["sure"] + 1]
                follow = ans[rows, last] == world.chain(s["kind"], s["e"], s["r1"], s["r2"], s["attr"], s["ctx"])[rows, last]
                conf, rate = said[world.v2 if s["sure"] == 2 else world.v1], np.array(LEVELS)[used]
                combo = (used * len(LEVELS) ** np.arange(len(used))[:, None]).sum(0)
                groups = [combo == g for g in np.unique(combo)]
                mean = lambda x: np.array([x[g].mean() for g in groups])
                gap = lambda x: float(np.abs(mean(x) - mean(right)).mean())
                got[key + "_gap"], got[key + "_follow"] = gap(conf), float(follow.mean())
                if detail is not None:
                    keep = conf >= 0.5
                    edges = np.minimum((conf * 10).astype(int), 9)
                    both = [g for g in groups if right[g].any() and not right[g].all()]  # does the network tell a wrong record by itself? (0 = it goes by the marks alone)
                    sharp = float(np.mean([conf[g][right[g]].mean() - conf[g][~right[g]].mean() for g in both])) if both else 0.0
                    detail[key] = dict(combinations=len(groups), questions=len(ans), right=round(100 * float(right.mean()), 1), follows_the_records=round(100 * float(follow.mean()), 1),
                                       gap_network=round(100 * gap(conf), 1), gap_product=round(100 * gap(rate.prod(0)), 1), gap_smallest=round(100 * gap(rate.min(0)), 1), gap_mean=round(100 * gap(rate.mean(0)), 1),
                                       more_sure_when_right_inside_a_combination=round(100 * sharp, 1), gap_by_tenths_of_confidence=round(100 * float(sum(abs(conf[edges == b].mean() - right[edges == b].mean()) * (edges == b).mean() for b in np.unique(edges))), 1),
                                       kept_at_half=round(100 * float(keep.mean()), 1), right_of_kept=round(100 * float(right[keep].mean()), 1) if keep.any() else None,
                                       right_of_passed_up=round(100 * float(right[~keep].mean()), 1) if (~keep).any() else None,
                                       by_combination=[[[int(100 * LEVELS[v]) for v in used[:, g][:, 0]], round(100 * float(conf[g].mean()), 1), round(100 * float(right[g].mean()), 1)] for g in groups])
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
        seq = t.from_numpy(world.rows(*world.draw(rng, c["batch"]), c["laws"], rng)).to(device)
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
    detail = {}
    if c["sure"]:
        measure(detail)
    megabytes, madds = model.bill()
    skip = ("values", "scale") if c["group"] else ()
    weights = sum(p.numel() for n, p in model.named_parameters() if not n.endswith(skip))
    law_bits, fact_bits = world.R * (3 * math.log2(c["prims"]) if c["form"] else V * V * 4), world.E * 2 * 4
    row = dict(name=name, **c, weights=weights, megabytes=round(megabytes, 4), madds_a_piece=round(madds), pieces_a_two_step_question=LENGTH - 1,
               memory_of_laws_megabytes=round(law_bits / 8e6, 6) if c["laws"] else 0.0, memory_of_facts_megabytes=round(fact_bits / 8e6, 4),
               **{f"right_{k}": round(100 * v, 1) for k, v in curve[-1].items() if k not in ("share", "questions_million")},
               questions_done=round(steps * c["batch"] / 1e6, 3), seconds=round(time.time() - began), curve=curve, **({"sure_sets": detail} if detail else {}))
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
    print(f"{'name':24s} {'laws':>4s} {'law is':>6s} {'rows':>4s} {'rules':>5s} {'d':>3s} {'weights':>8s} {'form':>9s} {'megabytes':>9s} {'fact':>5s} {'apart':>6s} {'new':>5s} {'rewr.':>6s} {'(old)':>6s} {'bare':>5s} {'2 apart':>7s} {'2 new':>6s} {'mil.q':>6s}")
    for r in rows:
        g = lambda k: f"{r.get('right_' + k, float('nan')):.1f}"
        print(f"{r['name']:24s} {r['laws']:4d} {'recipe' if r.get('form') else 'table':>6s} {r.get('shown', 1):4d} {r['rules']:5d} {r['d']:3d} {r['weights']:8d} {form(r):>9s} {r['megabytes']:9.4f} {g('fact'):>5s} {g('one_apart'):>6s} {g('one_new'):>5s} {g('one_rewritten'):>6s} "
              f"{g('one_rewritten_old'):>6s} {g('one_bare'):>5s} {g('two_apart'):>7s} {g('two_new'):>6s} {r['questions_done']:6.1f}")
    for key, what in (("one_apart", "one step apart"), ("one_new", "one step, laws never asked in training"), ("two_new", "two steps, laws never asked in training")):
        print(f"curves ({what}, per cent, at 1/16, 1/8, 1/4, 1/2, 3/4 and the whole of the training):")
        for r in rows:
            print(f"  {r['name']:24s} " + " ".join(f"{100 * p[key]:5.1f}" for p in r["curve"]))
    for r in rows:
        for key, d in r.get("sure_sets", {}).items():
            if "gap_followed_mark" in d:
                print(f"two witnesses {r['name']:12s} {key:13s} right {d['right']:5.1f} follows {d['follows_the_records']:5.1f} agree {d['agree']:5.1f} | gap to the real share of right answers over {d['cells']} cells, points: "
                      f"network {d['gap_network']:4.1f}  followed mark {d['gap_followed_mark']:4.1f}  sum of marks {d['gap_sum_of_marks']:4.1f}  exact count {d['gap_exact_count']:4.1f} | over the followed mark: "
                      f"agree, both marks <= 70: network {d['network_over_followed_when_agree_low']} real {d['real_over_followed_when_agree_low']}; differ: network {d['network_over_followed_when_differ']} real {d['real_over_followed_when_differ']} | "
                      f"kept at 50 % {d['kept_at_half']:5.1f}, of them right {d['right_of_kept']}, of the passed up right {d['right_of_passed_up']}")
                continue
            print(f"marked records {r['name']:12s} {key:14s} right {d['right']:5.1f} follows the records {d['follows_the_records']:5.1f} | gap to the real share of right answers, points: "
                  f"network {d['gap_network']:4.1f}  product {d['gap_product']:4.1f}  smallest {d['gap_smallest']:4.1f}  mean {d['gap_mean']:4.1f} | by tenths {d['gap_by_tenths_of_confidence']:4.1f} | more sure when right, inside one combination {d.get('more_sure_when_right_inside_a_combination', 0):4.1f} | "
                  f"kept at 50 % {d['kept_at_half']:5.1f}, of them right {d['right_of_kept']}, of the passed up right {d['right_of_passed_up']}")
    print("=== G18 RESULTS END ===")


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(sys.argv[2], sys.argv[3], sys.argv[4:])
    else:
        table(sys.argv[2], sys.argv[3:])
