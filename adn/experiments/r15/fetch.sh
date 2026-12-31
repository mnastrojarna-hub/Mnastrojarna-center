set -eu
mkdir -p data
getfile(){ if ! test -s data/$1;then curl -fsSL --max-time 150 --retry 2 "$2" -o data/$1.part && mv data/$1.part data/$1;fi; wc -c data/$1; }
getfile squad.json https://rajpurkar.github.io/SQuAD-explorer/dataset/train-v1.1.json
getfile dev.json https://rajpurkar.github.io/SQuAD-explorer/dataset/dev-v1.1.json
getfile drama.txt https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt
getfile cz.conllu https://raw.githubusercontent.com/UniversalDependencies/UD_Czech-CAC/master/cs_cac-ud-train.conllu
getfile cztest.conllu https://raw.githubusercontent.com/UniversalDependencies/UD_Czech-CAC/master/cs_cac-ud-test.conllu
