#!/bin/bash
# Series G20 on a rented graphics card, from start to end: the first heap on a real model across kinds of tasks.
# One public model with three values of a weight gets ONE small added part, trained once on a mix of three kinds of
# tasks with their memories (facts, two facts, solved problems); its exact twin gets the same.  docs/15, chapter 24.
#     bash adn/gpu/run20.sh            (results and logs go to /workspace/g20, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# G20_SMALL=1: everything tiny, to try the script on a processor; then G20_MODELS (folder with the models) and G2_DENSE
# (folder with the address model) point to files already here, and the data files (data.json, g2data.json, g19data.json,
# g19tdata.json) with their marks (data.done, data19.done, near.done) are put into the folder beforehand.
WORK=${1:-/workspace/g20}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false
# no speed-up package from the hub at every loading of a model (the hub limits requests from a data centre; series G19t)
export USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow scikit-learn scipy huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, sklearn, scipy, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G20_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

U="$WORK/uq"  # the memory of the teacher's own verified solutions (g19u.py): the solved problems of the third kind of task
if [ -n "${G20_SMALL:-}" ]; then
  M=${G20_MODELS:?folder with the models}; Q=$M/Qwen/Qwen3-0.6B
  TEACHER="q06|$Q"; TEACH_KEYS="batch=4 most=${G20_TEACH_MOST:-200} limit=${G20_TEACH:-12}"; STORE_KEYS="k=2"
  MIX_KEYS="nq=${G20_NQ:-12} hotpot=${G20_HOTPOT:-12} store=${G20_STORE:-400}"; HOTPOT=${G20_HOTPOT_TRAIN:?the parquet with training questions of HotpotQA}
  KEYS="limit=${G20_LIMIT:-2} most=${G20_MOST:-40} learn=${G20_LEARN:-4} batch=1 rounds=1 rank=4"
  RUNS="q06s|$Q|before=1"; TRIAL=""
else
  T=prism-ml/Ternary-Bonsai-1.7B-unpacked; Q=Qwen/Qwen3-1.7B
  TEACHER="q17|$Q"; TEACH_KEYS=""; STORE_KEYS=""; MIX_KEYS=""; HOTPOT=""; KEYS=""
  TRIAL="t17s|$T|weight_bits=2.125"
  # NAME|MODEL|KEYS.  t: the public model with three values of a weight (2.125 bits a weight in its packed file).
  # q: the unmodified Qwen3 it was made from.  s: with the heap (the added part trained on the mix).  The coarse model
  # goes first (the main question) and is asked once before the training (limit H0).
  RUNS="t17s|$T|weight_bits=2.125,before=1 q17s|$Q|"
  [ -z "${G20_ARMS:-}" ] || RUNS=$(for r in $RUNS; do case " $G20_ARMS " in *" ${r%%|*} "*) echo -n "$r ";; esac; done)
  echo "runs here: $(for r in $RUNS; do echo -n "${r%%|*} "; done)"
fi

step() {  # step NAME PROGRAM arguments...
  local name=$1 prog=$2; shift 2
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/$prog" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|problems\|megabytes\|training examples" "$WORK/$name.log" | cut -c1-220
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}
# A model that has already been loaded once in this folder is loaded from the disk without asking the hub; if that
# loading fails, the step is tried once more with the hub.
mark() { echo "$WORK/.loaded_$(echo "$1" | tr '/' '_')"; }
loaded() {  # loaded MODEL NAME PROGRAM arguments...
  local model=$1; shift
  if [ -z "${G20_SMALL:-}" ] && [ -f "$(mark "$model")" ] && [ ! -f "$WORK/$1.done" ]; then
    HF_HUB_OFFLINE=1 step "$@" && return 0
    echo "$(date -u +%H:%M) $1: the start without the hub failed, once more with the hub"
  fi
  step "$@" && touch "$(mark "$model")"
}
stop() { echo "$1 - nothing else was started"; exit 1; }

# ---- the data: the questions and memories of series G2 (facts, two facts, arithmetic), the solved problems of series G19,
# the teacher's own verified solutions (series G19t, second wave) and the training mix
step data g2.py data "$WORK" || stop "THE DATA STEP OF SERIES G2 FAILED"
step data19 g19.py data "$WORK" || stop "THE DATA STEP OF SERIES G19 FAILED"
step near g19t.py data "$WORK" || stop "THE NEIGHBOURS STEP FAILED"
IFS='|' read -r tname tmodel <<< "$TEACHER"
loaded $tmodel teach_$tname g19u.py teach "$WORK" $tname $tmodel $TEACH_KEYS || stop "THE TEACHER STEP FAILED"
step store_$tname g19u.py data "$WORK" $tname "$U" $STORE_KEYS || stop "THE MEMORY OF VERIFIED SOLUTIONS FAILED"
step mix g20.py data "$WORK" $HOTPOT $MIX_KEYS solved="$U" || stop "THE TRAINING MIX FAILED"

# ---- a trial of a few minutes on the coarse model: 64 training examples of each kind, one pass, six questions of each
# set.  A wrong input format or a training that does not fit the card shows here and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial"; for f in g20data.json g2data.json; do ln -sf "$WORK/$f" "$WORK/trial/$f"; done; bad=0
  for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"
    python -u "$HERE/g20.py" train "$WORK/trial" $name $model ${keys//,/ } learn=64 rounds=1 limit=6 before=1 solved="$U" >> "$WORK/trial.log" 2>&1 || bad=1
  done
  grep -h "right\|megabytes\|loss" "$WORK/trial.log" | tail -12 | cut -c1-300
  if [ $bad = 0 ] && [ "$(ls "$WORK"/trial/g20_*.json 2> /dev/null | wc -l)" = 1 ]; then touch "$WORK/trial.done"; rm -f "$WORK"/trial/*.pt; echo "$(date -u +%H:%M) trial passed"
    for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"; touch "$(mark "$model")"; done
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi

results() {
  echo "=== G20 RESULTS BEGIN ($1) ==="
  python "$HERE/g20.py" table "$WORK" "$WORK/g20.csv"
  python "$HERE/g20.py" limits "$WORK" | tee "$WORK/g20_limits.log"
  echo "=== G20 RESULTS END ==="
}
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  loaded $model train_$name g20.py train "$WORK" $name $model $KEYS ${keys//,/ } solved="$U"
  results "after $name"
done
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g20.csv"
