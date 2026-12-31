#include "live.h"
struct Event{unsigned s;int top,leaf,y;double p,high;};
struct New{unsigned key;unsigned char byte,w;unsigned short pad;};
unsigned key(const Event&e,int mode){
 int node=mode==0?0:mode==1?e.top:e.leaf;
 return (e.s<<11)+node;
}
vector<New> fit(const vector<Event>& data,int mode,int n,int budget){
 vector<U> v;
 for(int i=0;i<n;i++)v.push_back((U(key(data[i],mode))<<8)|data[i].y);
 sort(v.begin(),v.end());
 vector<pair<double,New>> cands;
 for(size_t i=0;i<v.size();){
  int best=0,b=0;size_t j=i;
  while(j<v.size()&&(v[j]>>8)==(v[i]>>8)){
   size_t u=j+1;while(u<v.size()&&v[u]==v[j])u++;
   if(int(u-j)>best){best=u-j;b=v[j]&255;}j=u;
  }
  int m=j-i;
  if(best>=2){
   double w=min(.35,best/(m+32.));
   cands.push_back({double(best)*best/m,{unsigned(v[i]>>8),(unsigned char)b,(unsigned char)round(255*w),0}});
  }
  i=j;
 }
 stable_sort(cands.begin(),cands.end(),[](auto& a,auto& b){return a.first>b.first;});
 vector<New> a;for(auto& it:cands)if(int(a.size())<budget)a.push_back(it.second);
 sort(a.begin(),a.end(),[](auto& x,auto& y){return x.key<y.key;});return a;
}
int main(){
 Tree tree;tree.load();Hierarchy h(8,0,7);
 auto te=readset("fresh.bin",9948);vector<Event> data;
 vector<double> evidence(1088);vector<int> seen(1088);
 for(int i=0;i<9948;i++){
  auto&r=te[i];Context c;Paths path;int s=0;
  for(int t=1;t<=96;t++){
   s=h.m.advance(s,r[t-1]);if(t<32)continue;
   Vec v;h.m.emit(s,v);auto tips=h.tips(s,c,r,t,7);
   if(t%8==0)path.route(tree.model,describe(r,t,c),2,2);
   int y=r[t];double p=Choice(tips,7,3).prob(tips,y,v[y]);
   Extra a,z;a.add(tree,path,s,path.upper);z.add(tree,path,s,path.n);
   double up=a.prob(y,p);
   data.push_back({unsigned(s),path.id[0],path.id[1],y,z.prob(y,p),up});
   if(i<5000)for(int j=0;j<path.n;j++){
    int id=path.id[j];if(id<64)continue;auto item=tree.find(id,s);if(!item)continue;
    double w=path.w[j]*item->weight/255.;
    evidence[id]+=log2(((1-w)*up+w*(item->byte==y))/up);seen[id]++;
   }
  }
 }
 ofstream f("growth.csv");f<<"observed,level,budget,added,areas,hit_pct,static_bpb,after_bpb,change_pct\n";
 for(int n:{500,2000,5000})for(int level=0;level<3;level++)for(int budget:{512,4096,16384}){
  auto items=fit(data,level,n*65,budget);set<int> areas;
  for(auto& x:items)areas.insert(x.key&2047);
  double a=0,b=0;int hits=0;
  for(size_t i=5000*65;i<data.size();i++){
   auto& e=data[i];double p=e.p;unsigned k=key(e,level);
   auto it=lower_bound(items.begin(),items.end(),k,[](auto& z,unsigned k){return z.key<k;});
   if(it!=items.end()&&it->key==k){hits++;p+=it->w/255.*((it->byte==e.y)-p);}
   a-=log2(e.p);b-=log2(p);
  }
  double d=4948.*65;
  f<<setprecision(10)<<n<<","<<level<<","<<budget<<","<<items.size()<<","<<areas.size()<<","<<100*hits/d<<","<<a/d<<","<<b/d<<","<<100*(b/a-1)<<endl;
 }
 ofstream g("prune.csv");g<<"criterion,kept,bytes,bpb\n";
 for(int mode=0;mode<2;mode++)for(int n:{0,64,256,512,768,1024}){
  vector<int> order(1024),use(1088);iota(order.begin(),order.end(),64);
  stable_sort(order.begin(),order.end(),[&](int a,int b){return mode?evidence[a]>evidence[b]:seen[a]>seen[b];});
  long bytes=0;
  for(int j=0;j<n;j++){use[order[j]]=1;bytes+=tree.rules[order[j]].size()*sizeof(Change);}
  double loss=0;
  for(int i=5000;i<9948;i++){
   auto&r=te[i];Context c;Paths path;int s=0;
   for(int t=1;t<=96;t++){
    s=h.m.advance(s,r[t-1]);if(t<32)continue;
    Vec v;h.m.emit(s,v);auto tips=h.tips(s,c,r,t,7);
    if(t%8==0)path.route(tree.model,describe(r,t,c),2,2);
    int y=r[t];double p=Choice(tips,7,3).prob(tips,y,v[y]);
    Extra z;z.add(tree,path,s,path.n,&use);loss-=log2(z.prob(y,p));
   }
  }
  g<<setprecision(10)<<mode<<","<<n<<","<<bytes<<","<<loss/(4948*65)<<endl;
 }
}
