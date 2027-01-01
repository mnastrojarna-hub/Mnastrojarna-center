"""The pyramid on other people's stored answers: does it save more with a bigger model and broader topics?
(The owner's hypothesis of 1 January 2027; limits W1-W4 in docs/15-adn-r-vyzkumna-vetev.md, chapter 14.)

No card and no training.  One public family of unmodified models in six sizes (Qwen1.5 with 0.5 / 1.8 / 14 / 32 / 72 /
110 billion weights), their stored answers to the 14 042 questions of MMLU (57 subjects, four choices) from the old
Open LLM Leaderboard.  For every question the file holds how the model valued each choice: the answer is the best
choice, the certainty is the gap between the two best.

  pyramid_records.py fetch FOLDER          downloads the records and keeps only what is needed (FOLDER/SIZE.npz)
  pyramid_records.py table FOLDER CSV      every pyramid, the ceilings and the limits W1-W4

A pyramid: the smallest model answers; when its certainty is under its threshold the question goes one level up.
The price of a level is the number of weights of its model.  Main accounting ("separate"): every level that computed
is paid.  Beside it "nested": only the largest level used is paid (what a family nested in one network would pay).
Thresholds are set on a random half of the questions so that the pyramid loses at most ALLOWED points against its top
model, frozen, and measured on the other half.
"""
import json, os, sys, time
import numpy as np

SIZES = {"0.5B": 0.5, "1.8B": 1.8, "14B": 14.0, "32B": 32.0, "72B": 72.0, "110B": 110.0}
REPO = "open-llm-leaderboard-old/details_Qwen__Qwen1.5-{}"
GROUPS = {"stem": "abstract_algebra astronomy college_biology college_chemistry college_computer_science college_mathematics college_physics computer_security "
                  "conceptual_physics electrical_engineering elementary_mathematics high_school_biology high_school_chemistry high_school_computer_science "
                  "high_school_mathematics high_school_physics high_school_statistics machine_learning",
          "humanities": "formal_logic high_school_european_history high_school_us_history high_school_world_history international_law jurisprudence "
                        "logical_fallacies moral_disputes moral_scenarios philosophy prehistory professional_law world_religions",
          "social": "econometrics high_school_geography high_school_government_and_politics high_school_macroeconomics high_school_microeconomics "
                    "high_school_psychology human_sexuality professional_psychology public_relations security_studies sociology us_foreign_policy",
          "other": "anatomy business_ethics clinical_knowledge college_medicine global_facts human_aging management marketing medical_genetics miscellaneous "
                   "nutrition professional_accounting professional_medicine virology"}
GROUP_OF = {s: g for g, names in GROUPS.items() for s in names.split()}
ALLOWED = (1.0, 0.5)  # points the pyramid may lose against its top model on the threshold half


def get(url, tries=8):
    import urllib.request, urllib.error

    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "research-script"}), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass
        time.sleep(20 * (k + 1))
    raise RuntimeError(f"could not download {url}")


def fetch(folder):
    import io, urllib.parse
    import pandas as pd

    os.makedirs(folder, exist_ok=True)
    for size in SIZES:
        if os.path.exists(f"{folder}/{size}.npz"):
            continue
        repo = REPO.format(size)
        files = [x["rfilename"] for x in json.loads(get(f"https://huggingface.co/api/datasets/{repo}"))["siblings"]]
        stamp = sorted({f.split("/")[0] for f in files if "/" in f})[-1]
        names = sorted(f for f in files if f.startswith(stamp) and "hendrycksTest-" in f)
        assert len(names) == 57, (size, len(names))
        subject, ok, scores, text = [], [], [], []
        for f in names:
            t = pd.read_parquet(io.BytesIO(get(f"https://huggingface.co/datasets/{repo}/resolve/main/{urllib.parse.quote(f)}")))
            s = f.split("hendrycksTest-")[1].split("|")[0]
            subject += [s] * len(t); ok += [float(m["acc"]) > 0.5 for m in t["metrics"]]
            scores += [np.asarray(p, dtype=np.float32) for p in t["predictions"]]; text += [str(e)[-200:] for e in t["example"]]
            time.sleep(0.3)
        np.savez_compressed(f"{folder}/{size}.npz", subject=np.array(subject), ok=np.array(ok), scores=np.stack(scores), text=np.array(text))
        print(size, len(ok), "questions, right", round(100 * float(np.mean(ok)), 1), flush=True)


def run(levels, limits, sure):
    """which level answers every question: the first whose certainty reaches its threshold, else the last"""
    take = np.full(sure.shape[1], len(levels) - 1)
    for k in range(len(levels) - 2, -1, -1):
        take[sure[levels[k]] >= limits[k]] = k
    return take


def price(levels, take, cost):
    """mean price of a question: every level that computed (separate models), and only the largest one (a nested family)"""
    paid = np.cumsum([cost[m] for m in levels])
    return float(paid[take].mean()), float(np.array([cost[m] for m in levels])[take].mean())


def fit(levels, sure, ok, cost, pick, allowed, which=0):
    """thresholds with the least price on the questions `pick` at which the pyramid loses at most `allowed` points
    against its last level; a search level by level over 41 candidate thresholds each, three sweeps.
    which: the price that is made small (0 separate models, 1 a nested family).  Returns the thresholds and that price."""
    grid = [np.concatenate([np.quantile(sure[m][pick], np.linspace(0, 1, 40)), [np.inf]]) for m in levels[:-1]]
    limits, top = [np.inf] * (len(levels) - 1), ok[levels[-1]][pick].mean()
    rights = np.stack([ok[m][pick] for m in levels])

    def judge(lim):
        take = run(levels, lim, sure[:, pick])
        return rights[take, np.arange(pick.sum())].mean(), price(levels, take, cost)[which]

    for _ in range(3):
        for k in range(len(limits)):
            best = (judge(limits)[1], limits[k])
            for g in grid[k]:
                trial = limits[:k] + [g] + limits[k + 1:]
                right, spent = judge(trial)
                if right >= top - allowed / 100 and spent < best[0]:
                    best = (spent, g)
            limits[k] = best[1]
    return limits, judge(limits)[1]


def table(folder, csv):
    import pandas as pd

    names = [s for s in SIZES if os.path.exists(f"{folder}/{s}.npz")]
    Z = {s: np.load(f"{folder}/{s}.npz") for s in names}
    base = Z[names[0]]
    for s in names:  # the same questions in the same order in every model
        assert (Z[s]["subject"] == base["subject"]).all() and (Z[s]["text"] == base["text"]).mean() > 0.99, s
    subject, n = base["subject"], len(base["ok"])
    ok = np.stack([Z[s]["ok"] for s in names])
    answer = np.stack([Z[s]["scores"].argmax(1) for s in names])
    ordered = np.stack([np.sort(Z[s]["scores"], 1) for s in names])
    sure, cost = ordered[:, :, -1] - ordered[:, :, -2], [SIZES[s] for s in names]
    rng = np.random.default_rng(0)
    dev = np.zeros(n, bool); dev[rng.permutation(n)[: n // 2]] = True
    test, group = ~dev, np.array([GROUP_OF[s] for s in subject])
    rows, keep = [], {}
    for s, m in zip(names, range(len(names))):
        rows.append(dict(kind="model", top=s, right=round(100 * float(ok[m].mean()), 2), **{f"right_{g}": round(100 * float(ok[m][group == g].mean()), 1) for g in GROUPS}))
    for t in range(1, len(names)):
        levels, full = list(range(t + 1)), cost[t]
        # ceilings (they know the right answers; a router that pays only for the level it picks)
        same = np.stack([answer[m] == answer[t] for m in levels]); first_same = same.argmax(0)
        right = np.stack([ok[m] for m in levels]); first_right = np.where(right.any(0) & ok[t], right.argmax(0), np.where(ok[t], t, 0))
        for label, pick in (("ceiling_same_answers", first_same), ("ceiling_as_right", first_right)):
            spent = float(np.array(cost)[pick].mean())
            rows.append(dict(kind=label, top=names[t], levels=len(levels), saving=round(full / spent, 2), share_lowest=round(100 * float((pick == 0).mean()), 1),
                             share_below_top=round(100 * float((pick < t).mean()), 1), right=round(100 * float(right[pick, np.arange(n)].mean()), 2), right_top=round(100 * float(ok[t].mean()), 2)))
            keep[label, names[t]] = full / spent
        if t >= 3:  # added after the first results: the same ceilings without the two smallest models, whose right answers
            # to a question with four choices are in a large part lucky guesses (they answer 38 and 45 %; chance is 25 %)
            lv = list(range(2, t + 1)); part = np.array(cost)[lv]
            same2 = np.stack([answer[m] == answer[t] for m in lv]).argmax(0)
            right2 = np.stack([ok[m] for m in lv]); as_right2 = np.where(ok[t], right2.argmax(0), 0)
            for label, pick in (("ceiling_same_answers_from_14B", same2), ("ceiling_as_right_from_14B", as_right2)):
                rows.append(dict(kind=label, top=names[t], levels=len(lv), saving=round(full / float(part[pick].mean()), 2), share_lowest=round(100 * float((pick == 0).mean()), 1),
                                 share_below_top=round(100 * float((pick < len(lv) - 1).mean()), 1), right=round(100 * float(right2[pick, np.arange(n)].mean()), 2), right_top=round(100 * float(ok[t].mean()), 2)))
        for allowed in ALLOWED:
            for label, lv in (("pyramid", levels), ("two_levels", [0, t])):
                if label == "two_levels" and t == 1:
                    continue
                limits, _ = fit(lv, sure, ok, cost, dev, allowed)
                take = run(lv, limits, sure[:, test])
                rt = np.stack([ok[m][test] for m in lv])[take, np.arange(test.sum())]
                separate, nested = price(lv, take, cost)
                lost = float(ok[t][test].mean() - rt.mean()) * 100
                rows.append(dict(kind=label, top=names[t], levels=len(lv), allowed=allowed, lost_points=round(lost, 2), lost_answers=int(round(lost * test.sum() / 100)),
                                 saving=round(full / separate, 2), saving_nested=round(full / nested, 2), share_lowest=round(100 * float((take == 0).mean()), 1),
                                 share_below_top=round(100 * float((take < len(lv) - 1).mean()), 1), right=round(100 * float(rt.mean()), 2), right_top=round(100 * float(ok[t][test].mean()), 2)))
                keep[label, names[t], allowed] = (full / separate, lost, take, lv)
        # added after the first results (not part of the limits): the levels of the first pyramid are all compulsory, and
        # with separate models a level that settles little only costs.  Here the set of levels under the top is chosen
        # too, on the threshold half, for each of the two accountings; measured on the other half.
        import itertools

        for which, label in ((0, "best_levels_separate"), (1, "best_levels_nested")):
            for allowed in ALLOWED:
                best = None
                for r in range(1, t + 1):
                    for under in itertools.combinations(range(t), r):
                        lv = list(under) + [t]
                        limits, spent = fit(lv, sure, ok, cost, dev, allowed, which)
                        if best is None or spent < best[0]:
                            best = (spent, lv, limits)
                _, lv, limits = best
                take = run(lv, limits, sure[:, test])
                rt = np.stack([ok[m][test] for m in lv])[take, np.arange(test.sum())]
                lost = float(ok[t][test].mean() - rt.mean()) * 100
                rows.append(dict(kind=label, top=names[t], levels=len(lv), chosen=" ".join(names[m] for m in lv), allowed=allowed, lost_points=round(lost, 2),
                                 lost_answers=int(round(lost * test.sum() / 100)), saving=round(full / price(lv, take, cost)[which], 2),
                                 share_lowest=round(100 * float((take == 0).mean()), 1), share_below_top=round(100 * float((take < len(lv) - 1).mean()), 1),
                                 right=round(100 * float(rt.mean()), 2), right_top=round(100 * float(ok[t][test].mean()), 2)))
        # thresholds of their own for each of the four groups of subjects, the same allowed loss in every group
        spent, rt = np.zeros(int(test.sum())), np.zeros(int(test.sum()), bool)
        for g in GROUPS:
            limits, _ = fit(levels, sure, ok, cost, dev & (group == g), ALLOWED[0])
            here = group[test] == g
            take = run(levels, limits, sure[:, test][:, here])
            spent[here] = np.cumsum(cost[: t + 1])[take]; rt[here] = np.stack([ok[m][test][here] for m in levels])[take, np.arange(here.sum())]
        lost = float(ok[t][test].mean() - rt.mean()) * 100
        rows.append(dict(kind="pyramid_thresholds_by_group", top=names[t], levels=len(levels), allowed=ALLOWED[0], lost_points=round(lost, 2), saving=round(full / float(spent.mean()), 2),
                         right=round(100 * float(rt.mean()), 2), right_top=round(100 * float(ok[t][test].mean()), 2)))
        keep["by_group", names[t]] = (full / float(spent.mean()), lost)
    # by subject: how much the two smallest models settle in the pyramid under the largest model
    top = names[-1]
    _, _, take, lv = keep["pyramid", top, ALLOWED[0]]
    per = sorted((float((take[subject[test] == s] <= 1).mean()) * 100, s) for s in sorted(set(subject)))
    for share, s in per:
        rows.append(dict(kind="subject", top=top, subject=s, group=GROUP_OF[s], share_two_smallest=round(share, 1)))
    pd.DataFrame(rows).to_csv(csv, index=False)
    pd.set_option("display.width", 250)
    print(pd.DataFrame([r for r in rows if r["kind"] != "subject"]).to_string(index=False))
    fifth = max(1, len(per) // 5)
    low, high = np.mean([p[0] for p in per[:fifth]]), np.mean([p[0] for p in per[-fifth:]])
    say = lambda label, met, text: print(f"{label}: {'met' if met else 'NOT met'}. {text}")
    small = names[2] if len(names) > 3 else names[1]  # the comparison top: 14 billion
    c_big, c_small = keep["ceiling_as_right", top], keep["ceiling_as_right", small]
    p_big, p_small = keep["pyramid", top, ALLOWED[0]], keep["pyramid", small, ALLOWED[0]]
    say("W1 (the bigger the top model, the more the pyramid saves)", c_big >= 2 * c_small and p_big[0] >= 2 * p_small[0],
        f"ceiling 'as right': top {top} {c_big:.2f}x, top {small} {c_small:.2f}x; real thresholds: {p_big[0]:.2f}x and {p_small[0]:.2f}x")
    same = keep["ceiling_same_answers", top]
    say("W2 (a saving of an order is within reach)", same >= 10 and p_big[0] >= 3 and p_big[1] <= 1.0,
        f"top {top}: ceiling 'same answers' {same:.2f}x; real thresholds {p_big[0]:.2f}x at a measured loss of {p_big[1]:.2f} points")
    say("W3 (in a part of the subjects the small models are enough)", high - low >= 20,
        f"share settled by the two smallest models: the easiest fifth of subjects {high:.1f} %, the hardest fifth {low:.1f} % ({per[-1][1]} {per[-1][0]:.0f} %, {per[0][1]} {per[0][0]:.0f} %)")
    g = keep["by_group", top]
    say("W4 (knowing the subject improves the hand-over)", g[0] >= 1.1 * p_big[0],
        f"thresholds by group {g[0]:.2f}x (measured loss {g[1]:.2f}), one set of thresholds {p_big[0]:.2f}x (measured loss {p_big[1]:.2f})")


if __name__ == "__main__":
    if sys.argv[1] == "fetch":
        fetch(sys.argv[2])
    else:
        table(sys.argv[2], sys.argv[3])
