set -eu
python prepare.py "$1"
python ../r12/engines.py
g++ -I. -O3 -std=c++17 fit.cpp -o fit
g++ -I. -O3 -std=c++17 ../r11/pack.cpp -o pack
./fit 110000 train.bin
g++ -I. -O3 -std=c++17 ../r12/router.cpp -o router
./router
g++ -I. -std=c++17 -O3 -fno-strict-aliasing learn.cpp -o learn
for l in 4 8 16;do
 ./pack "$l"
 mv "$l.micro" "train-$l.dat"
 ./learn "$l"
done
bash sweep.sh
bash more.sh
python check.py
