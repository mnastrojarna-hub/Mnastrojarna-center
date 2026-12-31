#include "base.h"
#define EVAL
#include "router.cpp"
struct Selection{
 int rank[4]={0,1,2,3},n=0;
 double weights[4]{};
 Selection(const Scores &s,int k,int label){
  stable_sort(rank,rank+4,[&](int i,int j){return s[i]>s[j];});
  if(k==-1){rank[0]=label;n=1;weights[0]=1;return;}
  n=k?k:1;
  double z=0;
  for(int j=0;j<4;j++){
   weights[j]=k==5?1.:exp((s[rank[j]]-s[rank[0]])/9.);
   z+=weights[j];
  }
  if(k==5)n=4;
  if(!k){
   double covered=weights[0];
   while(n<4&&covered<.85*z)covered+=weights[n++];
  }
  z=accumulate(weights,weights+n,0.);
  for(int j=0;j<n;j++)weights[j]/=z;
 }
};
vector<unsigned> getfile(string path){
 vector<unsigned> v(filesystem::file_size(path)/4);
 ifstream f(path,ios::binary);assert(f.read((char*)v.data(),v.size()*4));return v;
}
string name(string prefix,int l){return prefix+"-"+to_string(l)+".dat";}
