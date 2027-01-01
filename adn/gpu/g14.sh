#!/bin/bash
# The series G14 (a pyramid of parts by area that grows by fill, in the world of rules) has its own machines.
# Always control them through this script:
#   bash adn/gpu/g14.sh check | up ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g14, all three draws of the world
#   bash adn/gpu/g14.sh part=w0 ...     machine adn-g14w0: the draw 0 of the world (w1 to w4 likewise)
# (G14_PART=w0 in front of the command does the same as part=w0.)
case "${1:-}" in part=*) G14_PART=${1#part=}; shift;; esac
case "${G14_PART:-}" in ""|w0|w1|w2|w3|w4) ;; *) echo "G14_PART must be w0, w1, w2, w3, w4 or empty"; exit 1;; esac
G1_SERIES=g14${G14_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
