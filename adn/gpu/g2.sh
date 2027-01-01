#!/bin/bash
# The series G2 (the heap of adopted parts on public models) has its own machine, adn-g2.  Always control it through this script:
#   bash adn/gpu/g2.sh check | up | status | pull | watch | export FOLDER | down yes
# deploy.py called without it addresses the machine of the first series (adn-g1).
G1_SERIES=g2 exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
