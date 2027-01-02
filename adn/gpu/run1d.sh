#!/bin/bash
# Series G1d on one rented card: is it how much there is to remember, or only slow learning?  (The opponent's review,
# part 2, of 1 January 2027; docs/15-adn-r-vyzkumna-vetev.md, chapter 19.)  Series G1c showed that a network which holds
# more facts in its weights derives worse, but its runs were still learning at the end and its rules changed with the
# number of things.  Here:
#   - the world has a generator of its own for every part (world2.py split=1): the rules are the same in every run of
#     one draw, whatever the number and the kind of the facts;
#   - the number of things stays the same and only how much there is to remember changes: facts that follow a simple
#     rule from the name (a), half of them random (b), all random (c), all random and kept in the memory (d);
#   - every run goes on in blocks until its deriving moves by less than 2 points between two blocks, or to a limit
#     of blocks (then it is written down as not settled);
#   - the other order: a network that learned the rules with the memory then stores the facts in its weights (x), and
#     after that learns both together (y); its deriving is measured all the way;
#   - the numbers of things of G1c (2 000, 5 000) once more with the same rules (n).
#
#   bash run1d.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G1D_SMALL=1: everything tiny, to try the script on a processor.
# By the name of the results folder: g1d does all three draws of the world; g1dw0, g1dw1, g1dw2 one draw each.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
if [ -n "${G1D_SMALL:-}" ]; then
  WORLDS="0"; N=600; SIDE="300"; RULES=12; D=32; Q=0.04; PER=60; BLOCKS=2
else
  WORLDS="0 1 2"; N=10000; SIDE="2000 5000"; RULES=200; D=64; Q=48; PER=2000; BLOCKS=4
fi
case "$(basename "$W")" in g1dw[0-9]) [ -n "${G1D_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c2-);; esac
echo "draws of the world here: $WORLDS"
say() { echo "$(date -u +%H:%M) $*"; }
run() { local name=$1; shift; [ -f $name.json ] || python $CODE/world2.py train $W $name "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }
last() { python -c "import json,sys; print(json.load(open(sys.argv[1] + '.json')).get('given_one_apart', -1))" $1 2> /dev/null || echo -1; }
# blocks of Q million questions, each from the network of the block before, until the deriving (the right values put
# in, pairs never asked) moves by less than 2 points between two blocks; NAME.settled says how it ended
FLOOR=12.5  # addendum 2 Jan 2027 04:15 UTC: deriving under twice the guessing level (16 values: 6.25 %) is 'not begun', never 'settled'
settle() { local name=$1 from=$2; shift 2; local before=-1 now b; rm -f $name.settled
  for b in $(seq 1 $BLOCKS); do
    run ${name}_b$b init=$from questions=$Q "$@"; [ -f ${name}_b$b.json ] || { echo "$name: block $b failed" > $name.settled; return; }
    now=$(last ${name}_b$b); from=${name}_b$b
    if [ $b -gt 1 ] && python -c "import sys; sys.exit(0 if abs($now - $before) < 2 and $now >= $FLOOR else 1)"; then echo "$name: settled after block $b ($before -> $now)" > $name.settled; return; fi
    before=$now
  done; echo "$name: NOT settled after $BLOCKS blocks (last $now)" > $name.settled; }
# 0. a trial of a few minutes: the facts alone (simple and random), the rules after them, the other order
say "start trial"
T="things=300 rules=12 d=32 split=1"
run trial_fa memory=0 mix_fact=1 mix_one=0 until=0.99 questions=0.03 plain=1 $T; run trial_ra memory=0 init=trial_fa questions=0.03 plain=1 $T
run trial_m memory=1 questions=0.03 $T; run trial_x memory=0 mix_fact=1 mix_one=0 until=0.99 questions=0.03 init=trial_m $T
if ls trial_fa.json trial_ra.json trial_m.json trial_x.json > /dev/null 2>&1 && grep -q given_one_apart trial_ra.json && grep -q given_one_apart trial_x.json; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi
# 1. the runs.  Names: f = the facts alone, r = the rules after them (no memory), g/m = with the memory, x = the facts
#    stored into a network that already derives, y = both together after that; a/b/c/d = the kind of facts, nK = K things
say "start runs"
for w in $WORLDS; do
  B="rules=$RULES d=$D world=$w split=1"; cap=$(python -c "print($N * $PER / 1e6)")
  for kind in a:1 b:0.5 c:0; do k=${kind%%:*}; P="things=$N plain=${kind##*:} $B"
    slot; ( run f_${k}_w$w memory=0 mix_fact=1 mix_one=0 until=0.99 questions=$cap $P; settle r_${k}_w$w f_${k}_w$w memory=0 $P ) &
  done
  P="things=$N plain=0 $B"
  slot; ( run g_d_w$w memory=1 mix_fact=1 mix_one=0 until=0.99 questions=1 $P; run m_d_w${w}_b1 memory=1 init=g_d_w$w questions=$Q $P
          ( run x_c_w$w memory=0 mix_fact=1 mix_one=0 until=0.99 questions=$cap init=m_d_w${w}_b1 $P; settle y_c_w$w x_c_w$w memory=0 $P ) &
          settle m_d_w$w g_d_w$w memory=1 $P; wait ) &
  for n in $SIDE; do P="things=$n plain=0 $B"; capn=$(python -c "print($n * $PER / 1e6)")
    slot; ( run f_n${n}_w$w memory=0 mix_fact=1 mix_one=0 until=0.99 questions=$capn $P; settle r_n${n}_w$w f_n${n}_w$w memory=0 $P ) &
  done
done; wait
for w in $WORLDS; do
  names=$(ls *_w${w}.json *_w${w}_b?.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table $W given_w${w}.csv $names > given_w${w}.out 2>&1
done
cat *.settled > settled.log 2> /dev/null
touch runs.done; say "done runs"
echo "=== G1D RESULTS BEGIN ==="; cat settled.log; for f in given_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G1D RESULTS END ==="
say "series finished"
