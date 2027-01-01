#!/bin/bash
# The series G7 (the pyramid learned in one network: a nested family of public models and a small learned head that
# says when the smallest part is enough) has its own machine, adn-g7.  Always control it through this script.
# A card with 24 GB is enough:
#   bash adn/gpu/g7.sh check | up ... | status | peek PATTERN | pull | watch | export FOLDER | down yes
# deploy.py called without it addresses the machine of the first series (adn-g1).
G1_SERIES=g7 exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
