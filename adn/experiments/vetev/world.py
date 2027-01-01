"""A small world of facts: a network trained from nothing together with a memory whose records carry a layer of
certainty.  The experiment with the new elements 2 and 3 of adn/README.md (docs/15-adn-r-vyzkumna-vetev.md, chapter 3).

The world (sizes are the keys main, middle, side, new; below the defaults).  240 000 facts in 4 fields; a fact is "the value of property R of thing N" and the answer is two pieces.
Names and answers are random, so an answer cannot be guessed: the network either remembers it or finds it in the memory.
  main facts    20 000   asked about 60 times during training: the network can remember them itself
  middle facts  20 000   asked about 15 times: the network half-knows them
  side facts   180 000   asked 2 to 3 times: the network cannot remember them
  new facts     20 000   never asked during training; they exist only in the memory
The memory.  30 % of the facts have no record; 30 % have a record of layer 1 (always true), 20 % of layer 2 (true in
90 %), 20 % of layer 3 (true in 60 %).  The address is the exact name: no neural network.
Changes.  For 30 % of the main facts the truth changes once during training (with changes=1); a record of layer 1
follows at once, records of layers 2 and 3 keep their share of true values.  So the network meets cases where what
it remembers is out of date and the hard fact is right.

A question is 10 tokens: field, property, three pieces of the name, the record found in the memory (two pieces and
its layer, or "nothing"), the answer mark.  The network writes the two pieces of the answer and gives a coefficient
of certainty: one number per answer, learned with the network from whether its own answer was right at that moment.

  world.py train OUT_DIR NAME [key=value ...]
        keys: memory (1 = the network sees the record, 0 = never)   changes (1 / 0)   questions (millions asked)
              noise (share of training questions where the memory returns something else than the fact's own
              record: nothing, or a record of a freshly drawn layer, true as often as that layer is; default 0)
              clash (share of training questions where the memory shows a wrong guess of layer 3, whatever the
              fact's own record is; default 0)
              main middle side new (numbers of facts)   d layers heads hidden groups active table   batch lr seed
              (the network is net.py's)
        a stopped run continues from OUT_DIR/NAME.ckpt
  world.py life OUT_DIR NAME CSV [evaluators=2 error=0.1 rounds=8 teach=0.0 change=0.1 together=0 stubborn=0 cap=1 measure=0 likely=0.8]
        the memory lives (new element 2b): the trained network NAME answers the mix again and again, its weights
        never change.  Evaluators judge every answer (each is wrong with probability `error`) and the verdict goes
        back into the memory: the certainty of a record rises or falls, a refuted record is deleted, a confirmed
        answer of the network is written as a new record.  Only records with a probability are touched: layer 1 is
        locked and nothing is promoted into it.  In the middle the truth of a share `change` of the unlocked facts
        changes.  `teach` = how often a refuted answer is replaced by the true one (a human who knows it).
        `together` = how often the evaluators err on the same questions (0 = independent, 1 = always the same coin);
        `stubborn` = share of questions where an evaluator repeats the same verdict in every round;
        `cap` = the highest certainty a record can reach from verdicts (1 = no limit).
        `measure=1` = the system does not assume how reliable the evaluators are but measures it: on locked facts
        they get control answers whose truth is known (half of them planted wrong), and how often they agree on the
        truth and on an error sets the weight of every verdict.  `likely` = the certainty from which a record is
        shown to the network as "likely true".
        One row per round is added to CSV.
  world.py table OUT_DIR CSV WITHOUT_MEMORY_NAME NAME ...
        the first name is the network trained without the memory; from it the table also builds the control
        "exact_table": no network, a table of the last right answer of every fact asked in training (opponent's control).
        "rules": the best hand-written rules on top of that network (layer 1 -> copy the record; layer 2 or 3 ->
        copy it unless the network's own certainty is above a threshold of that layer).  Thresholds come from the
        first half of every test set, all numbers from the second half.  CSV gets one row per variant and
        CSV_layers.csv one row per variant, test set and layer of the record.

Test sets (3000 questions each, fewer in a small world; "mix" = main, middle, side and new in equal parts):
  main, middle, side, new   the facts with their own records
  main_bare, middle_bare    the same facts with the record taken away: what the network knows by itself
  changed                   the main facts; the truth has changed and a record of layer 1 says so
  wrong_guess               the main facts; a record of layer 3 that is wrong
"""

import json, math, os, sys, time
import numpy as np
import torch as t
import torch.nn as nn
import torch.nn.functional as F

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import net

NAMES = VALUES = 256
FIELD, REL, NONE, TIER, ANS, VOCAB, LENGTH = 512, 516, 524, 525, 529, 544, 11
TRUE = np.array([0.0, 1.0, 0.9, 0.6])  # how often a record of layer 1, 2, 3 holds the true value
SHARE = [0.3, 0.3, 0.2, 0.2]  # facts with no record, with a record of layer 1, 2, 3
MOVED, MIX = 0.3, ("main", "middle", "side", "new")
WEIGHT = (25.0, 6.0, 1.0)  # how much more often a main, middle and side fact is asked
DEVICE = "cuda" if t.cuda.is_available() else "cpu"
DEFAULT = dict(noise=0.0, clash=0.0, memory=1, changes=1, questions=2.0, main=20_000, middle=20_000, side=180_000, new=20_000, d=128, layers=4, heads=4, hidden=512, groups=0, active=0, table=0, table_start=0.0, batch=512, lr=2e-3, seed=0)


class World:
    """the same world for every variant; `changes` only says whether the changes of truth happen"""

    def __init__(self, c, seed=0):
        self.main, self.middle, self.side, self.new = MAIN, MIDDLE, SIDE, NEW = [c[k] for k in MIX]
        self.asked = ASKED = MAIN + MIDDLE + SIDE
        rng, n, changes = np.random.default_rng(seed), ASKED + NEW, c["changes"]
        codes = rng.permutation(np.unique(rng.integers(0, NAMES**3, int(n * 1.3))))[:n]
        self.name = np.stack([codes // NAMES**2, codes // NAMES % NAMES, codes % NAMES], 1)
        self.rel, self.tier = rng.integers(0, 8, n), rng.choice(4, n, p=SHARE)
        self.truth = rng.integers(0, VALUES, (2, n, 2))  # before and after a change
        good = rng.random((2, n)) < TRUE[self.tier]
        self.record = np.where(good[:, :, None], self.truth, rng.integers(0, VALUES, (2, n, 2)))
        self.moved = np.flatnonzero(rng.random(MAIN) < MOVED)
        self.change_at = np.full(n, 2.0)
        if changes:
            self.change_at[self.moved] = rng.uniform(0.2, 0.8, len(self.moved))
        self.weight = np.r_[np.full(MAIN, WEIGHT[0]), np.full(MIDDLE, WEIGHT[1]), np.full(SIDE, WEIGHT[2])]
        self.weight /= self.weight.sum()

    def rows(self, ids, progress=1.0, memory=True, truth=None, record=None, tier=None, noise=0.0, rng=None, clash=0.0):
        late = (progress >= self.change_at[ids]).astype(int)
        truth = self.truth[late, ids] if truth is None else truth
        record = self.record[late, ids] if record is None else record
        tier = self.tier[ids] if tier is None else tier
        if noise > 0:  # in this share of the questions the memory returns something else than the fact's own record:
            # nothing, or a record of a freshly drawn layer that is true as often as that layer is (a wrong value is random)
            other = rng.random(len(ids)) < noise
            drawn = rng.choice(4, len(ids), p=SHARE)
            good = rng.random(len(ids)) < TRUE[drawn]
            wrong = (truth + rng.integers(1, VALUES, truth.shape)) % VALUES
            tier = np.where(other, drawn, tier)
            record = np.where(other[:, None], np.where(good[:, None], truth, wrong), record)
        if clash > 0:  # in this share of the questions the memory shows a wrong guess (layer 3): the network meets
            # its own knowledge against the memory on purpose (the opponent's targeted group, 1. 1. 2027)
            hit = rng.random(len(ids)) < clash
            tier = np.where(hit, 3, tier)
            record = np.where(hit[:, None], (truth + rng.integers(1, VALUES, truth.shape)) % VALUES, record)
        has = (tier > 0) & bool(memory)
        seq = np.empty((len(ids), LENGTH), np.int64)
        seq[:, 0], seq[:, 1], seq[:, 2:5] = FIELD + self.rel[ids] // 2, REL + self.rel[ids], self.name[ids]
        seq[:, 5:7], seq[:, 7], seq[:, 8] = np.where(has[:, None], NAMES + record, NONE), TIER + np.where(has, tier, 0), ANS
        seq[:, 9:11] = NAMES + truth
        return seq

    def tests(self, n=3000):
        """test questions, the same for every variant: only main facts whose truth never changes in training"""
        rng = np.random.default_rng(123)
        still, first = np.setdiff1d(np.arange(self.main), self.moved), dict(main=0, middle=self.main, side=self.main + self.middle, new=self.asked)
        n = min(n, len(still), self.middle, self.side, self.new)
        sets = {k: dict(ids=rng.choice(still, n, replace=False) if k == "main" else first[k] + rng.choice(getattr(self, k), n, replace=False)) for k in MIX}
        for s in sets.values():
            s.update(truth=self.truth[0, s["ids"]], record=self.record[0, s["ids"]], tier=self.tier[s["ids"]], was=self.tier[s["ids"]])
        for k in ("main", "middle"):
            sets[k + "_bare"] = dict(sets[k], tier=np.zeros(n, int))
        fresh = (sets["main"]["truth"] + rng.integers(1, VALUES, (n, 2))) % VALUES
        sets["changed"] = dict(sets["main"], truth=fresh, record=fresh, tier=np.ones(n, int), old=sets["main"]["truth"])
        sets["wrong_guess"] = dict(sets["main"], record=(sets["main"]["truth"] + rng.integers(1, VALUES, (n, 2))) % VALUES, tier=np.full(n, 3))
        return sets


def make(c):
    net.VOCAB, net.CTX = VOCAB, LENGTH - 1
    t.manual_seed(c["seed"])
    return net.Net(c).to(DEVICE), nn.Linear(c["d"], 1).to(DEVICE)


@t.no_grad()
def answer(model, head, seq):
    """greedy answer (two pieces, as numbers 0..255) and the coefficient of certainty"""
    out, sure = [], []
    for a in range(0, len(seq), 2048):
        x = t.from_numpy(seq[a : a + 2048, :10]).clone().to(DEVICE)
        w = model.words.get()
        h = model.hidden(x, w)
        first = (h[:, 8] @ w.T).argmax(-1)
        x[:, 9] = first
        second = (model.hidden(x, w)[:, 9] @ w.T).argmax(-1)
        out.append(t.stack([first, second], 1).cpu().numpy() - NAMES)
        sure.append(t.sigmoid(head(h[:, 8])).squeeze(1).cpu().numpy())
    return np.concatenate(out), np.concatenate(sure)


def train(out, name, args):
    c = dict(DEFAULT)
    for a in args:
        k, v = a.split("=")
        c[k] = type(DEFAULT[k])(v)
    t.set_num_threads(int(os.environ.get("THREADS", 4)))
    world, (model, head) = World(c), make(c)
    tests = world.tests()
    params = list(model.parameters()) + list(head.parameters())
    tables = {id(m.values) for m in model.mats() if m.k}
    opt = t.optim.AdamW([dict(params=[p for p in params if p.ndim == 2 and id(p) not in tables], weight_decay=0.01),
                         dict(params=[p for p in params if p.ndim != 2 or id(p) in tables], weight_decay=0.0)], lr=c["lr"], betas=(0.9, 0.95))
    steps, curve, first, spent, keep = int(c["questions"] * 1e6 / c["batch"]), [], 0, 0.0, f"{out}/{name}.ckpt"
    marks = {int(steps * f): f for f in (0.125, 0.25, 0.5, 1.0)}
    log = open(f"{out}/{name}.log", "a")
    if c["table"]:
        for m in model.mats():
            m.fit()
    if os.path.exists(keep):
        saved = t.load(keep, map_location=DEVICE)
        model.load_state_dict(saved["state"]), head.load_state_dict(saved["head"]), opt.load_state_dict(saved["opt"])
        first, spent, curve = saved["step"], saved["seconds"], saved["curve"]
    began = time.time() - spent

    def measure():
        got = {}
        for key, s in tests.items():
            ans, sure = answer(model, head, world.rows(s["ids"], memory=c["memory"], truth=s["truth"], record=s["record"], tier=s["tier"]))
            got[key] = dict(answer=ans, sure=sure)
        return got

    for step in range(first, steps):
        rate = c["lr"] * min(1, (step + 1) / 200) * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * step / steps)))
        for group in opt.param_groups:
            group["lr"] = rate
        rng = np.random.default_rng([c["seed"] + 1, step])
        seq = t.from_numpy(world.rows(rng.choice(world.asked, c["batch"], p=world.weight), step / steps, c["memory"], noise=c["noise"], rng=rng, clash=c["clash"])).to(DEVICE)
        w = model.words.get()
        h = model.hidden(seq[:, :10], w)
        logits = h[:, 8:10] @ w.T
        loss = F.cross_entropy(logits.reshape(-1, VOCAB), seq[:, 9:11].reshape(-1))
        ok = (logits.argmax(-1) == seq[:, 9:11]).all(1).float()  # was the network's own answer right just now
        certain = F.binary_cross_entropy_with_logits(head(h[:, 8]).squeeze(1), ok)
        extra = sum(b.extra for b in model.blocks if b.mode == "learned")
        opt.zero_grad(set_to_none=True)
        (loss + 0.2 * certain + 0.01 * extra).backward()
        t.nn.utils.clip_grad_norm_(params, 1.0)
        opt.step()
        if step % 200 == 0 or step == steps - 1:
            print(f"step {step} of {steps} loss {loss.item():.4f} right {ok.mean().item():.3f} seconds {time.time() - began:.0f}", file=log, flush=True)
        if step + 1 in marks:
            got = measure()
            curve.append(dict(share=marks[step + 1], questions_million=round((step + 1) * c["batch"] / 1e6, 3),
                              **{k: round(float((got[k]["answer"] == tests[k]["truth"]).all(1).mean()), 4) for k in got}))
            print(json.dumps(curve[-1]), file=log, flush=True)
        if (step + 1) % 1000 == 0 and step + 1 < steps:
            t.save(dict(state=model.state_dict(), head=head.state_dict(), opt=opt.state_dict(), step=step + 1, seconds=time.time() - began, curve=curve), keep)
    megabytes, madds = model.bill()
    np.savez(f"{out}/{name}.npz", **{f"{k}_{f}": v for k, g in got.items() for f, v in g.items()})
    t.save(dict(config=c, state=model.state_dict(), head=head.state_dict(), on=[m.on for m in model.mats()]), f"{out}/{name}.pt")
    row = dict(name=name, **c, megabytes=round(megabytes, 3), madds_per_token=int(madds), seconds=round(time.time() - began), curve=curve)
    json.dump(row, open(f"{out}/{name}.json", "w"))
    print(json.dumps(row), flush=True)
    if os.path.exists(keep):
        os.remove(keep)


def table(out, csv, names):
    import pandas as pd

    tests, rows, layers = World(json.load(open(f"{out}/{names[0]}.json"))).tests(), [], []
    half = {k: np.arange(len(s["ids"])) >= len(s["ids"]) // 2 for k, s in tests.items()}  # first half: thresholds; second half: numbers
    base = np.load(f"{out}/{names[0]}.npz")

    def rules(cut):
        """hand-written rules on top of the network trained without the memory; cut: threshold of layer 2 and of layer 3"""
        got = {}
        for k, s in tests.items():
            ans, sure, tier = base[f"{k}_answer"].copy(), base[f"{k}_sure"].copy(), s["tier"]
            copy = (tier == 1) | ((tier == 2) & (sure < cut[0])) | ((tier == 3) & (sure < cut[1]))
            ans[copy], sure[copy] = s["record"][copy], TRUE[tier[copy]]
            got[k] = (ans, sure)
        return got

    def exact_table(c):
        """The opponent's control (1. 1. 2027): no network at all.  A table keeps the last right answer of every fact
        asked in training (the same questions as the networks saw).  A record of layer 1 wins; a fact in the table is
        answered from the table; an unknown fact copies its record; with no record the answer is "I do not know"."""
        world, steps = World(c), int(c["questions"] * 1e6 / c["batch"])
        last = np.full(world.asked + world.new, -1.0)
        for step in range(steps):
            last[np.random.default_rng([c["seed"] + 1, step]).choice(world.asked, c["batch"], p=world.weight)] = step / steps
        stored = world.truth[(last >= world.change_at).astype(int), np.arange(len(last))]
        got = {}
        for k, s in tests.items():
            seen, tier = last[s["ids"]] >= 0, s["tier"]
            ans = np.where((seen & (tier != 1))[:, None], stored[s["ids"]], s["record"])
            sure = np.where((tier == 1) | seen, 1.0, TRUE[tier])
            ans[~seen & (tier == 0)] = -1
            got[k] = (ans, sure)
        # 6 bytes a fact: 4 for the name with the property, 2 for the value
        return got, dict(megabytes=round(int((last >= 0).sum()) * 6 / 1e6, 3), madds_per_token=0, memory=1, changes=c["changes"], questions=c["questions"])

    def right(got, k):
        return (got[k][0] == tests[k]["truth"]).all(1)

    grid = [(a, b) for a in np.linspace(0, 1, 21) for b in np.linspace(0, 1, 21)]
    cut = max(grid, key=lambda c: np.mean([right(rules(c), k)[~half[k]].mean() for k in MIX]))
    variants = {"rules": (rules(cut), None), "exact_table": exact_table(json.load(open(f"{out}/{names[0]}.json")))}
    for n in names:
        z = np.load(f"{out}/{n}.npz")
        variants[n] = ({k: (z[f"{k}_answer"], z[f"{k}_sure"]) for k in tests}, json.load(open(f"{out}/{n}.json")))

    def gap(sure, ok):
        """mean distance between what the coefficient says and how often the answer is right, in 5 bands"""
        bins = np.clip((sure * 5).astype(int), 0, 4)
        return 100 * sum((bins == b).mean() * abs(sure[bins == b].mean() - ok[bins == b].mean()) for b in range(5) if (bins == b).any())

    for n, (got, info) in variants.items():
        ok = {k: right(got, k)[half[k]] for k in tests}
        sure = {k: got[k][1][half[k]] for k in tests}
        mix_ok, mix_sure = np.concatenate([ok[k] for k in MIX]), np.concatenate([sure[k] for k in MIX])
        row = dict(name=n, megabytes=info and info["megabytes"], madds_per_token=info and info["madds_per_token"], memory=info and info["memory"], changes=info and info["changes"],
                   questions_million=info and info["questions"], right_mix=round(mix_ok.mean() * 100, 1), **{f"right_{k}": round(ok[k].mean() * 100, 1) for k in tests},
                   H1_coefficient_gap_mix=round(gap(mix_sure, mix_ok), 1), H1_coefficient_gap_new=round(gap(sure["new"], ok["new"]), 1),
                   H3_follows_hard_fact=round(ok["changed"].mean() * 100, 1),
                   H3_keeps_old_answer=round((got["changed"][0] == tests["changed"]["old"]).all(1)[half["changed"]].mean() * 100, 1),
                   H4_known_alone=round(ok["main_bare"].mean() * 100, 1),
                   H4_of_those_kept_against_wrong_guess=round(ok["wrong_guess"][ok["main_bare"]].mean() * 100, 1) if ok["main_bare"].any() else None)
        for level in (0.0, 0.5, 0.75):
            says = mix_sure >= level
            row.update({f"answers_at_{level}": round(says.mean() * 100, 1), f"right_at_{level}": round((says & mix_ok).mean() * 100, 1),
                        f"wrong_at_{level}": round((says & ~mix_ok).mean() * 100, 1), f"unknown_at_{level}": round((~says).mean() * 100, 1)})
        # the opponent's check of 1 January 2027: two networks must be compared at the same share of questions answered
        # (a network that answers fewer questions has fewer wrong answers for that reason alone).  The questions are
        # taken from the surest down; among those answered, how many are wrong.
        order = np.argsort(-mix_sure, kind="stable")
        for share in (0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 1.0):
            taken = order[: int(round(share * len(order)))]
            row[f"wrong_among_answered_at_share_{share}"] = round(100 * float((~mix_ok[taken]).mean()), 2)
        row["rules_thresholds"] = f"{cut[0]:.2f} {cut[1]:.2f}" if n == "rules" else None
        rows.append(row)
        for k in tests:  # by the layer of the record the fact has in the memory (for the changed sets: had)
            for layer in range(4):
                pick = tests[k]["was"][half[k]] == layer
                layers.append(dict(name=n, set=k, layer_of_own_record=layer, questions=int(pick.sum()), right=round(ok[k][pick].mean() * 100, 1), coefficient=round(sure[k][pick].mean() * 100, 1)))
    pd.DataFrame(rows).to_csv(csv, index=False)
    pd.DataFrame(layers).to_csv(csv.replace(".csv", "_layers.csv"), index=False)
    pd.set_option("display.width", 250)
    print(pd.DataFrame(rows).set_index("name").T.to_string())


PRIOR, SHOWN_LIKELY, DELETE, ANSWER_FROM = 0.6, 0.8, 0.2, 0.75  # fixed beforehand


def life(out, name, csv, args):
    import pandas as pd

    c = dict(evaluators=2, error=0.1, rounds=8, teach=0.0, change=0.1, seed=0, together=0.0, stubborn=0.0, cap=1.0, measure=0, likely=SHOWN_LIKELY)
    for a in args:
        k, v = a.split("=")
        c[k] = type(c[k])(v)
    saved = t.load(f"{out}/{name}.pt", map_location=DEVICE)
    world, (model, head) = World(saved["config"]), make(saved["config"])
    for m, on in zip(model.mats(), saved["on"]):
        m.on = on
    model.load_state_dict(saved["state"]), head.load_state_dict(saved["head"])
    tests, rng = world.tests(), np.random.default_rng(c["seed"])
    ids, group = np.concatenate([tests[k]["ids"] for k in MIX]), np.repeat(np.arange(4), len(tests["main"]["ids"]))
    truth, n = world.truth[0, ids].copy(), len(ids)
    locked = world.tier[ids] == 1  # verified by a machine: never touched
    has = locked | (rng.random(n) < 4 / 7)  # the rest: 40 % of all facts start with an unchecked guess, 30 % with nothing
    value = np.where((locked | (rng.random(n) < PRIOR))[:, None], truth, rng.integers(0, VALUES, (n, 2)))
    belief, odds, rows, lost = np.full(n, PRIOR), ((1 - c["error"]) / c["error"]) ** c["evaluators"], [], 0
    weight = [odds, 1 / odds]  # how much a unanimous "right" and a unanimous "wrong" count: assumed (independent evaluators) ...
    counts = np.ones((2, 3))  # ... or measured on control questions: [answer wrong, right] x [all say wrong, split, all say right]

    def update(p, up):
        o = p / (1 - p) * np.where(up, weight[0], weight[1])
        return np.minimum(o / (1 + o), c["cap"])  # cap < 1: the certainty cannot pile up without limit

    def errors():
        """who errs: with probability `together` all evaluators share one coin (they err on the same questions)"""
        own, one = rng.random((n, c["evaluators"])) < c["error"], rng.random(n) < c["error"]
        return np.where((rng.random(n) < c["together"])[:, None], one[:, None], own)

    sticky, fixed = rng.random(n) < c["stubborn"], errors()  # on these questions an evaluator repeats its verdict every round

    for r in range(c["rounds"] + 1):
        if r == c["rounds"] // 2 + 1 and c["change"]:  # the world changes for a part of the unlocked facts
            moved = ~locked & (rng.random(n) < c["change"])
            truth[moved] = (truth[moved] + rng.integers(1, VALUES, (int(moved.sum()), 2))) % VALUES
        tier = np.where(~has, 0, np.where(locked, 1, np.where(belief >= c["likely"], 2, 3)))
        ans, sure = answer(model, head, world.rows(ids, memory=True, truth=truth, record=value, tier=tier))
        ok, says, true_record = (ans == truth).all(1), sure >= ANSWER_FROM, (value == truth).all(1)
        rows.append(dict(name=name, **{k: c[k] for k in ("evaluators", "error", "teach", "change", "together", "stubborn", "cap", "measure", "likely")}, round=r,
                         right=round((says & ok).mean() * 100, 1), wrong=round((says & ~ok).mean() * 100, 1), unknown=round((~says).mean() * 100, 1),
                         right_if_always_answers=round(ok.mean() * 100, 1),
                         **{f"right_{k}": round((says & ok)[group == i].mean() * 100, 1) for i, k in enumerate(MIX)},
                         records_locked=int(locked.sum()), records_likely=int((tier == 2).sum()), records_guess=int((tier == 3).sum()), no_record=int((tier == 0).sum()),
                         false_among_likely=round((~true_record)[tier == 2].mean() * 100, 2) if (tier == 2).any() else 0.0,
                         false_among_guess=round((~true_record)[tier == 3].mean() * 100, 1) if (tier == 3).any() else 0.0,
                         true_records_deleted_so_far=lost, weight_right=round(float(weight[0]), 1), weight_wrong=round(float(1 / weight[1]), 1)))
        err = np.where(sticky[:, None], fixed, errors())
        votes = (ok[:, None] ^ err).sum(1)  # how many evaluators say "right"
        if c["measure"]:  # control questions: on locked facts the evaluators get an answer whose truth the system knows
            # (half right, half planted wrong); how often they agree on the truth and on an error replaces the assumption
            plant = rng.random(n) < 0.5
            seen = (plant[:, None] ^ err).sum(1)
            for right in (0, 1):
                m = seen[locked & (plant == bool(right))]
                counts[right] += [(m == 0).sum(), ((m > 0) & (m < c["evaluators"])).sum(), (m == c["evaluators"]).sum()]
            rate = counts / counts.sum(1, keepdims=True)
            weight = [rate[1, 2] / rate[0, 2], rate[1, 0] / rate[0, 0]]
        yes, no, same = ~locked & (votes == c["evaluators"]), ~locked & (votes == 0), has & (ans == value).all(1)
        both = (yes | no) & same  # the answer is what the record says: its certainty moves
        belief[both] = update(belief[both], yes[both])
        fresh = yes & ~same  # the network answered something else than the memory holds and was confirmed: written down
        value[fresh], has[fresh], belief[fresh] = ans[fresh], True, update(np.full(int(fresh.sum()), PRIOR), True)
        drop = has & ~locked & (belief < DELETE)
        lost += int((drop & (value == truth).all(1)).sum())
        has[drop], belief[drop] = False, PRIOR
        taught = no & ~ok & (rng.random(n) < c["teach"])  # a human who knows the answer corrects it
        value[taught], has[taught], belief[taught] = truth[taught], True, 0.9
    table = pd.DataFrame(rows)
    table.to_csv(csv, mode="a", header=not os.path.exists(csv), index=False)
    pd.set_option("display.width", 250)
    print(table.drop(columns=["name"]).to_string(index=False))


if __name__ == "__main__":
    if sys.argv[1] == "train":
        train(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif sys.argv[1] == "life":
        life(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        table(sys.argv[2], sys.argv[3], sys.argv[4:])
