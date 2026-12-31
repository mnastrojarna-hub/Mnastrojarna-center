#include "live.h"
int main(){
 Tree tree;tree.load();Hierarchy h(8,0,7);
 auto te=readset("fresh.bin",9948);
 ofstream f("context.csv");
 f<<"bytes,shared,high,full,leaf_gain_pct,hit\n";
 for(int n:{8,16,32,64}){
  double a=0,b=0,d=0,hits=0;
  for(auto& row:te){
   for(int start=64;start<96;start+=8){
    Row r{};copy_n(row.begin()+start-n,n+8,r.begin());
    Context c;Paths path;int s=0;
    for(int j=n-5;j<n-1;j++)s=h.m.advance(s,r[j]);
    for(int t=n;t<n+8;t++){
     s=h.m.advance(s,r[t-1]);Vec v;h.m.emit(s,v);auto tips=h.tips(s,c,r,t,7);
     if(t==n){
      Row pad{};pad.fill(' ');int k=min(n,32);copy_n(r.begin()+n-k,k,pad.begin()+32-k);
      path.route(tree.model,describe(pad,32,c),2,2);
     }
     double p=Choice(tips,7,3).prob(tips,r[t],v[r[t]]);
     Extra u,z;u.add(tree,path,s,path.upper);z.add(tree,path,s,path.n);
     hits+=z.n>u.n;
     a-=log2(p);b-=log2(u.prob(r[t],p));d-=log2(z.prob(r[t],p));
    }
   }
  }
  double k=9948.*32;f<<setprecision(10)<<n<<","<<a/k<<","<<b/k<<","<<d/k<<","<<100*(1-d/b)<<","<<hits/k<<endl;
 }
}
