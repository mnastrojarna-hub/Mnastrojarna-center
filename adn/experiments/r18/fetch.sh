set -eu
mkdir -p data
cd data
if ! test -s s3.amazonaws.com;then
 curl --retry 3 -fsSL https://s3.amazonaws.com/text-datasets/babi_tasks_1-20_v1-2.tar.gz -o temp
 mv temp s3.amazonaws.com
fi
echo '84f5296ab9a1ad0dc9464e08c491d65cd08830fca3acae9ab86f75e0fb81573c  s3.amazonaws.com' | sha256sum -c -
tar xzf s3.amazonaws.com --wildcards '*/en/qa*.txt'
