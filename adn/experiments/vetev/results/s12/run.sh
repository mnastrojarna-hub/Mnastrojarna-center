#!/bin/bash
# S12: the value of the certainty cap, continued with one thread for real (the first runner let numpy take more cores).
# A run whose rows are already in the table of its draw is skipped.
S=/tmp/claude-0/s/533341901677/scratchpad; CODE=/home/user/Mnastrojarna-center/adn/experiments/vetev; PY=$S/venv/bin/python
export OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 NUMEXPR_NUM_THREADS=1 THREADS=1
for seed in 0 1 2; do for set in "0 0" "0.5 0.5"; do set -- $set; for cap in 0.9 0.97 0.99 1.0; do
  csv=$S/s12/s12_jp_$seed.csv
  if [ -f $csv ] && $PY -I -c "
import pandas as pd, sys
d = pd.read_csv(sys.argv[1]); d = d[(d.together == float(sys.argv[2])) & (d.stubborn == float(sys.argv[3])) & (d.cap == float(sys.argv[4])) & (d['round'] == 8)]
sys.exit(0 if len(d) else 1)" $csv $1 $2 $cap; then continue; fi
  $PY $CODE/world.py life $S/build/e1 jp $csv evaluators=2 error=0.1 rounds=8 change=0.1 seed=$seed together=$1 stubborn=$2 cap=$cap > $S/s12/last.out 2>&1 || { echo "FAILED seed $seed together $1 cap $cap: $(tail -n 1 $S/s12/last.out | cut -c1-200)"; exit 1; }
  echo "$(date -u +%H:%M:%S) done seed $seed together $1 stubborn $2 cap $cap"
done; done; done
echo "all done"
