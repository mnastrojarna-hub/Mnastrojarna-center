#!/bin/bash
# The runs of the research branch, one after another (one job at a time on this machine).
# Usage: chain.sh PYTHON DATA_DIR OUT_DIR STAGE      STAGE = map | more | deep
# A run that already has its NAME.json is skipped; an interrupted run continues from where it saved itself.
PY=$1; DATA=$2; OUT=$3; STAGE=$4
HERE=$(dirname "$0")
run() { kind=$1; name=$2; shift 2; [ -f "$OUT/$name.json" ] || $PY -I -u "$HERE/net.py" $kind "$DATA" "$OUT" $name "$@" >> "$OUT/chain.log" 2>&1; }
mkdir -p "$OUT"

# the learning rate: chosen once, for the plain small network, on the validation text; then the same for everyone
for lr in 0.001 0.002 0.004; do run train lr_$lr tokens=2.5 lr=$lr; done
LR=$($PY -I -c "
import json, sys
print(min((json.load(open(f'$OUT/lr_{lr}.json'))['bpb_valid'], lr) for lr in ('0.001', '0.002', '0.004'))[1])")
echo "learning rate $LR" >> "$OUT/chain.log"

# Everything in "map" and "more" repeats methods that are already known from the literature (a table of weights learned
# in training, a learned choice of neurons, both together).  "map" is the one confirmation on our own code; "more" holds
# the finer comparisons, run only when there is machine time to spare.
if [ "$STAGE" = map ]; then
  T=20
  run train s tokens=$T lr=$LR
  run train t16 tokens=$T lr=$LR table=16
  run post s_table16 s table table=16
  run post s_tuned16 s tuned table=16 tokens=1
  run post s_table4 s table table=4
  run post s_tuned4 s tuned table=4 tokens=1
  run train t4 tokens=$T lr=$LR table=4
  touch "$OUT/a.done"
  # only a part of the neurons is computed: the same multiply-adds as the plain small network
  run train sparse tokens=$T lr=$LR hidden=2048 groups=16 active=4
  # both together: the same megabytes and the same multiply-adds as the plain small network
  run train cell tokens=$T lr=$LR hidden=4096 groups=32 active=4 table=16
  # how much two runs of the same network differ when only the random start changes
  run train s_seed1 tokens=$T lr=$LR seed=1
  touch "$OUT/map.done"
fi
if [ "$STAGE" = more ]; then
  T=20
  run train t16late tokens=$T lr=$LR table=16 table_start=0.75
  run train xs tokens=$T lr=$LR d=64 hidden=256
  run train s_seed2 tokens=$T lr=$LR seed=2
  run train wide tokens=$T lr=$LR hidden=2048
  run post wide_oracle wide oracle groups=16 active=4
  run post wide_pointer wide pointer groups=16 active=4 tokens=2
  run train big tokens=$T lr=$LR d=256 hidden=1024
  run train big_t16 tokens=$T lr=$LR d=256 hidden=1024 table=16
  run post big_table16 big table table=16
  touch "$OUT/more.done"
fi
if [ "$STAGE" = deep ]; then
  T=150   # the whole training text once
  run train deep_s tokens=$T lr=$LR
  run train deep_cell tokens=$T lr=$LR hidden=4096 groups=32 active=4 table=16
  touch "$OUT/deep.done"
fi
