set -eu
for f in tree compare;do
 g++ -I. -O3 -std=c++17 -fno-strict-aliasing "$f.cpp" -o "$f"
 ./"$f"
done
