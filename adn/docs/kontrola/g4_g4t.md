# Audit of series G4 and G4t (real public models): re-analysis from the raw files

Sub-agent audit, 2 Jan 2027. Read-only: nothing in the repository was changed, nothing was trained, no network.

## 0. How to read this report

- **Sources.** Raw files in `adn/experiments/vetev/results/g4/{a,b}` and `g4t/{a,b}` (per-question `*.json.gz`, `g4.csv`, `g4t.csv`, `g4a.out`, `g4b.out`, `limits.log`, tune logs, `data.log`, `machine.json`); code `adn/gpu/g4.py`, `g4t.py`, `g1.py`, `g2.py`, `run4.sh`, `run4t.sh`, `adn/experiments/vetev/memgate.py`.
- **Labels.** [F] read directly from a committed file. [R] my recomputation from the per-question answers with my own code (same answer check as `g1.py`). [X] exploratory analysis of mine, made after the results were known and not pre-registered: a hypothesis until re-tested. [I] interpretation.
- **Terms.** nq = stream of search queries (Natural Questions), trivia = stream of quiz questions (TriviaQA). Probe = the 2,000 test questions per stream; gate = another 1,000 questions used only to choose thresholds. "Right" = a gold alias stands inside the first line of the reply (the project's metric) unless I say "strict". Intervals are 95 % bootstrap over questions, paired when two variants are compared. Points = percentage points of right answers.
- **Covered question** (definition of `memgate.py cover`): one of the three records shown carries an answer of the larger model that is right for this question.
- My scripts and outputs are in `/tmp/claude-0/s/533341901677/scratchpad/audit/work_g4/` (`g4_a1.out` to `g4_a10.out`, `g4t_a1.out` to `g4t_a4.out`, `memgate_main.out`, `memgate_cover.out`).
- I used no fact from the user's memory.

## 1. Inventory of runs

| Run | Folder | Streams | Students | Training | Card, commit, minutes [F] | Files |
|---|---|---|---|---|---|---|
| G4 a | `g4/a` | nq only, 50,419 stored questions | q06, q17, t17, q4, t4 | none | A40, d92387a5, 178 | 27 |
| G4 b | `g4/b` | trivia only, 87,622 stored questions | same five | none | A40, d92387a5, 216 | 27 |
| G4t a | `g4t/a` | both; traffic = first 10,000 of each | q17 | 6 LoRA runs: read / weights × 1,000 / 3,000 / 10,000; 17,432,576 trained numbers | A40, d4d95851, 212 | 23 |
| G4t b | `g4t/b` | both | t4 | 2 LoRA runs: read / weights × 10,000; 33,030,144 trained numbers | A40, d4d95851, 248 | 15 |

Models [F, json fields `weights`, `megabytes`]: teacher q14 = Qwen3-14B, 14,768,307,200 weights (29,536.6 MB); q06 = Qwen3-0.6B, 596,049,920 (1,192.1); q17 = Qwen3-1.7B, 1,720,574,976 (3,441.1); t17 = Ternary-Bonsai-1.7B-unpacked, 1,720,028,160 (456.9); q4 = Qwen3-4B, 4,022,468,096 (8,044.9); t4 = Ternary-Bonsai-4B-unpacked, 4,021,784,576 (1,068.3; head student of G4).

Facts about the design that matter below (from the code):

- **In G4 the folders a/b are the two streams; in G4t the folders a/b are the two students** (each holds both streams).
- G4: nothing is trained. Memory sizes 300 / 1,000 / 3,000 / 10,000 / 30,000 / whole stream. The three nearest stored questions (address model e5-base-v2) are shown as earlier chat turns. Arms: `teacher` (larger model's answer, unchecked), `trusted` (kept only when it matches the gold answer of the stored question: an oracle check that a running system does not have), `own` (student's own answer kept only when the oracle confirms it), `gold` (gold answer of the stored question), `random`, `both`. Greedy decoding, at most 24 new pieces.
- G4t: LoRA rank 16, learning rate 2e-4, 3 passes, one seed (0). `read` = each traffic question with the three nearest earlier questions and their teacher answers; `weights` = the same questions and answers with no memory. Every tuned student is then tested with and without the memory. Arm `gold` = the same three nearest records carrying the gold answers of their own questions.
- The teacher answered only the stored questions that are ever shown: 17,517 of 50,419 (nq) and 19,846 of 87,622 (trivia) [F `g4/*/data.log`]. That is sufficient for every arm.
- The three-valued students ran unpacked under bf16; `megabytes` is computed as weights × 2.125 bits (`g4.py` lines 190 and 250). No as-run footprint is recorded in G4 or G4t.
- **Four data files needed for any re-scoring are missing from HEAD**: `g4/a/g4data.json.gz`, `g4/b/g4data.json.gz`, `g4t/a/g4tdata.json.gz`, `g4t/b/g4tdata.json.gz`. They exist only on branch `origin/claude/adn-g4-karta`. The other 92 result files are in HEAD and byte-identical to that branch.
- Promised in the G4t addendum (diary lines 1592 to 1609) and not in any file: T3 with a frozen reader, T4a, T5a (the diary admits these three), and also a reader with a memory of verified answers only (G4t has no such arm; the nearest thing is the `gold` arm, used only at test time) and "real consumption" (peak card memory, answers per second).
- `machine.json` has `deleted: null` in all four folders, so the deletion of the machines cannot be checked from the files.

## 2. Recomputation of the tables and of the limit verdicts

**Reproducibility: confirmed.** The project's own code, run on the per-question files plus the data file from the card branch, regenerates `g4.csv` (a, b) and `g4t.csv` (a, b) byte for byte and prints the same S1 to S5 and T1 to T5 lines. My independent scoring gives the same cells.

### 2.1 G4, whole memory, 2,000 probe questions [R]; cells are nq / trivia

| student | alone | random records | own confirmed answers | teacher's answers | confirmed teacher's answers | gold answers |
|---|---|---|---|---|---|---|
| q06 | 3.85 / 11.45 | 4.20 / 11.70 | 4.60 / 13.75 | 15.30 / 32.75 | 15.35 / 32.50 | 30.45 / 37.10 |
| q17 | 10.50 / 20.95 | 10.10 / 21.65 | 11.50 / 24.90 | 18.70 / 38.60 | 19.15 / 39.55 | 34.10 / 43.40 |
| t17 | 9.15 / 17.20 | 8.15 / 16.85 | 9.75 / 19.80 | 17.05 / 35.35 | 17.20 / 34.85 | 32.35 / 39.55 |
| q4 | 17.30 / 34.05 | 16.80 / 34.05 | 19.05 / 39.65 | 22.55 / 46.35 | 23.50 / 46.85 | 38.70 / 52.40 |
| t4 (head) | 13.25 / 24.60 | 13.45 / 25.25 | 14.20 / 29.55 | 19.55 / 41.80 | 20.50 / 41.70 | 32.90 / 46.50 |
| teacher alone | 27.85 / 53.60 | | | | | |

All cells of the diary's final tables (lines 1258 to 1264, 1301 to 1307) agree to rounding: **confirmed**.

### 2.2 G4 limits as the script printed them [F `g4/a/g4a.out`, `g4/b/g4b.out`]

| Limit | nq | trivia | Diary verdict | Status |
|---|---|---|---|---|
| S1 small model takes ≥ 15 %, whole within 2.5 points | takes 52.8 % (10.8 % at 3,000), whole −2.4, interval from −3.4: NOT met | takes 0.0 %: NOT met | no | numbers confirmed; the verdict depends on the gate rule (section 4, A3) |
| S2 gain from teacher answers, own ≤ half | 6.3 (from 4.8) vs 0.9: met | 17.2 (from 15.2) vs 5.0: met | yes | confirmed |
| S3 "sure" gate ≥ 5 % at ≥ 90 % right | takes 0.0 %, no gate: NOT met | 9.2 %, 89.1 % right, interval from 84.2: NOT met | no | confirmed; the diary quotes numbers of another gate for nq (section 6, D1). The code tests the share and the lower edge only, not the 90 % itself (`g4.py` line 399); same verdict |
| S4 three-valued gains as much as exact | −0.3 (from −1.8); +1.1 (from −0.5): met | +0.5 (from −1.7); +4.9 (from 2.9): met | yes | confirmed for the gain; not for the level (section 4, B1) |
| S5 student ≥ 10 points above the nearest stored answer as it is | 19.6 vs 13.4: NOT met | 41.8 vs 28.8: met | no | confirmed |

### 2.3 G4t, traffic 10,000, 2,000 probe questions [R, equal to `g4t.csv` column `right`]; cells are nq / trivia

| form of the student | q17 | t4 |
|---|---|---|
| untrained, no memory | 10.50 / 20.75 | 13.60 / 24.80 |
| untrained, with memory | 13.15 / 25.65 | 14.75 / 28.95 |
| untrained, random records | 9.30 / 20.90 | 13.25 / 25.90 |
| untrained, gold answers in the records | 20.60 / 26.60 | 21.40 / 30.45 |
| tuned into weights, no memory | 13.50 / 27.30 | 15.70 / 28.40 |
| tuned into weights, with memory | 14.20 / 30.05 | 15.15 / 30.35 |
| tuned reader, with memory | 14.95 / 30.65 | 16.05 / 31.25 |
| tuned reader, no memory | 13.15 / 27.15 | 14.50 / 27.30 |
| tuned reader, random records | 13.00 / 26.90 | 14.00 / 27.50 |
| tuned reader, gold answers in the records | 17.95 / 31.55 | 18.50 / 31.80 |
| teacher alone | 27.80 / 53.60 | 27.80 / 53.60 |

Smaller traffic (q17; nq / trivia): at 1,000 reader with memory 12.40 / 26.45, weights no memory 11.65 / 26.20; at 3,000 reader 12.35 / 27.55, weights 12.25 / 25.65. All final diary tables (lines 1785 to 1793, 1901 to 1908) and the preliminary tables on 3,000 questions (lines 1637 to 1703) agree: **confirmed**.

### 2.4 G4t limits [F `g4t/a/limits.log`, `g4t/b/limits.log`; intervals re-derived in R]

| Limit (q17, 10,000) | nq | trivia | Verdict | Status |
|---|---|---|---|---|
| T1 tuned reader ≥ 5 points above untrained, same memory | +1.8 [0.6, 2.95] | +5.0 [3.45, 6.65] | NOT met | confirmed |
| T2 reader with memory ≥ 3 points above weights without | +1.45 [0.4, 2.5] | +3.35 [2.0, 4.7] | NOT met | confirmed |
| T3 traffic 10,000 vs 1,000: ≥ 4 points | +2.55 [1.35, 3.85] | +4.2 [2.5, 5.95] | NOT met | confirmed; separately tuned readers. Frozen stand-in (untrained reader, memory 1,000 → 10,000): +2.40 [1.10, 3.70] and +2.75 [1.20, 4.30] [R] |
| T4 takes ≥ 15 % at the teacher's quality | 0.0 % | 0.0 % | NOT met | confirmed as scripted; see section 4, A3 |
| T5 random ≥ 3 points below nearest, ≤ 2 below none | 1.95 and −0.15 | 3.75 and −0.25 | NOT met | confirmed |
| T1 for t4 | +1.3 [0.1, 2.55] | +2.3 [0.65, 4.0] | NOT met | confirmed |

"On the quiz stream four limits of five, on the search stream none" (diary line 1803): **confirmed**.

### 2.5 Other tables

- Table for gap E-20 (diary lines 1740 to 1757): I ran `memgate.py` on a scratch copy; every number agrees (sorting 0.590 / 0.632, 0.572 / 0.569, 0.625 / 0.647, 0.584 / 0.576; ceiling 3.77× and 2.67×; second student 0.549 and 0.584, best saving 1.00×). **Confirmed.**
- Covered / uncovered tables (lines 1849 to 1856, 1917 to 1923) and the coverage 2.5 / 4.5 / 8.6 % and 4.0 / 6.6 / 12.8 %: **confirmed**, except the count of covered questions (171 and 255, not 172 and 256).
- G4 curve of the share taken by the head student (lines 1269 to 1272: 1.7 / 4.3 / 10.8 / 24.6 / 43.2 / 52.8 % and −0.1 … −2.4) and the series with confirmed records on trivia (lines 1314 to 1316: 0.4 … 26.2 %, −0.0 … +0.4, 79.0 against 77.6 %): **confirmed** [F `g4.csv` columns `even_small_takes`, `even_whole_minus_teacher`, `even_right_of_taken`, `even_teacher_on_same`].
- G4 preliminary tables (lines 1220 to 1235): the numbers exist in the files but come from two different samples (section 6, D6): **differs** from its own caption.
- **Cannot be checked from files:** that the machines were deleted; that the limits were written before the first run (I did not audit the git history of the limits); any peak-memory or speed figure (none recorded). **Not checked:** the claim that this form of the prompt "least tempted the smallest model to copy the instruction" (line 1175; `trial.log` not analysed).

## 3. Fairness of the comparisons

### G4

- **Size.** Student against teacher is not the same size by design. "28× smaller" is the computed file size at 2.125 bits; what ran was the unpacked model. By number of weights t4 is 0.272 of the teacher (3.7× smaller), q06 is 0.040.
- **Compute, input length.** With the memory the input is about 2.8× longer (142.3 against 50.4 pieces per prompt, [F] `g4t/a/tune_q17_read_10000.log` and `tune_q17_weights_10000.log`; G4 uses the same form of prompt). If cost goes as weights × pieces read, a t4 call with memory costs about 0.272 × 2.8 ≈ 0.77 of one teacher call without memory; a q06 call about 0.11 [I, arithmetic]. No speed or memory was measured. The address model is not counted anywhere.
- **Sampling error.** Decoding is greedy, so the only noise is the sample of questions and the order of the stream. One stream order for the answers. The share of probe questions with a stored question closer than 0.95 differs by at most 1.0 point between the three orders at every size [R `g4_a3.out`], so order noise in that share is small.
- **Baseline.** The `random` arm controls for a longer input: correct. The `gold` arm was given only to the students; the teacher never got any memory, so "student with gold memory above the teacher" is not like for like.
- **The oracle.** `trusted` and `own` use agreement with the gold answer as the evaluator. A running system does not have it. The diary says so (line 1180).
- **The gate rule does not match the claim.** S1 is about the whole system (not worse than the teacher by 2.5 points). The gate is chosen by a different criterion: the loosest threshold at which the student is within 2 points of the teacher on the questions it takes, on 1,000 gate questions. On nq this pushes the share to 52.8 % where the whole falls by 2.4; on trivia the head student was 3.8 to 8.4 points below the teacher on the taken gate questions at every threshold, so no gate at all was found [R `g4_a2.out`].
- **Metric.** Containment rewards long replies. Mean words in the first line [R `g4_a5b.out`]: teacher 2.3; q17 3.1; q4 3.8; t17 5.8; q06 7.0; **t4 8.5** (with memory 5.6). The head student answers in sentences in spite of the instruction. Under a strict metric (cleaned first line equals an alias) t4 alone falls from 13.25 to 4.80 % (nq) and from 24.60 to 10.95 % (trivia); q4 from 17.30 to 11.45 and from 34.05 to 29.25 [R `g4_a6.out`]. The gain from the memory survives (t4 strict +7.90 and +21.45), but levels and some verdicts move (section 4, B2).
- **"Never in the stream".** 26 (nq) and 8 (trivia) of the 2,000 probe questions have the same cleaned text as a stored question [R `g4_a10.out`]. They come from a different split, but they are the same question.

### G4t

- **Size.** Same base model in every form; the matrices add 34.9 MB (q17) and 66.1 MB (t4) [F `added_megabytes`]. The reader also needs the memory and the address model at run time; the weights student does not.
- **Compute.** Reader 2.8× longer input in training and in use; training minutes 64.3 against 26.1 (q17) and 124.9 against 50.5 (t4) [F `minutes`]. T2 therefore compares a costlier form against a cheaper one.
- **Training.** One seed per run. T2 and T3 compare separately tuned students, so a difference of 1 to 3 points cannot be told from seed noise; the intervals cover only the sample of questions. Two independent pairs exist for T2: q17 +1.45 / +3.35, t4 +0.35 [−0.65, +1.35] / +2.85 [+1.55, +4.15]. The quiz result repeats, the search result does not.
- **The tested checkpoint is past the best one.** Right answers on the gate questions after passes 1 / 2 / 3 [F field `curve`]: q17 reader 15.3 / 17.1 / 16.2 (nq) and 33.6 / 33.2 / 31.9 (trivia); in all 8 reader curves (4 runs × 2 streams) the last pass is below the best earlier pass (by 0.1 to 2.1 points). Training loss falls from about 1.2 to 0.39 (q17) and 0.27 (t4): the matrices memorise the traffic.
- **What the reader could learn.** Only 6.3 % (nq) and 7.9 % (trivia) of the 10,000 training questions had a shown record whose answer was right for them (1.7 % and 2.3 % at size 1,000) [R `g4t_a3b.out`]. In nine examples of ten the records did not hold the answer, so the training mostly taught answering without them.
- **Right baseline.** The pre-registered T2 gives the memory to one side only. With the memory on both sides the reader is +0.75 [−0.15, +1.65] (nq) and +0.60 [−0.60, +1.75] (trivia) above the weights student: not distinguishable [R `g4t_a2.out`].
- **Metric.** The untrained t4 writes 8.5 and 7.9 words per reply, the tuned forms 2.2 to 2.5 [R `g4t_a4.out`]. Under the strict metric T1 for t4 is +4.90 [3.75, 6.05] and +10.35 [8.75, 11.95] instead of +1.3 and +2.3: for this student most of the tuning effect is learning the short form of the answer. For q17 (the student the limits were set for) the strict T1 is +0.90 and +3.60 and T2 +1.05 and +3.35: verdicts unchanged.

## 4. What the records missed

### A. Results better than the records say

**A1. The growth of coverage above 10,000 records was measured (in G4) and nobody read it.** The diary says "what happens above 10,000 questions is not measured" (line 1878). The G4 files hold it [R `g4_a4.out`, `g4_a3.out`, `g4_a1.out`]:

| records in the memory | 300 | 1,000 | 3,000 | 10,000 | 30,000 | whole |
|---|---|---|---|---|---|---|
| nq: covered questions, % | 1.1 | 2.5 | 4.5 | 8.5 | 14.6 | 17.2 |
| nq: a stored question closer than 0.95, % | 0.7 | 1.8 | 4.8 | 12.4 | 24.9 | 33.1 |
| nq: t4 with memory (alone 13.25) | 13.40 | 12.05 | 13.30 | 14.50 | 18.15 | 19.55 |
| nq: q06 with memory (alone 3.85) | 4.25 | 4.70 | 5.95 | 8.30 | 12.80 | 15.30 |
| trivia: covered questions, % | 2.2 | 4.0 | 6.6 | 12.8 | 22.7 | 35.5 |
| trivia: a stored question closer than 0.95, % | 0.1 | 0.4 | 0.9 | 2.1 | 6.4 | 16.4 |
| trivia: t4 with memory (alone 24.60) | 25.70 | 26.55 | 26.80 | 29.15 | 35.65 | 41.80 |
| trivia: q06 with memory (alone 11.45) | 10.10 | 11.20 | 12.25 | 16.00 | 23.50 | 32.75 |

The curves do not flatten: every step from 10,000 upward is significant for every student (for example t4 30,000 → whole: +1.4 [0.3, 2.5] on nq, +6.2 [4.5, 7.8] on trivia) [R `g4_a9.out`]. Below 3,000 records nothing is measurable. At the whole memory 42 to 63 % of the gap to the teacher is closed. Coverage grows ×1.7 to ×2.3 per tripling of the memory on nq up to 30,000 records and then slows (×1.18 for ×1.68 more records); on trivia it grows ×1.6 to ×1.95 per tripling to the end (×1.57 for ×2.92).

How the benefit depends on how near the nearest stored question is (t4, whole memory, right answers alone → with the teacher's answers in memory; teacher alone in brackets) [R `g4_a4.out`]:

| closeness of the nearest stored question | nq: share of questions | nq: t4 | trivia: share | trivia: t4 |
|---|---|---|---|---|
| 0.98 and more | 16.1 % | 14.0 → 30.2 (32.4) | 5.4 % | 30.6 → 63.0 (62.0) |
| 0.95 to 0.98 | 17.0 % | 12.4 → 29.4 (29.4) | 11.0 % | 34.7 → 66.7 (69.9) |
| 0.93 to 0.95 | 9.2 % | 13.6 → 15.2 (24.5) | 8.7 % | 31.6 → 62.6 (58.0) |
| 0.90 to 0.93 | 15.0 % | 14.0 → 17.7 (29.4) | 16.9 % | 30.9 → 54.6 (59.6) |
| 0.85 to 0.90 | 29.7 % | 14.0 → 14.1 (27.6) | 36.0 % | 22.6 → 35.4 (53.2) |
| below 0.85 | 13.1 % | 10.7 → 11.1 (21.4) | 22.1 % | 13.8 → 16.7 (37.8) |

Where a near-duplicate question is stored (0.95 and more) the small model with the memory is level with the teacher; below 0.90 (nq) or 0.85 (trivia) the memory gives nothing.

**A2. On covered questions the small model with the memory is level with the teacher** (on nq even the smallest one; on trivia the 4B students are, the smaller ones stay 3 to 8 points below). Whole memory [R `g4_a4.out`]:

| student | nq covered (17.2 %): alone → with memory | nq other: alone → with memory | trivia covered (35.5 %) | trivia other |
|---|---|---|---|---|
| q06 | 10.2 → 78.2 | 2.5 → 2.2 | 20.7 → 81.2 | 6.4 → 6.1 |
| q17 | 27.0 → 81.7 | 7.1 → 5.6 | 36.3 → 83.1 | 12.5 → 14.0 |
| t17 | 26.2 → 79.7 | 5.6 → 4.0 | 29.8 → 77.8 | 10.2 → 11.9 |
| q4 | 48.8 → 83.4 | 10.7 → 9.9 | 57.9 → 90.0 | 20.9 → 22.3 |
| t4 | 37.8 → 80.2 | 8.2 → 6.9 | 41.8 → 86.5 | 15.1 → 17.1 |
| teacher alone | 78.5 | 17.3 | 85.8 | 35.8 |

The whole benefit of the memory sits on the covered questions (+32 to +68 points there). A gate that knew which questions are covered would let t4 take 17.2 % (nq) and 35.5 % (trivia) of the questions with the whole at +0.30 [−0.50, +1.05] and +0.25 [−0.85, +1.35] against the teacher alone [R `g4_a5.out`, `g4_a5b.out`]. This answers the owner's question for this configuration: the share the small model can take grows with the stream (1 → 17 % and 2 → 35 %), and on that share it is as good as the big one; it is not yet known how to recognise that share in operation.

**A3. "Nothing can be taken safely with unchecked answers" is an artefact of the gate rule.** Three readings of the same stored answers, head student t4, whole memory, unchecked teacher answers:

| rule | nq: share taken, whole minus teacher | trivia: share taken, whole minus teacher |
|---|---|---|
| S1 rule of the script [F `g4.csv`] | 52.8 %, −2.4 [−3.4, −1.4] | no gate, 0 % |
| project's later rule (`memgate.pyramid`): loosest threshold losing ≤ 1 point on the gate questions, read on the probe [R `g4_a8.out`] | 54.3 %, −2.70 [−3.75, −1.65] | 20.8 %, +0.10 [−0.60, +0.80] |
| fixed threshold 0.95 (near-duplicate questions) [X `g4_a3.out`] | 33.1 %, −0.35 [−1.05, +0.35] | 16.4 %, −0.30 [−0.85, +0.25] |
| fixed threshold 0.95, probe and gate pooled, 3,000 questions [X] | 33.4 %, −0.23 [−0.73, +0.30] | 16.1 %, −0.40 [−0.87, +0.03] |

With confirmed records (t4) [X]: nq 12.3 % at +0.90 [+0.30, +1.50] (threshold 0.95) and 24.4 % at −0.10 [−0.95, +0.70] (0.90); trivia 18.1 % at +0.85 [+0.25, +1.50] (0.93) and 30.6 % at +0.40 [−0.65, +1.45] (0.90). In the committed `g4/b/g4.csv` itself a gate with unchecked records exists on trivia for q06 (0.95, 16.4 % taken, −0.3 [−0.9, +0.2]) and for q4 (0.94, 20.3 %, +0.3 [−0.3, +0.9]).

What the data show: the small model can take the near-duplicate questions (a third of the search stream, a sixth to a fifth of the quiz stream at the whole memory) within about one point of the teacher, with unchecked records. Looser thresholds cost more (nq: −2.4 to −2.95 at 53 to 57 %). On nq a threshold chosen on the gate questions does not hold on the probe for the 4B students (the rule allowed 1 point, the probe shows 2.7). S1 as pre-registered stays "not met"; the sentence "nothing can be taken" does not follow from it. The fixed-threshold rows are post hoc.

**A4. The memory with no training equals the training into weights (student q17).** Untrained student with the memory against the student tuned into weights without memory: 13.15 against 13.50 (nq, −0.35 [−1.65, +0.90]) and 25.65 against 27.30 (trivia, −1.65 [−3.40, +0.20]); under the strict metric 10.20 against 10.05 and 23.60 against 23.85 [R `g4t_a2.out`, `g4t_a4.out`]. The records compare only the tuned reader with the weights student.

**A5. The memory of the student's own confirmed answers is not negligible on the quiz stream.** Gain at the whole memory: +2.30, +3.95, +2.60, +5.60, +4.95 points (q06, q17, t17, q4, t4), all significant; on nq +0.6 to +1.75. Where an own record covers the question (8.7 to 21.8 % of quiz questions) the student goes from 58 to 77 % alone to 86 to 95 % [R `g4_a1.out`, `g4_a5b.out`]. The records quote only "6.3 against 0.9" and "17.2 against 5.0". Caveat: the evaluator is the oracle.

**A6. T2 was read at an over-trained checkpoint.** On the gate questions the reader with memory is above the weights student by +2.5 / +4.3 (nq / trivia) after pass 1, +2.8 / +4.4 after pass 2 and +1.6 / +2.9 after pass 3, which is the one tested [F field `curve` of the two `..._10000.json.gz` files of `g4t/a`]. The answers after passes 1 and 2 were not stored, so this cannot be checked on the probe. The diary itself prescribes stopping by the gate questions (line 1839).

### B. Results worse than the records say

**B1. The three-valued students stay below the exact ones with the memory.** The gain from the memory is equal (S4), the level is not [R `g4_a1.out`, `g4_a4.out`]:

| pair, whole memory, teacher's answers | nq: three-valued minus exact | trivia |
|---|---|---|
| t17 − q17, with memory | −1.65 [−2.70, −0.60] | −3.25 [−4.75, −1.75] |
| t4 − q4, with memory | −3.00 [−4.20, −1.80] | −4.55 [−6.15, −2.95] |
| t17 − q17, covered questions only | −2.0 [−6.1, +2.0] | −5.3 [−8.3, −2.4] |
| t4 − q4, covered questions only | −3.2 [−6.4, 0.0] | −3.5 [−6.0, −1.0] |

"Reads the memory as well as the exact one" and "the layers stack without loss" are not supported; under the strict metric the gaps are larger (t4 − q4 with memory: −4.80 and −9.55).

**B2. The head student's score depends on the lenient metric.** See section 3. S5 on trivia (met with +13.0 points) becomes +6.6 [5.05, 8.20] under the strict metric; on nq +6.1 becomes +1.5 [0.55, 2.45] [R `g4_a7.out`]. Also the student's lead over "return the nearest stored answer as it is" shrinks as the memory grows: +12.7 → +6.1 (nq) and +24.4 → +13.0 (trivia) from 300 records to the whole memory.

**B3. The compute saving of this memory is bounded by the coverage.** Even if covered questions cost nothing, the saving is at most 1 / (1 − coverage): 1.21× (nq, 17.2 %) and 1.55× (trivia, 35.5 %) at the whole memory. With the project's own formula (weights, student always runs) and a perfect coverage gate: t4 0.91× (nq, dearer than the teacher alone) and 1.09× (trivia); q06 1.15× and 1.46×, but q06 then loses 1.65 [0.45, 2.90] points on trivia [R `g4_a5.out`, `g4_a5b.out`; I for the bound]. The longer input (2.8×) is not in these figures. An order-of-magnitude saving by this route needs coverage near 90 %, which these two streams do not reach at 50,000 to 88,000 records.

**B4. Where the memory does not hold the answer it costs about one point on the search stream.** Uncovered questions, whole memory, with memory minus alone: q17 −1.4 [−2.5, −0.4], t17 −1.6 [−2.5, −0.6], t4 −1.2 [−2.4, −0.1]; on trivia −0.3 to +2.0. At 1,000 records t4 on nq is −1.2 [−2.4, −0.1] overall [R `g4_a4.out`, `g4_a9.out`]. In G4t random records lower the untrained q17 on nq by −1.20 [−2.10, −0.20].

**B5. "With a memory of right answers even the 0.6B model is above the big model" holds on nq only and barely.** +2.60 [+0.05, +5.05] on nq; on trivia 37.10 against 53.60, −16.50 [−18.90, −14.05] [R `g4_a1.out`].

**B6. Tuning the reader made it use good records worse on nq.** With gold answers in the records the untrained q17 has 20.60 %, the tuned reader 17.95 % (−2.65 [−4.20, −1.05]); t4 21.40 against 18.50 (−2.90 [−4.50, −1.40]). On trivia the tuned one is higher (+4.95; +1.35). So the "gold" row is not a ceiling for the tuned reader [R `g4t_a2.out`].

**B7. A threshold chosen on 1,000 gate questions does not hold on the probe (nq).** See A3; the same was seen in `memgate.py` (allowed 1 point, probe 1.75 and 1.95).

### C. Which part is the memory and which the tuning (G4t, q17, 10,000, [R `g4t_a2.out`, `g4t_a3.out`, `g4t_a3b.out`])

| | nq all | nq covered (8.55 %) | nq other | trivia all | trivia covered (12.75 %) | trivia other |
|---|---|---|---|---|---|---|
| untrained, no memory | 10.50 | 33.9 | 8.3 | 20.75 | 37.6 | 18.3 |
| memory only | 13.15 | 76.6 | 7.2 | 25.65 | 72.5 | 18.8 |
| tuning only (into weights) | 13.50 | 58.5 | 9.3 | 27.30 | 59.2 | 22.6 |
| both (tuned reader + memory) | 14.95 | 74.9 | 9.3 | 30.65 | 73.3 | 24.4 |
| both (weights + memory) | 14.20 | 75.4 | 8.5 | 30.05 | 76.9 | 23.2 |
| teacher alone | 27.80 | 75.4 | 23.3 | 53.60 | 86.3 | 48.8 |

- Memory alone +2.65 [1.25, 4.05] and +4.90 [3.25, 6.60]; tuning alone +3.00 [1.60, 4.45] and +6.55 [4.85, 8.30]; both +4.45 [3.00, 5.95] and +9.90 [8.10, 11.75]. The two effects add up to less than their sum (5.65 and 11.45): they partly replace each other, because tuning into weights also memorises the repeated questions (covered: 33.9 → 58.5).
- Split of the total: nq +4.45 = +3.5 from the covered questions + 0.9 from the others; trivia +9.90 = +4.6 from the covered + 5.3 from the others. The memory does all of the covered part and nothing elsewhere; the tuning does all of the rest.
- On covered questions the memory is above the weights by +16.4 [9.9, 23.4] and +14.1 [8.2, 20.0] for q17; for t4 by +12.9 [7.5, 18.4] on trivia and +0.6 [−4.7, +5.3] on nq.
- Tuning to read did not improve reading: on covered questions tuned minus untrained reader is −1.8 [−7.0, +3.5] and +0.8 [−3.9, +5.5] (q17). The interval is ±5 points, so a small gain cannot be excluded.
- Student t4: memory alone +1.15 [−0.25, 2.55] and +4.15; tuning alone +2.10 and +3.60; both +2.45 and +6.45.

## 5. Verdict list

### CONFIRMED

1. The files reproduce every table and every limit verdict: regenerated `g4.csv` and `g4t.csv` are byte-identical.
2. A memory of the larger model's answers raises every small model, and it is the content, not the longer input: +5.25 to +11.45 (nq), +12.30 to +21.30 (trivia) at the whole memory; random records −1.0 to +0.7 (`g4_read_*.json.gz`; `g4.csv` columns `with_memory`, `student_alone`).
3. The gain grows with the memory and does not flatten up to 50,419 and 87,622 records; nothing is measurable below 3,000 (table A1).
4. The gain sits on the covered questions: +32 to +68 points there, −1.6 to +2.0 elsewhere; coverage 1.1 → 17.2 % and 2.2 → 35.5 % (table A2).
5. Overall the small model with the memory does not reach the teacher: −5.30 to −12.55 (nq), −7.25 to −20.85 (trivia) (`g4_a1.out`).
6. S2: supplied answers give far more than own confirmed answers: 6.3 against 0.95 and 17.2 against 4.95 for t4 (`g4a.out`, `g4b.out`).
7. S4: three-valued students gain from the memory as much as exact ones (gain differences −0.30, +1.05, +0.50, +4.90); but with the memory they stay 1.65 to 4.55 points lower (table B1).
8. No limit T1 to T5 is met on both streams; quiz stream 4 of 5, search stream 0 of 5 (`g4t/a/limits.log`).
9. Tuning to read a memory of questions and answers does not improve reading of covered questions within ±5 points; the T1 difference arises on uncovered questions (`g4t_a3.out`).
10. Memory and tuning partly replace each other; a student tuned into weights still gains from the memory on the quiz stream (+2.75 and +1.95), not demonstrably on the search stream (+0.70 [−0.45, +1.80]; −0.55).
11. Hand-off by "the memory confirms my answer" does not work here: sorting 0.549 to 0.590 over both students, limit 0.80 (`memgate.py` output).
12. The untrained numbers repeat across the two series within 0.25 point (q17 with 10,000 records: 13.05 / 25.80 in G4, 13.15 / 25.65 in G4t).

### PROMISING (with the next experiment and the comparison)

1. **Taking over near-duplicate questions.** Evidence: threshold 0.95 takes 33.1 % (nq) and 16.4 % (trivia) at −0.35 and −0.30 points; gate-chosen rule on trivia 20.8 % at +0.10 (table A3). Next: write the rule down first (threshold chosen on the gate questions so that the whole loses at most 1 point, judged by the lower edge of the interval), read it on untouched questions; no card needed, the answers are stored. Compare against the teacher alone in right answers and in cost (weights × pieces read, address model included). Then a stream with a set share of repeated tasks (for example 30, 60, 90 %) to map saving against repetition.
2. **Recognising covered questions.** Evidence: a perfect coverage gate gives 17.2 % and 35.5 % of the questions at no loss (A2); closeness alone is a weak sign (at closeness ≥ 0.98 only 36 % of nq questions are covered). Next: teach "does this record answer my question" (prescription U31) on examples where half are covered; compare with the closeness gate by share taken at a loss of at most 1 point, and by reading of covered questions (today 71 to 90 %).
3. **Memory in place of training.** Evidence: untrained q17 with memory equals q17 tuned into weights (A4). Next: the same at 100,000 records and with three seeds; compare cost (training minutes against the longer input).
4. **Own confirmed answers.** Evidence: +2.3 to +5.6 points on the quiz stream (A5). Next: the same with an imperfect evaluator in place of the oracle; compare with the oracle numbers.
5. **Reader stopped early.** Evidence: on gate questions reader minus weights is +2.8 / +4.4 after pass 2 against +1.6 / +2.9 at the tested pass 3 (A6). Next: repeat T2 with the checkpoint chosen on the gate questions, three seeds, memory on both sides as a second comparison.

### DEAD in the measured configuration

1. **Full replacement of the 14.8 billion model by an untrained model of up to 4 billion weights with a memory of its answers** (three nearest records in the prompt, up to 50,419 / 87,622 records, these two streams): the small model stays 5.3 to 20.85 points below (`g4_a1.out`). Does NOT close: partial take-over (promising 1), longer or more repetitive streams, a memory of verified paragraphs, a learned choice of records.
2. **A gate that gives 90 % right answers on at least 5 % of the questions (S3)**, closeness gate, oracle-confirmed records: nq no gate; trivia 9.2 % taken at 89.1 % (lower edge 84.2, limit 85) (`g4b.out`). Does NOT close: records that carry a certainty, a learned choice; the quiz stream missed by 0.8 point.
3. **LoRA tuning of a finished model to read a question-answer memory, as a way to read better (T1)**: +1.8 / +5.0 (q17) and +1.3 / +2.3 (t4), nothing on covered questions. Configuration: rank 16, 3 passes, 10,000 traffic questions of which 6 to 8 % were covered, unchecked teacher answers, three records. Does NOT close: training where most examples are covered, training the choice of record, a network trained with the memory from the start.
4. **Hand-off by confirmation from a memory of similar questions (E1 to E3)**: sorting 0.549 to 0.590, best saving 1.17× at a loss of 1.95 points. Does NOT close: a memory that holds the needed fact; a stored own certainty of the student.
5. **Taking 15 % of the quiz traffic with 10,000 records (T4)**: only 9.8 % of the probe questions have a stored question closer than 0.90 and 12.75 % are covered (`g4t/a/data.log`, `g4t_a3b.out`). Does NOT close: a larger memory (at 87,622 records 16 to 21 % within one point).

### UNDECIDED

1. S1 for the head student on the search stream: −2.35 to −2.70 at 52 to 54 % taken with a gate-chosen threshold, −0.35 [−1.05, +0.35] at 33 % with the fixed 0.95. Needs a rule written down in advance.
2. Memory against weights overall on the search stream: +1.45 (q17) and +0.35 (t4), one seed each; with the memory on both sides +0.75 (q17) and +0.90 (t4), not significant.
3. Whether a trained reader can read better than an untrained one: the training had 6 to 8 % covered examples and the test interval is ±5 points.
4. Real cost: no speed or memory figure exists; only the arithmetic bound of B3.
5. Growth of coverage beyond these stream lengths (slowing on nq, not on trivia).
6. Dependence on the order of the stream (one order for the answers) and on the training seed (one).
7. "The size of the gap memory − weights depends on how many numbers are tuned" (diary line 1932): the two students differ in base model, in kind of weights, in matrix size and in batch; not testable from these runs.

## 6. Errors in the records (quote, place, correction)

### Diary `adn/docs/15-adn-r-vyzkumna-vetev.md`

| # | Line | Quote | Correction |
|---|---|---|---|
| D1 | 1280 | "S potvrzenými záznamy si student vezme 45,6 % otázek a má z nich správně 35,7 %" (in the S3 row) | These are the numbers of the other ("even") gate of the confirmed arm (`g4/a/g4.csv`, t4, trusted, 50419: `even_small_takes` 45.6, `even_right_of_taken` 35.7). The S3 gate found nothing: "takes 0.0 %" (`g4a.out`). Verdict unchanged. |
| D2 | 1311–1313, 1322, 1342 | "taková brána na tomto proudu neexistuje: student si nevezme nic"; "S nekontrolovanými odpověďmi nejde bezpečně vzít nic" | True only as the outcome of the S1 rule for t4, q17 and t17. The same csv has unchecked gates for q06 (16.4 % at −0.3) and q4 (20.3 % at +0.3); with the project's later rule t4 takes 20.8 % at +0.10 [−0.60, +0.80]. See A3. |
| D3 | 1343–1344 | "Na otázkách z vyhledávače to nevyšlo ani s potvrzenými (celek −3,0 bodu)." | −3.0 is at the loosest gate (0.84, 45.6 % taken). At closeness 0.95 the student takes 12.3 % at +0.90 [+0.30, +1.50]; at 0.90 24.4 % at −0.10 [X]. |
| D4 | 1246–1247, 1346–1347 | "Model se třemi hodnotami váhy čte paměť stejně dobře jako přesný"; "vrstvy 2 a 3 se skládají beze ztráty" | The gain is equal; the level with memory is 1.65 to 4.55 points lower, all four intervals exclude zero (table B1). |
| D5 | 1243–1245, 1291–1292 | "S pamětí správných odpovědí je nejmenší model … nad větším modelem bez paměti"; "Kvalita toho, co se do paměti zapíše, rozhoduje víc než velikost modelu" | nq only and marginal: +2.60 [+0.05, +5.05]; on trivia 37.1 against 53.6. The teacher never got the memory. |
| D6 | 1216, 1220–1235 | "na 3 000 zkušebních otázkách" (preliminary tables) | The column "bez paměti" is on 3,000 questions, the memory columns on 2,000. Mixed samples; replaced by the final tables, but still quoted in document 17. |
| D7 | 1635; 1661, 1680, 1703 | "se správným odstavcem"; "se správným záznamem podstrčeným" | No paragraph and nothing slipped in: the arm shows the same three nearest records with the gold answers of their own questions (`g4t.py`). Lines 1792 and 1907 word it correctly. |
| D8 | 1569, 1690–1691 | "strop: nejlepší možný zdroj odpovědí"; "zavře tím 47 % a 79 % mezery ke stropu" | Not a ceiling for the tuned reader: untrained 20.60 % against tuned 17.95 % on nq with the same records (B6). |
| D9 | 1821–1822 | "na otázkách pro bránu je nejlepší po druhém průchodu (17,1 a 33,2 %)" | On the quiz stream the best pass is the first: 33.6 / 33.2 / 31.9 (field `curve`). |
| D10 | 1823–1824 | "Po doučení už žádná brána nenajde práh" | True for the q17 reader. The t4 reader gets a gate on nq (`g4t/b/g4t.csv`: gate 0.92, `share_taken` 21.3, `whole_minus_larger` −1.2), and so does q17 tuned into weights with memory (21.3 %, −1.4). |
| D11 | 1871, 1915 | "Pokrytých otázek je jen 172 a 256"; "pokrytých je 172 a 256 otázek" | 171 and 255 (8.55 % and 12.75 % of 2,000). |
| D12 | 1878–1879 | "co se stane nad 10 000 otázek, změřené není" | The G4 files hold it: coverage 14.6 and 17.2 % (nq at 30,000 and 50,419), 22.7 and 35.5 % (trivia at 30,000 and 87,622). See A1. |
| D13 | 1864, 1927 | "Kde ji nemá, neudělá nic"; "jinde nic" | On the search stream it costs untrained students about one point on uncovered questions (B4). |
| D14 | 1930–1932 | "velikost rozdílu závisí na tom, kolik čísel se doučuje" | An untested explanation (undecided 7). |
| D15 | 1190 | "1 068 MB, 28× menší než větší model" | File-size figure at 2.125 bits; the model ran unpacked. By weights it is 3.7× smaller; compute must not be read from "28×". |

### Decision list `adn/docs/18-soupis-pokusu-a-rozhodnuti.md`

- Line 59 (R17): "jen s potvrzenými záznamy si vezme čtvrtinu otázek beze ztráty". Quiz stream only, confirmation by the oracle; with unchecked records the same student takes about a fifth (A3). "+6,3 a +17,2 bodu" is the head student only (range over students 5.25 to 21.3).
- Line 81 (Z12): "celek 2,4 bodu pod větším modelem" is the search stream, head student, loosest gate at 52.8 % taken. "paměť 10 000 až 50 000 odpovědí": the G4 memories held 50,419 and 87,622 records, G4t 10,000.
- Line 169 (G4): "S2 a S4 ano, S1 a S3 ne". S5 is missing (not met: +6.2 on the search stream, limit 10).
- Line 172 (G4t): "2 studenti × 3 velikosti provozu". It is q17 × 3 sizes and t4 × 1 size (8 tuning runs).
- Nothing in the list says that the four data files are missing from the main branch.

### `adn/README.md`

- Line 540: "jen potvrzené záznamy dovolí vzít čtvrtinu otázek beze ztráty". As R17 above.
- Line 650: "S pamětí správných odpovědí je i model s 0,6 mld. vah nad větším modelem bez paměti (30,4 proti 27,8 %)". As D5.
- Line 657: "zvedla oba studenty z 34 až 41 % na 71 až 80 % i bez doučení". 71 to 80 % is the tuned reader (70.8 to 79.6); without tuning it is 72.5 to 76.6 %. "student nepřevezme žádnou část provozu při kvalitě většího modelu": as D10; at closeness 0.95 every form of both students takes 12.4 % of the search questions at −0.20 to −0.45 point [X `g4t_a4.out`].
- Line 691: "s nekontrolovanými odpověďmi si student bezpečně nevezme nic". As D2.

### Prescription `adn/docs/17-predpis-uceni.md`

- Line 36 (U31): "nedá u žádné brány 90 % správných odpovědí". Search stream; on the quiz stream the gate exists with confirmed records (9.2 % taken, 89.1 % right). "neexistuje žádný práh blízkosti, při kterém by malý model nebyl horší než větší": as D2. "(na otázkách z vyhledávače ani to ne: −3,0 bodu)": as D3.
- Line 52 (U7): "4,0 → 4,6 %, … 4,0 → 15,3 %". On the same 2,000 questions: 3.85 → 4.60 and 3.85 → 15.30.
- Line 54 (U9): "30,4 až 34,1 % … (větší model sám 27,3 %)". Search stream, the two smallest exact students; the teacher on the same 2,000 questions has 27.85 %. On the quiz stream the same comparison is 37.1 to 43.4 % against 53.6 %.
- Line 62 (U12): "získá z paměti stejně nebo víc než přesný (rozdíl −0,3 až +4,9 bodu)". Right for the gain; add the level (D4).
- Line 84 (U19): repeats D9 ("nejlepší po druhém průchodu (17,1 a 33,2 %)"), D11 ("172 a 256") and the "71 až 80 % i bez doučení" of README 657.

## 7. The external reviewer (`adn/oponent/2027-01-02-posudek-cast-5.md`)

| Statement | Place | Result |
|---|---|---|
| "Předem stanovené společné meze na obou proudech skutečně nevyšly." | section 13, G4t | **Confirmed** (`g4t/a/limits.log`, `g4t/b/limits.log`). |
| "Přibližně 1,45 bodu na otázkách z vyhledávače. Přibližně 3,35 bodu na kvízových otázkách." (reader with memory above the weights student) | section 13, G4t | **Confirmed** for q17: +1.45 [0.40, 2.50], +3.35 [2.05, 4.65]. To add: the second pair (t4) gives +0.35 [−0.65, +1.35] and +2.85; the reader's input is 2.8× longer; with the memory on both sides +0.75 and +0.60, not significant. |
| "Závěr, že přínos nedosáhl stanovené velikosti, je správný." | section 13 | **Confirmed.** |
| "Zavřel bych konkrétní pokus o nahrazení většího modelu pamětí jeho nekontrolovaných odpovědí." | section 13 | A recommendation, not a fact. The data support it for full replacement (dead 1). They do not support closing partial take-over with unchecked records (A3). |
| R17 "Omezit na potvrzené specializované použití." | section 15, line 841 | A recommendation; **cannot be checked**. Data: oracle filtering of the records does not raise right answers (confirmed minus unchecked: −0.5 to +0.95, none significant, `g4_a1.out`); it raises the share that can be taken (quiz stream about 21 % → 28 to 32 %). |
| "G4t – paměť odpovědí učitele: Malý přínos" | table, line 52 | Matches the overall +1.2 to +4.9 points that the memory adds at 10,000 records (untrained student and tuned reader). It leaves out that on covered questions the benefit is +32 to +43 points and that at the whole G4 memory it is +5 to +21. |

## 8. For the main session

- Restore the four data files from `origin/claude/adn-g4-karta` into the main branch; without them none of the per-question numbers can be re-scored.
- The strongest single fact of these two series is the coverage table (A1, A2): the benefit of a question-answer memory equals coverage × about 30 to 70 points, and coverage grew to 17 % and 35.5 %.
- Any future gate must be chosen by the criterion the claim is about (loss of the whole system), on enough questions, and read on untouched ones.
- Report right answers under a strict metric as well, or cut replies to a fixed number of words, whenever a student that answers in sentences is compared.
- Learned here, source in brackets: in G4t folders a/b are students, not streams (`run4t.sh`); the three-valued models ran unpacked and their megabytes are computed (`g4.py` line 190); the gate of S1 is the loosest threshold passing on 1,000 questions (`g4.py`).
