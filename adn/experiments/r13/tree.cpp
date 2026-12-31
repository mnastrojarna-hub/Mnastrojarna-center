#include "wide.h"
mt19937 rng(1301);
void fit(const vector<X>& data,X* centers){
 assert(!data.empty());
 for(int i=0;i<16;i++)centers[i]=data[rng()%data.size()];
 for(int r=0;r<8;r++){
  X sums[16]{};int n[16]{};
  for(auto& x:data){
   int id=Ranked(x,centers,16,1).id[0];n[id]++;
   for(int f=0;f<20;f++)sums[id][f]+=x[f];
  }
  for(int i=0;i<16;i++)if(n[i])for(int f=0;f<20;f++)centers[i][f]=sums[i][f]/n[i];
  else centers[i]=data[rng()%data.size()];
 }
}
int main(){
 auto rows=readset("train.bin",110000);
 vector<unsigned char> y(110000);assert(ifstream("labels.bin",ios::binary).read((char*)y.data(),110000));
 auto mem=getfile(name("train",8));Core base(mem.data());
 Tree tree;Context dummy;
 vector<X> groups[4],sub[64];
 for(int i=0;i<110000;i++)groups[y[i]].push_back(describe(rows[i],32+8*(i%9),dummy,y[i]));
 for(int j=0;j<4;j++){
  fit(groups[j],tree.model.top+16*j);
  for(auto& x:groups[j])sub[j*16+Ranked(x,tree.model.top+16*j,16,1).id[0]].push_back(x);
 }
 for(int j=0;j<64;j++)fit(sub[j],tree.model.low[j]);
 vector<U> v;v.reserve(14300000);
 long hits[1088]{};
 for(int i=0;i<110000;i++){
  auto& r=rows[i];int s=0;Paths p;
  for(int t=1;t<=96;t++){
   s=base.advance(s,r[t-1]);
   if(t<32)continue;
   if(t%8==0)p.route(tree.model,describe(r,t,dummy,y[i]),1,1);
   for(int j=0;j<2;j++){hits[p.id[j]]++;v.push_back((U(s)<<19)|(p.id[j]<<8)|r[t]);}
  }
 }
 sort(v.begin(),v.end());
 Vec prior;int last=-1;
 for(size_t i=0;i<v.size();){
  int state=v[i]>>19,node=(v[i]>>8)&2047;
  size_t end=i+1;while(end<v.size()&&(v[end]>>8)==(v[i]>>8))end++;
  int n=end-i;
  if(n>=4){
   if(last!=state){base.emit(state,prior);last=state;}
   int target=-1;double best=2,w=0;
   for(size_t j=i;j<end;){
    size_t r=j+1;while(r<end&&v[r]==v[j])r++;
    int b=v[j]&255;double p=prior[b],q=double(r-j)/n;
    double score=(q-p)*sqrt(n/(p*(1-p)+.01));
    if(r-j>=3&&score>best){best=score;target=b;w=(q-p)/(1-p)*n/(n+24.);}
    j=r;
   }
   if(target>=0&&w>.005)tree.rules[node].push_back({unsigned(state),(unsigned char)target,(unsigned char)round(255*min(.65,w)),0});
  }
  i=end;
 }
 ofstream f("tree.dat",ios::binary),info("nodes.csv");f.write((char*)&tree.model,sizeof(tree.model));
 info<<"node,targets,rules\n";
 for(int i=0;i<1088;i++){
  auto& a=tree.rules[i];unsigned n=a.size();
  f.write((char*)&n,4);f.write((char*)a.data(),n*sizeof(Change));
  info<<i<<","<<hits[i]<<","<<n<<"\n";
 }
}
