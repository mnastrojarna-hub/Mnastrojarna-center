"""The pyramid with taught levels on a large family (series G13; adn/docs/15-adn-r-vyzkumna-vetev.md, chapter 15).

No card and no training here: the levels under the top were run on a card by adn/gpu/g13.py (the Qwen1.5 models with 0.5
to 14 billion weights, unmodified and tuned to say "sure / unsure"); the tops are the public records of the same family
(14 to 110 billion weights, unmodified; pyramid_records.py fetch).  The pyramid, the thresholds, the two halves of the
questions and the two ways of accounting are those of pyramid_records.py, so the numbers can be put side by side.

    python pyramid_trained.py table CARD_FOLDER RECORDS_FOLDER out.csv

Five forms of a level (who answers | what gives the certainty):
    plain          the unmodified model | the margin between its two best choices
    head           the unmodified model | a small head on its frozen state
    sign_on_plain  the unmodified model | the tuned model's taught sign about that answer
    tuned_margin   the tuned model      | the margin between its two best choices
    tuned_sign     the tuned model      | its taught sign "sure / unsure" (the adopted recipe as a whole)
"""
import gzip, itertools, json, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pyramid_records import ALLOWED, GROUP_OF, SIZES, fit, price, run  # noqa: E402

OURS = {"0.5B": 0.5, "1.8B": 1.8, "4B": 4.0, "7B": 7.0, "14B": 14.0}  # billions of weights: the price of a level
TOPS, ARMS = ("14B", "32B", "72B", "110B"), ("plain", "head", "sign_on_plain", "tuned_margin", "tuned_sign")
SMALL = 7.0  # V6: levels up to this size


def read(path):
    if os.path.exists(path):
        return json.load(open(path))
    return json.load(gzip.open(path + ".gz", "rt")) if os.path.exists(path + ".gz") else None


def margin(scores):
    ordered = np.sort(scores, 1)
    return ordered[:, -1] - ordered[:, -2]


def pair(questions, subject, text):
    """for each of our questions the place of the same question in the records (-1: none).  The records keep the last 200
    characters of their prompt; ours keep the end of the question.  Inside a subject, the longest common end that points to
    one free record wins; questions that are word for word the same are taken in order."""
    theirs = [" ".join(str(x).split()) for x in text]
    where, used, doubtful = np.full(len(questions["tail"]), -1), np.zeros(len(theirs), bool), 0
    for s in sorted(set(questions["subject"])):
        mine, free = [i for i, x in enumerate(questions["subject"]) if x == s], [int(j) for j in np.flatnonzero(subject == s)]
        for size in (160, 120, 80, 50, 30, 0):
            for i in mine:
                if where[i] >= 0:
                    continue
                end = questions["tail"][i][-size:] if size else questions["tail"][i][-30:]
                found = [j for j in free if not used[j] and theirs[j].endswith(end)]
                if len(found) == 1 or (found and not size):
                    where[i], used[found[0]] = found[0], True
                    doubtful += len(found) > 1
    return where, doubtful


def levels_of(folder, n):
    """per level and form: was the answer right, and the certainty (in the order of our test questions)"""
    gold, out, notes = np.array(read(f"{folder}/g13_questions.json")["gold"]), {}, {}
    for name in OURS:
        b = read(f"{folder}/g13_base_{name}.json")
        if b is None:
            continue
        scores = np.array(b["scores"][:n], np.float32)  # the test questions come first in the card's list
        ok = scores.argmax(1) == gold
        arms = dict(plain=(ok, margin(scores)), head=(ok, np.array(b["head_score"][:n], np.float32)))
        halves = [read(f"{folder}/g13_tune_{name}_{k}.json") for k in (0, 1)]
        if all(halves):
            tuned, sure, own = np.zeros((n, 4), np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32)
            seen = np.zeros(n, bool)
            for h in halves:
                i = np.array(h["index"])
                tuned[i], sure[i], own[i], seen[i] = np.array(h["scores"], np.float32), h["sure"], h["sure_own"], True
            assert seen.all(), (name, "the two halves do not cover every test question")
            ok2 = tuned.argmax(1) == gold
            arms.update(sign_on_plain=(ok, own), tuned_margin=(ok2, margin(tuned)), tuned_sign=(ok2, sure))
            d = ok2.astype(np.float64) - ok.astype(np.float64)  # the same questions with and without tuning
            notes[name] = dict(megabytes=b["megabytes"], right_plain=round(100 * float(ok.mean()), 2), right_tuned=round(100 * float(ok2.mean()), 2),
                               drop=100 * float(d.mean()), drop_95=196 * float(d.std(ddof=1) / np.sqrt(len(d))),
                               curve=[h["curve"] for h in halves], train_minutes=[round(h["train_seconds"] / 60, 1) for h in halves])
        out[name] = arms
    return out, notes


def area(sure, ok):
    """how often a right answer has a higher certainty than a wrong one"""
    order = np.argsort(sure, kind="stable")
    rank = np.empty(len(sure)); rank[order] = np.arange(1, len(sure) + 1)
    good = ok.astype(bool)
    return float((rank[good].sum() - good.sum() * (good.sum() + 1) / 2) / max(1, good.sum() * (~good).sum()))


def table(folder, records, csv):
    import pandas as pd

    questions = read(f"{folder}/g13_questions.json")
    Z = {t: np.load(f"{records}/{t}.npz") for t in TOPS if os.path.exists(f"{records}/{t}.npz")}
    first = Z[next(iter(Z))]
    where, doubtful = pair(questions, first["subject"], first["text"])
    n, have = len(first["ok"]), np.zeros(len(first["ok"]), bool)
    have[where[where >= 0]] = True
    print(f"questions: ours {len(where)}, paired with the records {int((where >= 0).sum())} (word for word the same as another question: {doubtful}); records {n}")
    L, notes = levels_of(folder, len(where))
    mine = np.flatnonzero(where >= 0)

    def placed(values, fill=0.0):  # from the order of our questions into the order of the records
        out = np.full(n, fill, np.float32)
        out[where[mine]] = np.asarray(values, np.float32)[mine]
        return out

    rng = np.random.default_rng(0)  # the same two halves as in pyramid_records.py
    dev = np.zeros(n, bool); dev[rng.permutation(n)[: n // 2]] = True
    test, dev = ~dev & have, dev & have
    subject = first["subject"]
    rows, keep, ctx = [], {}, {}

    def measure(t, arm, kind, lv, limits, allowed, which):
        """one pyramid on the test half.  Returns the row of the table (rounded, for reading), who took each question, the
        levels, and the unrounded numbers: the limits are decided from those (opponent's review, part 2)."""
        names, ok, sure, cost, top_ok, full = ctx[t, arm]
        take = run(lv, limits, sure[:, test])
        right = np.stack([ok[m][test] for m in lv])[take, np.arange(int(test.sum()))]
        exact = dict(saving=full / price(lv, take, cost)[which], lost=100 * (float(top_ok[test].mean()) - float(right.mean())),
                     below=100 * float((take < len(lv) - 1).mean()), take_dev=run(lv, limits, sure[:, dev]))
        row = dict(kind=kind, top=t, arm=arm, allowed=allowed, accounting=("separate", "nested")[which], chosen=" ".join(names[m] for m in lv[:-1]),
                   saving=round(exact["saving"], 3), lost_points=round(exact["lost"], 2), share_below_top=round(exact["below"], 1),
                   shares=" ".join(f"{100 * float((take == k).mean()):.1f}" for k in range(len(lv))), right=round(100 * float(right.mean()), 2),
                   right_top=round(100 * float(top_ok[test].mean()), 2))
        rows.append(row)
        return row, take, lv, exact

    for name, arms in L.items():
        for arm, (ok, sure) in arms.items():
            rows.append(dict(kind="level", level=name, arm=arm, right=round(100 * float(ok[mine].mean()), 2), sorts_right_from_wrong=round(area(np.asarray(sure)[mine], ok[mine]), 4)))
    for t in Z:
        top_ok, full = Z[t]["ok"].astype(bool), SIZES[t]
        under = [m for m in L if OURS[m] < full]
        rows.append(dict(kind="top", top=t, right=round(100 * float(top_ok[have].mean()), 2), right_test_half=round(100 * float(top_ok[test].mean()), 2)))
        for arm in ARMS:
            names = [m for m in under if arm in L[m]]
            if not names:
                continue
            ok = np.stack([placed(L[m][arm][0]).astype(bool) for m in names] + [top_ok])
            sure = np.stack([placed(L[m][arm][1], -np.inf) for m in names] + [np.zeros(n, np.float32)])
            cost, top = [OURS[m] for m in names] + [full], len(names)
            ctx[t, arm] = (names, ok, sure, cost, top_ok, full)

            # the ceiling (knows the right answers): as right as the top, each question at the cheapest level that is right
            right = np.stack([ok[m] for m in range(top + 1)])
            first_right = np.where(right.any(0) & top_ok, right.argmax(0), np.where(top_ok, top, 0))
            rows.append(dict(kind="ceiling_as_right", top=t, arm=arm, accounting="separate", saving=round(full / float(np.cumsum(cost)[first_right][have].mean()), 3),
                             share_below_top=round(100 * float((first_right[have] < top).mean()), 1)))
            for allowed in ALLOWED:
                for which in ((0, 1) if allowed == ALLOWED[0] else (0,)):
                    sets = [list(u) + [top] for r in range(1, top + 1) for u in itertools.combinations(range(top), r)]
                    fits = [(lv,) + fit(lv, sure, ok, cost, dev, allowed, which) for lv in sets]
                    for kind, pool in (("chosen", fits), ("best_pair", [f for f in fits if len(f[0]) == 2]), ("best_deep", [f for f in fits if len(f[0]) > 2])):
                        if pool and (kind == "chosen" or (which == 0 and allowed == ALLOWED[0])):
                            lv, limits, _ = min(pool, key=lambda f: f[2])
                            keep[kind, t, arm, allowed, which] = measure(t, arm, kind, lv, limits, allowed, which)
                    if which == 0 and allowed == ALLOWED[0]:
                        lv = list(range(top + 1))
                        keep["all", t, arm] = measure(t, arm, "all_levels", lv, fit(lv, sure, ok, cost, dev, allowed, which)[0], allowed, which)
                        if "14B" in names:  # V1: the pair 14 billion -> top
                            lv = [names.index("14B"), top]
                            keep["pair14", t, arm] = measure(t, arm, "pair_14B", lv, fit(lv, sure, ok, cost, dev, allowed, which)[0], allowed, which)
    # the levels chosen for the taught sign, run with unmodified models and the plain margin (their own thresholds): the two
    # arms of V2 on the same levels.  Added after the opponent's review, part 2; before any result of the series was read.
    for t in Z:
        a = keep.get(("chosen", t, "tuned_sign", ALLOWED[0], 0))
        if a and (t, "plain") in ctx:
            names, ok, sure, cost = ctx[t, "plain"][:4]
            lv = [names.index(m) for m in a[0]["chosen"].split()] + [len(names)]
            keep["same", t] = measure(t, "plain", "same_levels_as_taught", lv, fit(lv, sure, ok, cost, dev, ALLOWED[0], 0)[0], ALLOWED[0], 0)
    # V6: by subject, the share of questions settled by the small levels in the chosen taught pyramid under the largest top
    big = "110B" if "110B" in Z else list(Z)[-1]
    per, apart, key = [], None, ("chosen", big, "tuned_sign", ALLOWED[0], 0)
    if key in keep:
        row, take, lv, exact = keep[key]
        chosen = row["chosen"].split()
        which_small = [k for k, m in enumerate(chosen) if OURS[m] <= SMALL]
        small, small_dev = np.isin(take, which_small), np.isin(exact["take_dev"], which_small)
        per = sorted((100 * float(small[subject[test] == s].mean()), s) for s in sorted(set(subject[test])))
        for share, s in per:
            rows.append(dict(kind="subject", top=big, arm="tuned_sign", subject=s, group=GROUP_OF.get(s), share_small_levels=round(share, 1)))
        # the same, with the subjects put in order on the threshold half and measured on the test half (no circle)
        order = sorted((float(small_dev[subject[dev] == s].mean()), s) for s in sorted(set(subject[dev])) if (subject[test] == s).any())
        fifth = max(1, len(order) // 5)
        share = lambda group: float(np.mean([100 * float(small[subject[test] == s].mean()) for _, s in group]))
        apart = (share(order[-fifth:]), share(order[:fifth]))
    pd.DataFrame(rows).to_csv(csv, index=False)
    pd.set_option("display.width", 250); pd.set_option("display.max_rows", 500)
    frame = pd.DataFrame([r for r in rows if r["kind"] != "subject"]).dropna(axis=1, how="all")
    print("==== TABLE ====")
    print(frame.to_string(index=False))
    print("==== LEARNING ====")
    for name, note in notes.items():
        print(name, json.dumps(note))
    print("==== LIMITS ====")

    def say(label, met, text):
        print(f"{label}: {'no result yet' if met is None else 'met' if met else 'NOT met'}. {text}")

    g = lambda *k: keep.get(k)
    E = lambda r: r[3]  # the unrounded numbers of a measured pyramid
    QUALITY = 1.5  # points: the loss against the top that V2 allows on the test half; the added checks use the same
    added = []  # checks added after the opponent's review, part 2 (the limits V1 to V7 stay as written before the first run)

    a, b = g("pair14", big, "tuned_sign"), g("pair14", big, "plain")
    say("V1 (the adopted part works in this family)", None if not (a and b) else E(a)["below"] - E(b)["below"] >= 10,
        "" if not (a and b) else f"pair 14B -> {big}, allowed 1 point: the 14B level keeps {a[0]['share_below_top']} % of the questions with the taught sign (measured loss "
        f"{a[0]['lost_points']}), {b[0]['share_below_top']} % unmodified with the plain margin (measured loss {b[0]['lost_points']})")
    if a and b:
        added.append(("V1+ (both arms lose at most 1.5 points on the test half)", max(E(a)["lost"], E(b)["lost"]) <= QUALITY, f"measured losses {E(a)['lost']:.2f} and {E(b)['lost']:.2f}"))
    a, b, same = g("chosen", big, "tuned_sign", ALLOWED[0], 0), g("chosen", big, "plain", ALLOWED[0], 0), g("same", big)
    say("V2 (the taught pyramid gets much more of the ceiling)", None if not (a and b) else E(a)["saving"] >= 1.5 * E(b)["saving"] and E(a)["lost"] <= QUALITY,
        "" if not (a and b) else f"top {big}, separate models: taught {a[0]['saving']}x (levels {a[0]['chosen']}; measured loss {a[0]['lost_points']}), "
        f"unmodified with its own best levels {b[0]['saving']}x (levels {b[0]['chosen']}; measured loss {b[0]['lost_points']})")
    if a and same:
        added.append(("V2+ (the same levels in both arms)", E(a)["saving"] >= 1.5 * E(same)["saving"] and E(a)["lost"] <= QUALITY,
                      f"levels {a[0]['chosen']}: taught {E(a)['saving']:.3f}x (loss {E(a)['lost']:.2f}), unmodified {E(same)['saving']:.3f}x (loss {E(same)['lost']:.2f})"))
    low = g("chosen", "14B", "tuned_sign", ALLOWED[0], 0)
    say("V3 (the bigger the top, the more the taught pyramid saves)", None if not (a and low) else E(a)["saving"] >= 2 * E(low)["saving"],
        "" if not (a and low) else f"taught pyramid: top {big} {a[0]['saving']}x, top 14B {low[0]['saving']}x")
    if a and low:
        added.append(("V3+ (both tops lose at most 1.5 points on the test half)", max(E(a)["lost"], E(low)["lost"]) <= QUALITY, f"measured losses: top {big} {E(a)['lost']:.2f}, top 14B {E(low)['lost']:.2f}"))
    deep, two = g("best_deep", big, "tuned_sign", ALLOWED[0], 0), g("best_pair", big, "tuned_sign", ALLOWED[0], 0)
    say("V4 (more levels pay when each has its own taught sign)", None if not (deep and two) else E(deep)["saving"] >= 1.1 * E(two)["saving"],
        "" if not (deep and two) else f"top {big}: the best taught pyramid with two or more levels under the top {deep[0]['saving']}x (levels {deep[0]['chosen']}; loss "
        f"{deep[0]['lost_points']}), the best taught pair {two[0]['saving']}x (level {two[0]['chosen']}; loss {two[0]['lost_points']})")
    if deep and two:
        added.append(("V4+ (at the same quality: the deeper pyramid loses at most 0.25 points more than the pair)", E(deep)["saving"] >= 1.1 * E(two)["saving"] and E(deep)["lost"] <= E(two)["lost"] + 0.25,
                      f"measured losses: deeper {E(deep)['lost']:.2f}, pair {E(two)['lost']:.2f}"))
    say("V5 (a saving of three times is reached)", None if not a else E(a)["saving"] >= 3 and E(a)["lost"] <= 1.0,
        "" if not a else f"top {big}, taught levels, separate models: {a[0]['saving']}x at a measured loss of {a[0]['lost_points']} points")
    if per:
        fifth = max(1, len(per) // 5)
        lo, hi = np.mean([p[0] for p in per[:fifth]]), np.mean([p[0] for p in per[-fifth:]])
        waits = not any(OURS[m] <= SMALL for m in ctx[big, "tuned_sign"][0])  # no level of that size is measured yet: no verdict
        say("V6 (in a part of the subjects the small levels are enough)", None if waits else hi - lo >= 30,
            "no level up to 7 billion weights is measured yet" if waits else f"share settled by the levels up to 7 billion weights: the easiest fifth of subjects {hi:.1f} %, the hardest fifth {lo:.1f} % ({per[-1][1]} {per[-1][0]:.0f} %, {per[0][1]} {per[0][0]:.0f} %)")
        added.append(("V6+ (the subjects put in order on the other half of the questions, measured on the test half)", None if waits else apart[0] - apart[1] >= 30,
                      "no level up to 7 billion weights is measured yet" if waits else f"the fifth of subjects that was easiest on the threshold half {apart[0]:.1f} %, the hardest fifth {apart[1]:.1f} %"))
    else:
        say("V6 (in a part of the subjects the small levels are enough)", None, "")
    drop = {m: note["drop"] for m, note in notes.items()}
    say("V7 (teaching the sign does not spoil the answers)", None if not drop else min(drop.values()) >= -1.0,
        "tuned minus unmodified, points of right answers (with the 95 % range of the difference on the same questions): "
        + ", ".join(f"{m} {note['drop']:+.2f} (+-{note['drop_95']:.2f})" for m, note in notes.items()))
    if drop:
        added.append(("V7+ (also the lower end of the 95 % range stays above -1 point)", min(note["drop"] - note["drop_95"] for note in notes.values()) >= -1.0, ""))
    print("==== ADDED CHECKS (opponent's review, part 2; written before any result was read; the limits above are unchanged) ====")
    for label, met, text in added:
        say(label, met, text)
    print("What this series cannot show: one net trained with all levels inside it (the levels here are separate models); the tops got five"
          " examples in the question and the levels none; the thresholds and the test use the halves of one set of questions, so a chosen"
          " pyramid still needs a fresh set of questions before it is called confirmed.")
    print("==== WHAT DOES WHAT (no limit) ====")
    for t in Z:
        line = [f"{arm} {g('chosen', t, arm, ALLOWED[0], 0)[0]['saving']}x (loss {g('chosen', t, arm, ALLOWED[0], 0)[0]['lost_points']})" for arm in ARMS if g("chosen", t, arm, ALLOWED[0], 0)]
        print(f"top {t}, chosen levels, separate models, allowed 1 point: " + "; ".join(line))


if __name__ == "__main__":
    if len(sys.argv) == 5 and sys.argv[1] == "table":
        table(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        raise SystemExit(__doc__)
