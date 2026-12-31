#include "wide.h"
struct Stat{
 long high=0,low=0,hit=0,lower=0;
 double a=0,b=0,c=0,d=0;
};
int main(){
 Tree tree;tree.load();Hierarchy h(8,0,7);
 auto rows=readset("fresh.bin",9948);
 int widths[]={1,2,4,0};Stat stats[4][5]{};
 long uses[1088]{},makes[1088]{};double gain[1088]{};
 ofstream pairs("byrow.csv");
 for(int i=0;i<9948;i++){
  auto& r=rows[i];int s=0;Context c;Paths paths[4][5];
  double per[4][5]{},plain=0,shared=0;
  for(int t=1;t<=96;t++){
   s=h.m.advance(s,r[t-1]);if(t<32)continue;
   Vec v;h.m.emit(s,v);int y=r[t];auto tips=h.tips(s,c,r,t,7);
   double p=v[y],q=Choice(tips,7,3).prob(tips,y,p);
   plain-=log2(p);shared-=log2(q);
   X x{};if(t%8==0)x=describe(r,t,c);
   for(int a=0;a<4;a++)for(int b=0;b<5;b++){
    auto& path=paths[a][b];auto& u=stats[a][b];
    if(t%8==0)path.route(tree.model,x,widths[a],b==4?-1:widths[b]);
    u.high+=path.upper;u.low+=path.n-path.upper;
    double add=0,mass=0;bool lower=false;
    for(int k=0;k<path.n;k++){
     int id=path.id[k];auto z=tree.find(id,s);
     if(a==3&&b==3)uses[id]++;
     if(!z)continue;
     double w=path.w[k]*z->weight/255.;double yes=z->byte==y;
     if(a==3&&b==3){makes[id]++;gain[id]+=log2(((1-w)*q+w*yes)/q);}
     mass+=w;add+=yes*w;lower|=id>=64;
    }
    u.hit+=mass>0;u.lower+=lower;
    if(mass>.85){add*=.85/mass;mass=.85;}
    double d=-log2((1-mass)*q+add);
    u.a-=log2((1-mass)*p+add);u.b+=d;per[a][b]+=d;
    u.c-=log2(p);u.d-=log2(q);
   }
  }
  pairs<<setprecision(10)<<plain/65<<","<<shared/65;
  for(auto& row:per)for(double p:row)pairs<<","<<p/65;
  pairs<<"\n";
 }
 ofstream f("wide.csv"),g("usage.csv");
 g<<"id,queries,hits,isolated_gain_bits\n";
 for(int i=0;i<1088;i++)g<<i<<","<<uses[i]<<","<<makes[i]<<","<<gain[i]<<"\n";
 f<<"high,low,mean_high,mean_low,hit,low_hit,plain,shared,tree,combined\n";
 for(int a=0;a<4;a++)for(int b=0;b<5;b++){
  auto& u=stats[a][b];double n=9948.*65;
  f<<setprecision(10)<<widths[a]<<","<<(b==4?-1:widths[b])<<","<<u.high/n<<","<<u.low/n<<","<<u.hit/n<<","<<u.lower/n<<","<<u.c/n<<","<<u.d/n<<","<<u.a/n<<","<<u.b/n<<endl;
 }
}
