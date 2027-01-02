#!/bin/bash
# The series G20 (the first heap on a real model across kinds of tasks: a coarse public model with one added part
# trained on a mix of three kinds of tasks with their memories, against its exact twin) has its own machine, adn-g20.
# Always control it through this script:
#   bash adn/gpu/g20.sh check | up card=A40 ... | status | peek PATTERN | pull | watch | export FOLDER | down yes
G1_SERIES=g20 exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
