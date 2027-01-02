#!/bin/bash
# Series G19c on a rented graphics card, from start to end: does the public model with three values of a weight lose
# school arithmetic, or does it only fail to finish its replies?  All 1,319 test problems of GSM8K, replies written
# whole (cap 1,024 instead of 400), every text kept.  Public models, nothing is trained.  docs/15, chapter 27.
#     bash adn/gpu/run19c.sh            (results and logs go to /workspace/g19c, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# G19_SMALL=1: everything tiny, to try the script on a processor; then G19_MODELS (folder with the models), G19_DATA
# ("GSM_TEST_PARQUET GSM_TRAIN_PARQUET") and G2_DENSE (folder with the address model) point to files already here.
WORK=${1:-/workspace/g19c}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false
export USE_HUB_KERNELS=NO  # no fetching of the speed-up package from the hub at every loading of a model
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
[ -n "${G19_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

if [ -n "${G19_SMALL:-}" ]; then
  M=${G19_MODELS:?folder with the models}; KEYS="cut=${G19C_CUT:-40} most=${G19C_MOST:-120}"; DATA_KEYS="limit=${G19_LIMIT:-6} store=${G19_STORE:-60}"
  RUNS="q06|$M/Qwen/Qwen3-0.6B|"; TRIAL=""
else
  KEYS="batch=32"; DATA_KEYS="limit=1319"; TRIAL="t17|prism-ml/Ternary-Bonsai-1.7B-unpacked|weight_bits=2.125"
  # NAME|MODEL|KEYS.  q: the unmodified Qwen3, exact weights.  t: the public model with three values of a weight made
  # from the same Qwen3.  The pair with 4 billion weights goes first: the main limits D1 and D2 are read on it.
  RUNS="t4|prism-ml/Ternary-Bonsai-4B-unpacked|weight_bits=2.125 q4|Qwen/Qwen3-4B| t17|prism-ml/Ternary-Bonsai-1.7B-unpacked|weight_bits=2.125 q17|Qwen/Qwen3-1.7B|"
  echo "runs here: $(for r in $RUNS; do echo -n "${r%%|*} "; done)"
fi

step() {  # step NAME PROGRAM arguments...
  name=$1; program=$2; shift 2
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/$program" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|problems" "$WORK/$name.log" | cut -c1-260
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

step data g19.py data "$WORK" ${G19_DATA:-} $DATA_KEYS || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes: eight problems in both conditions on the small coarse model.  A wrong input format shows
# here and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial" && ln -sf "$WORK/g19data.json" "$WORK/trial/g19data.json"; bad=0
  for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"
    python -u "$HERE/g19c.py" run "$WORK/trial" $name $model $keys limit=8 >> "$WORK/trial.log" 2>&1 || bad=1
  done
  grep -h "right" "$WORK/trial.log" | cut -c1-300
  if [ $bad = 0 ] && [ "$(ls "$WORK"/trial/g19c_*.json 2> /dev/null | wc -l)" = 1 ]; then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  # a model's files are deleted once its run is finished; after every run the limits are printed from what is finished
  step run_$name g19c.py run "$WORK" $name $model $keys $KEYS && [ -z "${G19_SMALL:-}" ] && rm -rf "$HF_HOME/hub/models--${model//\//--}"
  python "$HERE/g19c.py" limits "$WORK" > "$WORK/g19c_limits.log" 2>&1
done
# Addendum after the opponent's review, part 6 (limits D7 and D8, written before these numbers): only the problems whose
# first reply has no answer line are asked again in four ways.  The model is fetched once more (its files were deleted).
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  [ -f "$WORK/g19c_$name.json" ] || continue
  step again_$name g19c.py again "$WORK" $name $model ${G19C_CUT:+cut=$G19C_CUT} && [ -z "${G19_SMALL:-}" ] && rm -rf "$HF_HOME/hub/models--${model//\//--}"
  python "$HERE/g19c.py" limits "$WORK" > "$WORK/g19c_limits.log" 2>&1
done
echo "=== G19c RESULTS BEGIN ==="
python "$HERE/g19c.py" table "$WORK" "$WORK/g19c.csv"
python "$HERE/g19c.py" limits "$WORK" | tee "$WORK/g19c_limits.log"
echo "=== G19c RESULTS END ==="
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g19c.csv"
