set -eu
head -1 compact.csv > repeat.csv
for cfg in "7 2 8 0" "7 0 8 0" "7 2 8 -1" "7 0 8 -1" "1 0 64 0" "0 0 8 -1";do
 ./lookup $cfg >> repeat.csv
done
