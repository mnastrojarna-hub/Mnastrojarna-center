#define LEAVES 16
#include "live.h"
struct Event{U key;int topic,route,y;float p[2];};
struct Examples{
 vector<Event> tr[4],val[4],test;
 void read(){
  Hierarchy h(8,0,7);Tree tree;tree.load();
  for(int split:{0,1}){
   auto te=readset(split?"all.bin":"fresh.bin",split?7590:9948);
   vector<unsigned char> labels(te.size());
   assert(ifstream(split?"topics.bin":"fresh.labels",ios::binary).read((char*)labels.data(),labels.size()));
   int n[4]{};
   for(unsigned i=0;i<te.size();i++){
    auto&r=te[i];int topic=labels[i],s=0;Paths path;Context c;U key=0;
    auto& out=split?test:(n[topic]++%4==0?val[topic]:tr[topic]);
    for(int t=1;t<=96;t++){
     key=(key<<8)+r[t-1];s=h.m.advance(s,r[t-1]);if(t<32)continue;
     if(t%8==0)c.update(*h.router,r,t);auto x=h.tips(s,c,r,t,7);if(t%8==0)path.route(tree.model,describe(r,t,c),2,2);
     Extra z;z.add(tree,path,s,path.n);Vec v;h.m.emit(s,v);
     int y=r[t];double p=Choice(x,7,3).prob(x,y,v[y]);
     out.push_back({key,topic,c.id[0],y,{float(p),float(z.prob(y,p))}});
    }
   }
  }
 }
};
struct RuleC{U key;unsigned char byte;unsigned char spare[7];};
struct Val{int y;double gain[2];};
U code(const Event&e,int order,int local){return (e.key&((1ULL<<(8*order))-1))|((U)(local?e.route:0)<<56);}
int main(){
 Examples data;data.read();ofstream f("memory.csv");
 f<<"length,local,verified,stage,base,records,bytes,hits,world,sports,business,science,all\n";
 for(int n:{4,5,6,7})for(int local:{0,1}){
  map<U,Val> pool;
  for(int stage=0;stage<=4;stage++){
   if(stage){
    int d=stage-1;
    vector<pair<U,int>> a;
    for(auto&e:data.tr[d])a.push_back({code(e,n,local),e.y});
    sort(a.begin(),a.end());
    for(size_t i=0;i<a.size();){
     size_t j=i;int best=0,b=0;
     while(j<a.size()&&a[i].first==a[j].first){
      size_t r=j+1;while(r<a.size()&&a[r]==a[j])r++;
      if(int(r-j)>best){best=r-j;b=a[j].second;}j=r;
     }
     if(best>=2&&best*2>int(j-i))pool[a[i].first]={b,{0.,0.}};
     i=j;
    }
    for(auto&e:data.val[d]){
     auto it=pool.find(code(e,n,local));if(it==pool.end())continue;
     for(int b:{0,1})it->second.gain[b]+=log2(.875+.125*(e.y==it->second.y)/e.p[b]);
    }
   }
   for(int verified:{0,1})for(int b:{0,1}){
    vector<RuleC> table;
    for(auto&kv:pool)if(!verified||kv.second.gain[b]>.1)table.push_back({kv.first,(unsigned char)kv.second.y,{}});
    if(stage==4&&n==7&&local&&b==0)ofstream("mem"+to_string(verified)+".bin",ios::binary).write((char*)table.data(),table.size()*sizeof(RuleC));
    double loss[5]{};int cnt[5]{},hits=0;
    for(auto&e:data.test){
     U u=code(e,n,local);double p=e.p[b];
     auto it=lower_bound(table.begin(),table.end(),u,[](auto&x,U k){return x.key<k;});
     if(it!=table.end()&&it->key==u){hits++;p=.875*p+.125*(it->byte==e.y);}
     for(int j:{e.topic,4}){cnt[j]++;loss[j]-=log2(p);}
    }
    f<<setprecision(10)<<n<<","<<local<<","<<verified<<","<<stage<<","<<b<<","<<table.size()<<","<<table.size()*sizeof(RuleC)<<","<<hits;
    for(int j=0;j<5;j++)f<<","<<loss[j]/cnt[j];
    f<<endl;
   }
  }
 }
}
