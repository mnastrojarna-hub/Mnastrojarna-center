#!/bin/bash
# Series G21 on a rented graphics card, from start to end: the public models with three values of a weight run as
# their PACKED files in the runtime of their maker (llama.cpp, the maker's fork), against the common 4-bit files of
# exact models of the same megabytes.  Measured: megabytes on the disk and on the card, speed, quality on the sets of
# series G2 and on all arithmetic problems with whole replies.  Nothing is trained.  docs/15, chapter 28.
#     bash adn/gpu/run21.sh            (results and logs go to /workspace/g21, or give another folder as the first argument)
# Every step is skipped when it is already done, so the command can be started again after a stop.
WORK=${1:-/workspace/g21}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$WORK"; BEGAN=$(date +%s)
export HF_HOME=${HF_HOME:-$WORK/hf} TOKENIZERS_PARALLELISM=false USE_HUB_KERNELS=NO
command -v python > /dev/null || { mkdir -p "$WORK/bin" && ln -sf "$(command -v python3)" "$WORK/bin/python" && export PATH="$WORK/bin:$PATH"; }
NEED='transformers>=5.5.1 accelerate pandas pyarrow huggingface_hub scipy scikit-learn'  # scipy, scikit-learn: the word index of the memory (g1.Index)
have() { python -c "import transformers, pandas, pyarrow, huggingface_hub, scipy, sklearn; from packaging.version import Version as V; assert V(transformers.__version__) >= V('5.5.1')" 2> /dev/null; }
have || python -m pip install -q -U $NEED 2>&1 | tail -1
have || python -m pip install -q -U --break-system-packages $NEED 2>&1 | tail -1
python -c "import torch; torch.zeros(1).cuda(); print('card:', torch.cuda.get_device_name(0))" 2> /dev/null || { echo "NO CARD - nothing was started"; exit 1; }
# every module that the programs of this series import must load here: seconds, before anything that costs time
python "$HERE/imports.py" g2.py g19.py g21.py || { echo "A PACKAGE IS MISSING - nothing was started"; exit 1; }

step() {  # step NAME PROGRAM arguments...
  name=$1; program=$2; shift 2
  if [ -f "$WORK/$name.done" ]; then echo "$(date -u +%H:%M) skip $name (done)"; return 0; fi
  echo "$(date -u +%H:%M) start $name   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
  if python -u "$HERE/$program" "$@" > "$WORK/$name.log" 2>&1; then touch "$WORK/$name.done"; grep -h "right\|problems\|MB\|nq " "$WORK/$name.log" | cut -c1-260
  else echo "FAILED $name: last lines of $WORK/$name.log"; tail -5 "$WORK/$name.log"; return 1; fi
}

# 1. the questions (before the long build of the runtime, so a fault in the data step costs a minute): the knowledge sets of series G2 and all 1,319 arithmetic problems (as in series G19c)
step data2 g2.py data "$WORK" || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }
step data19 g19.py data "$WORK" limit=1319 || { echo "THE DATA STEP FAILED - nothing else was started"; exit 1; }


# 2. the runtime: the maker's fork of llama.cpp (its README: branch prism runs the packed files on the card), built here
SERVER=$WORK/llama.cpp/build/bin/llama-server
if [ ! -x "$SERVER" ]; then
  echo "$(date -u +%H:%M) start build of the runtime"
  command -v cmake > /dev/null && command -v git > /dev/null || { apt-get update -qq > /dev/null 2>&1; apt-get install -y -qq cmake git build-essential > "$WORK/apt.log" 2>&1; }
  rm -rf "$WORK/llama.cpp" && git clone -q --depth 1 --branch prism https://github.com/PrismML-Eng/llama.cpp "$WORK/llama.cpp" || { echo "THE RUNTIME COULD NOT BE FETCHED - nothing else was started"; exit 1; }
  git -C "$WORK/llama.cpp" rev-parse HEAD > "$WORK/llama_commit.txt"
  ( cmake -S "$WORK/llama.cpp" -B "$WORK/llama.cpp/build" -DGGML_CUDA=ON -DLLAMA_CURL=OFF -DCMAKE_BUILD_TYPE=Release && cmake --build "$WORK/llama.cpp/build" -j "$(nproc)" --target llama-server ) > "$WORK/build.log" 2>&1
  [ -x "$SERVER" ] || { echo "THE BUILD OF THE RUNTIME FOR THE CARD FAILED - nothing else was started. Last lines of $WORK/build.log:"; tail -15 "$WORK/build.log"; exit 1; }
  echo "$(date -u +%H:%M) runtime built from commit $(cat "$WORK/llama_commit.txt")   [$(( ($(date +%s) - BEGAN) / 60 )) min since the start]"
fi

# 3. a trial of a few minutes on the smallest packed model: eight questions of every set.  The runtime, the packed
# format on the card and the form of the prompt all show here, and nothing long starts when one of them is wrong.
if [ ! -f "$WORK/trial.done" ]; then
  mkdir -p "$WORK/trial" && ln -sf "$WORK/g2data.json" "$WORK/trial/g2data.json" && ln -sf "$WORK/g19data.json" "$WORK/trial/g19data.json" && cp "$WORK/llama_commit.txt" "$WORK/trial/"
  python -u "$HERE/g21.py" run "$WORK/trial" t17 prism-ml/Ternary-Bonsai-1.7B-gguf Ternary-Bonsai-1.7B-PQ2_0.gguf "$SERVER" bits=2.125 limit=8 > "$WORK/trial.log" 2>&1
  grep -h "right\|MB" "$WORK/trial.log" | cut -c1-300
  # passed: the result is there, no request failed, the model is on the card, and at least three of eight sums end with an answer line
  if python - "$WORK/trial/g21_t17.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))
rows = [x for v in r["sets"].values() for x in v]
ok = not any(x["failed"] for x in rows) and r["card_megabytes_model"] > 200 and sum(x["ended"] for x in r["sets"]["gsm"]) >= 3
print("trial:", "no failed request" if not any(x["failed"] for x in rows) else "FAILED REQUESTS", "| on the card", r["card_megabytes_model"], "MB | sums with an answer line", sum(x["ended"] for x in r["sets"]["gsm"]), "of", len(r["sets"]["gsm"]))
sys.exit(0 if ok else 1)
PY
  then touch "$WORK/trial.done"; echo "$(date -u +%H:%M) trial passed"
  else echo "TRIAL FAILED - nothing else was started. Last lines of $WORK/trial.log and of the runtime's log:"; tail -8 "$WORK/trial.log"; tail -8 "$WORK/trial/server_t17.log"; exit 1; fi
fi

# 4. the runs.  NAME|REPOSITORY|FILE|KEYS.  t: packed model with three values of a weight.  qNk: the common 4-bit file
# of the exact Qwen3 (for 1.7 billion weights its maker publishes no 4-bit file; the most used public one is taken).
# Pairs of about the same megabytes: t4 and q17k (1.1 GB), t8 and q4k (2.2 and 2.5 GB), t27 and q8k (6.0 and 5.0 GB).
RUNS="t4|prism-ml/Ternary-Bonsai-4B-gguf|Ternary-Bonsai-4B-PQ2_0.gguf|bits=2.125
q17k|unsloth/Qwen3-1.7B-GGUF|Qwen3-1.7B-Q4_K_M.gguf|bits=4.85
t8|prism-ml/Ternary-Bonsai-8B-gguf|Ternary-Bonsai-8B-PQ2_0.gguf|bits=2.125
q4k|Qwen/Qwen3-4B-GGUF|Qwen3-4B-Q4_K_M.gguf|bits=4.85
t17|prism-ml/Ternary-Bonsai-1.7B-gguf|Ternary-Bonsai-1.7B-PQ2_0.gguf|bits=2.125
t27|prism-ml/Ternary-Bonsai-2.5-27B-GGUF|Ternary-Bonsai-2.5-27B-PTQ1_0.gguf|bits=1.76
q8k|Qwen/Qwen3-8B-GGUF|Qwen3-8B-Q4_K_M.gguf|bits=4.85"
for r in $RUNS; do IFS='|' read -r name repo file keys <<< "$r"
  step run_$name g21.py run "$WORK" $name $repo $file "$SERVER" $keys; rm -f "$WORK/models/$file"
  python "$HERE/g21.py" limits "$WORK" > "$WORK/g21_limits.log" 2>&1
done
echo "=== G21 RESULTS BEGIN ==="
python "$HERE/g21.py" table "$WORK" "$WORK/g21.csv"
python "$HERE/g21.py" limits "$WORK" | tee "$WORK/g21_limits.log"
echo "=== G21 RESULTS END ==="
echo "$(date -u +%H:%M) all done in $(( ($(date +%s) - BEGAN) / 60 )) min. Results: $WORK/g21.csv"
