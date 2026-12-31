set -eu
echo "format,$(head -1 speed.csv)" > repeat.csv
for cfg in "speed 4 0 0" "speed 8 0 0" "fast 16 7 0" "fast 8 7 0" "fast 8 7 2" "fast 8 7 2" "fast 8 7 0" "fast 16 7 0" "speed 8 0 0" "speed 4 0 0";do
 set -- $cfg
 row=$(./"$1" "$2" "$3" "$4")
 echo "$1,$row" >> repeat.csv
done
