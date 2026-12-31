#include "delta.h"
struct Layer{
 vector<Rule> a;
 void load(string file){
  a.resize(filesystem::file_size(file)/sizeof(Rule));
  assert(ifstream(file,ios::binary).read((char*)a.data(),a.size()*sizeof(Rule)));
 }
 const Rule* find(unsigned key)const{
  auto p=lower_bound(a.begin(),a.end(),key,[](const Rule& r,unsigned k){return r.key<k;});
  return p==a.end()||p->key!=key?nullptr:&*p;
 }
};
struct Tip{
 int b[4]{},n=0;double w[4]{},sum=0;
 void add(int v,double p){b[n]=v;w[n++]=p;sum+=p;}
 double prob(int target)const{
  double x=0;for(int j=0;j<n;j++)if(target==b[j])x+=w[j];return x;
 }
};
struct Context{
 Scores scores{};int cursor=0;
 int id[4]{},n=0;double weight[4]{};
 void update(const Table& model,const Row&r,int t){
  while(cursor<t){
   int i=cursor++;
   for(int a=max(0,i-4);a<=i-2;a++){
    unsigned h=2166136261u;
    for(int q=a;q<=i;q++)h=(h^tolower(r[q]))*16777619u;
    auto& x=model[(h^(h>>16))%B];
    for(int j=0;j<4;j++)scores[j]+=x[j];
   }
  }
  Selection p(scores,0,0);n=p.n;
  for(int j=0;j<n;j++){id[j]=p.rank[j];weight[j]=p.weights[j];}
 }
};
struct Hierarchy{
 vector<unsigned> storage;Core m;Layer layers[2];unique_ptr<Table> router;
 Hierarchy(int l,int z,int mask):storage(getfile(name("train",l))),m(storage.data()){
  for(int j=0;j<2;j++)if(mask&(1<<j))layers[j].load(path(l,j,z));
  if(mask&1){router=make_unique<Table>();assert(ifstream("router.bin",ios::binary).read((char*)router.get(),sizeof(Table)));}
 }
 long bytes(int mask){
  return storage.size()*4+((mask&1)?sizeof(Table)+layers[0].a.size()*sizeof(Rule):0)+((mask&2)?layers[1].a.size()*sizeof(Rule):0);
 }
 array<Tip,3> tips(int s,Context& c,const Row&r,int t,int mask){
  array<Tip,3> x{};
  if(mask&1){
   if(t%8==0)c.update(*router,r,t);
   for(int j=0;j<c.n;j++){
    auto p=layers[0].find(4*s+c.id[j]);
    if(p)x[0].add(p->byte,c.weight[j]*p->weight/255.);
   }
  }
  if(mask&2){
   auto p=layers[1].find(4*s+style(r,t));
   if(p)x[1].add(p->byte,p->weight/255.);
  }
  if(mask&4){
   int best=2,idx=-1;
   for(int i=t-1;i>=best;i--){
    if(r[i-1]!=r[t-1])continue;
    int a=1;while(a<i&&a<16&&r[i-a-1]==r[t-a-1])a++;
    if(a>best){best=a;idx=i;if(best==16)break;}
   }
   if(idx>=0)x[2].add(r[idx],best>=9?.64:best>=6?.32:best>=5?.14:best>=4?.055:.015);
  }
  return x;
 }
};
struct Choice{
 int mask=0;double mass=0,scale=1;
 Choice(const array<Tip,3>& x,int allow,int width){
  for(int j=0;j<width;j++){
   int top=-1;
   for(int i=0;i<3;i++)if((allow>>i&1)&&!(mask>>i&1)&&x[i].sum>0&&(top<0||x[i].sum>x[top].sum))top=i;
   if(top<0)break;
   mask|=1<<top;mass+=x[top].sum;
  }
  if(mass>.85){scale=.85/mass;mass=.85;}
 }
 double prob(const array<Tip,3>& x,int target,double base){
  double p=(1-mass)*base;
  for(int j=0;j<3;j++)if(mask>>j&1)p+=scale*x[j].prob(target);
  return p;
 }
};
