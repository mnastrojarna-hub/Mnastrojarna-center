#!/bin/bash
# Series G3a on one rented card: the chessboard in the world of rules.  The weights of the network are not free numbers:
# they are cut into groups, and every group is the sum of entries of a table of numbers, addressed by the group.  Every
# entry is stored once and used wherever a group points to it.  The table, the addresses and the network are learned
# together from the first step (net.py: group, codes, parts, shared).  docs/15-adn-r-vyzkumna-vetev.md, chapter 11.
#
#   bash run3a.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G3A_SMALL=1: everything tiny, to try the script on a processor.
# On several machines at once, by the name of the results folder: g3a does all three draws of the world; g3aw0, g3aw1,
# g3aw2 one draw each (the runs do not depend on each other).
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W/big $W/small; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# the count of processors is read before OMP_NUM_THREADS is set: nproc obeys that variable and would answer 1
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1

# The forms of the weights.  Bits a weight = lists * log2(entries) / group.
#   c2     groups of 4 weights, one list of 256 entries, ONE table for the whole network     2 bits     (the owner's form)
#   c2own  the same with a table of its own for every matrix                                  2 bits     (as the found works do it)
#   c2s    groups of 8 weights, the sum of one entry from each of two lists of 256           2 bits     (combinations of entries)
#   c1     groups of 8 weights, one list of 256 entries, one table                            1 bit
#   t3     every weight one of three learned values (the known form of coarse weights)       1.58 bits  (for comparison)
#   exact  free numbers, 16 bits each
declare -A FORM=( [c2]="group=4 codes=256" [c2own]="group=4 codes=256 shared=0" [c2s]="group=8 codes=256 parts=2" [c1]="group=8 codes=256" [t3]="group=1 codes=3" [exact]="" )

if [ -n "${G3A_SMALL:-}" ]; then
  WORLDS="0"; WIDE="32"; MID="32"; NARROW="24"; Q=0.1; BIG="things=2000 rules=20"; QS=0.1; LONG=0.2; LONGD=32
else
  WORLDS="0 1 2"; WIDE="64 80 96 128 192"; MID="64 96"; NARROW="24 32 48 64"; Q=32; BIG=""; QS=6; LONG=96; LONGD=128
fi
case "$(basename "$W")" in g3aw[0-9]) [ -n "${G3A_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c2-);; esac
echo "draws of the world here: $WORLDS"

say() { echo "$(date -u +%H:%M) $*"; }
# one run in the background, at most $JOBS at once; a run that fails is reported and the series goes on
go() { local out=$1 name=$2; shift 2; [ -f $out/$name.json ] && return
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done
  ( "$@" > $out/$name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -1 $out/$name.out | cut -c1-200)" ) & }

# 0. a trial of a few minutes: one tiny run of the exact network and one of each form of the chessboard
say "start trial"
for f in exact c2 c2own c2s t3; do
  [ -f trial_$f.json ] || python $CODE/world2.py train $W trial_$f things=2000 rules=20 questions=0.05 d=32 ${FORM[$f]} > trial_$f.out 2>&1
done
if ls trial_exact.json trial_c2.json trial_c2own.json trial_c2s.json trial_t3.json > /dev/null 2>&1; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi

# 1. the large world of rules with the memory (60 000 things, 200 rules), as in the series G1b, whose exact networks
#    are the comparison: the three main forms at five widths, the two side forms at two widths
say "start big"
for w in $WORLDS; do
  # beside them, the exact network of the series G1b trained three times longer (the limit N3b of chapter 6: does the
  # network with the memory learn two rules one after another when it is given the time?); started first, it is the longest
  go big long_d${LONGD}_w${w} python $CODE/world2.py train big long_d${LONGD}_w${w} memory=1 d=$LONGD world=$w questions=$LONG $BIG
  for d in $WIDE; do for f in c2 c1 t3; do
    go big ${f}_d${d}_w${w} python $CODE/world2.py train big ${f}_d${d}_w${w} memory=1 d=$d world=$w questions=$Q ${FORM[$f]} $BIG
  done; done
  for d in $MID; do for f in c2own c2s; do
    go big ${f}_d${d}_w${w} python $CODE/world2.py train big ${f}_d${d}_w${w} memory=1 d=$d world=$w questions=$Q ${FORM[$f]} $BIG
  done; done
done; wait
for w in $WORLDS; do
  names=$(cd big && ls *_w${w}.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table big chess_w${w}.csv $names > chess_w${w}.out 2>&1
done
touch big.done; say "done big"

# 2. the small world (2 000 things, 20 rules), where a network without the memory has the time to learn the facts:
#    does the chessboard take more from a network that must hold the facts in its weights than from one that is given them?
say "start small"
for w in $WORLDS; do for d in $NARROW; do for m in 1 0; do for f in exact c2 c1; do
  go small ${f}_d${d}_m${m}_w${w} python $CODE/world2.py train small ${f}_d${d}_m${m}_w${w} memory=$m d=$d world=$w questions=$QS things=2000 rules=20 ${FORM[$f]}
done; done; done; done; wait
for w in $WORLDS; do
  names=$(cd small && ls *_w${w}.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table small small_w${w}.csv $names > small_w${w}.out 2>&1
done
touch small.done; say "done small"

echo "=== G3A RESULTS BEGIN ==="; for f in chess_w?.csv small_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G3A RESULTS END ==="
say "series finished"
