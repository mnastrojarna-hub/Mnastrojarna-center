#!/bin/bash
# The series G1c (is it the facts, or the deriving? the world of rules with the right intermediate values put in and a
# growing load of facts in the weights) has its own machines.  Always control them through this script:
#   bash adn/gpu/g1c.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g1c, all three draws of the world
#   bash adn/gpu/g1c.sh part=w0 ...     machine adn-g1cw0: the draw 0 of the world (w1, w2 likewise)
# (G1C_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G1C_PART=${1#part=}; shift;; esac
case "${G1C_PART:-}" in ""|w0|w1|w2) ;; *) echo "G1C_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g1c${G1C_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
