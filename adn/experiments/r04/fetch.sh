set -eu
mkdir -p data
cd data
getfile() { curl -fLsS --retry 2 -m 180 "$1" -o "$2" && wc -c "$2"; }
getfile https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz mnist.npz &
getfile https://archive.ics.uci.edu/static/public/59/letter+recognition.zip letter.zip &
getfile https://archive.ics.uci.edu/static/public/240/human+activity+recognition+using+smartphones.zip har.zip &
for f in train-images-idx3-ubyte train-labels-idx1-ubyte t10k-images-idx3-ubyte t10k-labels-idx1-ubyte;do getfile "https://storage.googleapis.com/tensorflow/tf-keras-datasets/$f.gz" "$f.gz" & done
for f in train test;do getfile "https://raw.githubusercontent.com/mhjabreel/CharCnn_Keras/master/data/ag_news_csv/$f.csv" "$f.csv" & done
for f in usps usps.t;do getfile "https://www.csie.ntu.edu.tw/~cjlin/libsvmtools/datasets/multiclass/$f.bz2" "$f.bz2" & done
wait
cd ..
sha256sum -c hashes.txt
