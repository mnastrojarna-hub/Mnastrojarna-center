#!/bin/bash
# Series G7 on a rented graphics card, from start to end: the pyramid learned in one network.  A public family of three
# models nested in one another answers with its smallest part; a small learned head says when the rest must be computed.
# Only the small heads are trained.  A card with 24 GB is enough (the whole nest has 3.2 billion weights).
#     bash adn/gpu/run7.sh            (results and logs go to /workspace/g7, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# A model that fails does not stop the ones after it; the data step and the trial do.
# G7_SMALL=1: everything tiny, to try the script on a processor; then G7_MODEL (folder with a tiny nest) and G7_DATA
# (folder with the question files) point to files already here.
WORK=${1:-/workspace/g7}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
# USE_HUB_KERNELS=NO: the model library does not fetch speed-up parts for the card at load; the models run on its plain code
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow huggingface_hub safetensors'
have() { python -c "import transformers, pandas, pyarrow, huggingface_hub, safetensors; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
# a system Python that refuses installs (Ubuntu 24.04) gets the flag that allows them: the machine is thrown away afterwards
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G7_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

# NAME|MODEL|KEYS (keys joined by commas).  m35: the nest as its authors' paper measured it (35 billion words of training),
# pinned to a commit.  m35q: the same with 4.5 bits a weight.  m60: the same family trained longer (a repeat).
# pair: two public models of the same kind trained apart (0.36 and 1.7 billion weights), the same head between them.
NEST=nthngdy/matryoshka-3B
if [ -n "${G7_SMALL:-}" ]; then
  M=${G7_MODEL:?folder with a tiny nest}; LIMIT="limit=${G7_LIMIT:-40}"; EPOCHS="epochs=4"; TRIAL=""
  RUNS="m35|$M| m35q|$M|bits=4"
else
  LIMIT=""; EPOCHS=""; TRIAL="m35|$NEST|revision=a263a785e2d32cb577b55c3de0b15ff61d67d00c"
  RUNS="m35|$NEST|revision=a263a785e2d32cb577b55c3de0b15ff61d67d00c m35q|$NEST|revision=a263a785e2d32cb577b55c3de0b15ff61d67d00c,bits=4
        m60|$NEST|revision=cb78c2de18bf999ffc56ac02e3f36db54c6f4808 pair|HuggingFaceTB/SmolLM2-360M|pair=HuggingFaceTB/SmolLM2-1.7B"
fi

step() {  # step NAME g7.py-arguments...
  local name=$1; shift
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/g7.py" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right per exit\|heads learned\|running text" "$WORK/$name.log" | cut -c1-260
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

step data data "$WORK" ${G7_DATA:-} ${LIMIT} || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes: eight questions of each set through every step.  If the machine, the model file or the format of
# the questions is wrong, it shows here (the log prints questions with answers) and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  IFS='|' read -r name model keys <<< "$TRIAL"; mkdir -p "$WORK/trial" && ln -sf "$WORK/g7data.json" "$WORK/trial/g7data.json"; bad=0
  python -u "$HERE/g7.py" score "$WORK/trial" $name $model ${keys//,/ } limit=8 > "$WORK/trial.log" 2>&1 || bad=1
  python -u "$HERE/g7.py" gate "$WORK/trial" $name epochs=3 >> "$WORK/trial.log" 2>&1 || bad=1
  python -u "$HERE/g7.py" table "$WORK/trial" "$WORK/trial/g7.csv" >> "$WORK/trial.log" 2>&1 || bad=1
  grep -h "right per exit\|heads learned" "$WORK/trial.log" | cut -c1-300 | head -8
  if [ $bad = 0 ] && [ -f "$WORK/trial/g7.csv" ]; then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  step score_$name score "$WORK" $name $model ${keys//,/ } $LIMIT && step gate_$name gate "$WORK" $name $EPOCHS
done
python "$HERE/g7.py" table "$WORK" "$WORK/g7.csv" > "$WORK/table.log" 2>&1; cat "$WORK/table.log"
python "$HERE/g7.py" limits "$WORK" > "$WORK/limits.log" 2>&1; cat "$WORK/limits.log"
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g7.csv"
