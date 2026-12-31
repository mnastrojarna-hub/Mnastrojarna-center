#define main r10_main
#include "../r10/raster.cpp"
#undef main
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
struct Packed {unsigned link,start,total;};
struct Arc {unsigned code,count;};
template<bool compact>struct Engine{
 const unsigned *root;
 const Vec *prior;
 const Cell *c;
 const Edge *e;
 const Packed *p;
 const Arc *a;
 Engine(const unsigned *mem){
  unsigned n=*mem++;
  prior=(const Vec*)mem;
  root=mem+256;
  c=(const Cell*)(root+256);e=(const Edge*)(c+n);
  p=(const Packed*)(root+256);a=(const Arc*)(p+n+1);
 }
 unsigned first(int s){return compact?p[s].start:c[s].first;}
 unsigned stop(int s){return compact?p[s+1].start:c[s].last;}
 int link(int s){return compact?p[s].link:c[s].link;}
 unsigned byte(int j){return compact?a[j].code&255:e[j].value;}
 unsigned count(int j){return compact?a[j].count:e[j].count;}
 int advance(int s,unsigned b){
  while(s){
   if(compact||c[s].len<5){
    unsigned l=first(s),r=stop(s);
    while(l<r){
     int j=(l+r)/2;
     if(byte(j)==b){
      int t=compact?a[j].code>>8:e[j].next;
      if(t)return t;
      break;
     }
     if(byte(j)<b)l=j+1;else r=j;
    }
   }
   s=link(s);
  }
  return root[b];
 }
 void emit(int s,Vec& v){
  float w[6],z=1;int ids[6],n=0;
  while(s){
   unsigned k=stop(s)-first(s);
   float den=compact?1.f/(p[s].total+k):c[s].denominator;
   ids[n]=s;w[n++]=z*den;
   z*=compact?den*k:c[s].escape;
   s=link(s);
  }
  for(int i=0;i<256;i++)v[i]=z*(*prior)[i];
  for(int t=0;t<n;t++)for(unsigned j=first(ids[t]);j<stop(ids[t]);j++)
   v[byte(j)]+=w[t]*count(j);
 }
 int sample(int s,double u,bool fast){
  if(fast){
   while(s){
    unsigned l=first(s),r=stop(s),k=r-l;
    u*=compact?p[s].total+k:round(1./c[s].denominator);
    for(unsigned j=l;j<r;j++){
     u-=count(j);if(u<0)return byte(j);
    }
    u/=k;s=link(s);
   }
  }
  Vec v;emit(s,v);
  for(int b=0;b<255;b++){u-=v[b];if(u<0)return b;}
  return 255;
 }
};
long disk(){
 ifstream f("/proc/self/io");string name;long x;
 while(f>>name>>x)if(name=="read_bytes:")return x;
 return -1;
}
template<bool compact>void run(int limit,int fast){
 auto te=readset("test.bin",7000);
 int fd=open((to_string(limit)+".model").c_str(),O_RDONLY);
 struct stat st{};assert(!fstat(fd,&st));
 fsync(fd);int hint=posix_fadvise(fd,0,0,POSIX_FADV_DONTNEED);
 auto before=disk();
 auto start=Clock::now();
 auto mem=(unsigned*)mmap(nullptr,st.st_size,PROT_READ,MAP_PRIVATE,fd,0);
 assert(mem!=MAP_FAILED);
 Engine<compact> m(mem);
 auto seconds=[&](){return chrono::duration<double>(Clock::now()-start).count();};
 vector<double> scores,gens;
 Vec v;
 double bpb=0,cold=0;long read=0;int correct=0;
 U hash=0;
 for(int rep=0;rep<6;rep++){
  if(rep)start=Clock::now();
  double loss=0;
  for(auto& row:te){
   int s=0;
   for(int i=0;i<96;i++){
    s=m.advance(s,row[i]);m.emit(s,v);
    loss-=log2(double(v[row[i+1]]));
   }
  }
  double dt=seconds();
  guard=loss;
  if(rep)scores.push_back(dt);
  else{cold=dt;read=disk()-before;bpb=loss/672000;}
 }
 for(auto& row:te){
  int s=0;
  for(int i=0;i<96;i++){
   s=m.advance(s,row[i]);m.emit(s,v);
   assert(abs(accumulate(v.begin(),v.end(),0.)-1)<1e-5);
   correct+=max_element(v.begin(),v.end())-v.begin()==row[i+1];
  }
 }
 for(int rep=0;rep<5;rep++){
  mt19937 rng(1102+rep);
  start=Clock::now();
  for(auto& row:te){
   int s=0;
   for(int j=0;j<32;j++)s=m.advance(s,row[j]);
   for(int j=0;j<64;j++){
    int b=m.sample(s,(rng()+.5)/4294967296.,fast);
    hash=hash*31+b;
    s=m.advance(s,b);
   }
  }
  gens.push_back(seconds());
 }
 rusage usage{};getrusage(RUSAGE_SELF,&usage);
 cout<<setprecision(12)<<limit<<','<<fast<<','<<st.st_size<<','<<usage.ru_maxrss<<','<<read<<','<<hint<<','<<cold<<','<<median(scores)<<','<<median(gens)<<','<<bpb<<','<<correct/672000.<<','<<hash<<','<<usage.ru_majflt<<endl;
}
int main(int argc,char**argv){
 int l=stoi(argv[1]),fast=stoi(argv[2]);
 if(l)run<true>(l,fast);else run<false>(l,fast);
}
