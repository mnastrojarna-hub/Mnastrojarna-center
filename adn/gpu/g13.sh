#!/bin/bash
# The series G13 (a pyramid whose levels were taught to say "sure / unsure": the Qwen1.5 models with 0.5 to 14 billion
# weights, unmodified and tuned, on the MMLU questions) has its own machines.  Always control them through this script.
# The card must have 48 GB for the model with 14 billion weights:
#   bash adn/gpu/g13.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g13, all five models
#   bash adn/gpu/g13.sh part=a ...     machine adn-g13a: the model with 14 billion weights
#   bash adn/gpu/g13.sh part=b ...     machine adn-g13b: the four smaller models
# (G13_PART=a in front of the command does the same as part=a.)
case "${1:-}" in part=*) G13_PART=${1#part=}; shift;; esac
case "${G13_PART:-}" in ""|a|b) ;; *) echo "G13_PART must be a, b or empty"; exit 1;; esac
G1_SERIES=g13${G13_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
