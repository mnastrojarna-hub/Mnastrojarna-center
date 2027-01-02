# Audit of the pyramid series: G7, pyramid on stored records (diary ch. 14), G13

Independent check against raw result files. Read-only; nothing in the repository or in the raw copy was changed.
Interpretations are marked "(interpretation)". No fact in this report comes from memory.

Source tags used below:

- **R7** = `/home/user/Mnastrojarna-center/adn/experiments/vetev/results/g7/` (tables and logs)
- **raw7** = `/tmp/claude-0/s/533341901677/scratchpad/audit/raw/g1/adn/experiments/vetev/results/g7/` (per-question files `g7_*.json.gz`)
- **R14** = `/home/user/Mnastrojarna-center/adn/experiments/vetev/results/pyramid_records/` (`pyramid_records.csv`, `limits.log`)
- **rec** = `/tmp/claude-0/s/533341901677/scratchpad/pyr/data/{0.5B,1.8B,14B,32B,72B,110B}.npz` (stored answers of the six public models)
- **R13** = `/home/user/Mnastrojarna-center/adn/experiments/vetev/results/g13/a` and `/b`
- **W** = my scripts and outputs in `/tmp/claude-0/s/533341901677/scratchpad/audit/work/pyramid/` (file named each time)
- **D15** = `adn/docs/15-adn-r-vyzkumna-vetev.md`, **D17** = `adn/docs/17-predpis-uceni.md`, **D18** = `adn/docs/18-soupis-pokusu-a-rozhodnuti.md`,
  **README** = `adn/README.md`. Line numbers are as of commit `6e8e31fb` (HEAD moved there from `c9cad902` during the audit through
  other sessions' commits; the quoted lines did not move). A session-start hook ran `npm install` at each restart of my context; not started by me.
  **README and D18 quotes refer to the committed text** (`git show 6e8e31fb:<path>`): at 09:44 UTC the working tree held another session's
  uncommitted rewrite of both files, see section 8. D15 and D17 were identical to the commit.

## 0. Provenance: what can and cannot be regenerated

| Fact | Evidence |
|---|---|
| G7 per-question files of three of four runs are not in the repository (only `g7_gate_pair.json.gz` is) | `git ls-files` lists 18 files in R7; the seven other `*.json.gz` exist only in raw7 |
| The six record files behind chapter 14 **and** behind the G13 tops are not in the repository | found only in rec (a session scratchpad, not durable) |
| The final G13 table (parts a+b) is stored nowhere in the repository | only part a: R13 `a/pyramid_14B.txt/.csv`; D15:3067-3068 cites branch `claude/adn-g1b-karta`, commit `47f0bb15` (not checked) |
| G13 machines "deleted" cannot be verified | R13 `a/machine.json` and `b/machine.json`: `"deleted": null`; G7's `machine.json` has created 18:17:11Z, deleted 19:02:17Z |

With raw7 and rec everything reproduces exactly (section 2). Without them none of the three series can be re-checked.

## 1. Inventory

### G7 (one RTX 4090, 45 min, about 0.67 USD; R7 `machine.json`)

| Run | Models | Small / middle / full right, 7,195 test questions | Size |
|---|---|---|---|
| `m35` (the pre-registered one) | public nested family `nthngdy/matryoshka-3B`, rev. a263a785; stored 0.50 / 1.53 / 3.36 bn weights, multiplied per written word 0.45 / 1.37 / 2.98 bn | 48.05 / 54.29 / 56.34 % | 6,717.5 MB |
| `m35q` | same at 4.5 bits a weight | 47.23 / 52.73 / 54.40 % | 1,889.3 MB |
| `m60` | same family trained longer | 46.87 / 53.63 / 55.12 % | 6,717.5 MB |
| `pair` | SmolLM2-360M + SmolLM2-1.7B, trained apart (0.36 / 1.71 bn) | 54.04 / – / 62.29 % | 4,146.4 MB |

(raw7 `g7_*.json.gz`, fields `exits`, `megabytes`; W `g7_indep.log`.)

- Questions: 35,881 for learning the head, 4,369 for the threshold ("dev"), 7,195 test, six multiple-choice sets; running text 60,000 test words.
  For CommonsenseQA and QASC the threshold questions are 1,000 questions of the training split and the test is the public validation split
  (`adn/gpu/g7.py` lines 55, 111).
- **Trained: only a gating head** (one hidden layer of 256 units, at most 30 epochs, early stopping, one seed). Nothing in the models was tuned.
- Gates: `margin` (untrained), `head_agree` (state + five numbers; the pre-registered one), `head_right`, `state_agree`, `scal_agree`,
  `head_agree@300/1000/3000/10000`, unseen-set heads, `random`, `oracle`. Levels 1>3, 2>3, 1>2>3.
- Threshold: loosest with at most 0.5 point loss on dev; verdict tolerance 1 point on test (71 answers).
- Compute = weights multiplied per written word: exit 1 alone 0.152, exit 2 alone 0.458, a handed-over 1→3 question 1.017 of the full model;
  in `pair` small 0.211, handed over 1.211 (`g7.py: paths`; W `g7_ceil.log`). The head is not charged.
- Output: `g7.csv` 524 rows, `g7_equal.csv` 183 rows. One seed per run; `m60` and `m35q` are other checkpoints, not repeated seeds.

### Pyramid on stored records (no card, no training)

Six public Qwen1.5 models 0.5 / 1.8 / 14 / 32 / 72 / 110 bn weights, their stored per-question scores (five examples in the prompt, D15:2955).
14,042 four-choice questions, 57 subjects; right 38.27 / 45.41 / 67.89 / 73.61 / 77.13 / 81.00 % (R14 csv `kind=model`). Thresholds on a random half
(7,021), read on the other half; allowed 1.0 and 0.5 point; price = billions of weights; "separate" pays every level that computed, "nested" only
the largest used. 122 rows; one split. Registered tolerance: loss up to 1 point (W2, D15:2836).

### G13 (two RTX A6000; part a 99 min, part b 122 min; R13 `g13a.out`, `g13b.out`)

- Levels: Qwen1.5 0.5 / 1.8 / 4 / 7 / 14 bn run by us **without examples**; tops 14 / 32 / 72 / 110 bn taken from rec (five examples).
- Tuning: small added weights (rank 8), rate 1e-4, 2 epochs, seed 0, 7,317 / 7,295 questions per half, 3 to 33 min per half, **one run per half**
  (R13 `tune_*.log`, `g13.py` line 206). Sign = linear read-out on the state after the answer letter, learned on own correctness.
- Arms: `plain` (untrained margin), `head` (read-out on the frozen model), `sign_on_plain` (tuned model's sign about the unmodified answer;
  needs two model passes, not charged), `tuned_margin`, `tuned_sign`.
- Same two halves and threshold rule as chapter 14. Thresholds are set for 1 point on the tuning half; limits V2 to V4 accept a measured loss
  up to 1.5 points, V5 at most 1 point (D15:2919, 2922).

### In the files but not in the diary / in the diary but not in the files

| Item | Where |
|---|---|
| G13 rows with nested accounting (top 110B: plain 1.514×, taught sign 1.561×; top 32B tuned margin 1.672×) and all rows at allowed 0.5 | W `g13_all_recomputed.csv` (`accounting=nested`, `allowed=0.5`); D15 ch. 15 only announces them (2910) |
| G13 arm `head` in the pyramid: 1.265× at a loss of 0.95 under the 110B top (below plain) | same file; the diary gives only its sorting quality (D15:2992) |
| G7 share kept by question set: threshold 27.8 % (CommonsenseQA) to 46.0 % (SciQ); head 15.2 % to 41.7 % | R7 `g7.csv` rows `set≠all`; the diary uses the sets only for the ceiling (D15:1530) |
| Chapter 14 rows `two_levels` (0.5B → top: 1.00 to 1.03×) and by-group thresholds for the other tops | R14 csv |
| Authors' figures "46,5 / 52,2 / 53,3 % proti 47,0 / 52,4 / 53,5 %" and "6,8 bodu" (D15:1362-1363, 1426) | external paper, no file. Measured here: 48.05 vs 56.34 %, gap 8.30 (7.44 to 9.15) points, W `g7_indep.log` |
| Final G13 table; all chapter-14 inputs | see section 0 |

## 2. Recomputation

### 2.1 Reproduction with the project's own code

| Check | Result |
|---|---|
| `g7.py table` on raw7 → 524 rows against R7 `g7.csv` | **0 differing cells** (W `g7_recomputed.csv`) |
| `g7.py equal` → 183 rows against R7 `g7_equal.csv` | **0 differing cells** (W `g7_equal_recomputed.csv`) |
| `g7.py limits` on the regenerated table | identical to R7 `limits_opraveno.log`; the older R7 `limits.log` still says P5 "met" |
| `pyramid_records.py table` on rec → 122 rows against R14 csv; limits | **0 differing cells**; `limits.log` reproduced (W1 to W4 all NOT met) |
| `pyramid_trained.py table` on R13 a+b + rec | reproduces every number of the final G13 tables in D15:3073-3103 (W `g13_all_recomputed.log`) |
| `g13_subjects.py`, `pyramid_outcomes.py` | reproduce D15:3123-3128 and R13 `a/outcomes_14B.txt` |
| Pairing of our questions with the records | record's "right" flag equals (argmax of record scores = our key) in 99.96 to 99.97 % (W `g13_indep.log`) |

Every number of chapters 9, 14 and 15 that I checked matches the files. The problems are in what the numbers are said to mean (sections 3 to 6).

### 2.2 Pre-registered limits, with sampling error (my resampling of tuning and test questions together)

| Limit | Verdict in the records | Recomputed | Robust? |
|---|---|---|---|
| G7 P1 share ≥ 40 % | not met (27.8 %) | **confirmed**; 95 % 23.5 to 37.6, P(≥40) = 0.01 (W `g7_boot.log`) | yes; also not met in `m60` (37.1) and `m35q` (32.1) |
| G7 P2 head beats threshold | not met | **confirmed**; head − threshold −7.8 points (−14.7 to −0.9) `m35`, −3.3 (−13.3 to +7.5) `m60`, −3.5 (−14.5 to +2.9) `m35q` | yes |
| G7 P3, P6, P7, P8 | met | **confirmed** (27.8 vs 12.3; 32.1 vs 27.8; 29.4 at −0.5; 8.8 → 27.8) | P6 is read at unequal losses (0.64 vs 0.35) |
| G7 P4 compute ≤ 0.75 | not met (0.777) | confirmed as printed; **not robust**: P(≤0.75) = 0.38; met by `m60` (0.696 at −0.76, 55 lost), `m35q` (0.740 at −0.64), by the untrained threshold (0.685 at −0.58) and by the same head when the threshold is set for the 1-point tolerance the limits name (0.672 at −0.82, 59 lost ≤ 71; R7 `g7_equal.csv`, allowed 1.0) | **no** |
| G7 P5 three levels ≥ 0.05 better | not met (72 lost, 71 allowed) | confirmed as printed; **not robust**: met on `m60` (0.554 vs 0.696, 48 lost) and with the untrained threshold on `m35` (0.548 vs 0.685 at −0.65, 47 lost) | **no** |
| Ch. 14 W1, W2, W4 | not met | **confirmed** (11.06× vs 3.68× but 0.92× vs 0.93×; 7.64× < 10× and 0.92×; 0.94× vs 0.92×) | yes |
| Ch. 14 W3 (≥ 20 points) | not met, 19.7 | confirmed as printed; **turns to met (23.1)** when the same rule is run with the certainty in double instead of single precision (W `w3_ties.log`) | **no** (see 3.1) |
| G13 V1 (+10 points) | not met (+2.3) | **confirmed**; 95 % −1.3 to +5.7, P(≥10) = 0.000 (W `g13_indep.log`) | yes, under the 110B top where it was registered |
| G13 V2 (1.5× better) | not met (1.398 vs 1.354) | **confirmed**; ratio 1.03, 95 % 0.98 to 1.08 | yes |
| G13 V3, V4, V5, V6 | not met | **confirmed** (1.398 vs 1.125; 1.257 vs 1.398; 1.398 at 1.07; 0 and 0 %) | yes |
| G13 V7 | met | **confirmed** (+2.33 / +2.43 / +2.74 / +3.21 / +1.65 points, each ± 0.46 to 0.61) | yes |
| G13 added checks | V1+, V3+, V7+ met; V2+, V4+, V6+ not | **confirmed** (W `g13_all_recomputed.log` lines 207-212) | – |

Small difference without consequence: my own code gives 14B→110B plain 1.355× at 0.87 where the project's gives 1.354× at 0.90 (about two answers).

## 3. Fairness

### 3.1 At what quality loss the savings are quoted

| Quoted saving | Measured loss | Source | Comment |
|---|---|---|---|
| G7 0.78 (head), 0.69 (threshold) | 0.35 (0.17 to 0.54), 0.58 (0.33 to 0.82) | R7 `g7.csv` | inside 1 point |
| G7 three levels 0.55 with threshold | 0.65 (0.31 to 1.00), 47 lost | R7 `g7_equal.csv` | inside |
| G7 three levels 0.56 with head | 1.0007, 72 lost | R7 `limits_opraveno.log` | one answer outside (said in the diary) |
| G7 `m35q` three levels 0.50 | **1.11, 80 lost** | R7 `g7.csv` | outside; D15:1473 gives no loss |
| G7 `pair` threshold 0.81 | **1.00, 72 lost** | R7 `g7.csv` | outside by one answer; D15:1474 |
| G7 middle → full 0.58 | 0.86, 62 lost; P(loss > 1) = 0.66 | R7 `g7.csv`; W `g7_boot.log` | fragile |
| Ch. 14: 1.46× (32B→110B) | **1.11** as printed (0.87 in double precision, see below); both halves resampled 0.31 to 1.91, P(>1) = 0.55 | R14 csv; W `g13_extra.log` A1 | at the edge |
| Ch. 14: 2.00× nested; 1.58× and 2.11× (top 72B) | **1.45; 1.45 and 1.42** | R14 csv | outside; nested is an estimate |
| Ch. 14 inside 1 point, top 110B | 1.32× at 0.40 (separate), 1.78× at 0.95 (nested estimate) | R14 csv `allowed=0.5` | the fair figures |
| G13 plain 1.354× | 0.90; 95 % 0.46 to 1.24, P(>1) = 0.14 | W `g13_indep.log` A | inside |
| G13 taught sign **1.398×** | **1.07**; 95 % 0.71 to 1.45, P(>1) = 0.58 | same | above the 1 point the thresholds were set for; fails V5's condition, inside the 1.5 of V2 |
| G13 final table, tops 14 / 32 / 72 / 110B: plain 1.03 / 1.09 / 1.27 / 1.35× | 0.50 / 0.54 / 0.70 / 0.90 | W `g13_all_recomputed.csv` `best_pair` | – |
| same table, taught sign 1.13 / 1.15 / 1.29 / 1.40× | **1.41 / 0.81 / 1.07 / 1.07** | same | in every row read at a larger loss than the plain column, and with another level in two rows (top 14B: 7B against 0.5B; top 72B: 7B against 14B); D15:3087-3090 gives neither |

**At equal measured loss the taught sign is not better under the 110B top:** largest share that holds a 1-point loss: plain 40.5 % / 1.385×,
taught sign 39.0 % / 1.357×; difference of savings 95 % −0.086 to +0.080 (W `g13_indep.log` B). The 1.398 against 1.354 is bought with a larger loss.

**Ties in the stored records.** The record certainties take only 63 to 121 distinct values (steps of 0.125; up to 18.8 % of questions share one
value), so thresholds fall on ties. The same rule in double precision gives for the chosen pair 32B→110B **1.425× at 0.87** instead of 1.456× at
1.11; nested choice 1.88× (32B 72B 110B) instead of 2.00×; six levels 0.859× instead of 0.916×; W3 23.1 instead of 19.7 (W `w3_ties.log`,
`cmp_fit.log`). Every chapter-14 "practice" number therefore moves by 0.03× to 0.12× and by up to 0.25 point from tie handling alone. G13 levels use
our own scores and are not affected.

**G7 thresholds fail to transfer partly because dev and test differ, not only because dev is small:** full − small gap 6.23 (5.01 to 7.46) points
on dev against 8.30 (7.44 to 9.15) on test; QASC full model 32.5 % on dev, 47.7 % on test (W `g7_indep.log`).

### 3.2 What the "ceilings" assume

Decomposed from the per-question files; each row adds knowledge that a real gate has less of:

| Kind of knowledge | G7 `m35`, small → full | G13, our 14B → 110B | G13, five levels under 110B |
|---|---|---|---|
| Level knows exactly when **its own** answer is right | kept 48.0 % → **1.66×** (whole +3.84 points) | kept 66.0 % → **2.14×** (+4.84) | **4.15×** (tuned 4.37×), whole 92.0 % right |
| Gate knows when the level's answer equals the top's | kept 76.5 % → 2.82× (equal quality) | kept 70.4 % → 2.36× | – |
| Headline ceiling of the records: also knows where the **top** is wrong | kept 87.9 % → 3.89× | kept 80.1 % → 3.07× | 7.32× (tuned 7.96×), whole 85.6 % vs top 81.0 % |
| Source | W `g7_ceil.log` | W `g13_extra.log` E | W `g13_indep.log` C |

- In G7 the 87.9 % is 44.2 % both right + 3.8 % small only + **39.8 % both wrong**. Keeping the last group needs foresight that the full model
  would fail too. (The diary's note D15:1520-1524 already lists three ceilings and says that all of them know the right answers.)
- Tops 14B / 32B / 72B, all our levels, own-knowledge: 1.65× / 2.33× / 3.55× where the records print 3.5× / 4.7× / 6.7×.
- **Lucky hits.** With four choices, five pure guessers under a 110B top would show a chapter-14 ceiling of 2.9× ("same answers"; with the real
  answers shuffled among questions 2.89×) and about 3.6× ("as right", analytic) against the printed 7.64× and 11.06×; 76 % of the top's answers
  would be "given by a smaller model" by chance alone (printed: 95 %) (W `g13_extra.log` A3). The "ceiling of small levels 69 %" (D15:3134) is the
  union of four levels' right answers; four guessers would reach about 55 % under that definition (analytic: (1 − 0.75⁴) × 81 %).
- **Accounting.** Chapter-14 ceilings charge only the model that answers (router); chapter-14 practice charges every level tried (cascade).
  "A fifth of the ceiling" (D15:2847) compares the two. G13's ceiling uses cascade accounting like its practice.
- **Different prompts.** Tops answered with five examples, our levels with none. The paired control that review part 2 asked for can be read from
  the files for the 14B model: record 67.89 % against our run 65.98 %; 13.4 points in `moral_scenarios` (895 questions), 1.1 points elsewhere
  (W `g13_extra.log` B). Real, but not the main part of any gap.

### 3.3 Dependence on the size of the top and on breadth

- **The share a fixed lower level can take does not grow with the top; it falls slightly.** Record 14B gives the top's answer in 74.3 % (top 32B),
  73.2 % (72B), 72.8 % (110B); record 0.5B in 41.6 % (top 14B) down to 40.1 % (110B) (W `g13_extra.log` A2). With real thresholds our 14B level
  keeps 40.8 / 40.8 / 38.9 % (W `g13_indep.log` D).
- The saving grows with the top **only through the price ratio** 14/top (0.438 / 0.194 / 0.127). With that share even an infinitely large top
  gives at most 1.64 to 1.69×; with perfect self-knowledge 2.94×; with perfect knowledge of agreement 3.38×; with the oracle 5.04×
  (W `g13_extra.log` E). **(interpretation)** An order of magnitude in the two-level size-based form needs a lower level that agrees with the top
  on about 90 % of questions; no sign can supply that, only a better lower level.
- The printed growth of the "share given by a smaller model" (62 % → 95 %, D15:2842-2843) compares two lower models with five; chance alone
  gives 44 % → 76 %.
- **Breadth.** No measurement shows the ceiling growing with breadth. G7: the ceiling is flat over six sets (86.3 to 90.4 %, R7 `g7.csv`; the
  diary says so itself, D15:1530). Chapter 14: the "same answers" ceiling by subject runs from 3.3× (`moral_scenarios`) to 32.0×
  (`us_foreign_policy`), median 9.1×, pooled 7.64× (W `g13_extra.log` A4); a pooled ceiling is a price-weighted mean of the subjects', so adding
  subjects raises it only if they are easier than those already there.

### 3.4 What separates practice from the ceiling

| Candidate | What the files show |
|---|---|
| Quality of the stop/go sign | The smaller part. G7: the untrained threshold already gives 1.46× (two levels) and 1.82× (three) against 1.66× and 1.79× for perfect self-knowledge (W `g7_ceil.log`); what self-knowledge would add there is quality (+3.8 to +6 points), not compute. G13: practice 1.35 to 1.40× against 2.14× |
| Knowledge of the top's failures, and lucky hits | The larger part: 2.14× → 3.07× (pair), 4.15× → 7.32× (five levels), 1.66× → 3.89× (G7) |
| Cost of routing | In a cascade it is the level's own price on every handed-over question (14/110 = 0.127); included in practice and in G13's ceiling |
| Floors tried and abandoned | With separate models each extra floor costs: five compulsory levels 0.911× / 0.965×, six 0.92× (W `g13_all_recomputed.csv` `kind=all_levels`; R14 csv) |
| Accounting | Chapter 14 only (router ceiling against cascade practice) |

### 3.5 Was the owner's own form measured?

No. All three series measured the **size-based** pyramid built from finished models. Nothing was learned from scratch by the project (G7: a public
family trained by its authors plus our head; G13: public models plus small added weights). No growth. Subject entered only as thresholds for four
groups (W4: +2 %), as a subject record added to the certainty (1.353× → 1.355×, R13 `a/outcomes_14B.txt`; D15:3169-3172), and as a breakdown after
the fact. There is no `results/g14` directory at `6e8e31fb`; `g7b.py` has not run.

Two extra looks at the same files (W `g13_extra.log` B to D), which are **not** tests of the owner's form:

- Routing by subject alone among the six size-based generalists: 1.10× at a loss of 0.44 (0.14 to 0.73), 1.17× at 0.68, 1.24× at 1.05. With our
  levels up to 14B: 1.01 to 1.03×. Reason: record 72B is within 2 points of the top in 27 of 57 subjects (34.9 % of questions) and record 32B in
  10 (11.7 %), but they cost 0.65 and 0.29 of the top; our 14B level is within 5 points in 4 subjects (3.8 % of questions), the 7B level in none.
- One threshold per subject (57) for 14B→110B overfits: loss 0.47 on the tuning half, 1.52 (1.13 to 1.89) on the other.

**(interpretation)** Smaller generalist models are worse in almost every subject, so knowing the subject cannot pick a small one. Whether small
parts *specialised* in a subject match the top there is exactly what was not measured.

## 4. What the records missed

### Overlooked or undersold

1. **The nested family is dominated by a smaller separate model measured in the same run.** SmolLM2-1.7B alone is right on 62.29 % at 0.574 of
   the nested full model's compute (1,711 M against 2,981 M weights per word); the best nested cascade is at 0.548 with 55.7 % (56.34 − 0.65).
   SmolLM2-360M alone: 54.04 % at 0.121, against the nested smallest part 48.05 % at 0.152 (raw7 `g7_m35.json.gz`, `g7_pair.json.gz`, field `exits`;
   W `g7_ceil.log`). Different training, so not a controlled comparison, but every G7 saving is relative to a full model that is not the best
   model of its cost. The diary does not mention it.
2. **More exits helped where nesting is real.** `m35`, untrained threshold: three exits 0.548 at −0.65 against two exits 0.685 at −0.58; `m60`
   with the head 0.554 against 0.696. D18:72 carries "víc pater škodí" without the restriction to separate models (D17:82 has it right).
3. **Under a near top the tuned level keeps clearly more.** 14B → 32B, thresholds from the other half: plain keeps 40.8 % (0.97×, loss 0.30),
   tuned margin 58.8 % (1.18×, loss 0.27), taught sign 53.5 % (1.11×, 0.63); the diary's own table has these numbers (D15:3003) without a comment.
   Largest share that holds a 1-point loss (same rule for every arm): plain 50.2 % / 1.07×, taught sign **on the unmodified answers** 70.5 % /
   1.37×, tuned margin 70.7 % / 1.37×, taught sign 68.1 % / 1.32×; tuned margin − plain +10.2 to +26.5 points, taught sign − plain +7.6 to +26.2;
   without `moral_scenarios` still +3.5 to +19.4 and +1.0 to +15.6 (W `g13_near.log`). The 7B level under the 14B top shows the same: plain 42.1 %
   kept at a loss of 1.03, taught sign on the unmodified answers 55.4 % at 1.07 (W `g13_all_recomputed.csv`, rows `same_levels_as_taught` and
   `best_pair`). So the gain is there when the top is about twice the level; under 72B it is borderline (−0.4 to +13.1), under 110B absent
   (−4.3 to +1.9). The tuned margin is ahead at every loss from 0.25 to 1.5 points (W `g13_indep.log` B). "Lepší třídění samo úsporu nedalo"
   (D15:3115) therefore holds under a far top only. The saving stays small because a 14B level costs 44 % of a 32B top.
   **(interpretation)** The sign improves the middle of the certainty range, which decides between neighbouring sizes; the place to use it is
   between adjacent exits of a nested family, where a handed-over question is not paid twice.
4. **Tuning made the levels better at answering**: +1.65 to +3.21 points in 3 to 33 minutes (V7). For 14B, 0.66 of the 1.65 points is
   `moral_scenarios` alone; without it +1.05 (W `g13_extra.log` F). The diary already warns that this is habit of the question form (D15:3112-3114).
5. **The learned head's curve has not flattened**: 8.2 / 8.8 / 12.9 / 22.2 / 27.8 % after 300 / 1,000 / 3,000 / 10,000 / 35,881 questions (R7
   `limits_opraveno.log` P8); on `m60` the head equals the threshold (37.1 against 37.7 %).
6. **By subject**: the easiest fifth saves 2.06× at a loss of 1.1 (in the records: D15:3125-3131, D17:82).

### Weaker than stated

7. "Only the sign lies between ceiling and practice" (D15:3107, 3178, 1484, 2848; README:544; D17:81): not supported, see 3.2 to 3.4. The
   reviewer's objection is right.
8. "A level that knew exactly when it is right would give 3.1×" (D15:2998-3005, 3029-3030, 3174; D17:81): it gives 2.14 to 2.15×; the raw file
   says so itself (R13 `a/outcomes_14B.txt`, line 1: "ceiling (level keeps what it has right): 66.2 % kept, saving 2.15x").
9. "The saving grows with the top": only the price ratio grows, bounded at 1.64 to 1.69× with today's share (3.3). The part-a text says "zatím je
   to hlavně poměr velikostí" (D15:3037); the final text and the summaries dropped the caveat (D15:3110, README:696, D17:82).
10. "The ceiling grows with breadth" (D18:148): not measured; the diary itself says the G7 ceiling does not change with breadth (D15:1530).
11. Savings quoted at or above the tolerance or without their loss (3.1); chapter-14 numbers move with tie handling.
12. "Vložená rodina je výhodnější než modely zvlášť (2,0× proti 1,5×) … To podporuje převzatý díl E1 až E5" (D15:2858-2859) is still in the text as
    a finding, although the chapter's own header calls 2.0× a computed estimate (D15:2743; README:381 "podle odhadu"); it is at a loss of 1.45. The
    only real measurement of nesting is G7: 0.777 against 0.874 if the same models shared nothing (R7 `g7.csv`, `compute_if_apart`).
13. Verdicts P4, P5 (G7) and W3 (chapter 14) change under repeats, threshold setting or tie handling (2.2).

### Closed without measurement, or named more broadly than what ran

14. G7's own declared next step, "doučit rodinu, aby malá část svou nejistotu hlásila sama" (README:694), never ran; G13 used separate models
    (D17:80 says so). D18:72 closes G7 and G13 in one row and its "not closed" column does not carry this.
15. "Pyramida učená v jedné síti" (D15:1349, README:694): the hand-over was not learned with the network; a 256-unit head was added to a frozen
    family.
16. G13 trained the sign on own correctness only. A sign trained on **agreement with the top** is listed as not closed in README:655 but is
    missing in D18:72. Supporting numbers: in G7 the agreement target beat the correctness target (27.8 against 12.3 %), its ceiling is higher
    (2.36× against 2.14×), and the 110B answers for all 14,042 questions are already in rec.
17. **(interpretation, design)** G14's breadth limit R7 (D15:3268-3269) is read on a ladder "podle jistoty", the signal these three series found
    weak, while D15:3182 says the pyramid by subject does not rest on it. Unless topic selection with a fixed number of parts is reported
    separately, a weak certainty signal can hide a working topic selection.

## 5. Verdicts

### CONFIRMED

| Statement | Evidence |
|---|---|
| A head learned on a frozen nested family is not better than the untrained threshold | −7.8 points (−14.7 to −0.9); W `g7_boot.log`, R7 `g7.csv` |
| The small part's state alone carries no hand-over information | 5.6 % against 5.2 % for chance; R7 `g7.csv` `state_agree`, `random` |
| Agreement with the full model is enough as the head's target | 27.8 against 12.3 %; R7 `g7.csv` |
| A sign tuned afterwards does not raise the share by 10 points or the saving 1.5× under a 110B top | +2.3 (−1.3 to +5.7); ratio 1.03 (0.98 to 1.08); W `g13_indep.log` |
| With models trained apart, extra floors cost more than they save | 1.398× / 1.257× / 0.965× for one / two / five levels; W `g13_all_recomputed.csv` |
| Nesting lowers the price of a handed-over question | 0.777 against 0.874; R7 `g7.csv` `compute_if_apart` |
| 4.5-bit weights do not reduce the share kept | 32.1 vs 27.8 % (head), 35.1 vs 38.4 % (threshold); R7 `g7.csv` |
| Thresholds from one half do not hold the allowance on the other at loose settings | 2.06 at allowed 1 (G7 2>3, R7 `g7_equal.csv`); 1.11 to 1.61 (R14 csv); 1.07 to 1.68 (G13 tuned arms, W `g13_all_recomputed.csv`) |
| Subject as an extra input to the threshold adds nothing for generalist levels | +2 % (W4, R14 `limits.log`); 1.353× → 1.355× (R13 `a/outcomes_14B.txt`) |
| Practical saving of the size-based cascade inside 1 point | 1.32 to 1.43× (ch. 14), 1.27 to 1.35× (G13, top 110B), 1.29 to 1.82× (G7, against its own full model) |

### PROMISING

| Item | Evidence | Next experiment and comparison |
|---|---|---|
| Specialising the level is the lever, not the sign | tuned level +1.65 to +3.21 points; near-top share +10 to +26 points (W `g13_near.log`) | One 7B or 14B copy tuned per subject group against one copy tuned on everything with the same questions; read per-subject agreement with the 110B top and the share kept at equal measured loss. Compare with the generalist tuned level (1.357× at ≤ 1 point) and with subject-only routing (1.10 to 1.24×). Cost about one G13 |
| Sign trained on agreement with the top | G7 27.8 vs 12.3 %; ceiling 2.36× vs 2.14× | One added arm of G13 (targets from rec, no top has to run); compare at equal measured loss with plain 1.385× |
| Several exits in a truly nested family | 0.548 against 0.685 (R7 `g7_equal.csv`) | Repeat with several seeds, losses counted in whole answers; always report next to the best single model of equal compute (here SmolLM2-1.7B: 62.29 % at 0.574) |
| Sign between neighbouring sizes | 14B→32B: 68 to 71 % against 50 % kept; 7B→14B: 55 % against 42 % | Inside a nested family; taught sign against plain margin per pair of neighbours, at equal measured loss |

### DEAD in the measured configuration

| What | Configuration | What this does NOT close |
|---|---|---|
| Learned head as a better gate (P1, P2) | frozen public nested family 0.5 / 1.5 / 3.4 bn; 256-unit head on state + five numbers; 35,881 training questions; six multiple-choice sets; one seed | tuning the family itself for hand-over; more traffic (curve still rising); written answers; a much smaller small part |
| Sign tuned afterwards (V1 to V6) | separate Qwen1.5 levels 0.5 to 14 bn, rank-8 added weights, 7,300 four-choice questions, 2 epochs, one seed, sign on own correctness, one threshold, tops from records, **far top** (110 bn, eight times the level; under a top twice the level the tuned level keeps more) | sign on agreement with the top; near tops and nested families; levels learned from scratch; specialists by subject; written answers; tops above 110 bn |
| Size-based cascade of separate generalists as a route to ≥ 3× within 1 point | the above plus chapter 14's six record models | parts by subject (owner's form); ladder with look-up (G7b, not run). Note the bound in 3.3: here even a perfect sign gives 2.14× |
| All floors compulsory with separate models | six record models 0.92×; five levels 0.91 to 0.97× | nested families (G7: more exits helped) |
| Thresholds by subject group or per subject for generalist levels | four groups +2 %; 57 thresholds overfit (0.47 → 1.52) | specialist parts chosen by topic |

### UNDECIDED

| Question | Why | What would decide it |
|---|---|---|
| Owner's form: parts by subject, learned from scratch, growing | not measured in any of the three series; no G14 result files | G14, with topic selection reported separately from the certainty ladder |
| Does the ceiling or the saving grow with breadth? | flat in G7; W3 19.7 against a limit of 20, 23.1 with other tie handling | a ceiling computed for 4 / 16 / 57 subjects with a stated chance baseline |
| Is a jointly learned nested family better for this programme (R16)? | no controlled comparison; in the one run the public family is 6 points below a smaller separate model | same data and budget: nested family against separate models, plus the best public model of equal compute |
| G7 P4 and P5 | verdict depends on run and threshold setting | several seeds; thresholds refit per resample |
| Does the learned head overtake the threshold with more traffic? | 22.2 % at 10,000 → 27.8 % at 35,881, still rising | 100,000 and more questions of traffic |
| Why thresholds fail to transfer | dev/test shift and small dev are confounded | tuning questions drawn from the same split as the test |

## 6. Errors in the records (quote, place, correction)

| # | Place | Quote | Correction |
|---|---|---|---|
| 1 | D15:3107 (also 3178) | "Mezi stropem 7× až 8× a skutečností 1,4× leží jen jedna věc: model neví dost dobře, kdy se mýlí." | Not supported. The 7.3 to 8.0× ceiling also knows where the top fails and keeps lucky hits (whole 85.6 % right, top 81.0 %). If every level knew exactly when it is right: 4.15× (tuned 4.37×); for the pair 2.14× |
| 2 | D15:3085 | "strop (patro přesně ví, kdy neví)" with 3,5× / 4,7× / 6,7× / 7,3× (8,0×) | Under that definition: 1.65× / 2.33× / 3.55× / 4.15× (tuned 1.74 / 2.46 / 3.74 / 4.37) |
| 3 | D15:2998-2999, 3003-3005 | "„strop“ je úspora, kdyby patro přesně vědělo, kdy má pravdu" with 1,7× / 2,7× až 2,8× / 3,1× až 3,2× | Under that definition: 1.29× / 1.87× / 2.14× (tuned 1.31 / 1.93 / 2.22). The printed values also assume knowing the top's errors |
| 4 | D15:3029-3030 | "Kdyby patro přesně vědělo, kdy má pravdu, bylo by to 3,1×." | 2.14× (all questions), 2.15× (test half; R13 `a/outcomes_14B.txt` line 1) |
| 5 | D15:3174 | "\| dokonalé předání (strop) \| 1 \| 80 % \| 3,1× \|" | The cited script prints 66.2 % kept, 2.15×; 80 % / 3.1× comes from another computation |
| 6 | D15:1484-1485; 1453; D17:81 | "Úzké hrdlo je rozhodnutí o předání, ne schopnost malé části. Kdyby předání vědělo, kde malá část chybuje, vyřídila by 88 % otázek"; "Předání, které by chybu znalo, by vyřídilo 88 % otázek při výpočtu 0,26 plného modelu." | Knowing where the small part errs keeps 48.0 % (compute 0.60, 1.66×). 87.9 % also needs knowing that the full model fails on 39.8 % of questions |
| 7 | D17:81 | "strop s dokonalým znamením 3,1×"; "při stropu 7,3× až 8,0×" | 2.14×; 4.15 to 4.37× |
| 8 | D17:81; README:544 | "Pokyn: znamení „vím / nevím“ se do hotové sítě dodatečně nedoučuje; učí se od prvního kroku a opírá se o paměť."; "„vím / nevím“ se musí učit od začátku spolu s odpověďmi a opřít o paměť; doučení hotového modelu nestačí" | First half: measured under a far top only; under a near top it helps (section 4, item 3). Second half: an untested prescription; and a perfect sign would give 2.14× here |
| 9 | D15:1473 | "\| `m35q` (4,5 bitu na váhu) \| 32,1 % (35,1 %) \| 0,64 \| 0,74; tři úrovně 0,50 \|" | Three levels 0.502 is at a loss of 1.11 points, 80 answers (71 allowed) |
| 10 | D15:1474 | "0,44 (práh 1,0) \| 0,90 (práh 0,81)" | The threshold row loses 72 answers (71 allowed), the same overrun that turned P5 to "no" |
| 11 | D15:1517 | "Ladicích otázek je málo" | Also a dev/test shift: gap 6.23 on dev, 8.30 on test; QASC 32.5 against 47.7 % |
| 12 | D15:2835 | "W1 … **napůl.**" | R14 `limits.log`: "W1 … NOT met" (the limit needed ceiling and real thresholds both; the chapter's own header, D15:2741, says all four failed) |
| 13 | D15:2842-2843 | "Čím větší je největší model, tím větší část jeho odpovědí dá stejně už menší model: 62 % u vrcholu 14 mld., 95 % u vrcholu 110 mld." | Two lower models against five; chance gives 44 % and 76 %. For a fixed lower level the share falls (14B: 74.3 → 72.8 %) |
| 14 | D15:2846-2847 | "Skutečná úspora roste také, ale je malá: 1,0× → 1,1× → 1,6× → 1,5× u modelů zvlášť"; "vytěží zhruba pětinu stropu" | 1.03 / 1.06 / 1.58 / 1.46 at losses 0.63 / 0.73 / 1.45 / 1.11: the last two above the 1 point; with the registered pyramid the saving does not grow (0.93× → 0.92×); "a fifth" mixes two accountings |
| 15 | D15:2848 | "Brzdou není pyramida, ale to, že malý model neví, kdy neví." | Tested by G13 and not supported (items 1 to 4) |
| 16 | D15:3110-3111; README:696; D17:82 | "ve směru platí: strop roste z 3,5× na 7,3× až 8,0× a skutečná úspora z 1,03× na 1,35×"; "úspora roste s vrcholem" | Only the price ratio grows: the same level keeps 40.8 / 40.8 / 38.9 %, limit 1.64 to 1.69× for any top; the ceilings compare four lower levels with five. D15:3037 had the caveat |
| 17 | D15:3085-3090 | columns "neupravená patra, prostý odstup" 1,03× / 1,09× / 1,27× / 1,35× and "doučená patra, naučené znamení" 1,13× / 1,15× / 1,29× / 1,40× | Losses 0.50 / 0.54 / 0.70 / 0.90 against 1.41 / 0.81 / 1.07 / 1.07, and different levels in two rows: not an equal-quality comparison |
| 18 | D15:3115; D17:81 | "Lepší třídění samo úsporu nedalo." | True under the 110B top; under the 32B top the taught sign on the same answers keeps 70.5 % against 50.2 % at equal loss |
| 19 | D15:3134-3135 | "kdyby patro přesně vědělo, kdy neví, vyřídily by modely do 7 mld. vah … 69 % všech otázek" | Union of four levels' right answers; four guessers would reach about 55 % |
| 20 | D15:3067; README:696 | "stroje jsou smazané"; "stroje smazané" | R13 `machine.json` (a and b): `"deleted": null`; cannot be verified |
| 21 | D15:3151 | "Zbývá druhá polovina (konec kolem 02:00 UTC)." | Stale sentence after the final result |
| 22 | D18:72; README:465 | "úspora 1,35× až 1,5×; s doučeným znamením 1,40×; strop 7× až 11×; víc pater škodí" / "hotové modely 0,5 až 14 mld. vah, vrcholy do 110 mld.; 14 042 otázek z 57 oborů" / "**pyramida po oborech učená od začátku** (G14, neměřeno); znamení z paměti" | G7's configuration is missing (nested family 0.5 / 1.5 / 3.4 bn, 7,195 questions of six sets, head only); "more floors hurt" holds for separate models only; 1.5× and 1.40× are at losses 1.11 and 1.07; ceiling as in item 1; the "not closed" column is narrower than README:655. "výsledek G13 ne" is stale: review part 5 covers G13 |
| 23 | D18:148 | "(a) 1,5× až 1,8×, strop 7,6× až 11× a roste s velikostí vrcholu a šíří záběru (hypotéza majitele o stropu sedí)" | Breadth was not measured (D15:1530 says the ceiling does not change with it); growth with the top is the price ratio and the number of lower models; 1.8× is an accounting estimate |
| 24 | D18:171 | "strop roste 2,4× → 7,6× (až 11×); skutečně 1,5× \| strop potvrzen; chybí předání" | All four limits failed, including the ceiling limit W2 (7.64× against 10× required); 1.5× is at a loss of 1.11 |
| 25 | D18:174 | "1,40× místo 1,35×" | At losses 1.07 and 0.90; at equal loss 1.357× against 1.385× |
| 26 | README:380 | "při 88 % (tolik jich podle série G7 stačí, 86 až 90 % v každé ze šesti sad) 7,7×" | 88 % needs knowledge of the full model's failures; with self-knowledge (48 %) the same arithmetic gives 1.9× |
| 27 | README:603 | "pyramida 1,8× u nás a 1,5× na cizích záznamech (strop 7,6 až 11×)" | 1.8× is the untrained threshold on G7's family, whose own ceiling is 2.8 to 4.5× and whose full model is 6 points below a smaller separate model; 1.5× is at a loss of 1.11 |
| 28 | D17:82 | "prostý práh na jistotě neupravených modelů z něj vytěží jen pětinu (1,5× modely zvlášť, 2,0× vložená rodina)" | As item 14; 2.0× is an estimate at a loss of 1.45 |

## 7. Reviewer's report, part 5 (`adn/oponent/2027-01-02-posudek-cast-5.md`)

| Statement (line) | Verdict | Evidence |
|---|---|---|
| Saving with ordinary thresholds 1.354× (761) | **confirmed** | W `g13_all_recomputed.csv` `best_pair`, plain, top 110B; own code 1.355× |
| Saving with the learned sign 1.398× (762) | **confirmed** | same, `tuned_sign` |
| Gain about 3.25 % (764) | **confirmed** | 1.398 / 1.354 = 1.0325; 95 % 0.98 to 1.08; at equal loss no gain |
| Last configuration loses 1.07 points against a 1-point tolerance (766) | **confirmed** | 1.07; 95 % 0.71 to 1.45. The registered V2 accepted up to 1.5 measured, V5 at most 1 (D15:2919, 2922) |
| More floors did worse than a well-chosen pair (768) | **confirmed** for models trained apart (1.257×, 0.965× against 1.398×) | G7's nested family shows the opposite (0.548 against 0.685) |
| Disputes that only certainty quality lies between about 8× and 1.4× (772) | **confirmed** | section 3.2: information not available to a real gate is the largest part; different prompts are real but small; accounting matters in chapter 14, not in G13; the cost of routing is already inside both figures |
| "Prohodnocení v předchozí oponentuře bylo potvrzeno" (759) | cannot check as worded | no specific claim; the concrete points of review part 2 (unequal quality, different prompts) are borne out by the files |
| R16: taken-over option, superiority in ADN-R not verified (840) | **confirmed** | no controlled comparison in any file; in G7 the public nested family scores 48.05 / 56.34 % against 54.04 / 62.29 % for a smaller separate pair. D18:58 "každá velikost do 0,5 bodu od modelu učeného zvlášť" is the authors' figure; cannot be checked from files |

## 8. State of the working tree at the end of the audit (09:44 UTC, 2 Jan 2027)

Another session was rewriting `adn/README.md`, `adn/docs/18-soupis-pokusu-a-rozhodnuti.md`, `adn/docs/soupis.py` and related files (uncommitted;
`git status`). I did not touch them. Read at 09:44 UTC:

- The D18 rows of items 22 to 25 and README lines 465, 544, 603, 655, 696 were already replaced by new text (D18 working tree lines 93, 111,
  126, 169, 191, 192, 195; README working tree line 536) that carries the findings of this audit.
- Two numbers in that new text differ from what the files support. "1,24 až 1,43× (modely zvlášť)": the best pair inside 1 point is 1.354×
  (G13 plain, loss 0.90) and 1.32× to 1.43× (records, losses 0.40 and 0.87); weaker arms and levels give 1.22 to 1.27×; I cannot trace 1.24 to
  a row. "nedá víc než 2,1× (dvojice) a 4,2× (pět pater)": with the tuned levels it is 2.22× and 4.37×.
- "pákou je odbornost patra, ne znamení" in the new text is my interpretation (sections 3.3 and 5), not a measurement: no specialist level has
  been measured, and the +1.7 to +3.2 points come from tuning on the same form of question.
- Still unchanged: README:379-381 (item 26 and the 7.6 to 11× ceiling), every diary item (1 to 21) and the prescription items (6, 7, 8, 16,
  18, 28). README:177 and 326 still carry the adopted claim that the nested family matches models trained apart (authors' figure; in the one
  run here the nested full model has 56.3 % against 62.3 % for a smaller separate model of another family).

## 9. Files

- Inputs in the repository: `/home/user/Mnastrojarna-center/adn/experiments/vetev/results/g7/`, `.../results/pyramid_records/`,
  `.../results/g13/a`, `.../results/g13/b`; code `/home/user/Mnastrojarna-center/adn/gpu/g7.py`, `/home/user/Mnastrojarna-center/adn/gpu/g13.py`,
  `/home/user/Mnastrojarna-center/adn/experiments/vetev/pyramid_records.py`, `pyramid_trained.py`, `pyramid_outcomes.py`, `g13_subjects.py`.
- Inputs outside the repository: raw7 and rec (see the tags at the top).
- My scripts and outputs: `/tmp/claude-0/s/533341901677/scratchpad/audit/work/pyramid/` — `g7_indep.py/.log`, `g7_boot.py/.log`,
  `g7_ceil.py/.log`, `g13_load.py`, `g13_indep.py/.log`, `g13_extra.py/.log`, `g13_near.py/.log`, `cmp_fit.py/.log`, `w3_ties.py/.log`, and the
  regenerated tables `g7_recomputed.csv`, `g7_equal_recomputed.csv`, `limits_recomputed.log`, `pyramid_records_recomputed.csv`,
  `g13_all_recomputed.csv/.log`. All ran single-threaded, the longest 16 seconds.
