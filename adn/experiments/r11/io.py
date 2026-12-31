from pathlib import Path

src = Path("micro.cpp").read_text()
src = src[: src.index("template<bool compact>void run")] + r"""
int main(int argc,char**argv){
 auto te=readset("test.bin",7000);
 int n=stoi(argv[1]),random_access=stoi(argv[2]);
 int fd=open("4.micro",O_RDONLY);
 struct stat st{};assert(!fstat(fd,&st));
 fsync(fd);assert(!posix_fadvise(fd,0,0,POSIX_FADV_DONTNEED));
 auto mem=(unsigned*)mmap(nullptr,st.st_size,PROT_READ,MAP_PRIVATE,fd,0);
 assert(mem!=MAP_FAILED);
 if(random_access)assert(!madvise(mem,st.st_size,MADV_RANDOM));
 auto page=sysconf(_SC_PAGESIZE);
 vector<unsigned char> flags((st.st_size+page-1)/page);
 auto resident=[&](){assert(!mincore(mem,st.st_size,flags.data()));return count(flags.begin(),flags.end(),1)*page;};
 for(int rep=0;rep<4;rep++){
  long init=resident(),before=disk();
  auto t=Clock::now();
  Engine<true> m(mem);
  mt19937 rng(1102);
  U hash=0;
  for(int i=0;i<n;i++){
   int s=0;
   for(int j=0;j<32;j++)s=m.advance(s,te[i][j]);
   for(int j=0;j<64;j++){
    int b=m.sample(s,(rng()+.5)/4294967296.,true);
    hash=hash*31+b;
    s=m.advance(s,b);
   }
  }
  double dt=chrono::duration<double>(Clock::now()-t).count();
  cout<<n<<','<<random_access<<','<<rep<<','<<init<<','<<resident()<<','<<disk()-before<<','<<dt<<','<<hash<<endl;
 }
}
"""
Path("io.cpp").write_text(src)
