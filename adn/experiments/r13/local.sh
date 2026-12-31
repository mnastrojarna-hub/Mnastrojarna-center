set -eu
for f in context growth skills;do
 g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing "$f.cpp" -o "$f"
 ./"$f"
done
python analyze.py
bash speed.sh
bash fast.sh
bash repeat.sh
