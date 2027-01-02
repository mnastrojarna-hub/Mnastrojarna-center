#!/bin/bash
# Series G17 on one rented card: a weight with several values by the kind of question (the owner's first idea, in its
# trained form; docs/15-adn-r-vyzkumna-vetev.md, chapter 18).  The stored weights stay one; K learned sets of
# coefficients for the columns of the two matrices of the middle layer give every stored weight K effective values
# (net.py sets=K).  The set is chosen by a small learned pointer in every block (e), once by the first block (f), or it
# is given by the memory cell that was read = the area of the rule (c); s mixes the sets softly.  Compared with plain
# networks of several widths (p: the curve megabytes -> deriving), with full sets of neurons (u: parts picked by a
# pointer), and in a world without kinds of question (z).  The world: rules in 8 areas, the facts in the memory.
# Every run goes on in blocks until its deriving moves by less than 2 points between two blocks, or to a limit.
#
#   bash run17.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when finished and is skipped when that file exists.  G17_SMALL=1: everything tiny.
# By the name of the results folder: g17 does all three draws of the world; g17w0, g17w1, g17w2 one draw each.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
if [ -n "${G17_SMALL:-}" ]; then
  WORLDS="0"; N=400; RULES=16; A=4; Q=0.03; BLOCKS=2; PLAIN="24 32"; AT="32"; SETS="4"; MANY="4"
else
  WORLDS="0 1 2"; N=20000; RULES=200; A=8; Q=32; BLOCKS=4; PLAIN="64 48 40 32 24"; AT="32 40"; SETS="4 16 64"; MANY="16"
fi
case "$(basename "$W")" in g17w[0-9]) [ -n "${G17_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c3-);; esac
echo "draws of the world here: $WORLDS"
say() { echo "$(date -u +%H:%M) $*"; }
run() { local name=$1; shift; [ -f $name.json ] || python $CODE/world2.py train $W $name "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }
last() { python -c "import json,sys; print(json.load(open(sys.argv[1] + '.json')).get('given_one_apart', -1))" $1 2> /dev/null || echo -1; }
FLOOR=12.5  # addendum 2 Jan 2027 04:15 UTC: deriving under twice the guessing level (16 values: 6.25 %) is 'not begun', never 'settled'
settle() { local name=$1; shift; local before=-1 now b from=""; rm -f $name.settled
  for b in $(seq 1 $BLOCKS); do
    run ${name}_b$b ${from:+init=$from} questions=$Q "$@"; [ -f ${name}_b$b.json ] || { echo "$name: block $b failed" > $name.settled; return; }
    now=$(last ${name}_b$b); from=${name}_b$b
    if [ $b -gt 1 ] && python -c "import sys; sys.exit(0 if abs($now - $before) < 2 and $now >= $FLOOR else 1)"; then echo "$name: settled after block $b ($before -> $now)" > $name.settled; return; fi
    before=$now
  done; echo "$name: NOT settled after $BLOCKS blocks (last $now)" > $name.settled; }
# 0. a trial of a few minutes: one tiny run of every form
say "start trial"
T="things=300 rules=16 d=32 split=1 areas=4 memory=1 questions=0.03 even=0.01"
run trial_p $T; run trial_e sets=4 $T; run trial_f sets=4 set_by=first $T; run trial_c sets=4 set_by=cell $T; run trial_s sets=4 set_soft=1 $T; run trial_u groups=4 active=2 hidden=256 $T
if ls trial_p.json trial_e.json trial_f.json trial_c.json trial_s.json trial_u.json > /dev/null 2>&1 && grep -q sets_follow_areas_0 trial_e.json; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi
# 1. the runs, the widest first
say "start runs"
for w in $WORLDS; do
  B="things=$N rules=$RULES world=$w split=1 memory=1 even=0.01"; K="$B areas=$A"
  for d in $PLAIN; do slot; settle p_d${d}_w$w d=$d $K & done
  for d in $AT; do
    slot; settle c_d${d}_w$w d=$d sets=$A set_by=cell $K &
    for k in $SETS; do [ $d = ${AT%% *} ] || [ $k = $MANY ] || continue
      slot; settle e_d${d}_k${k}_w$w d=$d sets=$k $K &
      [ $d = ${AT%% *} ] && { slot; settle f_d${d}_k${k}_w$w d=$d sets=$k set_by=first $K & }
    done
  done
  d=${AT%% *}
  slot; settle s_d${d}_k${MANY}_w$w d=$d sets=$MANY set_soft=1 $K &
  slot; settle zp_d${d}_w$w d=$d $B &
  slot; settle ze_d${d}_k${MANY}_w$w d=$d sets=$MANY $B &
  for g in 8 16; do slot; settle u_d${d}_g${g}_w$w d=$d groups=$g active=2 hidden=$(( g * 2 * d )) $K & done
done; wait
for w in $WORLDS; do
  names=$(ls *_w${w}_b?.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table $W sets_w${w}.csv $names > sets_w${w}.out 2>&1
done
cat *.settled > settled.log 2> /dev/null
touch runs.done; say "done runs"
echo "=== G17 RESULTS BEGIN ==="; cat settled.log; for f in sets_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G17 RESULTS END ==="
say "series finished"
