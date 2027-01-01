#!/bin/bash
# The series G3a (the chessboard: weights as sums of entries of one table, learned with the network, in the world of
# rules) has its own machines.  Always control them through this script:
#   bash adn/gpu/g3a.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g3a, all three draws of the world
#   bash adn/gpu/g3a.sh part=w0 ...     machine adn-g3aw0: the draw 0 of the world (w1, w2 likewise)
# (G3A_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G3A_PART=${1#part=}; shift;; esac
case "${G3A_PART:-}" in ""|w0|w1|w2) ;; *) echo "G3A_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g3a${G3A_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
