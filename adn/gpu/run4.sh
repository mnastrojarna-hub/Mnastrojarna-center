#!/bin/bash
# Series G4 on a rented graphics card, from start to end: does a small model whose memory grows in use need the larger
# model less and less?  Nothing is trained.  The card needs 48 GB: the larger model has 14.8 billion weights.
#     bash adn/gpu/run4.sh            (results and logs go to /workspace/g4, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# A step that fails does not stop the ones after it, except the data and the larger model: every student needs those.
# G4_SMALL=1: everything tiny, to try the script on a processor; then G4_MODELS (folder with the models), G4_DATA
# ("NQ_DIR TRIVIA_TRAIN TRIVIA_VALID") and G2_DENSE (folder with the address model) point to files already here.
WORK=${1:-/workspace/g4}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow scikit-learn scipy huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, sklearn, scipy, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
# a system Python that refuses installs (Ubuntu 24.04) gets the flag that allows them: the machine is thrown away afterwards
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G4_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

# NAME|MODEL|KEYS.  q: the unmodified Qwen3, exact weights.  t: the public model with three values of a weight made from
# the same Qwen3 (2.125 bits a weight in its packed file; here its unpacked copy, the same numbers).
if [ -n "${G4_SMALL:-}" ]; then
  M=${G4_MODELS:?folder with the models}; LIMIT="limit=${G4_LIMIT:-4}"; DATA_KEYS="limit=20"; TRIAL=""
  TEACHER="big|$M/Qwen/Qwen3-0.6B|"; RUNS="q06|$M/Qwen/Qwen3-0.6B|"
else
  LIMIT=""; DATA_KEYS=""; TRIAL="q06|Qwen/Qwen3-0.6B| t17|prism-ml/Ternary-Bonsai-1.7B-unpacked|weight_bits=2.125"
  TEACHER="q14|Qwen/Qwen3-14B|batch=48"
  # on two machines at once: the results folder g4a takes the stream of search queries, g4b the stream of quiz questions
  case "$(basename "$WORK")" in g4a) LIMIT="only=nq";; g4b) LIMIT="only=trivia";; esac
  echo "streams here: ${LIMIT:-both}"
  RUNS="q06|Qwen/Qwen3-0.6B| q17|Qwen/Qwen3-1.7B| t17|prism-ml/Ternary-Bonsai-1.7B-unpacked|weight_bits=2.125
        q4|Qwen/Qwen3-4B| t4|prism-ml/Ternary-Bonsai-4B-unpacked|weight_bits=2.125"
fi
IFS='|' read -r BIG BIG_MODEL BIG_KEYS <<< "$TEACHER"

step() {  # step NAME g4.py-arguments...
  local name=$1; shift
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/g4.py" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|stream" "$WORK/$name.log" | cut -c1-260
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

step data data "$WORK" ${G4_DATA:-} $DATA_KEYS || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes: six questions of each set, the smallest model as the larger one and a three-valued model as the
# student.  If the machine or a model's input format is wrong, it shows here (the log prints replies) and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial" && ln -sf "$WORK/g4data.json" "$WORK/trial/g4data.json"; bad=0; first=""
  for r in $TRIAL; do IFS='|' read -r name model keys <<< "$r"; first=${first:-$name}
    python -u "$HERE/g4.py" answer "$WORK/trial" $name $model $keys limit=6 >> "$WORK/trial.log" 2>&1 || bad=1
  done
  python -u "$HERE/g4.py" read "$WORK/trial" $name $model $keys teacher=$first limit=6 >> "$WORK/trial.log" 2>&1 || bad=1
  grep -h "right" "$WORK/trial.log" | cut -c1-300
  if [ $bad = 0 ] && [ "$(ls "$WORK"/trial/g4_*.json 2> /dev/null | wc -l)" = 3 ]; then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
# the larger model answers the probe and every stored question that some probe question has near it
step answer_$BIG answer "$WORK" $BIG $BIG_MODEL $BIG_KEYS $LIMIT || { echo "THE LARGER MODEL FAILED - no student was started"; exit 1; }
[ -z "${G4_SMALL:-}" ] && rm -rf "$HF_HOME/hub/models--${BIG_MODEL//\//--}"
for r in $RUNS; do IFS='|' read -r name model keys <<< "$r"
  # a model's files are deleted once both its steps are finished: all the models would not fit on the disk together
  step answer_$name answer "$WORK" $name $model $keys $LIMIT && step read_$name read "$WORK" $name $model $keys teacher=$BIG $LIMIT \
    && [ -z "${G4_SMALL:-}" ] && rm -rf "$HF_HOME/hub/models--${model//\//--}"
done
python "$HERE/g4.py" table "$WORK" "$WORK/g4.csv"
python "$HERE/g4.py" limits "$WORK"
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g4.csv"
