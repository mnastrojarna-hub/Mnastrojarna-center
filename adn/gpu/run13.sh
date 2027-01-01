#!/bin/bash
# Series G13 on a rented graphics card, from start to end: the levels of a pyramid taught to say "sure / unsure".
# The Qwen1.5 models with 0.5 to 14 billion weights answer the 14,042 MMLU questions, unmodified and tuned (each half of
# the questions by the model tuned on the other half).  The table and the limits are made afterwards without a card
# (adn/experiments/vetev/pyramid_trained.py) against the public records of the tops.
#     bash adn/gpu/run13.sh            (results and logs go to /workspace/g13, or give another folder as the first argument)
# The model with 14 billion weights needs a card with 48 GB.  On two machines at once: the results folder g13a takes the
# model with 14 billion weights, g13b the four smaller ones.
# Every step is skipped when it is already done, so the command can be started again after a stop.
# A step that fails does not stop the ones after it, except the data: every model needs those.
# G13_SMALL=1: everything tiny, to try the script on a processor; then G13_MODELS (folder with the models) and G13_DATA
# (folder with the parquet files of the questions) point to files already here.
WORK=${1:-/workspace/g13}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
# USE_HUB_KERNELS=NO: the model library does not fetch speed-up parts for the card at load; the models run on its plain code
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
# a system Python that refuses installs (Ubuntu 24.04) gets the flag that allows them: the machine is thrown away afterwards
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G13_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

# NAME|MODEL: the unmodified public models of one family (the name is the level's name in the table)
if [ -n "${G13_SMALL:-}" ]; then
  M=${G13_MODELS:?folder with the models}; DATA_KEYS="limit=${G13_LIMIT:-96} folder=${G13_DATA:?folder with the questions}"; TUNE_KEYS="epochs=1 watch=16 looks=2"
  LEVELS="0.5B|$M/Qwen1.5-0.5B 1.8B|$M/Qwen1.5-0.5B"; TRIAL=""   # the same small model under two names: every step of two levels
else
  DATA_KEYS=""; TUNE_KEYS=""; TRIAL="0.5B|Qwen/Qwen1.5-0.5B"
  LEVELS="0.5B|Qwen/Qwen1.5-0.5B 1.8B|Qwen/Qwen1.5-1.8B 4B|Qwen/Qwen1.5-4B 7B|Qwen/Qwen1.5-7B 14B|Qwen/Qwen1.5-14B"
  case "$(basename "$WORK")" in g13a) LEVELS="14B|Qwen/Qwen1.5-14B";; g13b) LEVELS="0.5B|Qwen/Qwen1.5-0.5B 1.8B|Qwen/Qwen1.5-1.8B 4B|Qwen/Qwen1.5-4B 7B|Qwen/Qwen1.5-7B";; esac
  echo "levels here: $(for r in $LEVELS; do printf '%s ' "${r%%|*}"; done)"
fi

step() {  # step NAME g13.py-arguments...
  local name=$1; shift
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/g13.py" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "questions:\|unmodified:\|tuned on half\| s a batch" "$WORK/$name.log" | cut -c1-400
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

step data data "$WORK" $DATA_KEYS || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes on a handful of questions: the smallest model through every step.  If the machine, a download
# or the model's input format is wrong, it shows here and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  IFS='|' read -r name model <<< "$TRIAL"; T="$WORK/trial"; mkdir -p "$T"; bad=0
  { python -u "$HERE/g13.py" data "$T" limit=64 && python -u "$HERE/g13.py" base "$T" $name $model \
    && python -u "$HERE/g13.py" tune "$T" $name $model fold=0 epochs=1 watch=16 looks=1 \
    && python -u "$HERE/g13.py" tune "$T" $name $model fold=1 epochs=1 watch=16 looks=1; } > "$WORK/trial.log" 2>&1 || bad=1
  grep -h "questions:\|unmodified:\|tuned on half" "$WORK/trial.log" | cut -c1-400
  if [ $bad = 0 ] && [ "$(ls "$T"/g13_*.json 2> /dev/null | wc -l)" = 4 ]; then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
# A finished model's files are deleted: all the models would not fit on the disk together.  The library keeps the files
# of every model in one shared folder (hub/blobs), so the whole download folder goes; the next model is downloaded anew.
gone() { [ -n "${G13_SMALL:-}" ] || rm -rf "$HF_HOME/hub" "$HF_HOME/xet"; df -h "$WORK" | tail -1 | awk '{print "disk: used " $3 " of " $2}'; }
for r in $LEVELS; do IFS='|' read -r name model <<< "$r"
  step base_$name base "$WORK" $name $model && for half in 0 1; do step tune_${name}_$half tune "$WORK" $name $model fold=$half $TUNE_KEYS; done
  gone
done
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g13_*.json (the table: pyramid_trained.py)"
