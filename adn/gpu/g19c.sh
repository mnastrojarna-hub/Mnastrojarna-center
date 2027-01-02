#!/bin/bash
# The series G19c (does the coarse public model lose arithmetic, or does it only fail to finish its replies?) has its
# own machine, adn-g19c.  Always control it through this script:
#   bash adn/gpu/g19c.sh check | up card=A40 hours=6 | status | peek PATTERN | pull | watch | export FOLDER | down yes
G1_SERIES=g19c exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
