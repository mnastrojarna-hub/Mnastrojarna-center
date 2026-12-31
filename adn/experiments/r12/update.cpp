#include "common.h"
#include <numeric>
struct Store{
 vector<unsigned> data[4];int fd[4],last=-1;long len[4],loads=0,moved=0,bytes=0;
 bool slot;
 Store(bool base,int l,bool slot):slot(slot){
  for(int j=0;j<(base?1:4);j++){
   string path=name(base?"train":"t"+to_string(j),l);
   len[j]=filesystem::file_size(path);
   fd[j]=open(path.c_str(),O_RDONLY);
   if(slot)bytes=max(bytes,len[j]);
   else{data[j]=getfile(path);bytes+=len[j];}
  }
  if(slot)data[0].resize(bytes/4);
 }
 Engine<true> get(int j){
  if(slot&&j!=last){
   assert(pread(fd[j],data[0].data(),len[j],0)==len[j]);
   last=j;loads++;moved+=len[j];
  }
  return Engine<true>(data[slot?0:j].data());
 }
};
int main(int argc,char**argv){
 int l=stoi(argv[1]),k=stoi(argv[2]),step=stoi(argv[3]),batch=stoi(argv[4]),slot=stoi(argv[5]);
 bool base=k==-2;
 auto te=readset("all.bin",7590);
 Table model{};
 if(!base)assert(ifstream("router.bin",ios::binary).read((char*)&model,sizeof(model)));
 Store store(base,l,slot);
 vector<double> timing;long changes=0,ns=0;double active=0,mb=0,a=0,b=0;
 for(int rep=0;rep<3;rep++){
  auto start=Clock::now();
  vector<Scores> scores(te.size());
  vector<int> prev(te.size(),-1);
  changes=ns=0;active=mb=a=b=0;store.loads=store.moved=0;store.last=-1;
  for(int begin=0;begin<(int)te.size();begin+=batch){
   int end=min((int)te.size(),begin+batch);
   vector<array<double,65>> prob(end-begin);
   for(int pos=32;pos<97;pos+=step){
    int stop=min(97,pos+step);
    vector<pair<int,double>> todo[4];
    for(int i=begin;i<end;i++){
     if(base){todo[0].emplace_back(i,1.);continue;}
     auto& s=scores[i];
     for(int t=pos==32?0:pos-step;t<pos;t++){
      for(int q=max(0,t-4);q<=t-2;q++){
       unsigned h=2166136261u;
       for(int r=q;r<=t;r++)h=(h^tolower(te[i][r]))*16777619u;
       auto& v=model[(h^(h>>16))%B];
       for(int j=0;j<4;j++)s[j]+=v[j];
      }
     }
     Selection pick(s,k,0);
     if(prev[i]!=-1){ns++;changes+=prev[i]!=pick.rank[0];}
     prev[i]=pick.rank[0];
     for(int j=0;j<pick.n;j++)todo[pick.rank[j]].emplace_back(i,pick.weights[j]);
    }
    for(int j=0;j<4;j++)if(todo[j].size()){
     auto engine=store.get(j);
     for(auto [i,w]:todo[j]){
      int state=0;
      for(int r=pos-5;r<pos-1;r++)state=engine.advance(state,te[i][r]);
      for(int t=pos;t<stop;t++){
       Vec v;
       state=engine.advance(state,te[i][t-1]);
       engine.emit(state,v);
       prob[i-begin][t-32]+=w*v[te[i][t]];
      }
      active+=stop-pos;mb+=(stop-pos)*double(store.len[j])/1.e6;
     }
    }
   }
   for(int i=begin;i<end;i++)for(double p:prob[i-begin])(i<7000?a:b)-=log2(p);
  }
  timing.push_back(chrono::duration<double>(Clock::now()-start).count());
 }
 rusage ru{};getrusage(RUSAGE_SELF,&ru);
 cout<<setprecision(10)<<l<<","<<k<<","<<step<<","<<batch<<","<<slot<<","<<active/(7590*65)<<","<<mb/(7590*65)+(base?0:sizeof(model)/1.e6)<<","<<store.bytes/1.e6+(base?0:sizeof(model)/1.e6)<<","<<ru.ru_maxrss<<","<<changes/double(max(1L,ns))<<","<<store.loads<<","<<store.moved/1.e6<<","<<median(timing)<<","<<a/455000<<","<<b/38350<<endl;
}
