# Audit of series G1b, G1c, G1d (small networks in the artificial world of rules)

Independent reading from raw result files, 2 January 2027. Nothing in the repository was changed; no training was run.

Short names used below:
- `R` = `/home/user/Mnastrojarna-center/adn/experiments/vetev/results`
- diary = `adn/docs/15-adn-r-vyzkumna-vetev.md`; doc 16, 17, 18 = `adn/docs/16-plan-stavby.md`, `17-predpis-uceni.md`, `18-soupis-pokusu-a-rozhodnuti.md`; README = `adn/README.md`
- "one step" = field `right_one_apart` (G1b) or `given_one_apart` (G1c, G1d: right properties put in): share of right derived values on (thing, rule) pairs never asked in training; guessing is 6.25 %. "two steps" = `right_two_apart`.
- "draw" = one world (`world=0/1/2`); the training seed is 0 in every run, so draws differ by the world only.
- Megabytes are always the network alone at 16 bits a number (`megabytes`, from `net.bill()`); the memory table is never counted (60,000 things = 0.06 MB, 10,000 things = 0.01 MB, field `facts_kilobits`).

Code read: `world2.py`, `world.py` (head), `net.py`, `g1c_limits.py`, `gpu/run2.sh`, `run1c.sh`, `run1d.sh`, `run12.sh` (only the order of phases), `twins.py` (head). Note: G1b was run by `gpu/run2.sh`, not `run.sh` (that is series G1).

## 1. The ten things that matter most

1. **"17 networks of 17 cannot compose two steps when facts are in the weights" is contradicted by the project's own G1c files.** All 17 runs were trained "facts first, then the mix" with block restarts. In G1c the same kind of network trained on everything from the first step composes two steps at 74.5 / 44.8 / 46.3 % (width 64) and 99.7 / 76.6 / 100.0 % (width 128), against 8.3 / 5.7 / 7.3 % and 68.2 / 8.2 / 7.1 % for facts-first. Six pairs of six. The effect the records attribute to "facts in the weights" is at least partly the order of training.
2. **Z17 says "two draws until settled"; the three hardest runs did not settle in either draw.** "At least 2x slower" compares 192M questions with 96M, but the memory network already had 99.4 / 99.9 % after 48M. By a fixed target (90 %) the ratio runs from 1.3x (2,000 facts) to 7x or "not reached" (10,000 facts), inside a protocol whose restarts cost each run most of every later block.
3. **A permanent megabyte saving from a memory is not measured in any of the three series.** Every megabyte comparison is at equal, short training with unfinished networks. G1d used one width where room is not scarce (facts and rules need 285 of 665 kilobits).
4. **G1c: the "rules phase" of the big worlds was mostly spent re-learning facts.** At width 128 from 20,000 things up, the restart at the start of that phase dropped fact knowledge from 96 to 99 % down to 61 to 78 % (one run from 87.5 to 43.5 %); it came back only after 36 to 48 of the 48 million questions. The cost of the facts phase (up to 120M questions) is not counted in the "48 million questions" comparisons, which undersells the memory.
5. **Overlooked positive: the open limit N3b is answered in three draws by G1c.** Memory network, width 128, 60,000 things: two steps 100.0 / 100.0 / 99.7 % after 48M questions (25.0 / 30.6 / 94.0 % after 32M in G1b). All nine memory runs of width 128 are at 99.7 to 100 %.
6. **Overlooked lead: a 500-step "read the memory first" phase.** With it (G1c) two steps are at 97.7 / 95.3 / 63.7 % after 24M questions; without it (G1b, same worlds and width) 18.1 / 18.8 / 59.4 %, and 45.1 % in the long N3b run. Confounded with run length; worth a direct test.
7. **"With a memory 99 to 100 % in all 18 runs" is wrong**: the three runs with 2,000 things at width 64 end at 94.8 / 94.4 / 96.6 % and were still rising. At 2,000 things the memory gives neither megabytes nor speed at width 64.
8. **Four-step twins are listed as not measured** (doc 18, README) although ten finished runs exist and the diary reports them.
9. **The reversed-order run "x" (99.4 to 6.0 %) does not isolate "storing facts overwrites deriving"**: the run is also measured without the record in the input, and deriving was already at 6.4 / 7.3 % at the first point, when only half of the facts were stored. No control separates the two causes.
10. **Everything else recomputes.** All tables and pre-registered limits N1 to N7, C1 to C6, D0 to D5, the twins table and the world-of-facts tables match the raw files to the decimal (exceptions are listed in section 7).

## 2. Inventory

### 2.1 G1b, step "rules": 54 runs (`R/g1b/{a,u}_d*_m*_w*.json`)

What ran: `world2.py`, 60,000 things, 200 rules, 3 layers, 32M questions in one cosine schedule, batch 512. `a_..m1` memory, `a_..m0` no memory (everything from the first step), `u_..m1` unreliable memory (`hard=0.5`). Card A40; 1,657 to 2,622 s a run, 33.0 run-hours in all. Numbers are draws 0 / 1 / 2.

| width (MB; room in kbit; need 205 with memory, 685 without) | memory, one step | gain in last quarter | no memory, one step | unreliable memory | gain in last quarter | memory, two steps |
|---|---|---|---|---|---|---|
| 24 (0.069; 125) | 33.7 / 34.2 / 35.5 | +4.4 / +3.8 / +5.3 | 5.5 / 6.4 / 7.3 | 29.1 / 29.7 / 29.2 | about +2.6 | 6.9 / 7.5 / 8.6 |
| 32 (0.111; 200) | 44.0 / 48.7 / 44.0 | about +5.2 | 7.6 / 7.6 / 6.1 | 31.5 / 31.8 / 28.2 | +3.9 to +4.7 | 10.6 / 10.9 / 11.8 |
| 48 (0.221; 399) | 71.0 / 84.8 / 80.7 | +5.9 / +10.8 / +9.2 | 7.4 / 7.2 / 8.0 | 51.6 / 59.1 / 55.2 | +3.9 / +3.9 / +8.4 | 43.9 / 13.6 / 13.4 |
| 64 (0.369; 665) | 94.1 / 96.2 / 96.5 | +10.3 / +8.8 / +9.5 | 8.6 / 5.8 / 6.9 | 30.5 / 33.7 / 58.0 | +5.9 / +8.9 / +9.6 | 13.6 / 12.2 / 12.3 |
| 96 (0.775; 1,395) | 99.8 / 99.6 / 99.9 | +1.6 / +6.2 / +0.7 | 9.0 / 17.2 / 11.5 | 55.2 / 69.2 / 62.4 | +9.7 / +11.4 / +14.1 | 15.1 / 13.3 / 16.2 |
| 128 (1.328; 2,391) | 100.0 / 99.9 / 99.9 | about +0.5 | 14.9 / 6.8 / 19.0 | 55.8 / 31.7 / 52.1 | +12.5 / +9.3 / +13.6 | 25.0 / 30.6 / 94.0 |

- Moving at the end: every memory run up to width 64, all 18 unreliable-memory runs, and the no-memory runs (width 128: +1.6 / -0.5 / +6.4; facts known 30.7 / 11.9 / 35.0 %, field `right_fact`; over all widths 6.6 to 39.8 %).
- First checkpoint with 80 % (memory): width 48 none / 32M / 32M; width 64 24M in all three; width 96 16 / 24 / 16M; width 128 16 / 16 / 8M. No memory and unreliable memory: never.
- Controls (`R/g1b/rules_w*.csv`): table of seen answers 82.1 MB and 0.0 % on unseen pairs; a program that knows how the world is built 0.0856 MB and 100 %.

### 2.2 G1b, step "twins": 30 finished runs

`twins.py`: two public models, `kilian-group/LMLM-llama2-382M` (381,838,080 weights, pre-trained with a memory of facts) and `Standard-llama2-382M` (381,831,936), tuned 3,000 steps of 16 questions, learning rate 5e-5; all facts stand in the question; test on 1,000 questions with orders of relations never trained; 5 seeds. Files: 2 steps `R/g1b/tw_*_h2_s*.json`, 3 steps `R/g1b/h3/`, 4 steps `R/g1b/h4/` (fields `right_during`, `right_end`, `curve`). 1,378 to 1,643 s a run.

| chain | mean during tuning: with memory / twin / difference (range; seeds ahead) | end: with memory / twin / difference | gap at 100, 250, 500, 1,000, 2,000, 3,000 steps |
|---|---|---|---|
| 2 steps | 70.9 / 70.3 / +0.6 (-1.7 to +2.8; 3 of 5) | 99.2 / 99.9 / -0.7 (0 of 5 ahead) | +9.6, +14.2, -10.3, -7.7, -1.6, -0.7 |
| 3 steps | 57.6 / 45.0 / +12.6 (10.8 to 17.1; 5 of 5) | 66.3 / 60.3 / +6.0 (3.0 to 12.3; 5 of 5) | +22.1, +15.1, +14.4, +11.1, +7.2, +6.0 |
| 4 steps | 61.8 / 48.2 / +13.6 (11.7 to 15.5; 5 of 5) | 73.9 / 62.4 / +11.4 (8.8 to 15.6; 5 of 5) | +23.3, +8.9, +12.4, +12.7, +13.2, +11.4 |

Still moving at the end (2,000 to 3,000 steps): 3 steps +2.1 and +3.3 points, 4 steps +3.5 and +5.2. The top level of `R/g1b` also holds logs of a first attempt at 3 and 4 steps that failed (offline cache error) or was cut off; they have no result file and were replaced by `h3/` and `h4/`.

### 2.3 G1b, step "facts": world of facts, three orders of training

`world.py`, network 1.723 MB (width 128, 4 layers), 8M questions, 215,000 facts. Folders `R/g1b/f` (first run) and `R/g1b/f2` (second machine, adds equal-share columns and `life2`). The two folders give identical tables in every common column (only `seconds` differs): the step reproduces exactly.

| variant (`facts_s*.csv`) | megabytes | right on the mix | answers at certainty 0.75 / wrong of all |
|---|---|---|---|
| network without memory `b0` | 1.723 | 31.5 / 36.7 / 33.0 | 30.6 to 35.2 / 0.6 to 1.4 |
| network trained with memory `n0.0` | 1.723 (+ memory) | 80.8 / 80.4 / 80.4 | 81.5 to 82.7 / 3.2 to 4.2 |
| trained with noisy memory `n0.2` | 1.723 (+ memory) | 80.1 / 80.0 / 80.1 | 77.0 to 77.6 / 1.8 to 2.1 |
| exact table, no network (control) | 1.26 | 89.7 | 87.5 / 0.5 |

### 2.4 N3b (long run): one run, `R/g3a/w0/long_d128_w0.json`

Memory, width 128, 60,000 things, 96M questions, draw 0. Two steps at 6 / 12 / 24 / 48 / 72 / 96M: 17.0 / 17.8 / 45.1 / 93.3 / 99.2 / 99.9 %. Draws 1 and 2 never ran (diary line 6019 says so).

### 2.5 G1c: 114 runs (`R/g1c/w{0,1,2}/`), 101.2 run-hours, 4,423M questions

Per draw and width (64 = 0.369 MB, 128 = 1.328 MB): `f_nN` facts only, no memory, until 99 % or a cap of N x 2,000 questions; `r_nN` starts from `f`, 48M of the usual mix; `g_nN` + `m_nN` the same with a memory (the facts phase ends after 0.256M questions); `s_n2000` no memory, everything from the first step, 48M. One step (`given_one_apart`), final:

| run | draw | 2,000 | 5,000 | 10,000 | 20,000 | 40,000 | 60,000 things |
|---|---|---|---|---|---|---|---|
| no memory, width 64 | 0 | 98.9 | 59.3 | 18.9 | 13.6 | 13.1 | 18.7 |
| | 1 | 95.6 | 58.8 | 18.7 | 9.3 | 11.9 | 19.1 |
| | 2 | 97.9 | 47.9 | 12.5 | 6.9 | 10.5 | 11.6 |
| no memory, width 128 | 0 | 96.2 | 79.0 | 99.8 | 18.3 | 8.3 | 19.5 |
| | 1 | 64.2 | 69.0 | 22.6 | 10.4 | 8.9 | 7.1 |
| | 2 | 86.4 | 26.8 | 42.4 | 18.2 | 7.0 | 21.6 |
| memory, width 64 | 0 / 1 / 2 | 94.8 / 94.4 / 96.6 | | | 99.9 / 99.6 / 99.8 | | 99.3 / 99.5 / 99.9 |
| memory, width 128 | 0 / 1 / 2 | 100 / 99.9 / 100 | | | 100 / 100 / 100 | | 100 / 100 / 100 |
| no memory, all at once | 0 / 1 / 2 | width 64: 87.5 / 69.3 / 80.7; width 128: 99.5 / 95.7 / 99.9 | | | | | |

- Facts phase (`right_fact`, `questions_done`): width 128 reaches 99 % at 1.3 to 1.5M (2,000 things), 3.8 to 5.4M (5,000), 8.4 to 11.5M (10,000), 36 to 40M (20,000: 98.5 / 99.0 / 96.7), 70 to 76M (40,000), 109M or the cap of 120M (60,000: 99.1 / 87.5 / 96.0). Width 64: 2,000 things 99.2 to 99.5 % (1.5M); 5,000 things 99.3 / 99.0 (6.1 / 6.4M) and 82.2 (cap); 10,000 things 91.7 / 73.2 / 62.3; 20,000 things 87.7 / 68.2 / 83.2; 40,000 things 52.6 / 56.9 / 57.5; 60,000 things 63.6 / 51.1 / 46.2. From 10,000 things up every run stopped at the cap with the fact curve still rising (by 7 to 12 points in the last quarter).
- Moving at the end: by the project's own rule (`g1c_limits.py`) 10 of 36 no-memory runs and 13 of 18 memory runs are settled. All 10 "settled" no-memory runs are at 6.9 to 13.1 %, that is, they had not begun to derive.
- Two steps: memory width 128 99.7 to 100 % in all nine; memory width 64 61.1 / 11.5 / 13.3 (2,000), 99.3 / 42.7 / 12.9 (20,000), 49.0 / 70.8 / 19.5 (60,000); no memory: see section 5.1.

### 2.6 G1d: 60 runs (`R/g1d/w{0,1}/`), two draws, width 64 (0.369 MB, 184,640 weights)

10,000 things, the same rules in all runs of a draw (`split=1`), blocks of 48M questions, each block a new run started from the previous one (new optimizer, warm-up, full learning rate), at most 4 blocks. One step (`given_one_apart`) after each block; last column from `*.settled`.

| run | what the weights must hold | draw 0 | draw 1 | settled? |
|---|---|---|---|---|
| `m_d` | nothing (memory) | 99.4, 99.9 | 99.9, 99.8 | yes, after 2 blocks |
| `r_a` | nothing (facts follow from the name) | 99.1, 99.7 | 99.8, 99.8 | yes, after 2 |
| `r_n2000` | 2,000 random facts | 95.8, 97.8, 98.9 | 94.1, 97.8, 98.5 | yes, after 3 |
| `r_b` | 5,000 random + 5,000 by rule | 85.9, 95.4, 97.5, 98.5 | 77.0, 88.3, 92.2, 93.6 | yes, after 4 |
| `r_n5000` | 5,000 random facts | 56.6, 79.2, 88.8, 93.9 | 28.2, 73.9, 89.7, 94.9 | NO (last block +5.1 / +5.2) |
| `r_c` | 10,000 random facts | 24.4, 72.1, 85.2, 90.4 | 5.9, 7.0, 13.1, 27.3 | NO (+5.2 / +14.2) |
| `x_c` | deriving network then stores facts | 6.0 | 5.8 | one run each |
| `y_c` | then both together | 61.9, 81.9, 89.7, 94.0 | 66.9, 78.8, 84.0, 87.4 | NO (+4.3 / +3.4) |

- Facts phase: `f_a` 0.256M; `f_n2000` 1.5M; `f_b` 6.7 / 7.4M; `f_n5000` 10.0M (96.4 %, cap) / 8.7M; `f_c` 18.9M (99.1 %) / 20.0M (67.4 %, cap). At the end of the last block of every run facts are at 99.9 to 100 %.
- Two steps, final: memory 86.3 / 15.9; nothing to remember 59.3 / 93.9; all ten runs with random facts in the weights 6.1 to 9.8 %.
- Machines (`machine.json`): A40 at 0.59 USD an hour, 3.6 and 3.7 hours.

### 2.7 Files and diary that do not meet

- In the diary, no file found: the "first hint from the small trial" (diary lines 777 to 786: 99.6 against 75.8 %, 99.4 against 10.6 %) and the processor trial of G1c (lines 2580 to 2582). No result file with those settings exists under `adn/`; these numbers cannot be checked.
- In the files, not used in the diary: the two-step numbers of the all-at-once runs as a three-draw result; the fact curves of the rules phase (forgetting at the restart); the certainty fields of the unreliable-memory runs; the failed first attempt of the twins.
- Announced and never run: N3b draws 1 and 2; twins for 6,000 and 12,000 steps (diary line 3722); the run on 48M questions that would decide N7 at width 96 (line 834); the smaller pair of twins (176M weights).

## 3. Recomputation

| record | what it states | raw files | verdict |
|---|---|---|---|
| diary 810 to 826, G1b table and curve | three columns, six widths; curve of draw 0 | identical (2.1) | confirmed |
| N1 (line 832) | gain 28 to 93 points, all widths and draws | 27.8 to 93.1 | confirmed |
| N2 (833) | memory 0.22 MB (two draws) or 0.37 MB; no memory not even 1.33 MB | same | confirmed, for 32M questions only |
| N7 (834) | memory 8 to 24M; no memory 7 to 19 % after 32M; 5 of 6 | same | confirmed |
| N3 (835) | 7 to 44 %, one of 18 meets (94.0) | 6.9 to 43.9; 94.0 | confirmed |
| N4 (836) | 13 of 18 keep half of the gain | shares 25.6 to 83.8 %, 13 of 18 | confirmed as a count; all 18 runs cut off while rising |
| split table (846 to 849) | derived right where both properties right | `rules/rules_split.csv`: identical | confirmed |
| N3b (891 to 893) | 99.9 % after 96M, draw 0 | 99.9 (seen pairs 100.0) | confirmed, one draw of three |
| twins (930 to 939), N5 | 57.6 against 45.0 and the rest | identical (2.2) | confirmed |
| world of facts (440 to 473, 517 to 533) | all tables of three orders | identical | confirmed |
| G1c final table (2693 to 2702) | 60 numbers | identical | confirmed |
| C1 to C6 (2704 to 2711) | e.g. C2 falls 80.0 / 76.9 / 85.4; C5 10 of 36 and 13 of 18 | `g1c_limits.py` run on the three folders gives the same | confirmed |
| G1d table (3984 to 3993) | 16 numbers | identical | confirmed |
| D0 to D5 (3997 to 4002) | D1 9.3 / 72.5; D2 1.2 and 8.1, 6.2 and 66.3; D3 9.5 / 72.5; D4 drop 93 and 94, return 5.4 to 5.9 and 12.4; D5 8.5 / 71.2 | same | confirmed |
| doc 18 R8 (line 50), line 154 | memory from 56 to 96 %; 4x to 15x fewer false records | 55.8 to 95.7 %; 3.8x, 6.2x, 9.4x, 15.5x (`f2/life*_s*.csv`) | confirmed |
| diary 3734 to 3735 | 8 to 57 % fewer errors at 60 to 80 % answered | -57, -43, -30, -8 % | confirmed |
| statements that differ | | | see section 7 |

## 4. Fairness of each comparison

| comparison | megabytes | training | settled? | draws | baseline and metric |
|---|---|---|---|---|---|
| G1b memory against no memory | equal (memory table 0.06 MB not counted) | equal, 32M | no-memory runs cut off; they know 7 to 40 % of the facts | 3 | metric mixes recall and deriving (no "given" measure yet) |
| G1b unreliable memory (N4) | equal | equal | all 18 rising by 2.6 to 14.1 points in the last quarter | 3 | verdict reflects run length |
| G1c memory against no memory | equal per width | NOT equal: no memory gets 1.3 to 120M extra questions of facts | 10 of 36, all at guessing level | 3 | rules change with the number of things; restart makes the network forget facts (5.2) |
| G1c across numbers of things | equal | as above | no | 3 | spread between draws up to 77 points (99.8 / 22.6 / 42.4) |
| G1d memory against 10,000 facts | equal, one width | memory 96M (99.4 / 99.9 % already at 48M); no memory 192M + 19 to 20M | `r_c`, `r_n5000`, `y_c` not settled | 2 (limits written for 3) | metric is right; restarts cost each run most of every later block (5.4); room not scarce |
| G1d run "x" (D4) | equal | 9 to 11M facts only | single run | 2 | measured without the record in the input: two causes mixed |
| twins | equal (6,144 weights apart) | equal | 3 and 4 steps rising | 5 seeds | models differ in pre-training, four special marks and the loss; facts are in the question for both |
| world of facts | network + memory against a 1.26 MB table | equal | one length | 3 orders | the exact table is the right baseline for accuracy and it wins by 9 points |

**"The memory frees room for deriving" (G1b) and "facts in the weights displace deriving" (G1c, G1d): permanent or speed?**

- Shown as speed, at equal training: G1d first block, one schedule of 48M questions, same rules: 99.4 / 99.9 % with a memory; 99.1 / 99.8 with nothing to remember; 95.8 / 94.1 with 2,000 random facts; 85.9 / 77.0 half random; 56.6 / 28.2 with 5,000; 24.4 / 5.9 with 10,000 (`*_b1.json`). A network with nothing to remember learns exactly as fast as the memory network, so the brake is the storing of random facts, not the absence of a memory.
- Shown at the settled state: only small gaps. 2,000 facts: 1.0 and 1.3 points below the memory network; half random: 1.4 and 6.2 points. Both still gained 0.7 to 1.4 points in their last block.
- Not decided: 5,000 and 10,000 facts (gaps 4.9 to 6.0 and 9.5 / 72.5 points at the ceiling, all rising). Nothing in G1b or G1c is settled for networks without a memory.
- Never tested: the case where room is scarce. By the adopted 3.6 bits a weight, width 64 has 665 kilobits; G1d needs 80 (facts) + 205 (rules) = 43 % of it. Scarce room starts at about 40,000 to 60,000 things at width 64 (525 to 685 kilobits), where the G1c runs never stored the facts. This is an interpretation from the adopted figure.

**Megabyte saving at equal quality.** Measured only at equal short training: G1b, 60,000 things, 32M questions: 80 % needs 0.22 MB with a memory (two draws; 0.37 MB in the third) and is not reached at 1.33 MB without (at least 3.6x to 6x; at least 4.7x with the memory table counted). G1c, 60,000 things: 0.37 MB with memory gives 99.3 to 99.9 %, 1.33 MB without gives 7.1 to 21.6 % (at least 3.6x, a lower bound). At 2,000 things: none (width 64: 94.4 to 96.6 % with memory, 95.6 to 98.9 % without). At the settled state: not measured.

**Training saving (questions to reach a quality), from the curves, linear between points.**

| setting | with memory | without memory | ratio |
|---|---|---|---|
| G1d, 90 %, nothing to remember | 27 / 28M | 29 / 23M | 1.0x / 0.8x |
| G1d, 90 %, 2,000 facts | 27 / 28M | 37 / 40M | 1.3x / 1.4x |
| G1d, 90 %, half random | 27 / 28M | 89 / 140M | 3.2x / 5.0x |
| G1d, 90 %, 5,000 facts | 27 / 28M | 187 / 181M | 6.8x / 6.5x |
| G1d, 90 %, 10,000 facts | 27 / 28M | 192M / not reached in 192M | 7.0x / more than 6.9x |
| G1c, width 128, 90 %, any number of things | 10 to 16M | 2,000 things all at once: 22 to 32M | about 2x |
| G1c, width 128, 60,000 things | 99 % at 27 to 32M | 7 to 22 % after 48M + 109 to 120M | not reached with 5x the questions |
| G1c, width 64, 2,000 things, 90 % | 34 to 39M | 31 to 36M (+1.5M) | 0.9x: no saving |

The G1d ratios above 2,000 facts are inflated by the restarts (5.4); the clean number is the first block.

## 5. What the records missed

### 5.1 Order of training decides two-step composition without a memory (promising, and it undoes "17 of 17")

G1c, 2,000 random facts in the weights, 48M questions, facts known 100 % (`s_n2000_*` against `r_n2000_*`, field `right_two_apart`):

| width | all at once, two steps | facts first, two steps | all at once, one step | facts first, one step | memory, two steps |
|---|---|---|---|---|---|
| 64 | 74.5 / 44.8 / 46.3 | 8.3 / 5.7 / 7.3 | 87.5 / 69.3 / 80.7 | 98.9 / 95.6 / 97.9 | 61.1 / 11.5 / 13.3 |
| 128 | 99.7 / 76.6 / 100.0 | 68.2 / 8.2 / 7.1 | 99.5 / 95.7 / 99.9 | 96.2 / 64.2 / 86.4 | 100 / 99.9 / 100 |

- All-at-once is ahead on two steps in 6 pairs of 6, by 31 to 93 points. The diary left it at one draw ("rozhodnou zbylá losování", line 2621) and doc 17 U16 (line 72) still says so; the other two draws are in the files.
- Every run counted in "17 of 17" (G1d and G12) is facts-first with restarts (`run1d.sh`, `run12.sh` line 54). So that count cannot separate "facts in the weights" from "facts learned first".
- Like for like: width 64, 2,000 random facts. Facts first (G1d `r_n2000`, 144M questions): two steps 6.1 / 7.2 %. All at once (G1c `s_n2000_d64`, 48M questions): 74.5 / 44.8 / 46.3 %. The two series use different world generators of the same size.
- At width 64 and 2,000 things the all-at-once network without a memory composes two steps better than the memory network in all three draws.
- The adopted finding (doc 16 A22) is about answers without written steps. In `world2.py` the network always writes the intermediate result. The two are different tasks.

### 5.2 G1c: facts are forgotten at the start of the rules phase

`right_fact` at the end of the facts phase, then the `fact` curve of the rules phase at 3M questions:

| run | end of facts phase | 3M into rules phase | back at 99 % |
|---|---|---|---|
| width 128, 20,000 things | 98.5 / 99.0 / 96.7 | 77.9 / 68.3 / 74.8 | 36M / 36M / 36M |
| width 128, 40,000 things | 99.1 / 99.0 / 99.1 | 73.6 / 73.6 / 67.3 | 48M / 36M / 48M |
| width 128, 60,000 things | 99.1 / 87.5 / 96.0 | 60.6 / 43.5 / 66.4 | 48M / 48M (98.8) / 48M |
| width 64, 10,000 things | 91.7 / 73.2 / 62.3 | 49.7 / 48.1 / 47.9 | 36M / 48M / 48M |

So "the network knows the facts almost at 100 % and still does not derive" (diary 2715 to 2717) is true only for the last quarter of the run. The C1 run called settled (`r_n60000_d128_w1`, 7.1 %) had 90.8 % of the facts at 36M. Facts learned in the fact-question form also do not carry over to the rule-question form: after the facts phase both properties are written right in only 0.5 to 9 % of rule questions (`facts_one_apart` of the `f` runs).

### 5.3 N3b is answered, and a cheap "read the memory first" phase may be why

- G1c `m_n60000_d128_w{0,1,2}` (same things, rules, width and world numbers as G1b; the world generator and the training loop in `world2.py` are unchanged between the two commits, read-only `git diff 6568b052 758ac08b`; `net.py` gained code for coarse weights that is off by default, the count of weights is equal): two steps 100.0 / 100.0 / 99.7 % at 48M.
- Curve of two steps in the same setting: G1c at 12 / 24M: 87.6 / 97.7, 78.3 / 95.3, 17.6 / 63.7. G1b at 16 / 24M: 14.5 / 18.1, 14.0 / 18.8, 17.4 / 59.4. N3b at 12 / 24M: 17.8 / 45.1.
- The only differences found: G1c runs first train 0.256M questions of facts with the memory (500 steps), then start the 48M run with a new optimizer. Run length differs too (48M against 32M and 96M), so this is a lead, not a result.

### 5.4 Smaller things in both directions

- **Undersold:** a memory network's learning speed does not depend on the number of facts (width 128: 90 % at 10 to 16M for 2,000, 20,000 and 60,000 things).
- **Undersold:** the unreliable-memory runs give the right certainty to a guess-layer record: 72.9 to 81.4 % stated where 80 % is true, in all 18 runs down to 0.07 MB (`sure_fact_wrong`; `sure_fact` 89.6 to 92.3 where 90 % is true). Networks trained only with a reliable memory stay at 99.7 to 100 % certain on a spoiled record. With no record at all the certainty is arbitrary (60.9 to 100 % while 5 to 9 % right).
- **Undersold:** run "y" (deriving learned with a memory, facts stored later) never stalled: 61.9 / 66.9 % after its first block against 24.4 / 5.9 % for facts-first, and 94.0 / 87.4 against 90.4 / 27.3 at the end. Two draws; at equal total questions draw 0 is level.
- **Stated too strongly:** "the memory does not replace a too small network" (diary 867, doc 17 U15): widths 24 to 64 with a memory were still rising by 3.8 to 10.8 points in the last quarter. "The network always believes a wrong record" (873): in this world it has no other source of the fact, so it cannot do otherwise.
- **Stated too strongly:** "so many facts do not fit into a network of this size" (2610): the fact curve was still rising at the cap (33.2, 45.5, 52.6 %), and by the adopted figure 320 of 665 kilobits are needed.
- **Twins, not in the records:** 4 steps come out easier than 3 for both models (73.9 against 66.3, 62.4 against 60.3), so difficulty is not simply chain length and "the lead grows with the chain" rests on three unfinished points. At 2 steps there is a crossover (ahead by 9.6 and 14.2 points early, behind by 10.3 and 7.7 in the middle); the twin without a memory ends higher or level in all 5 seeds.
- **Restarts:** in 27 restarts of runs above 50 %, deriving fell by 17.7 to 40.7 points and the old level came back only at 36 to 48M of the next 48M block in 25 of them. The diary saw this (lines 3930 to 3935) but the "2x" and the D verdicts were still read from this protocol.

## 6. Verdict list

**CONFIRMED**
- At equal size and equal training a memory network derives and a network without memory does not yet: 94.1 to 100 % against 5.8 to 19.0 % from 0.37 MB, 32M questions (`R/g1b/a_*.json`). Scope: equal training, not the settled state.
- The brake is the amount of random facts to store: first block of G1d 99.1 / 99.8 (none), 95.8 / 94.1, 85.9 / 77.0, 56.6 / 28.2, 24.4 / 5.9 (10,000) against 99.4 / 99.9 with a memory (`R/g1d/w*/*_b1.json`).
- A memory network learns equally fast with 2,000 or 60,000 facts: 90 % at 10 to 16M questions (`R/g1c/w*/m_n*_d128_w*.json`).
- Two-step composition with a memory at width 128 is a matter of training length: 99.7 to 100 % in 9 runs at 48M, 99.9 % at 96M (`R/g1c`, `R/g3a/w0/long_d128_w0.json`).
- A memory network stores no facts in its weights: 3.3 to 6.9 % without the record (`right_fact_bare`, `R/g1b`).
- Twins: the model pre-trained with a memory learns chains faster: +12.6 points (5 of 5 seeds) at 3 steps, +13.6 at 4 (`R/g1b/h3`, `h4`).
- Noisy memory in training orders answers better by certainty: 0.71 against 1.65 % wrong at 60 % answered, 2.00 against 2.85 at 75 % (`R/g1b/f2/facts_s*.csv`). Corrections, not verdicts, grow the memory: 55.8 to 95.7 % (`f2/life_s*.csv`, `life2_s*.csv`).
- A new block at full learning rate costs 17.7 to 40.7 points (`R/g1d`, first curve point of blocks 2 to 4).

**PROMISING** (next experiment and its comparison)
- Order of training for two steps (5.1). Next: order (all at once, facts first) x memory (yes, no), widths 64 and 128, 2,000 and 10,000 things, three draws, one schedule without restarts; compare two steps at equal total questions; limit written beforehand.
- "Read the memory first" phase (5.3). Next: same world and width, with and without the 0.256M phase, both 48M, three draws; compare two steps at 12, 24 and 48M.
- Megabytes when room is scarce. Next: 40,000 to 60,000 things; memory at widths 48 and 64 against no memory at widths 64 to 256, one long schedule until settled with the floor rule, three draws; compare the smallest file (network plus memory table) that reaches 95 %.
- Training saving in card-hours. Next: memory against no memory to one fixed target (95 %), no restarts, facts phase and memory building counted; today's clean number is only the first block.
- "Derive first with a memory, store facts later" (run "y"). Next: three draws against facts-first at equal total questions.
- Certainty by layer of the record in small networks (5.4). Next: the same check on networks that also see examples without a record.

**DEAD in the measured configuration**
- "Facts in the weights permanently displace one-step deriving": hard limit D1 not met (9.3 points in draw 0; `R/g1d/w0/r_a_w0_b2.json`, `r_c_w0_b4.json`). Configuration: width 64 (0.369 MB), 10,000 things, 200 rules, facts first, 48M blocks with restarts, 4 blocks, two draws, room 43 % used. Does NOT close: scarce room, other widths, coarse weights, training without restarts, two steps, and the second draw itself (72.5 points, unsettled).
- Two-step composition within 32M questions: 1 run of 18 above 50 % (`R/g1b`). Does NOT close longer training (see confirmed).
- A wrong guess against what the network knows itself (H4): 0.0 to 0.1 % kept (`right_wrong_guess`, `R/g1b/f/facts_s*.csv`). Configuration: one fixed memory state per fact, or noise in a fifth of the questions.

**UNDECIDED**
- N2 (megabyte factor) and N7 at width 96: networks without memory unfinished.
- N4 (unreliable memory keeps half the gain): 13 of 18, all runs still rising.
- C1 to C3: no formal verdict; forgetting at the restart mixes the two explanations.
- D3, D5 and the second half of D4: one draw each way, unsettled. Cause of the first half of D4 (section 7, item 9).
- "Facts in the weights prevent two-step composition": mixed with the order of training; the project's own counter-examples exist (5.1).
- Twins: the end state (both still rising), the cause (the models differ in more than the memory), the 4-step anomaly.
- N3b formally (one draw of the three it was written for).

## 7. Errors in the records

1. doc 18 line 86 (Z17): "umělý svět, šířka 64, dvě losování do ustálení"; README line 666: "dvě losování učená do ustálení". Raw: `R/g1d/w{0,1}/settled.log` has "NOT settled after 4 blocks" for `r_c`, `r_n5000`, `y_c` in both draws. Correction: "two draws, at most 4 blocks; the three hardest runs not settled".
2. Diary lines 4011 to 4012: "Síť s pamětí je na 99,8 až 99,9 % po 96 mil. otázek … Síť bez paměti potřebuje aspoň dvakrát víc"; the same "aspoň 2×" in doc 18 line 86, README lines 479, 534, 666, doc 17 line 33. Raw: the memory network had 99.4 / 99.9 % after 48M (`m_d_w*_b1.json`); to 90 % the ratio is 1.3x to 1.4x for 2,000 facts and 7.0x or not reached for 10,000. Correction: give the ratio per target and per amount of facts, and say it comes from a protocol with restarts.
3. Diary lines 4041 to 4042: "žádná síť, která drží náhodná fakta ve vahách, nezačala skládat dva kroky (17 běhů ze 17 u hádání…)"; README line 546: "Úvaha ve dvou krocích přes fakta: z vah ne, z paměti ano"; doc 18 line 54 (R12); doc 17 line 102 (U40); doc 16 line 55 (A22). Raw: `R/g1c/w*/s_n2000_d{64,128}_w*.json` two steps 44.8 to 100 % in six runs, `r_n2000_d128_w0` 68.2, `r_n10000_d128_w0` 59.8, all with 100 % of the facts in the weights. Correction: "17 of 17 facts-first runs of width 64"; the general sentence does not hold in our world.
4. doc 17 line 72 (U16): "učit fakta napřed tedy dvěma krokům zatím neprospívá (jedno losování, rozhodnou zbylá)"; diary line 2737: "Pořadí učení samo rozdíl nevysvětluje." Raw: three draws and two widths agree for two steps (5.1). Correction: record the three-draw result.
5. Diary line 2715: "Síť s pamětí odvodí 99 až 100 % při každém počtu věcí, v každém losování, při obou šířkách."; lines 2724 to 2725: "síť s pamětí odvodí 99 až 100 % ve všech 18 bězích"; doc 17 line 33; doc 18 line 175: "s pamětí 99 až 100 %". Raw: `m_n2000_d64_w{0,1,2}` 94.8 / 94.4 / 96.6 (the diary's own table, line 2701). Correction: "99.3 to 100 % in 15 of 18; 94 to 97 % at 2,000 things and width 64".
6. Diary lines 2730 to 2732: "Síť bez paměti se na 95 % dostane jen při 2 000 věcech, a to až na samém konci …; od 5 000 věcí výš už ne." Raw: `r_n10000_d128_w0` 99.8 % (96.6 % at 36M); `s_n2000_d128_w2` 96.3 % at 24M.
7. Diary lines 2608 to 2610: "při 5 000 až 20 000 věcech na 62 až 92 %" and "tolik faktů se do sítě této velikosti nevejde". Raw: `f_n5000_d64_w0` 99.3 %, `_w1` 99.0 %; `f_n40000_d64_w0` curve 33.2, 45.5, 52.6 still rising.
8. doc 18 line 134 and README line 516: "G1b: čtyři kroky u dvou veřejných modelů." listed as not measured (source `docs/soupis.py` line 88); README line 677: "čtyři kroky ještě poběží". Raw: `R/g1b/h4/` holds ten finished runs (73.9 against 62.4 %); diary lines 935 to 937 and 947 report them.
9. README line 534: "Uložení faktů do vah sítě, která už odvozuje, jí odvozování přemaže (99,4 → 6,0 %)". The number is right (`x_c_w0.json`); the cause is not isolated: `x_c` runs with `memory=0`, so the record is also missing from the input, and its curve shows 6.4 / 7.3 % at 1.25M questions with 49 / 52 % of facts stored. Correction: "after facts-only training without the memory, deriving measured without the record is at guessing level; which of the two changes causes it was not separated".
10. README lines 608 to 609: "síť bez paměti síť s pamětí po dlouhém učení skoro dožene (G1d), takže přínos paměti je … ne v konečné přesnosti"; doc 18 line 176: "ne trvalá mez". Raw: gap at the ceiling 9.5 and 72.5 points for 10,000 facts, unsettled. Correction: "a permanent limit is neither confirmed nor excluded; nearly caught up only up to 2,000 random facts".
11. Diary line 488: "Přínos sítě je jinde: 1,7 MB místo tabulky a koeficient." Raw: the exact table is 1.26 MB, the network 1.723 MB plus the memory it reads (`R/g1b/f/facts_s*.csv`, column `megabytes`). The table is smaller and 9 points better.
12. doc 18 line 48 (R6): "o třetinu až polovinu méně chyb mezi odpověďmi" without the condition. Raw: only at 60 to 75 % answered; at 80 % 8 % fewer; from 85 % none or the reverse. README line 536 and diary lines 522 to 525 state it correctly.
13. Diary line 2706: "Podle C5 je ustálené jen losování 1 (tam vyšla)". The run is at 7.1 % with facts still being re-learned; by the later floor rule (12.5 %) it has not begun. By that rule 1 of the 10 "settled" runs remains.
14. README line 170 points to a row "Uvolní paměť síti místo na uvažování?" in chapter 6; no such row exists in the README.
15. Small ones: README line 534 and doc 17 line 33 "10 000 věcí: 19 %" (raw 18.9 / 18.7 / 12.5); diary line 2716 "7 až 19 %" (raw 7.0 to 21.6); doc 17 line 102 "5,8 až 9,1 %" (final G1d files 6.1 to 9.8); README line 677 "běží na kartách"; doc 17 statuses of U16 and U30 still "otevřené" on series that finished.

## 8. The external reviewer, section 7 (`adn/oponent/2027-01-02-posudek-cast-5.md`, lines 409 to 447)

| statement | verdict |
|---|---|
| G1d table, six rows, two worlds | confirmed, all twelve numbers |
| 24.4, 72.1, 85.2, 90.4 % after 48, 96, 144, 192M questions | confirmed (`r_c_w0_b1..b4.json`) |
| a large part of the difference is difficulty and length of training | confirmed (first block of G1d) |
| permanent displacement is not proven | confirmed (D1: 9.3 points) |
| none of the hardest runs without a memory met the settling condition | confirmed (`settled.log`, both draws) |
| "at least twice slower" must be tied to checkpoints and a target | confirmed and quantified: 1.0x to 7x or not reached |
| the saving must be measured in real card-hours including facts, memory building and search | cannot be checked: not measured; run seconds exist (memory 5,713 to 5,816 s for 2 blocks; 10,000 facts 9,802 to 9,870 s + 1,069 to 1,148 s for 4 blocks without reaching the target), but runs shared one card |
| Z17 in doc 18 wrongly says two draws until settled | confirmed (doc 18 line 86) |

## 9. What could not be checked

- The G12 half of "17 of 17" and the G12 numbers quoted in README line 534 ("13 to 72 %"): another series.
- Whether the changes in `net.py` between the G1b and G1c commits alter how the default network starts (the count of weights is equal; not read further).
- Why 4 steps are easier than 3 in the twins, and the cause of the order effects: no saved networks or per-question answers exist for G1c and G1d (only `.json`, `.log`, `.out`).
- The share of deleted true records in H8 (denominator not established).
- The two small trials named in 2.7: no files.

No fact in this report comes from memory; all numbers are from the files named.
