# Reuse the exact same timing harness. Only the storage accessors change.
from pathlib import Path

src = Path("serve.cpp").read_text()


def patch(a, b):
    global src
    assert src.count(a) == 1
    src = src.replace(a, b)


patch("unsigned code,count;", "unsigned code;")
patch(
    "const Arc *a;",
    """const Arc *a;
 const unsigned *extra;
 unsigned read_arc(int j,int field){
    unsigned v=a[j].code,k=v>>28,t=(v>>8)&0xfffff;
    if(k==15)return extra[2*t+field];
    return field?k:t;
 }""",
)
patch(
    "a=(const Arc*)(p+n+1);",
    "a=(const Arc*)(p+n+1);extra=(const unsigned*)(a+p[n].start);",
)
patch("p[s].link:c", "(p[s].link&0xfffff):c")
patch("compact||c[s].len<5", "compact?!(p[s].link>>31):c[s].len<5")
patch("a[j].count", "read_arc(j,1)")
patch("a[j].code>>8", "read_arc(j,0)")
patch('".model"', '".micro"')
Path("micro.cpp").write_text(src)
