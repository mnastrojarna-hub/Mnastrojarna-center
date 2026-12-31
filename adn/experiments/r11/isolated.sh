set -eu
echo "format,$(head -1 runs.csv)" > isolated.csv
for cfg in "serve 0 0" "serve 0 1" "serve 4 1" "micro 1 1" "micro 4 1" "micro 4 1" "micro 1 1" "serve 4 1" "serve 0 1" "serve 0 0";do
 set -- $cfg
 row=$(./"$1" "$2" "$3")
 echo "$1,$row" >> isolated.csv
done
