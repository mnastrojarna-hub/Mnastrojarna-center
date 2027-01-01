#!/bin/bash
# The series G3b (how many table entries to sum into a weight: the chessboard with 2 to 20 summed entries, learned with
# the network in the world of rules) has its own machines.  Always control them through this script:
#   bash adn/gpu/g3b.sh check | up ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g3b, all three draws of the world
#   bash adn/gpu/g3b.sh part=w0 ...     machine adn-g3bw0: the draw 0 of the world (w1, w2 likewise)
# (G3B_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G3B_PART=${1#part=}; shift;; esac
case "${G3B_PART:-}" in ""|w0|w1|w2) ;; *) echo "G3B_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g3b${G3B_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
