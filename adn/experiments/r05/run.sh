#!/usr/bin/env bash
# Run from r05. Assumes the prepared R04 datasets. Overwrites the local results.
set -euo pipefail
export MKL_NUM_THREADS=1 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
workers=${1:-4}
test -s ../r04/data/sets.pt
python check.py
python lifelong.py "$workers"
python alternatives.py "$workers"
python plastic.py "$workers"
python confirm.py "$workers"
python runners.py alt "$workers"
python runners.py main "$workers"
python runners.py plastic "$workers"
python isolate.py "$workers"
python near.py "$workers"
python memory.py
python conflict.py
python conflict.py fresh
python export.py --build
python analysis.py
python figures.py
python validate.py
python ledger.py
python repair_summary.py
