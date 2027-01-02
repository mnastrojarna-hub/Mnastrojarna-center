#!/bin/bash
# Series G3b on one rented card: HOW MANY TABLE ENTRIES TO SUM INTO A WEIGHT (the owner, 1 January 2027: a weight that is
# the sum of 2, 6 or 20 entries of the table is the key way the chessboard scales).  The world of rules with the memory,
# as in the series G3a and G1b; the table, the addresses and the network are learned together from the first step.
# docs/15-adn-r-vyzkumna-vetev.md, chapter 11 (the limits P1-P5 were written before the first run).
#
#   bash run3b.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G3B_SMALL=1: everything tiny, to try the script on a processor.
# By the name of the results folder: g3b does all three draws of the world; g3bw0, g3bw1, g3bw2 one draw each.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W/big; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# the count of processors is read before OMP_NUM_THREADS is set: nproc obeys that variable and would answer 1
# at most 12 runs side by side (the networks are small, a run is held back by its one processor, not by the card)
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 12 ? 12 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1

# The forms.  A group of 8 weights is the sum of N entries, one from each of N lists.  Bits a weight = N * log2(entries) / 8.
#   s2 s4 s6 s8 s12 s20   N = 2, 4, 6, 8, 12, 20 lists of 16 entries     1, 2, 3, 4, 6, 10 bits   (the scale: more entries summed, finer weights)
#   m8, m16               8 lists of 4 entries, 16 lists of 2 entries    2 bits                   (the same bits as s4: many small lists or few large ones?)
#   late4, late2          an exact network turned to 16 or 4 values of a weight in the last 0.05 % of the training
#                                                                        4 and 2 bits             (what a conversion after the training gives; the comparison the opponent asked for)
#   s8h, s4h              s8 and s4 with the table switched on after the first half of the training (exact before)
#                                                                        4 and 2 bits             (the table switched on after a part of the training: not closed by the series G3a)
# Two of 256 entries (2 bits) is the form c2s of the series G3a; the exact networks are those of the series G1b.
#
# Added on 2 January 2027, 00:25 UTC, before any run of a summed form was read (the limits P5b, P6, P7 of chapter 11):
#   - the series G3a showed that a network with the chessboard was still learning at the end of 32 million questions, so
#     every form of the first width is taken on in blocks of the same length (each from the finished network of the
#     block before, each with its own plan of the learning rate) until the main number moves by less than 2 points;
#   - the opponent's addendum to P5: the converted network (late4, late2) is trained on with the table for 1 % and 5 %
#     of the training, at the full rate and at a third of it (runs NAME_r1, _r5, _r1s, _r5s);
#   - the second width starts only when a place is free: a settled answer at one width goes before two unsettled ones.
declare -A FORM=( [s2]="group=8 codes=16 parts=2" [s4]="group=8 codes=16 parts=4" [s6]="group=8 codes=16 parts=6" [s8]="group=8 codes=16 parts=8"
                  [s12]="group=8 codes=16 parts=12" [s20]="group=8 codes=16 parts=20" [m8]="group=8 codes=4 parts=8" [m16]="group=8 codes=2 parts=16"
                  [late4]="group=1 codes=16 table_start=0.9995" [late2]="group=1 codes=4 table_start=0.9995"
                  [s8h]="group=8 codes=16 parts=8 table_start=0.5" [s4h]="group=8 codes=16 parts=4 table_start=0.5" )
MAIN=${MAIN:-"s8 s4 s12 s6 s20 s2 late4 late2"}; SIDE=${SIDE:-"s8h s4h m8 m16"}   # eight runs side by side: one width of the main forms is one wave
BLOCKS=${BLOCKS:-3}; SLOW=0.00067   # at most so many blocks for a form; a third of the usual learning rate (2e-3)

if [ -n "${G3B_SMALL:-}" ]; then WORLDS="0"; WIDE="32"; Q=${Q:-0.1}; BIG="things=2000 rules=20"
else WORLDS="0 1 2"; WIDE="96 64"; Q=32; BIG=""; fi
case "$(basename "$W")" in g3bw[0-9]) [ -n "${G3B_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c2-);; esac
echo "draws of the world here: $WORLDS"

say() { echo "$(date -u +%H:%M) $*"; }
# 0. a trial of a few minutes: one tiny run of four of the forms (few lists, many lists, lists of two entries, the late conversion)
say "start trial"
for f in s4 s20 m16 late4; do
  [ -f trial_$f.json ] || python $CODE/world2.py train $W trial_$f things=2000 rules=20 questions=0.05 d=32 ${FORM[$f]} > trial_$f.out 2>&1
done
if ls trial_s4.json trial_s20.json trial_m16.json trial_late4.json > /dev/null 2>&1; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi

# one run in the front; a finished run is skipped, a failed one is reported
one() { local name=$1; shift; [ -f big/$name.json ] && return 0
  python $CODE/world2.py train big $name "$@" > big/$name.out 2>&1 || { echo "$(date -u +%H:%M) FAILED $name: $(tail -1 big/$name.out | cut -c1-200)"; return 1; }; }
last() { python -c "import json,sys; print(json.load(open(sys.argv[1]))['right_one_apart'])" big/$1.json 2> /dev/null || echo -1; }
# a form at one width: the run of the plan (block 1), then further blocks of the same length, each from the finished
# network of the block before, until the share derived right moves by less than 2 points or $BLOCKS blocks are done
chain() { local f=$1 d=$2 w=$3 name=${1}_d${2}_w${3} before now b from r l
  local K="memory=1 d=$d world=$w ${FORM[$f]} $BIG"
  one $name questions=$Q $K || return
  case $f in late*) for r in 1 5; do for l in "" s; do   # the converted network trained on with the table
    one ${name}_r$r$l init=$name questions=$(python -c "print(round($Q * $r / 100, 4))") ${l:+lr=$SLOW} $K
  done; done;; esac
  before=$(last $name); from=$name
  for b in $(seq 2 $BLOCKS); do
    one ${name}_b$b init=$from questions=$Q $K || { echo "$name: block $b failed" > big/$name.settled; return; }
    now=$(last ${name}_b$b); from=${name}_b$b
    if python -c "import sys; sys.exit(0 if abs($now - $before) < 2 else 1)"; then echo "$name: settled after block $b ($before -> $now)" > big/$name.settled; return; fi
    before=$now
  done; echo "$name: NOT settled after $BLOCKS blocks (last $now)" > big/$name.settled; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }

# 1. the large world of rules with the memory (60 000 things, 200 rules), as in the series G1b and G3a.
#    The first width: every form to its settled state; the second width takes the places as they get free.
say "start big"
for w in $WORLDS; do
  for d in $WIDE; do for f in $MAIN $SIDE; do slot; chain $f $d $w & done; done
done; wait
cat big/*.settled > settled.log 2> /dev/null
for w in $WORLDS; do
  names=$(cd big && ls *_w${w}.json *_w${w}_*.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table big sum_w${w}.csv $names > sum_w${w}.out 2>&1
done
touch big.done; say "done big"

echo "=== G3B RESULTS BEGIN ==="; for f in sum_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G3B RESULTS END ==="
say "series finished"
