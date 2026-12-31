set -eu
for f in tree compare;do
 g++ -iquote . -O3 -std=c++17 -fno-strict-aliasing "$f.cpp" -o "r13_$f"
 ./"r13_$f"
done
