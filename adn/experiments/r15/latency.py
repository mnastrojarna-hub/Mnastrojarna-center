from pathlib import Path

src = (
    Path("../r14/bench.cpp")
    .read_text()
    .replace('#include "live.h"', '#include "../r14/live.h"')
)
src = src.replace(
    "if(k){tree=make_unique<Tree>();tree->load();}",
    """if(k){
 tree=make_unique<Tree>();ifstream f("full"+to_string(LEAVES)+".dat",ios::binary);
 assert(f.read((char*)&tree->model,sizeof(tree->model)));
 for(auto& row:tree->rules){unsigned n;assert(f.read((char*)&n,4));row.resize(n);assert(f.read((char*)row.data(),sizeof(Change)*n));}
 }""",
)
a = src.index(" vector<double> timing;")
b = src.index("   Context c;", a)
src = src[:a] + """ for(int chunks:{1,4,16}){
 vector<double> timing,first;U hash=0;mt19937 rng(1320);
 int count=chunks==1?3000:chunks==4?1000:500;
 for(int ex=0;ex<count;ex++){
  auto start=Clock::now(); Row r=te[ex];U sum=0;
  for(int chunk=0;chunk<chunks;chunk++){
   if(chunk)copy_n(r.begin()+64,32,r.begin());
""" + src[b:]
src = (
    src[: src.index("    if(rep<0){")]
    + src[src.index("     if(k){", src.index("     right+=")) :]
)
src = src.replace(
    "    }\n    sum=sum*31",
    "    if(chunk==0&&t==32)first.push_back(1e3*chrono::duration<double>(Clock::now()-start).count());\n    sum=sum*31",
)
src = (
    src[: src.index("  if(rep<0)continue;")]
    + """  timing.push_back(1e3*chrono::duration<double>(Clock::now()-start).count());
  hash=hash*31+sum;
 }
 sort(timing.begin(),timing.end());sort(first.begin(),first.end());
 cout<<LEAVES<<","<<mask<<","<<k<<","<<chunks*64<<","<<count<<","<<first[count/2]<<","<<timing[count/2]<<","<<timing[count*95/100]<<","<<timing[count*99/100]<<","<<hash<<endl;
 }
}
"""
)
Path("latency.cpp").write_text(src)
