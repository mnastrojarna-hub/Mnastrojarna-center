#include "store.h"
int main(int argc,char**argv){
 int l=stoi(argv[1]),step=stoi(argv[2]),batch=stoi(argv[3]),slot=stoi(argv[4]);
 bool base=step==0;
 auto te=readset("test.bin",7000);
 Table model{};
 if(!base)assert(ifstream("router.bin",ios::binary).read((char*)&model,sizeof(model)));
 Store store(base,l,slot);
 vector<double> timing;
 U checksum=0;
 for(int rep=0;rep<3;rep++){
  auto start=Clock::now();
  vector<Row> x=te;
  vector<Scores> scores(te.size());
  vector<int> state(te.size());
  mt19937 gen(1221);
  store.loads=store.moved=0;store.last=-1;
  for(int begin=0;begin<(int)te.size();begin+=batch){
   int end=min((int)te.size(),begin+batch);
   vector<Selection> picks;
   for(int pos=32;pos<96;pos++){
    if(!base&&(pos-32)%step==0){
     picks.clear();
     for(int i=begin;i<end;i++){
      auto& s=scores[i];
      for(int t=pos==32?0:pos-step;t<pos;t++){
       for(int q=max(0,t-4);q<=t-2;q++){
        unsigned h=2166136261u;
        for(int r=q;r<=t;r++)h=(h^tolower(x[i][r]))*16777619u;
        auto& v=model[(h^(h>>16))%B];
        for(int j=0;j<4;j++)s[j]+=v[j];
       }
      }
      picks.emplace_back(s,0,0);
     }
    }
    vector<pair<int,double>> todo[4];
    for(int i=begin;i<end;i++){
     double u=(gen()+.5)/4294967296.;
     int j=0;
     if(!base){
      auto& sel=picks[i-begin];int k=0;
      while(k+1<sel.n&&u>=sel.weights[k])u-=sel.weights[k++];
      j=sel.rank[k];u/=sel.weights[k];
     }
     todo[j].emplace_back(i,u);
    }
    for(int j=0;j<4;j++)if(!todo[j].empty()){
     auto engine=store.get(j);
     for(auto [i,u]:todo[j]){
      int s=state[i];
      if(!base||pos==32){
       s=0;for(int z=pos-5;z<pos-1;z++)s=engine.advance(s,x[i][z]);
      }
      s=engine.advance(s,x[i][pos-1]);state[i]=s;
      x[i][pos]=engine.sample(s,u,true);
     }
    }
   }
  }
  timing.push_back(chrono::duration<double>(Clock::now()-start).count());
  U h=0;
  for(auto& row:x)for(int i=32;i<96;i++)h=h*31+row[i];
  if(rep)assert(h==checksum);
  checksum=h;
 }
 rusage ru{};getrusage(RUSAGE_SELF,&ru);
 cout<<setprecision(10)<<l<<","<<step<<","<<batch<<","<<slot<<","<<store.bytes/1.e6+(base?0:sizeof(model)/1.e6)<<","<<ru.ru_maxrss<<","<<store.loads<<","<<store.moved/1.e6<<","<<median(timing)<<","<<checksum<<endl;
}
