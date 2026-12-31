#include "live.h"
int main(int argc,char**argv){
 int mask=atoi(argv[1]),k=atoi(argv[2]),step=atoi(argv[3]);
 auto te=readset("test.bin",7000);Hierarchy h(8,0,mask);
 unique_ptr<Tree> tree;
 if(k){tree=make_unique<Tree>();tree->load();}
 vector<double> timing;U hash=0;double loss=0;long right=0;
 for(int rep=-1;rep<3;rep++){
  auto start=Clock::now();mt19937 rng(1320);U sum=0;
  for(Row r:te){
   Context c;Paths path;int s=0;
   for(int t=27;t<32;t++)s=h.m.advance(s,r[t]);
   for(int t=32;t<96;t++){
    double u=(rng()+.5)/4294967296.;int y=-1;
    if((mask&1)&&(t-32)%step==0){
     c.update(*h.router,r,t);
     if(k)path.route(tree->model,describe(r,t,c),k,k);
    }
    auto x=h.tips(s,c,r,t,mask);
    Extra z;
    if(k)z.add(*tree,path,s,path.n);
    if(rep<0){
     Vec v;h.m.emit(s,v);Choice pick(x,mask,3);y=r[t];
     auto prob=[&](int b){return z.prob(b,pick.prob(x,b,v[b]));};
     double p=prob(y);assert(p>0&&p<=1.00001);loss-=log2(p);
     int best=max_element(v.begin(),v.end())-v.begin();double opt=prob(best);
     auto check=[&](int b){double q=prob(b);if(q>opt||(q==opt&&b<best)){best=b;opt=q;}};
     for(auto& a:x)for(int j=0;j<a.n;j++)check(a.b[j]);
     for(int j=0;j<z.n;j++)check(z.b[j]);
     right+=best==y;
    }else{
     if(k){
      for(int j=0;j<z.n;j++){if(u<z.w[j]){y=z.b[j];break;}u-=z.w[j];}
      if(y<0)u/=1-z.mass;
     }
     if(y<0&&mask){
      double mass=x[0].sum+x[1].sum+x[2].sum;
      if(u<mass){
       Choice pick(x,mask,3);
       for(int a=0;a<3&&y<0;a++)for(int j=0;j<x[a].n;j++){
        double w=x[a].w[j]*pick.scale;
        if(u<w){y=x[a].b[j];break;}u-=w;
       }
       if(y<0)u/=1-pick.mass;
      }else if(mass>0)u=(u-min(.85,mass))/(1-min(.85,mass));
     }
     if(y<0)y=h.m.sample(s,u,true);
    }
    sum=sum*31+y;r[t]=y;s=h.m.advance(s,y);
   }
  }
  if(rep<0)continue;
  timing.push_back(chrono::duration<double>(Clock::now()-start).count());
  if(rep)assert(hash==sum);hash=sum;
 }
 rusage ru{};getrusage(RUSAGE_SELF,&ru);
 cout<<setprecision(10)<<LEAVES<<","<<mask<<","<<k<<","<<step<<","<<h.bytes(mask)+(k?filesystem::file_size("tree"+to_string(LEAVES)+".dat"):0)<<","<<ru.ru_maxrss<<","<<median(timing)<<","<<hash<<","<<loss/448000<<","<<right/448000.<<endl;
}
