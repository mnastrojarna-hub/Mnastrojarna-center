#!/bin/bash
# The series G4 (a small model whose memory grows in use, against a larger model) has its own machines.
# Always control them through this script.  The card must have 48 GB (the larger model has 14.8 billion weights):
#   bash adn/gpu/g4.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g4, both streams
#   G4_PART=a bash adn/gpu/g4.sh ...     machine adn-g4a: the stream of search queries
#   G4_PART=b bash adn/gpu/g4.sh ...     machine adn-g4b: the stream of quiz questions
# deploy.py called without it addresses the machine of the first series (adn-g1).
# The part can also be the first argument, which a permission rule for this script covers (a variable in front is not covered):
#   bash adn/gpu/g4.sh part=X ...     the same as G4_PART=X bash adn/gpu/g4.sh ...
case "${1:-}" in part=*) G4_PART=${1#part=}; shift;; esac
case "${G4_PART:-}" in ""|a|b) ;; *) echo "G4_PART must be a, b or empty"; exit 1;; esac
G1_SERIES=g4${G4_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
