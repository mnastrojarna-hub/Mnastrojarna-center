#!/bin/bash
# The second series (G1b) has its own machine, adn-g1b.  Always control it through this script:
#   bash adn/gpu/g1b.sh check | up | status | pull | watch | export FOLDER | down yes
# deploy.py called without it addresses the machine of the first series (adn-g1).
G1_SERIES=g1b exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
