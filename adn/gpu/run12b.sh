#!/bin/bash
# Series G12, second stage, on one rented card: a language model trained from nothing on real text (WikiText-103),
# with exact or coarse weights, with a memory of text in front of it or without it
# (docs/15-adn-r-vyzkumna-vetev.md, chapter 20; the limits L0 to L6 were written there before the first run).
#   x = exact weights (16 bits);  t = three values a weight;  b = 1 bit a weight   (one table for the whole network,
#       a scale per row, coarse from the first step: net.py group=1 codes=K)
#   every network reads 128 pieces of its own earlier text; in front of them stand
#   m1 = two looked-up chunks of the memory;  m0 = still earlier own text   (both read 384 pieces)
# The memory holds the rest of every article; the limits are read on held blocks that were never trained on.
# Every network reads the whole training text once (134 million target pieces).
#
#   bash run12b.sh WORK_DIR     (memtext.py, net.py, prep.py and wt103_tokenizer.json lie next to this script)
#
# Every run writes NAME.json when finished and is skipped when that file exists; a stopped run continues from its
# last copy.  By the name of the results folder: g12b does the sizes s and m; g12bs, g12bm, g12bl one size each.
# G12B_SMALL=1: everything tiny (a check of this script).  G12B_DATA=DIR: a folder with the prepared text (skips the download).
W=${1:?work dir}; CODE=$(dirname "$(readlink -f "$0")"); mkdir -p $W; cd $W
command -v python > /dev/null || ln -s "$(command -v python3)" /usr/local/bin/python
NEED='pandas pyarrow tokenizers'
have() { python -c "import pandas, pyarrow, tokenizers" 2> /dev/null; }
have || python -m pip install -q -U $NEED || python -m pip install -q -U --break-system-packages $NEED
have || { echo "the libraries ($NEED) could not be installed - nothing was started"; exit 1; }
python -c "import torch; print('card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
CORES=$(env -u OMP_NUM_THREADS -u OMP_THREAD_LIMIT nproc); JOBS=${JOBS:-3}; echo "processors: $CORES, runs side by side: $JOBS"
export THREADS=${THREADS:-2} OMP_NUM_THREADS=${THREADS:-2} MKL_NUM_THREADS=${THREADS:-2} TOKENIZERS_PARALLELISM=true
say() { echo "$(date -u +%H:%M) $*"; }
get() { if command -v curl > /dev/null; then curl -fsSL --retry 5 -o "$2" "$1"; else python -c "import sys, urllib.request; urllib.request.urlretrieve(sys.argv[1], sys.argv[2])" "$1" "$2"; fi; }
# the sizes: width, layers, heads, inner width, learning rate (set here before the first run, the same for every form of a size)
declare -A SIZE=( [s]="d=384 layers=6 heads=6 hidden=1536 lr=0.001" [m]="d=640 layers=8 heads=8 hidden=2560 lr=0.0006" [l]="d=1024 layers=8 heads=8 hidden=4096 lr=0.0004" )
declare -A FORM=( [x]="" [t]="group=1 codes=3" [b]="group=1 codes=2" )
if [ -n "${G12B_SMALL:-}" ]; then
  SIZES="s"; SIZE[s]="d=64 layers=2 heads=2 hidden=128 lr=0.002"; TOKENS=0.1; WARM=10; BATCH=16; NEAR="pieces=3000000 fresh=200000 dim=256"
else
  SIZES="s m"; TOKENS=134; WARM=1000; BATCH=64; NEAR=""
fi
case "$(basename "$W")" in g12b[sml]) [ -n "${G12B_SMALL:-}" ] || SIZES=$(basename "$W" | cut -c5);; esac
echo "sizes here: $SIZES"
run() { local dir=$1 name=$2; shift 2; [ -f $name.json ] || python $CODE/memtext.py train $dir $W $name "$@" > $name.out 2>&1 || echo "$(date -u +%H:%M) FAILED $name: $(tail -n 1 $name.out | cut -c1-200)"; }
slot() { while [ "$(jobs -rp | wc -l)" -ge "$JOBS" ]; do wait -n; done; }

# 1. the text: the public files at one fixed revision, cut into pieces with the vocabulary kept in the repository
D=${G12B_DATA:-$W/data}; mkdir -p $D
if [ ! -f $D/sizes.json ]; then
  say "start text"; mkdir -p $W/raw
  URL=https://huggingface.co/datasets/Salesforce/wikitext/resolve/b08601e04326c79dfdd32d625aee71d232d685c3/wikitext-103-raw-v1
  for f in train-00000-of-00002 train-00001-of-00002 validation-00000-of-00001 test-00000-of-00001; do
    [ -s $W/raw/$f.parquet ] || get $URL/$f.parquet $W/raw/$f.parquet || { rm -f $W/raw/$f.parquet; say "TEXT FAILED - $f could not be downloaded; nothing else was started"; exit 1; }
  done
  cp $CODE/wt103_tokenizer.json $D/tokenizer.json
  python -I $CODE/prep.py $W/raw $D > prep.out 2>&1 || { say "TEXT FAILED - nothing else was started"; tail -n 5 prep.out; exit 1; }
fi
# the pieces must be the same as where the limits were written: the same vocabulary gives the same count
python -c "
import json, sys; s = json.load(open('$D/sizes.json')); got = [s[k]['tokens'] for k in ('train', 'valid', 'test')]
print('pieces of the text:', got); sys.exit(0 if got == [153034017, 320555, 366093] else 1)" || { say "TEXT FAILED - the text was cut into other pieces than expected; nothing else was started"; exit 1; }
touch text.done; say "done text"

# 2. a trial of a few minutes on a slice of the text: the search, four tiny networks (exact and coarse, with the memory and without), the table
if [ ! -f trial.done ]; then
  say "start trial"; mkdir -p $W/slice $W/trial
  for f in train.npy valid.npy test.npy; do ln -sf $D/$f $W/slice/$f; done
  python $CODE/memtext.py near $W/slice pieces=3000000 fresh=200000 dim=256 > trial_near.out 2>&1
  T="d=64 layers=2 heads=2 hidden=128 lr=0.002 warm=10 batch=16 tokens=0.1"
  for item in x:1 x:0 t:1 b:0; do f=${item%%:*}; m=${item##*:}
    python $CODE/memtext.py train $W/slice $W/trial trial_${f}_m$m memory=$m $T ${FORM[$f]} > trial_${f}_m$m.out 2>&1
  done
  python $CODE/memtext.py table $W/trial > trial_table.out 2>&1
  if ls trial/trial_x_m1.json trial/trial_x_m0.json trial/trial_t_m1.json trial/trial_b_m0.json > /dev/null 2>&1 && grep -q "layout checked" trial_near.out && grep -q "L0 (the memory works here" trial_table.out && python -c "
import json, sys; x, c = (json.load(open(f'trial/trial_{n}.json'))['megabytes'] for n in ('x_m1', 't_m1')); sys.exit(0 if c < 0.5 * x else 1)"; then say "trial passed"; touch trial.done
  else say "TRIAL FAILED - nothing else was started"; tail -n 5 trial_*.out; exit 1; fi
fi

# 3. the neighbours of every window in the memory (once; the same for every network)
if [ ! -f $D/near.npz ]; then
  say "start near"
  python $CODE/memtext.py near $D $NEAR > near.out 2>&1 || { say "NEAR FAILED - nothing else was started"; tail -n 5 near.out; exit 1; }
  cat near.out
fi
touch near.done; say "done near"

# 4. the runs: the smaller size first; within a size the coarse networks first (they are the slowest)
say "start runs"
for s in $SIZES; do
  for f in t b x; do
    for m in 1 0; do
      slot; run $D ${s}_${f}_m${m}_s0 memory=$m tokens=$TOKENS warm=$WARM batch=$BATCH seed=0 ${SIZE[$s]} ${FORM[$f]} &
    done
  done
done; wait
python $CODE/memtext.py table $W > table.out 2>&1
touch runs.done; say "done runs"
echo "=== G12B RESULTS BEGIN ==="; cat table.out; echo "=== G12B RESULTS END ==="
say "series finished"
