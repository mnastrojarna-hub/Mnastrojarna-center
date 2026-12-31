#include "common.h"
constexpr int N=7590;
using Prob=array<float,65>;
using List=vector<Prob>;
List evaluate(string path,const vector<Row>& rows){
 auto mem=getfile(path);Engine<true> m(mem.data());
 List out(N);
 for(int i=0;i<N;i++){
  int s=0;Vec v;
  for(int j=0;j<96;j++){
   s=m.advance(s,rows[i][j]);if(j<31)continue;
   m.emit(s,v);out[i][j-31]=v[rows[i][j+1]];
  }
 }
 return out;
}
int main(){
 auto rows=readset("all.bin",N);
 unsigned char y[N];assert(ifstream("topics.bin",ios::binary).read((char*)y,N));
 Table router;assert(ifstream("router.bin",ios::binary).read((char*)&router,sizeof(router)));
 vector<Scores> scores;
 for(auto& row:rows)scores.push_back(route(router,row));
 ofstream f("sweep.csv");
 f<<"kind,limit,k,base,base_weight,mean_k,coverage,working_MB,disk_MB,bpb,hold_bpb\n";
 map<int,List> base;
 for(int l:{1,2,4,8,16}){
  auto path=name("train",l);base[l]=evaluate(path,rows);double a=0,b=0;
  for(int i=0;i<N;i++)for(auto p:base[l][i])(i<7000?a:b)-=log2(double(p));
  double mb=filesystem::file_size(path)/1.e6;
  f<<setprecision(10)<<"base,"<<l<<",0,0,0,0,0,"<<mb<<","<<mb<<","<<a/455000<<","<<b/38350<<endl;
 }
 for(string kind:{"t","r"})for(int l:{1,2,4,8,16}){
  List probs[4];double sizes[4];
  for(int j=0;j<4;j++){
   auto path=name(kind+to_string(j),l);
   probs[j]=evaluate(path,rows);sizes[j]=filesystem::file_size(path)/1.e6;
  }
  for(int k:{-1,1,2,3,4,0,5}){
   if(kind=="r"&&k!=5&&k!=1)continue;
   List mix(N);
   double cnt=0,hit=0,size=0;
   for(int i=0;i<N;i++){
    Selection q(scores[i],k,y[i]);
    if(i<7000)cnt+=q.n;
    for(int j=0;j<q.n;j++){
     int id=q.rank[j];
     if(i<7000){hit+=id==y[i];size+=sizes[id];}
     for(int t=0;t<65;t++)mix[i][t]+=q.weights[j]*probs[id][i][t];
    }
   }
   for(int g:{0,4,8,16})for(double w:{0.,.5,.75}){
    if((g==0)!=(w==0))continue;
    if(g&&(kind=="r"||k==-1||k==5))continue;
    double a=0,b=0;
    for(int i=0;i<N;i++)for(int j=0;j<65;j++){
     double p=mix[i][j];
     if(g)p=(1-w)*p+w*base.at(g)[i][j];
     (i<7000?a:b)-=log2(p);
    }
    double extra=(k==5||k==-1?0:sizeof(router)/1.e6)+(g?filesystem::file_size(name("train",g))/1.e6:0);
    f<<kind<<","<<l<<","<<k<<","<<g<<","<<w<<","<<cnt/7000<<","<<hit/7000<<","<<size/7000+extra<<","<<accumulate(sizes,sizes+4,extra)<<","<<a/455000<<","<<b/38350<<endl;
   }
  }
  cerr<<kind<<l<<endl;
 }
}
