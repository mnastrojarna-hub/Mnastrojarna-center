#!/bin/bash
# The series G19t (a coarse public model trained to read a memory of solved problems, against its exact twin with the
# same training) has its own machine, adn-g19t.  Always control it through this script:
#   bash adn/gpu/g19t.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes
G1_SERIES=g19t exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
