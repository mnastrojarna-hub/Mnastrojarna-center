#include "live.h"
int main(){
 Tree tree;tree.load();Hierarchy h(8,0,7);auto te=readset("fresh.bin",9948);
 long count[4][8]{},right[4][8]{};double loss[4][8]{};
 for(auto& r:te){
  int s=0;Context c;Paths path;
  for(int t=1;t<=96;t++){
   s=h.m.advance(s,r[t-1]);if(t<32)continue;
   Vec v;h.m.emit(s,v);auto tips=h.tips(s,c,r,t,7);
   if(t%8==0)path.route(tree.model,describe(r,t,c),2,2);
   int y=r[t];Extra z;z.add(tree,path,s,path.n);
   int task=isalpha(y)?0:isdigit(y)?1:ispunct(y)?2:3;
   vector<int> candidates;
   if(task==0)candidates={tolower(y),toupper(y)};
   if(task==1)for(int j='0';j<='9';j++)candidates.push_back(j);
   if(task==2)for(int j=33;j<=126;j++)if(ispunct(j))candidates.push_back(j);
   for(int mode=0;mode<8;mode++){
    Choice pick(tips,mode==6?7:mode,3);
    auto prob=[&](int b){double p=pick.prob(tips,b,v[b]);return mode==7?z.prob(b,p):p;};
    if(task!=3){
     double sum=0,best=-1;int pred=-1;
     for(int b:candidates){
      double p=prob(b);sum+=p;if(p>best){best=p;pred=b;}
     }
     count[task][mode]++;right[task][mode]+=pred==y;loss[task][mode]-=log2(prob(y)/sum);
    }
    int pred=max_element(v.begin(),v.end())-v.begin();double best=prob(pred);
    auto test=[&](int b){double p=prob(b);if(p>best||(p==best&&b<pred)){pred=b;best=p;}};
    for(auto& q:tips)for(int j=0;j<q.n;j++)test(q.b[j]);
    for(int j=0;j<z.n;j++)test(z.b[j]);
    count[3][mode]++;right[3][mode]+=pred==y;loss[3][mode]-=log2(prob(y));
   }
  }
 }
 ofstream f("skills.csv");f<<"task,mode,n,accuracy,loss\n";
 for(int i=0;i<4;i++)for(int j=0;j<8;j++)f<<setprecision(10)<<i<<","<<j<<","<<count[i][j]<<","<<double(right[i][j])/count[i][j]<<","<<loss[i][j]/count[i][j]<<endl;
}
