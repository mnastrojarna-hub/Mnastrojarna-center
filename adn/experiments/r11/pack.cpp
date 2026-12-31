#include <bits/stdc++.h>
using namespace std;
int main(int argc,char** argv){
 string name=argv[1];
 ifstream f(name+".model",ios::binary);
 ofstream out(name+".micro",ios::binary);
 auto get=[&](){unsigned x;f.read((char*)&x,4);assert(f);return x;};
 auto put=[&](unsigned x){out.write((char*)&x,4);};
 unsigned n=get();assert(n<(1u<<20));put(n);
 for(int j=0;j<512;j++)put(get());
 vector<unsigned> nodes(3*(n+1)),edges,overflow;
 for(auto& x:nodes)x=get();
 for(unsigned i=0;i<n;i++){
  bool leaf=true;
  for(unsigned j=nodes[3*i+1];j<nodes[3*i+4];j++){
   unsigned code=get(),freq=get();
   if(code>>8)leaf=false;
   if(freq<=14)edges.push_back(code|(freq<<28));
   else{
    unsigned slot=overflow.size()/2;
    assert(slot<(1u<<20));
    overflow.insert(overflow.end(),{code>>8,freq});
    edges.push_back((code&255)|(slot<<8)|0xf0000000u);
   }
  }
  if(leaf)nodes[3*i]|=0x80000000u;
 }
 for(auto& v:{&nodes,&edges,&overflow})out.write((char*)v->data(),4*v->size());
 out.close();assert(out&&f.peek()==EOF);
}
