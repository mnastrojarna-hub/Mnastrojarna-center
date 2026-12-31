#!/usr/bin/env bash
# Run in a local clone, with both pinned tree objects and a prepared Python env.
# All outputs go into a new directory outside the clone.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(git -C "$here" rev-parse --show-toplevel)
experiment=388d87ebf13c3cdbf6f8e394c0d9e221222fe955
review=8ddab2980a205bed2ae44fb4af79b0637885012c
git -C "$repo" cat-file -e "$experiment^{commit}"
git -C "$repo" cat-file -e "$review^{commit}"
dir=$(mktemp -d)
echo "Working directory: $dir"
cd "$dir"
mkdir -p op/results r09 r11 r14 data models work/{full,short} control output
extract(){
  git -C "$repo" show "$1:adn/experiments/$2" > "$3"
  if [[ $3 == *.py ]]; then
    python -c 'from pathlib import Path; import sys; f=Path(sys.argv[1]); f.write_text(f.read_text().rstrip()+"\n")' "$3"
  fi
}
for script in llm_raster llm_pairs ngram_scale r11_frontier deeper_table; do
  extract "$review" "oponentura/$script.py" "op/$script.py"
done
for table in llm_raster_2000 llm_raster_7000 llm_pairs; do
  extract "$review" "oponentura/results/$table.csv" "op/results/$table.csv"
done
for src in r09/lm.py r11/data.py r14/summary.csv; do
  extract "$experiment" "$src" "$src"
done
get_input(){
  curl -fsSL --retry 3 "$1" -o "$2"
}
for part in train test; do
  get_input "https://raw.githubusercontent.com/mhjabreel/CharCnn_Keras/master/data/ag_news_csv/$part.csv" "data/$part.csv"
done
for name in distilgpt2 gpt2 gpt2-medium gpt2-large; do
  mkdir -p "models/$name"
  org=openai-community
  if [[ $name == distilgpt2 ]]; then org=distilbert; fi
  for f in model.safetensors config.json; do
    get_input "https://huggingface.co/$org/$name/resolve/main/$f" "models/$name/$f"
  done
  ln -s "../models/$name" "work/$name"
done
for f in merges.txt vocab.json tokenizer.json; do
  get_input "https://huggingface.co/openai-community/gpt2/resolve/main/$f" "models/gpt2/$f"
done
grep -v '  work/' "$here/inputs.sha256" | sha256sum -c -
export HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 USE_TF=0 USE_FLAX=0 TOKENIZERS_PARALLELISM=false
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
(
 cd work
 python -u ../op/llm_raster.py ../r09/lm.py ../data ../r11 full 7000 distilgpt2 gpt2
 python -u ../op/llm_raster.py ../r09/lm.py ../data ../r11 short 2000 distilgpt2 gpt2 gpt2-medium gpt2-large
 python ../op/llm_pairs.py pairs.csv short
)
sha256sum -c "$here/inputs.sha256"
python "$here/verify.py" op/results work output
python "$here/overlap.py" work output
(
 cd control
 python "$here/align.py" ../r09/lm.py ../data ../r11 ../op ../r14/summary.csv
 tr -d '\r' <aligned.csv >../output/aligned.csv
)
echo "Reproduction complete: $dir/output"
