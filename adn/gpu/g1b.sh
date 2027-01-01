#!/bin/bash
# The second series (G1b) has its own machine, adn-g1b.  Always control it through this script:
#   bash adn/gpu/g1b.sh check | up | status | pull | watch | export FOLDER | down yes
# deploy.py called without it addresses the machine of the first series (adn-g1).
# On several machines at once (the steps do not depend on each other):
#   G1B_PART=h2 | h3 | h4   machine adn-g1bh2 / h3 / h4: only the two public models, questions of 2 / 3 / 4 steps
#   G1B_PART=f              machine adn-g1bf: only the world of facts
# The part can also be the first argument, which a permission rule for this script covers (a variable in front is not covered):
#   bash adn/gpu/g1b.sh part=X ...     the same as G1B_PART=X bash adn/gpu/g1b.sh ...
case "${1:-}" in part=*) G1B_PART=${1#part=}; shift;; esac
case "${G1B_PART:-}" in ""|h2|h3|h4|f) ;; *) echo "G1B_PART must be h2, h3, h4, f or empty"; exit 1;; esac
G1_SERIES=g1b${G1B_PART:-} exec python3 "$(dirname "$(readlink -f "$0")")/deploy.py" "$@"
