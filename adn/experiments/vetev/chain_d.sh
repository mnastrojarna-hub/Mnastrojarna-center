#!/bin/bash
# Experiment D for one model: every way of using the memory, one after another.
# Usage: chain_d.sh PYTHON OUT_DIR MODEL        (OUT_DIR was made by `memq.py build`; an interrupted run continues)
PY=$1; OUT=$2; MODEL=$3
HERE=$(dirname "$0"); TAG=${MODEL//\//_}
run() { $PY -I -u "$HERE/memq.py" answer "$OUT" "$MODEL" "$@" >> "$OUT/chain_$TAG.log" 2>&1; }
run alone; run pasted; run loop
run bias2 valid; run bias4 valid
# the bonus is chosen on the validation questions; only the chosen one is then run on the test questions
B=$($PY -I -c "
import json, sys
sys.path.insert(0, '$HERE'); import memq
items = {i['id']: i for i in json.load(open('$OUT/items.json'))['items']}
score = lambda b: sum(memq.right(r['text'], items[r['id']]['answers']) for r in map(json.loads, open(f'$OUT/answers_${TAG}_{b}.jsonl')) if items[r['id']]['part'] == 'valid')
print(max(('bias2', 'bias4'), key=score))")
run $B test
touch "$OUT/done_$TAG"
