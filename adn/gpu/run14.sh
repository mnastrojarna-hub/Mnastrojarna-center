#!/bin/bash
# Series G14 on one rented card: A PYRAMID OF PARTS BY AREA THAT GROWS BY FILL (the owner, 1 January 2027).
# The world of rules with the memory; the rules are sorted into areas of uneven size.  The middle layer of the network
# is made of parts (groups of neurons with a pointer); the number of parts computed is drawn at random in the training
# and chosen by the certainty at the answer.  docs/15-adn-r-vyzkumna-vetev.md, chapter 16.
#
#   bash run14.sh WORK_DIR        (world3.py, world2.py, net.py and pyramid_records.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G14_SMALL=1: everything tiny, to try the script on a processor.
# By the name of the results folder: g14 does all three draws of the world; g14w0, g14w1, g14w2 one draw each.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# the count of processors is read before OMP_NUM_THREADS is set: nproc obeys that variable and would answer 1
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1

# Q: million questions of a whole training.  A: the areas of the growth parts.  BASE: the world and the size of one part.
if [ -n "${G14_SMALL:-}" ]; then WORLDS="0"; Q=0.08; BASE="things=1000 d=32 part=16"; WIDE="4 8"; A=8
else WORLDS="0 1 2 3 4"; Q=32; BASE="things=20000 d=64 part=16"; WIDE="4 16 64"; A=16; fi
case "$(basename "$W")" in g14w[0-9]) [ -n "${G14_SMALL:-}" ] || WORLDS=$(basename "$W" | sed "s/.*w//");; esac
echo "draws of the world here: $WORLDS"
half=$(python -c "print($Q / 2)"); quarter=$(python -c "print($Q / 4)"); rest=$(python -c "print($Q * 3 / 4)")

say() { echo "$(date -u +%H:%M) $*"; }
one() { local name=$1; shift; [ -f $name.json ] || python $CODE/world3.py "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }

# 0. a trial of a few minutes: a tiny network, its growth by the rule with the old parts locked, and the table
say "start trial"
T="things=500 rules=16 areas=4 fresh=1 d=32 groups=4 part=16"
one trial_base train $W trial_base $T questions=0.05; one trial_rule grow $W trial_rule trial_base how=rule add=2 phase=new questions=0.03; one trial_back grow $W trial_back trial_base how=usage add=2 phase=new replay=0.5 questions=0.03
if ls trial_base.json trial_rule.json trial_back.json > /dev/null 2>&1 && grep -q right_one_new trial_back.json; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi

say "start runs"
for w in $WORLDS; do
  # 1. breadth: 4, 16 and 64 areas, one part an area, a part of the same size; six rules an area on average
  for a in $WIDE; do
    # more than 256 rules need a bigger vocabulary (WORLD_MAXRULES); the runs with fewer keep the layout they always had
    slot; WORLD_MAXRULES=$(( 6 * a > 256 ? 512 : 256 )) one b_a${a}_w${w} train $W b_a${a}_w${w} $BASE areas=$a rules=$((6 * a)) groups=$a questions=$Q world=$w &
  done
  # 2. growth when the network is too small for its world: $A areas, a quarter of the parts, then as many parts again
  #    in three ways with all the old locked; beside them: no growth, growth with nothing locked, the final size from the start
  C="$BASE areas=$A rules=$((6 * A)) world=$w"; g=$((A / 4))
  slot; ( one c_base_w${w} train $W c_base_w${w} $C groups=$g questions=$half
          for how in rule usage random double; do one c_${how}_w${w} grow $W c_${how}_w${w} c_base_w${w} how=$how add=$g lock=1 questions=$half & done
          one c_none_w${w} grow $W c_none_w${w} c_base_w${w} add=0 lock=0 questions=$half &
          one c_free_w${w} grow $W c_free_w${w} c_base_w${w} how=rule add=$g lock=0 questions=$half & wait ) &
  slot; one c_whole_w${w} train $W c_whole_w${w} $C groups=$((2 * g)) questions=$Q &
  # 3. new areas: a quarter of the areas comes after the training; parts are added by the rule or at random with the old
  #    locked; beside them: the whole network tuned on the new areas (with and without new parts), all areas from the start
  N="$BASE areas=$A rules=$((6 * A)) fresh=$((A / 4)) world=$w"; g=$((A / 2)); add=$((A / 4))
  slot; ( one n_base_w${w} train $W n_base_w${w} $N groups=$g phase=old questions=$half
          for how in rule random; do one n_${how}_w${w} grow $W n_${how}_w${w} n_base_w${w} how=$how add=$add lock=1 phase=new questions=$quarter & done
          # the same with half of the questions from the old areas (replay): the old parts locked, the old routing kept
          for how in rule usage random; do one n_${how}r_w${w} grow $W n_${how}r_w${w} n_base_w${w} how=$how add=$add lock=1 phase=new replay=0.5 questions=$quarter & done
          one n_tuner_w${w} grow $W n_tuner_w${w} n_base_w${w} add=0 lock=0 phase=new replay=0.5 questions=$quarter &
          one n_tune_w${w} grow $W n_tune_w${w} n_base_w${w} add=0 lock=0 phase=new questions=$quarter &
          one n_free_w${w} grow $W n_free_w${w} n_base_w${w} how=rule add=$add lock=0 phase=new questions=$quarter & wait ) &
  slot; one n_whole_w${w} train $W n_whole_w${w} $N groups=$((g + add)) phase=all questions=$rest &
done; wait
python $CODE/world3.py table $W sum.csv > sum.out 2>&1
touch runs.done; say "done runs"

echo "=== G14 RESULTS BEGIN ==="; cat sum.csv 2> /dev/null; echo "=== G14 RESULTS END ==="
say "series finished"
