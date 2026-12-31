#define main experiment
#include "raster.cpp"
#undef main
int main(){
 auto novel=readset("novel");
 ifstream f("raster.csv");string line;getline(f,line);
 cout<<"mode,seed,n,program,qa1,qa2,qa3,qa11,qa12,qa13,all"<<endl;
 while(getline(f,line)){
  if(line.find("raster,")!=0)continue;
  replace(line.begin(),line.end(),',',' ');istringstream s(line);string name,code;int seed,n;
  s>>name>>seed>>n>>code;Program p;for(int j=0;j<13;j++)p[j]=code[j]-48;
  report("novel",seed,p,novel);
  for(int l:{2,4,8,12,24}){
   auto d=readset("chain"+to_string(l));
   for(int depth:{1,8,32})report("chain"+to_string(l)+"_steps"+to_string(depth),seed,p,d,depth);
  }
 }
}
