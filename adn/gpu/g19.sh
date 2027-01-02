#!/bin/bash
# The series G19 (does a memory of solved problems give back to a coarse public model its reasoning?) has its own
# machines.  Always control them through this script:
#   bash adn/gpu/g19.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g19: the pairs with 1.7 and 4 billion weights
#   bash adn/gpu/g19.sh part=b ...     machine adn-g19b: the pair with 8 billion weights
# (G19_PART=b in front of the command does the same as part=b.)
case "${1:-}" in part=*) G19_PART=${1#part=}; shift;; esac
case "${G19_PART:-}" in ""|b) ;; *) echo "G19_PART must be b or empty"; exit 1;; esac
G1_SERIES=g19${G19_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
