#!/bin/bash
# Series G4t on a rented graphics card, from start to end: the trained form of series G4.  A small model is trained on the
# traffic that a larger model answered, once to read a memory of it and once with the traffic going into its weights.
# The card needs 48 GB: the larger model has 14.8 billion weights.
#     bash adn/gpu/run4t.sh            (results and logs go to /workspace/g4t, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# A step that fails does not stop the ones after it, except the data and the larger model: every student needs those.
# G4T_SMALL=1: everything tiny, to try the script on a processor; then G4T_MODELS (folder with the models), G4T_DATA
# ("NQ_DIR TRIVIA_TRAIN TRIVIA_VALID") and G2_DENSE (folder with the address model) point to files already here.
WORK=${1:-/workspace/g4t}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
# USE_HUB_KERNELS=NO: the model library does not fetch speed-up parts for the card at load; the models run on its plain code
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow scikit-learn scipy huggingface_hub'
have() { python -c "import transformers, pandas, pyarrow, sklearn, scipy, huggingface_hub; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
# a system Python that refuses installs (Ubuntu 24.04) gets the flag that allows them: the machine is thrown away afterwards
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch, transformers; print('torch', torch.__version__, '| transformers', transformers.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
# without a card nothing is started (a rented machine with a faulty card would otherwise spend hours on its processor)
[ -n "${G4T_SMALL:-}" ] || python -c "import torch, sys; torch.zeros(1).cuda()" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }

# NAME|MODEL|KEYS|SIZES.  q: the unmodified Qwen3, exact weights.  t: the public model with three values of a weight made
# from the same Qwen3 (2.125 bits a weight in its packed file; here its unpacked copy, the same numbers).
# The student the limits are set on is trained at every size of the traffic, the three-valued one at the largest only.
if [ -n "${G4T_SMALL:-}" ]; then
  M=${G4T_MODELS:?folder with the models}; L=${G4T_LIMIT:-20}; DATA_KEYS="limit=$L"; TRIAL=""; TUNE_KEYS="epochs=2 batch=4"   # a small batch: a processor has little memory
  TEACHER="big|$M/Qwen/Qwen3-0.6B|"; STUDENTS="q06|$M/Qwen/Qwen3-0.6B||$((L * 4)),$((L * 12))"
else
  DATA_KEYS=""; TUNE_KEYS=""; TEACHER="q14|Qwen/Qwen3-14B|batch=48"
  Q17="q17|Qwen/Qwen3-1.7B||1000,3000,10000"; T4="t4|prism-ml/Ternary-Bonsai-4B-unpacked|weight_bits=2.125|10000"
  STUDENTS="$Q17 $T4"; TRIAL="t17|prism-ml/Ternary-Bonsai-1.7B-unpacked|weight_bits=2.125"
  # on two machines at once: the results folder g4ta takes the exact student, g4tb the three-valued one
  case "$(basename "$WORK")" in g4ta) STUDENTS="$Q17"; TRIAL="q06|Qwen/Qwen3-0.6B|";; g4tb) STUDENTS="$T4";; esac
  echo "students here: $(for r in $STUDENTS; do printf '%s ' "${r%%|*}"; done)"
fi
IFS='|' read -r BIG BIG_MODEL BIG_KEYS <<< "$TEACHER"

step() {  # step NAME g4t.py-arguments...
  local name=$1; shift
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/g4t.py" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|traffic\|examples" "$WORK/$name.log" | cut -c1-300
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

step data data "$WORK" ${G4T_DATA:-} $DATA_KEYS || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
# a trial of a few minutes on tiny data of its own: the smallest model as the larger one, a small student through every
# step (answers, untrained reading, both kinds of training, the table).  If the machine or a model's input format is
# wrong, it shows here (the log prints replies) and nothing long starts.
if [ -n "$TRIAL" ] && [ ! -f "$WORK/trial.done" ]; then
  IFS='|' read -r name model keys <<< "$TRIAL"; T="$WORK/trial"; mkdir -p "$T" && ln -sf "$WORK/data.json" "$T/data.json"; bad=0
  { python -u "$HERE/g4t.py" data "$T" ${G4T_DATA:-} limit=12 && python -u "$HERE/g4t.py" answer "$T" small Qwen/Qwen3-0.6B traffic=1 \
    && python -u "$HERE/g4t.py" base "$T" $name $model $keys teacher=small \
    && python -u "$HERE/g4t.py" tune "$T" $name $model $keys teacher=small mode=read size=144 epochs=1 \
    && python -u "$HERE/g4t.py" tune "$T" $name $model $keys teacher=small mode=weights size=48 epochs=1 \
    && python -u "$HERE/g4t.py" table "$T" "$T/g4t.csv"; } > "$WORK/trial.log" 2>&1 || bad=1
  grep -h "right on\|examples" "$WORK/trial.log" | cut -c1-300
  if [ $bad = 0 ] && [ "$(ls "$T"/g4t_*.json 2> /dev/null | wc -l)" = 4 ]; then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
# the larger model answers the probe and gate questions and the whole traffic
step answer_$BIG answer "$WORK" $BIG $BIG_MODEL $BIG_KEYS traffic=1 || { echo "THE LARGER MODEL FAILED - no student was started"; exit 1; }
# A finished model's files are deleted: all the models would not fit on the disk together.  The library keeps the files
# of every model in one shared folder (hub/blobs; a model's own folder holds only links), so the whole download folder
# goes.  Nothing is loaded at that moment, and the next model is downloaded anew.
gone() { [ -n "${G4T_SMALL:-}" ] || rm -rf "$HF_HOME/hub" "$HF_HOME/xet"; df -h "$WORK" | tail -1 | awk '{print "disk: used " $3 " of " $2}'; }
gone "$BIG_MODEL"
for r in $STUDENTS; do IFS='|' read -r name model keys sizes <<< "$r"
  step base_$name base "$WORK" $name $model $keys teacher=$BIG
  for size in ${sizes//,/ }; do for mode in read weights; do
    step tune_${name}_${mode}_$size tune "$WORK" $name $model $keys teacher=$BIG mode=$mode size=$size $TUNE_KEYS
  done; done
  gone "$model"
done
python "$HERE/g4t.py" table "$WORK" "$WORK/g4t.csv" > "$WORK/table.log" 2>&1; cat "$WORK/table.log"
python "$HERE/g4t.py" limits "$WORK" > "$WORK/limits.log" 2>&1; cat "$WORK/limits.log"
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g4t.csv"
