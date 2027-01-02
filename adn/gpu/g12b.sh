#!/bin/bash
# The second stage of the series G12 (a language model trained from nothing on real text, with exact or coarse weights,
# with a memory of text or without it) has its own machines.  Always control them through this script:
#   bash adn/gpu/g12b.sh check | up card=... | status | peek PATTERN | pull | watch | export FOLDER | down yes     one machine, adn-g12b: the sizes s and m
#   bash adn/gpu/g12b.sh part=s ...     machine adn-g12bs: the size s alone (m, l likewise)
# (G12B_PART=s in front of the command does the same as part=s.)
case "${1:-}" in part=*) G12B_PART=${1#part=}; shift;; esac
case "${G12B_PART:-}" in ""|s|m|l) ;; *) echo "G12B_PART must be s, m, l or empty"; exit 1;; esac
G1_SERIES=g12b${G12B_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
