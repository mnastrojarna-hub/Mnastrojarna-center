#!/bin/bash
# The runs of the world of facts (world.py), one after another; a finished run is skipped, a stopped one continues.
#   chain_e.sh PYTHON OUT_DIR STAGE [key=value ...]      the keys go to every run (size of the world, questions)
#   STAGE: first (network without the memory; with it; with it and no changes of the world)
#          small (a four times smaller network without and with the memory)
#          cell  (with the memory, coarse weights and only a part of the network computed)
PY=$1; OUT=$2; STAGE=$3; shift 3; HERE=$(dirname "$0"); T=${THREADS:-4}
run() { name=$1; shift; [ -f $OUT/$name.json ] || THREADS=$T $PY -u -I "$HERE/world.py" train $OUT $name "$@" > $OUT/$name.out 2>&1; }
case $STAGE in
  first) run b0 memory=0 changes=1 "$@"; run jp memory=1 changes=1 "$@"; run j memory=1 changes=0 "$@" ;;
  small) run b0xs memory=0 changes=1 d=64 hidden=256 "$@"; run jpxs memory=1 changes=1 d=64 hidden=256 "$@" ;;
  cell)  run jpcell memory=1 changes=1 hidden=4096 groups=32 active=4 table=16 "$@" ;;
esac
