#include<bits/stdc++.h>
using namespace std;
struct Event {int a,v,b;};
struct Example {int t,q,b,y;vector<Event> stream;};
vector<Example> readset(string name){
 ifstream f(name+".txt");assert(f);vector<Example> data;Example x;int n;
 while(f>>x.t>>x.q>>x.b>>x.y>>n){
  x.stream.resize(n);for(auto& e:x.stream)f>>e.a>>e.v>>e.b;
  assert(f);data.push_back(x);
 }
 return data;
}
using Program=array<int,13>;
int tasks[]={1,2,3,11,12,13};
// Address links are per story. A snapshot copies a destination instead of a link.
int infer(const Program& p,const Example& x,int depth=8,bool freeze=false,bool trace=false){
 int link[64];iota(link,link+64,0);
 auto resolve=[&](int a){
  for(int s=0;s<depth && link[a]!=a;s++)a=link[a];
  return a;
 };
 int prev=-1,hist[64];fill_n(hist,64,-1);
 for(auto [a,v,b]:x.stream){
  int op=p[v];
  if(op){
   if(op%2==0)swap(a,b);
   link[a]=op>=3||freeze?resolve(b):b;
  }
  int now=resolve(x.q);
  if(now!=prev){
   if(trace)cerr<<v<<" -> "<<now<<endl;
   hist[now]=prev;prev=now;
  }
 }
 if(x.b==-1||p[12]==0)return prev;
 if(p[12]==1)return hist[x.b];
 return hist[prev];
}
int correct(const Program& p,const vector<Example>& d){
 int n=0;for(auto& e:d)n+=infer(p,e)==e.y;return n;
}
Program learn(vector<Example> const& d,int seed,int num,int restarts){
 mt19937 gen(seed);vector<int> order(13);iota(order.begin(),order.end(),0);
 int high=-1;Program best{};
 for(int run=0;run<restarts;run++){
  vector<Example> small;
  for(int t:tasks){
   vector<int> idx;for(int i=0;i<d.size();i++)if(d[i].t==t)idx.push_back(i);
   shuffle(idx.begin(),idx.end(),gen);
   for(int i=0;i<min(num,(int)idx.size());i++)small.push_back(d[idx[i]]);
  }
  Program p;for(int j=0;j<13;j++)p[j]=gen()%(j==12?3:5);
  for(int pass=0;pass<5;pass++){
   shuffle(order.begin(),order.end(),gen);bool changed=false;
   for(int j:order){
    int win=p[j],score=correct(p,small);
    for(int v=0;v<(j==12?3:5);v++){
     p[j]=v;int val=correct(p,small);
     if(val>score){score=val;win=v;}
    }
    changed|=p[j]!=win;p[j]=win;
   }
   if(!changed)break;
  }
  int score=correct(p,d);if(score>high){high=score;best=p;}
 }
 return best;
}
void report(string name,int seed,const Program& p,const vector<Example>& d,int depth=8,bool freeze=false){
 cout<<name<<","<<seed<<","<<d.size()<<",";for(int v:p)cout<<v;
 int all=0;
 for(int t:tasks){
  int n=0,ok=0;for(auto& e:d)if(e.t==t){n++;ok+=infer(p,e,depth,freeze)==e.y;}
  cout<<","<<(n?100.*ok/n:-1);all+=ok;
 }
 cout<<","<<100.*all/d.size()<<endl;
}
int main(){
 auto train=readset("train"),test=readset("test");
 assert(train.size()==6000&&test.size()==6000);
 cout<<"mode,seed,n,program,qa1,qa2,qa3,qa11,qa12,qa13,all"<<endl;
 for(int seed:{17,41,89}){
  Program p=learn(train,seed,60,6);
  report("train",seed,p,train);
  report("raster",seed,p,test);
  report("one_step",seed,p,test,1);
  report("snapshot",seed,p,test,8,true);
  Program direct=p;direct[12]=0;report("no_history",seed,direct,test);
  Program shuffled=p;mt19937 gen(seed);shuffle(shuffled.begin(),shuffled.begin()+12,gen);report("shuffled",seed,shuffled,test);
  vector<Example> renamed=test;
  for(auto& e:renamed){
   int ids[64];iota(ids,ids+64,0);shuffle(ids,ids+64,gen);
   for(auto& u:e.stream){u.a=ids[u.a];u.b=ids[u.b];}
   e.q=ids[e.q];e.y=ids[e.y];if(e.b!=-1)e.b=ids[e.b];
  }
  report("readdress",seed,p,renamed);
  ofstream out("pred"+to_string(seed)+".csv");out<<"id,task,correct,one_step,snapshot,no_history\n";
  for(int i=0;i<test.size();i++){auto& e=test[i];out<<i<<","<<e.t<<","<<(infer(p,e)==e.y)<<","<<(infer(p,e,1)==e.y)<<","<<(infer(p,e,8,true)==e.y)<<","<<(infer(direct,e)==e.y)<<'\n';}
 }
 return 0;
}
