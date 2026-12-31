import subprocess
from pathlib import Path
import runpy

rows = runpy.run_path("data.py")["rows"][7000:]
assert len(rows) == 590
Path("confirm.bin").write_bytes(b"".join(rows))
src = Path("serve.cpp").read_text()
src = src[: src.index("template<bool compact>void run")] + r"""
int main(){
 auto te=readset("confirm.bin",590);
 cout<<"limit,bpb,top1"<<endl;
 for(int n:{1,2,4,8}){
 int fd=open((to_string(n)+".model").c_str(),O_RDONLY);
 struct stat st{};assert(!fstat(fd,&st));
 auto mem=(unsigned*)mmap(nullptr,st.st_size,PROT_READ,MAP_PRIVATE,fd,0);
 Engine<true> m(mem);
 double loss=0;int correct=0;
 for(auto& row:te){
 int s=0;Vec v;
 for(int i=0;i<96;i++){
 s=m.advance(s,row[i]);m.emit(s,v);
 loss-=log2(double(v[row[i+1]]));
 correct+=max_element(v.begin(),v.end())-v.begin()==row[i+1];
 }}
 cout<<setprecision(12)<<n<<","<<loss/(96*590)<<","<<correct/(96.*590)<<endl;
 }}
"""
Path("confirm.cpp").write_text(src)
subprocess.run(
    "g++ -std=c++17 -O3 -fno-strict-aliasing confirm.cpp -o confirm".split(), check=True
)
with open("confirm.csv", "w") as f:
    subprocess.run(["./confirm"], stdout=f, check=True)
