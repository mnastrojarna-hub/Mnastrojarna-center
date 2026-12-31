#define LEAVES 16
#include "live.h"
using Text=vector<unsigned char>;
int main(){
 vector<Text> docs;vector<int> labels;
 ifstream f("corpus.tsv");int l;string s;
 while(f>>l>>s){
  Text r;for(size_t i=0;i<s.size();i+=2)r.push_back(stoi(s.substr(i,2),nullptr,16));
  docs.push_back(r);labels.push_back(l);
 }
 assert(docs.size()==17538);
 Hierarchy h(8,0,7);Tree tree;tree.load();
 ofstream g("long.csv");g<<"min_prefix,n,history,base,shared,high,full,copy_hit\n";
 for(int cutoff:{128,256,512})for(int history:{32,64,128,256,512}){
  if(history>cutoff)continue;
  double loss[4]{};int n=0,hits=0;
  for(auto& text:docs){
   if(int(text.size())<cutoff+32)continue;
   n++;
   for(int t=text.size()-32;t<(int)text.size();t+=8){
    int start=t-history;Context c;
    for(int i=start;i<t;i++){
     unsigned key=2166136261u;
     for(int q=i;q<min(i+5,t);q++){
      key=(key^tolower(text[q]))*16777619u;
      if(q-i<2)continue;
      auto& v=(*h.router)[(key^(key>>16))%B];
      for(int j=0;j<4;j++)c.scores[j]+=v[j];
     }
    }
    Selection sel(c.scores,0,0);c.n=sel.n;
    for(int j=0;j<c.n;j++){c.id[j]=sel.rank[j];c.weight[j]=sel.weights[j];}
    Row r;copy_n(text.begin()+t-32,40,r.begin());
    Paths path;path.route(tree.model,describe(r,32,c),2,2);
    int st=0;for(int u=27;u<31;u++)st=h.m.advance(st,r[u]);
    for(int z=0;z<8;z++){
     int pos=t+z,y=text[pos];st=h.m.advance(st,text[pos-1]);
     Vec v;h.m.emit(st,v);auto x=h.tips(st,c,r,32+z,3);
     int best=2,idx=-1;
     for(int i=pos-1;i-start>=best;i--){
      int a=0;while(a<i-start&&a<16&&text[i-a-1]==text[pos-a-1])a++;
      if(a>best){best=a;idx=i;if(best==16)break;}
     }
     if(idx>=0){hits++;x[2].add(text[idx],best>=9?.64:best>=6?.32:best>=5?.14:best>=4?.055:.015);}
     double p=Choice(x,7,3).prob(x,y,v[y]);
     Extra high,full;high.add(tree,path,st,path.upper);full.add(tree,path,st,path.n);
     loss[0]-=log2(v[y]);loss[1]-=log2(p);loss[2]-=log2(high.prob(y,p));loss[3]-=log2(full.prob(y,p));
    }
   }
  }
  g<<setprecision(10)<<cutoff<<","<<n<<","<<history;for(auto a:loss)g<<","<<a/(n*32);g<<","<<hits/(n*32.)<<endl;
 }
}
