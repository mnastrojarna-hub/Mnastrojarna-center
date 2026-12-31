#include "live.h"
int main(int argc,char**argv){
 int l=stoi(argv[1]),mask=stoi(argv[2]),k=stoi(argv[3]);
 auto te=readset("test.bin",7000);Hierarchy h(l,0,mask);
 unique_ptr<Tree> tree;
 if(k){tree=make_unique<Tree>();tree->load();}
 vector<double> timing;U hash=0;
 for(int rep=0;rep<3;rep++){
  auto start=Clock::now();mt19937 rng(1320);U sum=0;
  for(Row r:te){
   Context c;Paths path;int s=0;
   for(int t=27;t<32;t++)s=h.m.advance(s,r[t]);
   for(int t=32;t<96;t++){
    double u=(rng()+.5)/4294967296.;int y=-1;
    if(mask){
     auto x=h.tips(s,c,r,t,mask);
     if(k){
      if(t%8==0)path.route(tree->model,describe(r,t,c),k,k);
      Extra z;z.add(*tree,path,s,path.n);
      for(int j=0;j<z.n;j++){
       if(u<z.w[j]){y=z.b[j];break;}
       u-=z.w[j];
      }
      if(y<0)u/=1-z.mass;
     }
     if(y<0){
      Choice pick(x,mask,3);
      for(int a=0;a<3&&y<0;a++)for(int j=0;j<x[a].n;j++){
       double w=x[a].w[j]*pick.scale;
       if(u<w){y=x[a].b[j];break;}
       u-=w;
      }
      if(y<0)u/=1-pick.mass;
     }
    }
    if(y<0)y=h.m.sample(s,u,true);
    sum=sum*31+y;r[t]=y;s=h.m.advance(s,y);
   }
  }
  timing.push_back(chrono::duration<double>(Clock::now()-start).count());
  if(rep)assert(hash==sum);hash=sum;
 }
 rusage ru{};getrusage(RUSAGE_SELF,&ru);
 cout<<l<<","<<mask<<","<<k<<","<<h.bytes(mask)+(k?filesystem::file_size("tree.dat"):0)<<","<<ru.ru_maxrss<<","<<median(timing)<<","<<hash<<endl;
}
