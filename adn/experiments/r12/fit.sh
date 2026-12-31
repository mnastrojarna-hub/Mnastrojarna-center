set -eu
python prepare.py "$1"
g++ -O3 -std=c++17 fit.cpp -o fit
g++ -O3 -std=c++17 ../r11/pack.cpp -o pack
for p in train t0 t1 t2 t3 r0 r1 r2 r3;do
 ./fit $(($(stat -c%s "$p.bin")/97)) "$p.bin" > "$p.log"
 for l in 1 2 4 8 16;do ./pack "$l";mv "$l.micro" "$p-$l.dat";done
 echo "$p $(wc -c < "$p.bin")"
done
