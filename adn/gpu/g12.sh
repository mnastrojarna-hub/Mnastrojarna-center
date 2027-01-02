#!/bin/bash
# The series G12 (how coarse may the weights be when the facts lie in the memory: coarse weights learned from the
# first step, with the memory and without it; the world of rules) has its own machines.  Always control them through this script:
#   bash adn/gpu/g12.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g12, all three draws of the world
#   bash adn/gpu/g12.sh part=w0 ...     machine adn-g12w0: the draw 0 of the world (w1, w2 likewise)
# (G12_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G12_PART=${1#part=}; shift;; esac
case "${G12_PART:-}" in ""|w0|w1|w2) ;; *) echo "G12_PART must be w0, w1, w2 or empty"; exit 1;; esac
G1_SERIES=g12${G12_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
