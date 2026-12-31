#define main r10_main
#include "../r10/raster.cpp"
#undef main
template<typename T>void dump(ofstream& f,const vector<T>& v){
 f.write((const char*)v.data(),v.size()*sizeof(T));
}
int main(int argc,char** argv){
 auto n=stoi(argv[1]);
 auto tr=readset("train.bin",110000);tr.resize(n);
 auto t=Clock::now();
 Graph g(tr,5,false);
 auto seconds=[&](){return chrono::duration<double>(Clock::now()-t).count();};
 double train=seconds();
 vector<unsigned> total;
 for(auto& c:g.cells){
  unsigned sum=0;
  for(int j=c.first;j<c.last;j++)sum+=g.edges[j].count;
  total.push_back(sum);
 }
 for(int limit:{0,1,2,4,8,16,32}){
  auto start=seconds();
  ofstream f(to_string(limit)+".model",ios::binary);
  vector<unsigned> id(total.size());
  unsigned size=0;
  for(unsigned i=0;i<total.size();i++)if(total[i]>=limit)id[i]=size++;
  assert(size<1u<<24);
  f.write((char*)&size,4);
  f.write((char*)&g.prior,sizeof(Vec));
  for(int s:g.root){unsigned x=id[s]; f.write((char*)&x,4);}
  if(!limit){dump(f,g.cells);dump(f,g.edges);}
  else{
   vector<unsigned> nodes,edges;
   for(unsigned i=0;i<id.size();i++)if(!i||id[i]){
    auto& c=g.cells[i];
    assert(!c.link||id[c.link]);
    nodes.insert(nodes.end(),{id[c.link],unsigned(edges.size()/2),total[i]});
    for(int j=c.first;j<c.last;j++){
     auto e=g.edges[j];
     edges.push_back((id[e.next]<<8)|unsigned(e.value));
     edges.push_back(e.count);
    }
   }
   nodes.insert(nodes.end(),{0,unsigned(edges.size()/2),0});
   dump(f,nodes);dump(f,edges);
  }
  f.close();assert(f);
  rusage u{};getrusage(RUSAGE_SELF,&u);
  cout<<n<<','<<limit<<','<<size<<','<<train<<','<<seconds()-start<<','<<u.ru_maxrss<<endl;
 }
}
