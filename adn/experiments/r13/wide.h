#include "pyramid.h"
using X=array<float,20>;
X describe(const Row&r,int t,const Context&c,int label=-1){
 X x{};
 if(label>=0)x[label]=1;
 else for(int i=0;i<c.n;i++)x[c.id[i]]=c.weight[i];
 for(int i=t-32;i<t;i++){
  int b=r[i];
  x[4]+=(isdigit(b)!=0)*.10f;x[5]+=(isupper(b)!=0)*.08f;
  x[6]+=(ispunct(b)!=0)*.1f;x[7]+=(b==32)*.08f;
  if(i>=t-8)x[8+(i-t+8)/2]+=(isalpha(b)?0.1f:isdigit(b)?-.2f:b==32?.25f:-.3f);
  if(i>t-32)x[12+((tolower(r[i-1])*31+tolower(b))&7)]+=.06f;
 }
 return x;
}
struct Ranked{
 int id[4];float d[4],w[4];int n;
 Ranked(const X& x,const X* centers,int size,int k){
  n=k?k:4;fill(d,d+4,1e20f);fill(id,id+4,0);
  for(int j=0;j<size;j++){
   float z=0;
   for(int f=0;f<20;f++){float a=x[f]-centers[j][f];z+=a*a;}
   if(z>=d[n-1])continue;
   int u=n-1;while(u&&d[u-1]>z){d[u]=d[u-1];id[u]=id[u-1];u--;}
   d[u]=z;id[u]=j;
  }
  float sum=0;
  if(!k)n=d[1]-d[0]>.16?1:d[2]-d[0]>.16?2:4;
  for(int j=0;j<n;j++){w[j]=expf((d[0]-d[j])/.12f);sum+=w[j];}
  for(int j=0;j<n;j++)w[j]/=sum;
 }
};
struct Centers{X top[64],low[64][16];};
struct Paths{
 int id[20],n=0;float w[20];int upper=0;
 void add(int v,float z){id[n]=v;w[n++]=z;}
 void route(const Centers& model,const X& x,int a,int b){
  n=0;Ranked p(x,model.top,64,a);upper=p.n;
  for(int j=0;j<p.n;j++){
   int u=p.id[j];add(u,p.w[j]);
   if(b<0)continue;
   Ranked q(x,model.low[u],16,b);
   for(int i=0;i<q.n;i++)add(64+16*u+q.id[i],p.w[j]*q.w[i]);
  }
 }
};
struct Change{unsigned state;unsigned char byte,weight;unsigned short pad;};
struct Tree{
 Centers model;
 vector<Change> rules[1088];
 void load(){
  ifstream f("tree.dat",ios::binary);
  assert(f.read((char*)&model,sizeof(model)));
  for(auto& a:rules){
   unsigned n;assert(f.read((char*)&n,4));a.resize(n);
   assert(f.read((char*)a.data(),n*sizeof(Change)));
  }
 }
 const Change* find(int id,unsigned s)const{
  auto& v=rules[id];
  auto p=lower_bound(v.begin(),v.end(),s,[](const Change& a,unsigned b){return a.state<b;});
  return p==v.end()||p->state!=s?nullptr:&*p;
 }
};
