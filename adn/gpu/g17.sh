#!/bin/bash
# The series G17 (a weight with several values by the kind of question: the direction coefficient chosen by the query,
# by the first layer or by the memory cell; the world of rules in areas) has its own machines.  Always control them through this script:
#   bash adn/gpu/g17.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g17, all three draws of the world
#   bash adn/gpu/g17.sh part=w0 ...     machine adn-g17w0: the draw 0 of the world (w1, w2 likewise)
# (G17_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G17_PART=${1#part=}; shift;; esac
case "${G17_PART:-}" in ""|w0|w1|w2) ;; *) echo "G17_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g17${G17_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
