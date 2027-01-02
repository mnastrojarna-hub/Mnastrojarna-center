#!/bin/bash
# The series G21 (the packed coarse models measured against 4-bit files of the same megabytes) has its own machine,
# adn-g21.  Always control it through this script:
#   bash adn/gpu/g21.sh check | up card=A40 hours=5 | status | peek PATTERN | pull | watch | export FOLDER | down yes
G1_SERIES=g21 exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
