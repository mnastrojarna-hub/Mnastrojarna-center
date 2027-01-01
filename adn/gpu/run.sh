#!/bin/bash
# Series G1 on a rented graphics card, from start to end.  One command:
#     bash adn/gpu/run.sh            (results and logs go to /workspace/g1, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
# A step that fails does not stop the ones after it.  At the end the table of results is printed between two marks.
WORK=${1:-/workspace/g1}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf}   # the models (about 25 GB) are kept beside the results
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=4.45 accelerate pandas pyarrow scikit-learn scipy huggingface_hub'
# a system Python that refuses installs (Ubuntu 24.04) gets the flag that allows them: the machine is thrown away afterwards
python -m pip install -q -U $NEED 2>&1 | tail -1
python -c "import transformers, pandas, pyarrow, sklearn, scipy, huggingface_hub" 2> /dev/null || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch; print('torch', torch.__version__, '| card:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'NONE - this would run on the processor')"
step() {  # step NAME g1.py-arguments...
  name=$1; shift
  if [ -f "$WORK/$name.done" ]; then echo "$(date +%H:%M) skip $name (done)"; return; fi
  echo "$(date +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/g1.py" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; fi
}
Q=Qwen/Qwen2.5
step data data "$WORK"
# a trial of two minutes on the smallest model: if the machine is set up wrongly, it shows here and nothing long starts
if [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial" && ln -sf "$WORK/data.json" "$WORK/trial/data.json"
  if python -u "$HERE/g1.py" tune "$WORK/trial" $Q-0.5B tiers limit=256 test_limit=16 epochs=1 > "$WORK/trial.log" 2>&1; then touch "$WORK/trial.done"; echo "$(date +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log:"; tail -15 "$WORK/trial.log"; exit 1; fi
fi
# 1. the unmodified models: the line to compare with (minutes each)
# On several machines at once, by the name of the results folder: g1 does everything; g1c3t, g1c3m, g1c7t, g1c7m do one
# long run each (the model with 3 or 7 billion weights; t: memory in tiers, m: memory found by the address) and no table.
case "$(basename "$WORK")" in g1c3t) ONE="3B tiers 1.0";; g1c3m) ONE="3B memory 1.0";; g1c7t) ONE="7B tiers 1.5";; g1c7m) ONE="7B memory 1.5";; *) ONE="";; esac
if [ -n "$ONE" ]; then
  read -r m v h <<< "$ONE"; echo "one run here: tune_${m}_$v"
  step tune_${m}_$v tune "$WORK" $Q-$m $v hours=$h
  echo "$(date +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/res_*.json"; exit 0
fi
for m in 0.5B 1.5B 3B 7B; do step base_$m base "$WORK" $Q-$m; done
# 2. the new element on the middle model, with its control and the adopted base
for v in tiers hidden memory closed; do step tune_1.5B_$v tune "$WORK" $Q-1.5B $v hours=1.0; done
# 3. the same on a smaller and on a bigger model
for m in 0.5B 3B; do for v in tiers memory; do step tune_${m}_$v tune "$WORK" $Q-$m $v hours=1.0; done; done
# 4. the biggest model that fits on one card with 24 GB
for v in tiers memory; do step tune_7B_$v tune "$WORK" $Q-7B $v hours=1.5; done
python "$HERE/g1.py" table "$WORK" "$WORK/g1.csv"
tar czf "$WORK/g1_results.tgz" -C "$WORK" $(cd "$WORK" && ls res_*.json *.log g1.csv 2>/dev/null)
echo "$(date +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g1.csv and $WORK/g1_results.tgz"
