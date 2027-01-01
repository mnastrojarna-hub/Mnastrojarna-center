#!/bin/bash
# The series G1d (is it how much there is to remember, or only slow learning? the world of rules with the same rules in
# every run, the same number of things and a different amount to remember, learned until settled) has its own machines.  Always control them through this script:
#   bash adn/gpu/g1d.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g1d, all three draws of the world
#   bash adn/gpu/g1d.sh part=w0 ...     machine adn-g1dw0: the draw 0 of the world (w1, w2 likewise)
# (G1D_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G1D_PART=${1#part=}; shift;; esac
case "${G1D_PART:-}" in ""|w0|w1|w2) ;; *) echo "G1D_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g1d${G1D_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
