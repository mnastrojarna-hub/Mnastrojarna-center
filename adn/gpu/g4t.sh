#!/bin/bash
# The series G4t (the trained form of G4: a small model trained to read a memory of a larger model's answers, against the
# same traffic trained into its weights) has its own machines.  Always control them through this script.
# The card must have 48 GB (the larger model has 14.8 billion weights):
#   bash adn/gpu/g4t.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g4t, both students
#   bash adn/gpu/g4t.sh part=a ...     machine adn-g4ta: the exact student (Qwen3 with 1.7 billion weights, every size of the traffic)
#   bash adn/gpu/g4t.sh part=b ...     machine adn-g4tb: the student with three values of a weight (4 billion weights, the largest size)
# (G4T_PART=a in front of the command does the same as part=a.)
case "${1:-}" in part=*) G4T_PART=${1#part=}; shift;; esac
case "${G4T_PART:-}" in ""|a|b) ;; *) echo "G4T_PART must be a, b or empty"; exit 1;; esac
G1_SERIES=g4t${G4T_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
