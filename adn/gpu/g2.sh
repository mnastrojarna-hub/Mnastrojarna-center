#!/bin/bash
# The series G2 (the heap of adopted parts on public models) has its own machines.  Always control them through this script:
#   bash adn/gpu/g2.sh check | up | status | pull | watch | export FOLDER | down yes          one machine, adn-g2, all nine runs
#   G2_PART=a bash adn/gpu/g2.sh ...     machine adn-g2a: the models up to 4 billion weights
#   G2_PART=b bash adn/gpu/g2.sh ...     machine adn-g2b: the two models with 8 billion weights
# deploy.py called without it addresses the machine of the first series (adn-g1).
# The part can also be the first argument, which a permission rule for this script covers (a variable in front is not covered):
#   bash adn/gpu/g2.sh part=X ...     the same as G2_PART=X bash adn/gpu/g2.sh ...
case "${1:-}" in part=*) G2_PART=${1#part=}; shift;; esac
case "${G2_PART:-}" in ""|a|b) ;; *) echo "G2_PART must be a, b or empty"; exit 1;; esac
G1_SERIES=g2${G2_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
