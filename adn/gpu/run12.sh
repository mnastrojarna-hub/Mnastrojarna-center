#!/bin/bash
# Series G12 on one rented card: how coarse may the weights be when the network need not hold the facts
# (docs/15-adn-r-vyzkumna-vetev.md, chapter 20; the opponent's main axis).  The world of rules with separate
# generators (the same rules in every run of a draw), networks trained from nothing with coarse weights from the
# first step: every weight is one of K values of a table shared by the whole network, with a scale per row
# (net.py group=1 codes=K; K = 16, 4, 2 is 4, 2, 1 bits a weight; x = exact, 16 bits).
#   m = the facts lie in the memory;  r = no memory: the network first stores the facts in its weights (f, until it
#   knows 99 % of them, or to a limit), then learns the rules.
# Every run goes on in blocks until its deriving moves by less than 2 points between two blocks, or to a limit.
#
#   bash run12.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when finished and is skipped when that file exists.  G12_SMALL=1: everything tiny.
# By the name of the results folder: g12 does all three draws of the world; g12w0, g12w1, g12w2 one draw each.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
declare -A FORM=( [x]="" [4]="group=1 codes=16" [2]="group=1 codes=4" [1]="group=1 codes=2" )
if [ -n "${G12_SMALL:-}" ]; then
  WORLDS="0"; RULES=12; D=32; Q=0.03; PER=60; BLOCKS=2; PLAN="600:x,2 300:x,1"
else
  WORLDS="0 1 2"; RULES=200; D=64; Q=32; PER=2000; BLOCKS=4; PLAN="5000:x,4,2,1 2000:x,2,1"
fi
case "$(basename "$W")" in g12w[0-9]) [ -n "${G12_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c3-);; esac
echo "draws of the world here: $WORLDS"
say() { echo "$(date -u +%H:%M) $*"; }
run() { local name=$1; shift; [ -f $name.json ] || python $CODE/world2.py train $W $name "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }
last() { python -c "import json,sys; print(json.load(open(sys.argv[1] + '.json')).get('given_one_apart', -1))" $1 2> /dev/null || echo -1; }
FLOOR=12.5  # addendum 2 Jan 2027 04:15 UTC: deriving under twice the guessing level (16 values: 6.25 %) is 'not begun', never 'settled'
settle() { local name=$1 from=$2; shift 2; local before=-1 now b; rm -f $name.settled
  for b in $(seq 1 $BLOCKS); do
    run ${name}_b$b init=$from questions=$Q "$@"; [ -f ${name}_b$b.json ] || { echo "$name: block $b failed" > $name.settled; return; }
    now=$(last ${name}_b$b); from=${name}_b$b
    if [ $b -gt 1 ] && python -c "import sys; sys.exit(0 if abs($now - $before) < 2 and $now >= $FLOOR else 1)"; then echo "$name: settled after block $b ($before -> $now)" > $name.settled; return; fi
    before=$now
  done; echo "$name: NOT settled after $BLOCKS blocks (last $now)" > $name.settled; }
# 0. a trial of a few minutes: coarse weights with the memory, the facts into coarse weights, the rules after them
say "start trial"
T="things=300 rules=12 d=32 split=1"
run trial_m memory=1 questions=0.03 ${FORM[2]} $T; run trial_f memory=0 mix_fact=1 mix_one=0 until=0.99 questions=0.03 ${FORM[2]} $T
run trial_r memory=0 init=trial_f questions=0.03 ${FORM[2]} $T; run trial_x memory=1 questions=0.03 $T
if ls trial_m.json trial_f.json trial_r.json trial_x.json > /dev/null 2>&1 && python -c "
import json, sys; m, x = (json.load(open(f'trial_{n}.json'))['megabytes'] for n in 'mx'); sys.exit(0 if m < 0.5 * x else 1)"; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi
# 1. the runs, the coarse ones of the larger world first (they are the slowest)
say "start runs"
for w in $WORLDS; do
  for item in $PLAN; do n=${item%%:*}; cap=$(python -c "print($n * $PER / 1e6)")
    for b in $(echo ${item##*:} | tr ',' '\n' | tac); do P="things=$n rules=$RULES d=$D world=$w split=1 ${FORM[$b]}"
      slot; ( run g_n${n}_b${b}_w$w memory=1 mix_fact=1 mix_one=0 until=0.99 questions=1 $P; settle m_n${n}_b${b}_w$w g_n${n}_b${b}_w$w memory=1 $P ) &
      slot; ( run f_n${n}_b${b}_w$w memory=0 mix_fact=1 mix_one=0 until=0.99 questions=$cap $P; settle r_n${n}_b${b}_w$w f_n${n}_b${b}_w$w memory=0 $P ) &
    done
  done
done; wait
for w in $WORLDS; do
  names=$(ls *_w${w}.json *_w${w}_b?.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table $W bits_w${w}.csv $names > bits_w${w}.out 2>&1
done
cat *.settled > settled.log 2> /dev/null
touch runs.done; say "done runs"
echo "=== G12 RESULTS BEGIN ==="; cat settled.log; for f in bits_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G12 RESULTS END ==="
say "series finished"
