#include <bits/stdc++.h>
using namespace std;
using Row=array<unsigned char,97>;
constexpr int B=32768;
using Scores=array<float,4>;
using Table=array<Scores,B>;
template<class F> void features(const Row&r,int end,F use){
 for(int i=0;i<end;i++){
  unsigned h=2166136261u;
  for(int j=i;j<min(i+5,end);j++){
   h=(h^tolower(r[j]))*16777619u;
   if(j-i>=2)use((h^(h>>16))%B);
  }
 }
}
Scores route(const Table& model,const Row&r){
 Scores sums{};
 features(r,32,[&](int h){for(int j=0;j<4;j++)sums[j]+=model[h][j];});
 return sums;
}
#ifndef EVAL
int main(){
 Table model{}; Scores totals{};
 ifstream f("train.bin",ios::binary),g("labels.bin",ios::binary);
 Row row;
 while(f.read((char*)&row,97)){
  int k=g.get();assert(k>=0&&k<4);
  features(row,97,[&](int h){model[h][k]++;totals[k]++;});
 }
 for(auto& scores:model)for(int j=0;j<4;j++)
  scores[j]=log((scores[j]+1)/(totals[j]+B));
 ofstream("router.bin",ios::binary).write((char*)&model,sizeof(model));
}
#endif
