#!/bin/bash
# The first series (G1: memory in tiers of certainty on real questions).  One machine, adn-g1, runs everything:
#   bash adn/gpu/g1.sh check | up | status | peek PATTERN | pull | watch | export FOLDER | down yes
# Its long runs do not depend on each other, so each can have a machine of its own:
#   G1_PART=c3t | c3m | c7t | c7m   machine adn-g1c3t ...: the model with 3 or 7 billion weights, t: tiers, m: memory by address
# The part can also be the first argument, which a permission rule for this script covers (a variable in front is not covered):
#   bash adn/gpu/g1.sh part=X ...     the same as G1_PART=X bash adn/gpu/g1.sh ...
case "${1:-}" in part=*) G1_PART=${1#part=}; shift;; esac
case "${G1_PART:-}" in ""|c3t|c3m|c7t|c7m) ;; *) echo "G1_PART must be c3t, c3m, c7t, c7m or empty"; exit 1;; esac
G1_SERIES=g1${G1_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
