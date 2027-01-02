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
  RUNS="q06m|$M/Qwen/Qwen3-0.6B|memory=1 q06p|$M/Qwen/Qwen3-0.6B|memory=0"; TRIAL=""
else
  KEYS=""; DATA_KEYS=""; T=prism-ml/Ternary-Bonsai-1.7B-unpacked; Q=Qwen/Qwen3-1.7B
  TRIAL="t17m|$T|memory=1,weight_bits=2.125"
  # NAME|MODEL|KEYS.  t: the public model with three values of a weight (2.125 bits a weight in its packed file; here its
  # unpacked copy, the same numbers).  q: the unmodified Qwen3 it was made from.  m: trained and asked with the memory
  # of solved problems.  p: trained and asked on the problem alone.  The coarse model goes first (the main question).
  RUNS="t17m|$T|memory=1,weight_bits=2.125 t17p|$T|memory=0,weight_bits=2.125 q17m|$Q|memory=1 q17p|$Q|memory=0"
  # G19T_ARMS="t17m q17m": only these arms (in the order above), e.g. when the paid time is short
  [ -z "${G19T_ARMS:-}" ] || RUNS=$(for r in $RUNS; do case " $G19T_ARMS " in *" ${r%%|*} "*) echo -n "$r ";; esac; done)
  echo "runs here: $(for r in $RUNS; do echo -n "${r%%|*} "; done)"
fi

step() {  # step NAME PROGRAM arguments...
  name=$1; prog=$2; shift 2
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/$prog" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|problems\|megabytes" "$WORK/$name.log" | cut -c1-200
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

# A model that has already been loaded once in this folder is loaded from the disk without asking the hub (fewer requests
# to a hub that limits them).  If that loading fails, the step is tried once more with the hub.
mark() { echo "$WORK/.loaded_$(echo "$1" | tr '/' '_')"; }
arm() {  # arm NAME MODEL keys...
  name=$1; model=$2; shift 2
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
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  arm $name $model ${keys//,/ } $KEYS
done
echo "=== G19T RESULTS BEGIN ==="
python "$HERE/g19t.py" table "$WORK" "$WORK/g19t.csv"
python "$HERE/g19t.py" limits "$WORK" | tee "$WORK/g19t_limits.log"
echo "=== G19T RESULTS END ==="
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g19t.csv"
