#include<bits/stdc++.h>
using namespace std;
struct Row{
 int n=0;
 vector<pair<unsigned char,int>> count;
 void update(unsigned char c){
  n++;
  for(auto &a:count)if(a.first==c){a.second++;return;}
  count.emplace_back(c,1);
 }
 double p(int c,double prior){
  int hit=0;
  for(auto &a:count)if(a.first==c){hit=a.second;break;}
  return (hit+8*prior)/(n+8);
 }
};
using Key=uint64_t;
unordered_map<Key,Row> model;
Key key(Key h,int i){Key f=1ULL<<(8*i);return f|(h&(f-1));}
double prob(Key h,int len,int c){
 double p=1./256;
 for(int i=0;i<=min(5,len);++i){
  auto it=model.find(key(h,i));if(it!=model.end())p=it->second.p(c,p);
 }
 return p;
}
double pass(string path,bool learn){
 ifstream f("data/"+path);assert(f);string line;double loss=0;long n=0;
 while(getline(f,line)){
  Key h=0;int len=0;
  for(unsigned char c:line){
   if(learn){for(int i=0;i<=min(5,len);i++)model[key(h,i)].update(c);}
   else loss-=log2(prob(h,len,c));
   h=(h<<8)|c;len++;n++;
   if(!learn&&n==50000)return loss/n;
  }
 }
 assert(n);return learn?n:loss/n;
}
int main(){
 vector<string> names={"cz","en","history","other"};
 cout<<"round,stage,stage_bytes,contexts,cz,en,history,other"<<endl;
 for(int r=1;r<=3;r++)for(auto s:names){
  long n=pass("train"+s,true);
  cout<<r<<","<<s<<","<<n<<","<<model.size();
  for(auto t:names)cout<<","<<pass("test"+t,false);
  cout<<endl;
 }
 for(string s:{"V roce ","Tento stroj ","The king ","The history of "}){
  Key h=0;for(unsigned char c:s)h=(h<<8)|c;
  cerr<<s<<"|";
  for(int j=0;j<90;j++){
   int c=0;double best=0;
   for(int a=0;a<256;a++){double p=prob(h,5,a);if(p>best){best=p;c=a;}}
   cerr<<char(c);h=(h<<8)|c;
  }
  cerr<<endl;
 }
}
