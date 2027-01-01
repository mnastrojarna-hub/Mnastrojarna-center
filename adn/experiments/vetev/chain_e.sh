#!/bin/bash
# The runs of the world of facts (world.py), one after another; a finished run is skipped.
#   chain_e.sh PYTHON OUT_DIR STAGE QUESTIONS_MILLION
#   STAGE: first (network without the memory, with it, with it and no changes of the world)
#          small (a four times smaller network without and with the memory)
#          cell  (with the memory, coarse weights and only a part of the network computed)
PY=$1; OUT=$2; STAGE=$3; Q=$4; HERE=$(dirname "$0"); T=${THREADS:-4}
run() { name=$1; shift; [ -f $OUT/$name.json ] || THREADS=$T $PY -u -I "$HERE/world.py" train $OUT $name questions=$Q "$@" > $OUT/$name.out 2>&1; }
case $STAGE in
  first) run b0_q$Q memory=0 changes=1; run jp_q$Q memory=1 changes=1; run j_q$Q memory=1 changes=0 ;;
  small) run b0xs_q$Q memory=0 changes=1 d=64 hidden=256; run jpxs_q$Q memory=1 changes=1 d=64 hidden=256 ;;
  cell)  run jpcell_q$Q memory=1 changes=1 hidden=4096 groups=32 active=4 table=16 ;;
esac
