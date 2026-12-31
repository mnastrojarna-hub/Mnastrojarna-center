#include "delta.h"
int main(int argc,char**argv){
 int l=stoi(argv[1]);
 auto mem=getfile(name("train",l));Core m(mem.data());
 auto tr=readset("train.bin",110000);
 vector<unsigned char> label(tr.size());
 assert(ifstream("labels.bin",ios::binary).read((char*)label.data(),label.size()));
 vector<U> counts;counts.reserve(110000*96);
 for(int i=0;i<110000;i++){
  int s=0;
  for(int t=1;t<=96;t++){
   s=m.advance(s,tr[i][t-1]);
   counts.push_back((U(s)<<12)|(unsigned(tr[i][t])<<4)|(label[i]<<2)|style(tr[i],t));
  }
 }
 sort(counts.begin(),counts.end());
 ofstream files[2][3];
 for(int d:{0,1})for(int z:{0,1,2})files[d][z].open(path(l,d,z),ios::binary);
 long rows=0;
 for(size_t i=0;i<counts.size();){
  int state=counts[i]>>12;
  int global[256]{},sub[8][256]{},n[8]{},total=0;
  while(i<counts.size()&&int(counts[i]>>12)==state){
   auto v=counts[i++];int b=(v>>4)&255,j=(v>>2)&3,k=4+(v&3);
   global[b]++;total++;sub[j][b]++;n[j]++;sub[k][b]++;n[k]++;
  }
  rows++;
  for(int j=0;j<8;j++){
   if(n[j]<4||n[j]==total)continue;
   double best=0,w=0;int target=0;
   for(int b=0;b<256;b++)if(sub[j][b]>=3&&global[b]<total){
    double p=double(global[b])/total,q=double(sub[j][b])/n[j];
    double score=(q-p)*sqrt(n[j]/(p*(1-p)+.01));
    if(score>best){
     best=score;target=b;w=(q-p)/(1-p)*n[j]/(n[j]+15.);
    }
   }
   for(int z:{0,1,2})if(best>=1.5+z&&w>.005){
    Rule v{unsigned(state*4+j%4),(unsigned char)target,(unsigned char)round(255*min(.75,w)),(unsigned short)min(n[j],65535)};
    files[j/4][z].write((char*)&v,sizeof(v));
   }
  }
 }
 cout<<l<<" "<<rows<<endl;
}
