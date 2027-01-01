#!/bin/bash
# Series G1c on one rented card: is it the facts, or the deriving?  (The opponent's proposal of 1 January 2027;
# docs/15-adn-r-vyzkumna-vetev.md, chapter 13.)  In the world of rules a network without the memory derived far worse
# than the same network with the memory.  Here the two abilities are taken apart:
#   - every network is also asked with the right properties put in place of what it wrote (world2.py: given, step2),
#     so the deriving is measured by itself;
#   - the number of things whose facts the network without the memory must hold in its weights grows from 2 000 to
#     60 000 at the same size of the network and the same 200 rules;
#   - the network without the memory first learns the facts alone (until it answers 99 % of them, or a limit of 2 000
#     questions a thing), and only then the rules, with the facts still asked so that forgetting shows.
#
#   bash run1c.sh WORK_DIR        (world2.py and net.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G1C_SMALL=1: everything tiny, to try the script on a processor.
# On several machines at once, by the name of the results folder: g1c does all three draws of the world; g1cw0, g1cw1,
# g1cw2 one draw each (the runs do not depend on each other).
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import pandas" 2> /dev/null || python -m pip install -q -U pandas || python -m pip install -q -U --break-system-packages pandas
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# the count of processors is read before OMP_NUM_THREADS is set: nproc obeys that variable and would answer 1
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1

if [ -n "${G1C_SMALL:-}" ]; then
  WORLDS="0"; WIDTHS="32"; LOADS="500 2000"; WITH="500 2000"; RULES=20; Q=0.1; PER=100
else
  WORLDS="0 1 2"; WIDTHS="64 128"; LOADS="60000 40000 20000 10000 5000 2000"; WITH="60000 20000 2000"; RULES=200; Q=48; PER=2000
fi
case "$(basename "$W")" in g1cw[0-9]) [ -n "${G1C_SMALL:-}" ] || WORLDS=$(basename "$W" | tr -dc 0-9 | cut -c2-);; esac
echo "draws of the world here: $WORLDS"

say() { echo "$(date -u +%H:%M) $*"; }
run() { local name=$1; shift; [ -f $name.json ] || python $CODE/world2.py train $W $name "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }

# 0. a trial of a few minutes: the facts alone, the rules from that network, and a network with the memory
say "start trial"
T="things=500 rules=20 d=32"
run trial_f memory=0 mix_fact=1 mix_one=0 until=0.99 questions=0.05 $T; run trial_r memory=0 init=trial_f questions=0.05 $T; run trial_m memory=1 questions=0.05 $T
if ls trial_f.json trial_r.json trial_m.json > /dev/null 2>&1 && grep -q given_one_apart trial_r.json; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi

# 1. the runs; the longest first.  Names: f = the facts alone, r = the rules after them (no memory), m = with the memory
#    (the same protocol: its facts phase ends at once, the record shows them), s = no memory and everything from the first step
say "start runs"
for w in $WORLDS; do for d in $WIDTHS; do
  for n in $LOADS; do
    cap=$(python -c "print($n * $PER / 1e6)"); B="things=$n rules=$RULES d=$d world=$w"
    slot; ( run f_n${n}_d${d}_w${w} memory=0 mix_fact=1 mix_one=0 until=0.99 questions=$cap $B; run r_n${n}_d${d}_w${w} memory=0 init=f_n${n}_d${d}_w${w} questions=$Q $B ) &
  done
  for n in $WITH; do B="things=$n rules=$RULES d=$d world=$w"
    slot; ( run g_n${n}_d${d}_w${w} memory=1 mix_fact=1 mix_one=0 until=0.99 questions=1 $B; run m_n${n}_d${d}_w${w} memory=1 init=g_n${n}_d${d}_w${w} questions=$Q $B ) &
  done
  n=$(echo $LOADS | tr ' ' '\n' | tail -n 1); slot; run s_n${n}_d${d}_w${w} memory=0 questions=$Q things=$n rules=$RULES d=$d world=$w &
done; done; wait
for w in $WORLDS; do
  names=$(ls *_w${w}.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table $W given_w${w}.csv $names > given_w${w}.out 2>&1
done
touch runs.done; say "done runs"
echo "=== G1C RESULTS BEGIN ==="; for f in given_w?.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G1C RESULTS END ==="
say "series finished"
