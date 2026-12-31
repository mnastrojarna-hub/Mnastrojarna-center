#include "pyramid.h"
int main(int argc,char**argv){
 int l=stoi(argv[1]),z=stoi(argv[2]);
 Hierarchy h(l,z,7);
 bool fresh=argc>3;
 auto te=readset(fresh?"fresh.bin":"all.bin",fresh?9948:7590);
 vector<unsigned char> label(te.size());assert(ifstream(fresh?"fresh.labels":"topics.bin",ios::binary).read((char*)label.data(),te.size()));
 ofstream f;if(fresh)f.open("paired"+to_string(l)+"-"+to_string(z)+".csv");
 double total[10][2]{},used[10]{},second[10]{},third[10]{};
 for(int i=0;i<int(te.size());i++){
  Context c;int s=0;const Row&r=te[i];double per[10]{};
  for(int t=1;t<=96;t++){
   s=h.m.advance(s,r[t-1]);if(t<32)continue;
   Vec v;h.m.emit(s,v);auto x=h.tips(s,c,r,t,7);
   for(int j=0;j<10;j++){
    Choice pick(x,min(j,7),j==7?1:j==8?2:3);
    double p=pick.prob(x,r[t],v[r[t]]);
    assert(p>0&&p<=1.00001);
    per[j]-=log2(p);
    int n=__builtin_popcount(pick.mask);used[j]+=n>0;second[j]+=n>1;third[j]+=n>2;
   }
  }
  if(fresh)f<<int(label[i]);
  for(int j=0;j<10;j++){
   total[j][i>=7000]+=per[j];
   if(fresh)f<<","<<setprecision(10)<<per[j]/65;
  }
  if(fresh)f<<endl;
 }
 for(int j=0;j<10;j++){
  double n=te.size()*65;
  cout<<setprecision(10)<<l<<","<<z<<","<<j<<","<<h.bytes(min(j,7))<<","<<total[j][0]/455000<<","<<total[j][1]/(n-455000)<<","<<used[j]/n<<","<<second[j]/n<<","<<third[j]/n<<endl;
 }
}
