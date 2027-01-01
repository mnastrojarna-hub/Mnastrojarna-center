#!/bin/bash
# Series G1b on one rented card: the world of rules in depth and on several draws, the two public models of the
# same size (one pre-trained with a memory of facts, one without), and our two findings of the world of facts
# repeated on three orders of training.  docs/15-adn-r-vyzkumna-vetev.md, chapters 3, 4, 6.
#
#   bash run2.sh WORK_DIR        (world.py, world2.py, net.py and twins.py lie next to this script)
#
# Every run writes NAME.json when it is finished and is skipped when that file exists, so the script can be started
# again after a stop.  G1B_SMALL=1: everything tiny, to try the script on a processor.
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W/w1 $W/w2; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
NEED='transformers>=4.45 pandas sentencepiece protobuf huggingface_hub accelerate'
python -c "import transformers, pandas" 2> /dev/null || python -m pip install -q -U $NEED || python -m pip install -q -U --break-system-packages $NEED
python -c "import sentencepiece" 2> /dev/null || python -m pip install -q sentencepiece protobuf 2> /dev/null || python -m pip install -q --break-system-packages sentencepiece protobuf 2> /dev/null || true
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# the count of processors is read before OMP_NUM_THREADS is set: nproc obeys that variable and would answer 1
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-$(( CORES > 8 ? 8 : (CORES < 2 ? 2 : CORES) ))}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false

if [ -n "${G1B_SMALL:-}" ]; then
  WORLDS="0"; SIZES="24 32"; Q2=0.2; W2="things=2000 rules=20"; SEEDS="0"; Q1=0.2; W1="main=300 middle=300 side=2000 new=300"
  TWINS=${TWINS:-}; TW="steps=4 batch=2 test=50"; TWSEEDS="0"; HOPS="2"
else
  WORLDS="0 1 2"; SIZES="24 32 48 64 96 128"; Q2=32; W2=""; SEEDS="0 1 2"; Q1=8; W1="main=5000 middle=5000 side=200000 new=5000"
  # the pair with 382 million weights can be downloaded by anyone; of the smaller pair, the model with the memory needs a login
  TWINS="kilian-group/Standard-llama2-382M kilian-group/LMLM-llama2-382M"; TW=""; TWSEEDS="0 1 2 3 4"; HOPS="2 3 4"
fi

# On several machines at once, by the name of the results folder: g1b does everything; g1bh2, g1bh3, g1bh4 only the two
# public models on questions of that many steps; g1bf only the world of facts.  (The steps do not depend on each other.)
case "$(basename "$W")" in g1bh[234]) ONLY=twins; [ -n "${G1B_SMALL:-}" ] || HOPS=$(basename "$W" | tr -dc 0-9 | cut -c2-);; g1bf) ONLY=facts;; *) ONLY="";; esac
on() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }
echo "steps here: ${ONLY:-all}; the two public models on questions of $HOPS steps"

say() { echo "$(date -u +%H:%M) $*"; }
# one run in the background, at most $JOBS at once; a run that fails is reported and the series goes on
go() { local out=$1 name=$2; shift 2; [ -f $out/$name.json ] && return
  while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done
  ( "$@" > $out/$name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -1 $out/$name.out | cut -c1-200)" ) & }

# 0. a two-minute trial: one tiny run of each script on this machine
say "start trial"
[ -f trial2.json ] || python $CODE/world2.py train $W trial2 things=2000 rules=20 questions=0.1 d=32 > trial2.out 2>&1
[ -f trial1.json ] || python $CODE/world.py train $W trial1 main=300 middle=300 side=2000 new=300 questions=0.1 > trial1.out 2>&1
if [ -f trial1.json ] && [ -f trial2.json ]; then say "trial passed"; else say "TRIAL FAILED - nothing else was started"; tail -5 trial1.out trial2.out; exit 1; fi

# 1. the world of rules (new element 4): six sizes, with and without the memory, three draws of the world; then the
#    same with a memory that cannot be trusted (half of the records are guesses)
if on rules; then
say "start rules"
for w in $WORLDS; do for d in $SIZES; do
  for m in 1 0; do go w2 a_d${d}_m${m}_w${w} python $CODE/world2.py train w2 a_d${d}_m${m}_w${w} memory=$m d=$d world=$w questions=$Q2 $W2; done
  go w2 u_d${d}_m1_w${w} python $CODE/world2.py train w2 u_d${d}_m1_w${w} memory=1 hard=0.5 d=$d world=$w questions=$Q2 $W2
done; done; wait
for w in $WORLDS; do
  names=$(cd w2 && ls a_d*_w${w}.json u_d*_w${w}.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -n "$names" ] && python $CODE/world2.py table w2 rules_w${w}.csv $names > rules_w${w}.out 2>&1
done
touch rules.done; say "done rules"
fi

# 2. the two public models of the same size (new element 4, part B)
if on twins; then
say "start twins"
# the models are downloaded once, patiently (the hub slows anonymous downloads down), and then used without the network
got=yes
for m in $TWINS; do case $m in tiny:*) continue;; esac
  for i in 1 2 3 4 5 6 7 8; do
    python -c "import sys; from huggingface_hub import snapshot_download as get; get(sys.argv[1], allow_patterns=['*.json', '*.safetensors', 'tokenizer.model'])" $m > fetch.out 2>&1 && break
    echo "$(date -u +%H:%M) download of $m failed ($(tail -1 fetch.out | cut -c1-160)), try $i"; [ $i = 8 ] && got=no; sleep 90
  done
done
[ $got = yes ] && export HF_HUB_OFFLINE=1
# The model library would otherwise fetch speed-up parts for the card from the hub when a model is loaded, which the
# download above does not cover and which fails without the network (seen on 1 Jan 2027: all runs failed within a minute).
# Switched off, the models run on the library's own plain code.
export USE_HUB_KERNELS=NO
KEEP=$JOBS; JOBS=3
for h in $HOPS; do for s in $TWSEEDS; do for m in $TWINS; do
  name=tw_$(basename $m | tr -c 'A-Za-z0-9\n' '_')_h${h}_s$s
  go $W $name python $CODE/twins.py run $W $name $m seed=$s hops=$h $TW
done; done; done; wait
names=$(ls tw_*.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
[ -n "$names" ] && python $CODE/twins.py table $W twins.csv $names > twins.out 2>&1
touch twins.done; say "done twins"; JOBS=$KEEP; unset HF_HUB_OFFLINE USE_HUB_KERNELS
fi

# 3. the world of facts (new element 2 with 2b): our own two findings repeated on three orders of training - the
#    network trained with a memory, and with a memory that is disturbed in a fifth of the questions; then the life of
#    the memory with evaluators on each.  (What disturbing and conflicting memory does to a model is known from
#    real models and is not measured again: the row of strengths and the targeted clashes were taken out.)
if on facts; then
say "start facts"
for s in $SEEDS; do
  go w1 b0_s$s python $CODE/world.py train w1 b0_s$s memory=0 changes=1 seed=$s questions=$Q1 $W1
  for n in 0.0 0.2; do go w1 n${n}_s$s python $CODE/world.py train w1 n${n}_s$s memory=1 changes=1 noise=$n seed=$s questions=$Q1 $W1; done
done; wait
for s in $SEEDS; do (   # the three orders of training side by side, each into its own files
  names=$(cd w1 && ls n*_s$s.json 2> /dev/null | sed 's/.json//' | tr '\n' ' ')
  [ -f w1/b0_s$s.json ] && python $CODE/world.py table w1 $W/facts_s$s.csv b0_s$s $names > facts_s$s.out 2>&1
  [ -f life_s$s.csv ] || for n in $names; do for a in "" "teach=0.5 cap=0.97"; do
    python $CODE/world.py life w1 $n $W/life_s$s.csv seed=$s $a >> life_s$s.out 2>&1
  done; done
  # the opponent's check of 1 January 2027: the second variant changed two things at once (corrections are supplied, and
  # the certainty of a record is capped); here each of the two alone, so that all four combinations are measured
  [ -f life2_s$s.csv ] || for n in $names; do for a in "cap=0.97" "teach=0.5"; do
    python $CODE/world.py life w1 $n $W/life2_s$s.csv seed=$s $a >> life2_s$s.out 2>&1
  done; done ) &
done; wait
touch facts.done; say "done facts"
fi

echo "=== G1B RESULTS BEGIN ==="; for f in rules_w?.csv facts_s?.csv life2_s?.csv twins.csv; do [ -f $f ] && { echo "--- $f"; cat $f; }; done; echo "=== G1B RESULTS END ==="
say "series finished"
