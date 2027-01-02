#!/bin/bash
# Series G19t on a rented graphics card, from start to end: a public model with three values of a weight is trained
# (a small added part; its own weights stay as they are) to read a memory of solved problems; its exact twin gets the
# same training.  docs/15, chapter 23.
#     bash adn/gpu/run19t.sh            (results and logs go to /workspace/g19t, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# G19_SMALL=1: everything tiny, to try the script on a processor; then G19_MODELS (folder with the models), G19_DATA
# ("GSM_TEST_PARQUET GSM_TRAIN_PARQUET") and G2_DENSE (folder with the address model) point to files already here.
WORK=${1:-/workspace/g19t}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false
# The library would otherwise fetch a speed-up package from the hub at every loading of a model (same computation, only
# faster).  The hub limits requests from the shared address of the data centre, and one such refusal stopped the first
# start of this series (2 Jan 2027).  Without the package the usual path of the library is used.
export USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G19_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

if [ -n "${G19_SMALL:-}" ]; then
  M=${G19_MODELS:?folder with the models}; DATA_KEYS="limit=${G19_LIMIT:-3} store=${G19_STORE:-60}"
  KEYS="limit=${G19_LIMIT:-3} most=${G19_MOST:-40} learn=${G19_LEARN:-8} batch=2 rounds=1 rank=4 before=1"
  RUNS="q06m|$M/Qwen/Qwen3-0.6B|memory=1 q06p|$M/Qwen/Qwen3-0.6B|memory=0"; TRIAL=""; LATE=""
  # the second wave in the small: the same model is the teacher, the untrained reader and the trained one
  TEACHER="q06|$M/Qwen/Qwen3-0.6B"; TEACH_KEYS="batch=4 most=${G19_TEACH_MOST:-200} limit=${G19_TEACH:-12}"; STORE_KEYS="k=2"
  UNTRAINED="q06|$M/Qwen/Qwen3-0.6B|"; RUNS2="q06v|$M/Qwen/Qwen3-0.6B|memory=0,batch=1 q06w|$M/Qwen/Qwen3-0.6B|memory=1,batch=1"; OWN=""
else
  KEYS=""; DATA_KEYS=""; T=prism-ml/Ternary-Bonsai-1.7B-unpacked; Q=Qwen/Qwen3-1.7B
  TRIAL="t17m|$T|memory=1,weight_bits=2.125"
  # NAME|MODEL|KEYS.  t: the public model with three values of a weight (2.125 bits a weight in its packed file; here its
  # unpacked copy, the same numbers).  q: the unmodified Qwen3 it was made from.  m: trained and asked with the memory
  # of solved problems.  p: trained and asked on the problem alone.  The coarse model goes first (the main question).
  RUNS="t17m|$T|memory=1,weight_bits=2.125 t17p|$T|memory=0,weight_bits=2.125"
  # The second wave (2 Jan 2027, limits W0-W4 in docs/15, chapter 23) goes right after the two coarse arms: the memory and
  # the targets of the training are the teacher's own verified solutions.  Teacher: the exact twin.  Then the untrained
  # coarse model with that memory (W1), the coarse model tuned on the verified solutions (v: W4) and the coarse reader
  # trained to read the memory (w: W2, W3), one pass each; beside: the exact twin untrained with the memory, and the
  # memory of the coarse model's own verified solutions.  The exact arms of the first wave (limit T3) go last.
  TEACHER="q17|$Q"; TEACH_KEYS=""; STORE_KEYS=""
  UNTRAINED="t17|$T|weight_bits=2.125"; RUNS2="t17v|$T|memory=0,weight_bits=2.125,rounds=1 t17w|$T|memory=1,weight_bits=2.125,rounds=1"
  BESIDE="q17|$Q|"; OWN="t17|$T|weight_bits=2.125"
  LATE="q17m|$Q|memory=1 q17p|$Q|memory=0"
  echo "runs here: $(for r in $RUNS; do echo -n "${r%%|*} "; done)"
fi

step() {  # step NAME PROGRAM arguments...
  local name=$1 prog=$2; shift 2  # local: the callers keep their own "name"
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/$prog" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|problems\|megabytes" "$WORK/$name.log" | cut -c1-200
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

# A model that has already been loaded once in this folder is loaded from the disk without asking the hub (fewer requests
# to a hub that limits them).  If that loading fails, the step is tried once more with the hub.
mark() { echo "$WORK/.loaded_$(echo "$1" | tr '/' '_')"; }
arm() {  # arm NAME MODEL keys...
  local name=$1 model=$2; shift 2
  if [ -z "${G19_SMALL:-}" ] && [ -f "$(mark "$model")" ] && [ ! -f "$WORK/train_$name.done" ]; then
    HF_HUB_OFFLINE=1 step train_$name g19t.py train "$WORK" $name $model "$@" && return 0
    echo "$(date -u +%H:%M) $name: the start without the hub failed, once more with the hub"
  fi
  step train_$name g19t.py train "$WORK" $name $model "$@" && touch "$(mark "$model")"
}

step data g19.py data "$WORK" ${G19_DATA:-} $DATA_KEYS || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
step near g19t.py data "$WORK" || { echo "THE NEIGHBOURS STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes on the coarse model: 64 training problems, one pass, six test problems in both conditions.
# A wrong input format or a training that does not fit the card shows here and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial" && ln -sf "$WORK/g19tdata.json" "$WORK/trial/g19tdata.json"; bad=0
  for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"
    python -u "$HERE/g19t.py" train "$WORK/trial" $name $model ${keys//,/ } learn=64 rounds=1 limit=6 before=1 >> "$WORK/trial.log" 2>&1 || bad=1
  done
  grep -h "right\|megabytes\|loss" "$WORK/trial.log" | tail -8 | cut -c1-300
  if [ $bad = 0 ] && [ "$(ls "$WORK"/trial/g19t_*.json 2> /dev/null | wc -l)" = 1 ]; then touch "$WORK/trial.done"; rm -f "$WORK"/trial/*.pt; echo "$(date -u +%H:%M) trial passed"
    for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"; touch "$(mark "$model")"; done
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
results() {
  echo "=== G19T RESULTS BEGIN ($1) ==="
  python "$HERE/g19t.py" table "$WORK" "$WORK/g19t.csv"
  python "$HERE/g19t.py" limits "$WORK" | tee "$WORK/g19t_limits.log"
  python "$HERE/g19u.py" limits "$WORK" | tee "$WORK/g19t_u_limits.log"
  echo "=== G19T RESULTS END ==="
}
# a step that loads a model: without the hub when the model was loaded here before, once more with the hub if that fails
loaded() {  # loaded MODEL NAME PROGRAM arguments...
  local model=$1; shift
  if [ -z "${G19_SMALL:-}" ] && [ -f "$(mark "$model")" ] && [ ! -f "$WORK/$1.done" ]; then
    HF_HUB_OFFLINE=1 step "$@" && return 0
    echo "$(date -u +%H:%M) $1: the start without the hub failed, once more with the hub"
  fi
  step "$@" && touch "$(mark "$model")"
}
# the untrained model NAME asked alone, with four random and with the four most similar records of the memory in FOLDER
asked() {  # asked FOLDER PREFIX NAME MODEL keys...
  local folder=$1 prefix=$2 name=$3 model=$4; shift 4
  loaded $model ${prefix}_$name g19.py run "$folder" $name $model "$@" $ASK_KEYS && cp "$folder/g19_$name.json" "$WORK/g19t_${prefix}_$name.json"
}

for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  arm $name $model ${keys//,/ } $KEYS
done
results "first wave, the coarse arms"

# ---- the second wave: the memory of the teacher's own verified solutions
U="$WORK/uq"; ASK_KEYS=${KEYS:+limit=${G19_LIMIT:-3} most=${G19_MOST:-40}}
IFS='|' read -r tname tmodel <<< "$TEACHER"
if loaded $tmodel teach_$tname g19u.py teach "$WORK" $tname $tmodel $TEACH_KEYS && step store_$tname g19u.py data "$WORK" $tname "$U" $STORE_KEYS; then
  for r in $UNTRAINED; do IFS='|' read -r name model keys <<< "$r"; asked "$U" u $name $model ${keys//,/ }; done
  for r in $RUNS2; do IFS='|' read -r name model keys <<< "$r"
    if [ -z "${G19_SMALL:-}" ] && [ -f "$(mark "$model")" ] && [ ! -f "$WORK/train_$name.done" ]; then
      HF_HUB_OFFLINE=1 step train_$name g19t.py train "$U" $name $model $KEYS ${keys//,/ } || step train_$name g19t.py train "$U" $name $model $KEYS ${keys//,/ }
    else step train_$name g19t.py train "$U" $name $model $KEYS ${keys//,/ }; fi
    [ -f "$U/g19t_$name.json" ] && cp "$U/g19t_$name.json" "$WORK/"
  done
  results "second wave, the main arms"
  for r in ${BESIDE:-}; do IFS='|' read -r name model keys <<< "$r"; asked "$U" u $name $model ${keys//,/ }; done
  # beside: the memory of the coarse model's OWN verified solutions (no larger model is needed for it)
  for r in ${OWN:-}; do IFS='|' read -r name model keys <<< "$r"
    loaded $model teach_own_$name g19u.py teach "$WORK" own_$name $model $TEACH_KEYS && step store_own_$name g19u.py data "$WORK" own_$name "$WORK/uo" $STORE_KEYS \
      && asked "$WORK/uo" uo $name $model ${keys//,/ }
  done
else echo "THE TEACHER OR THE MEMORY STEP FAILED - the second wave was not started"; fi

# ---- the exact arms of the first wave (limit T3), when paid time is left
for r in ${LATE:-}; do IFS='|' read -r name model keys <<< "$r"
  arm $name $model ${keys//,/ } $KEYS
done
results "all"
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g19t.csv"
