// CPU sparse address model. Each active (state, byte) pair has at most one next state.
// Outputs use the identical interpolation as R09, in reverse order.
#include <bits/stdc++.h>
#include <sys/resource.h>
using namespace std;
using U=uint64_t;
using Clock=chrono::steady_clock;
using Vec=array<float,256>;
using Row=array<unsigned char,97>;
vector<Row> readset(string filename,int n){
    vector<Row> v(n);ifstream f(filename,ios::binary);
    if(!f.read((char*)v.data(),n*97)||f.peek()!=EOF)throw runtime_error(filename);
    return v;
}
int fold(int b){
    if(b>='A'&&b<='Z')return b+32;
    if(b>='0'&&b<='9')return '0';
    return b;
}
struct Cell {int link,len,first,last;float denominator,escape;};
struct Edge {int value,next,count;};
struct Node {int link=0,len=0;map<int,int> children,freq;};
struct Graph {
    vector<Cell> cells;
    vector<Edge> edges;
    array<int,256> root{};
    Vec prior{};
    long probes=0,ops=0;
    int depth;
    Graph(const vector<Row>& tr,int depth,bool abstract):depth(depth){
        vector<Node> nodes(1);
        for(auto& row:tr)for(int j=1;j<=96;j++){
            nodes[0].freq[row[j]]++;
            for(int k=1;k<=min(j,depth);k++){
                int cur=0;
                for(int pos=j-k;pos<j;pos++){
                    int b=abstract?fold(row[pos]):row[pos];
                    int dest=nodes[cur].children[b];
                    if(!dest){
                        dest=nodes.size();
                        nodes[cur].children[b]=dest;
                        nodes.emplace_back(); nodes.back().len=nodes[cur].len+1;
                    }
                    cur=dest;
                }
                nodes[cur].freq[row[j]]++;
            }
        }
        queue<int> q;
        for(auto [b,n]:nodes[0].children){root[b]=n;q.push(n);}
        while(!q.empty()){
            int u=q.front();q.pop();
            for(auto [b,n]:nodes[u].children){
                int f=nodes[u].link;
                while(f&&!nodes[f].children.count(b))f=nodes[f].link;
                nodes[n].link=nodes[f].children.count(b)?nodes[f].children.at(b):0;
                q.push(n);
            }
        }
        for(auto& node:nodes){
            int start=edges.size(),total=0;
            int distinct=node.freq.size();
            for(auto [b,n]:node.children)node.freq.try_emplace(b,0);
            for(auto [b,v]:node.freq){
                total+=v;
                edges.push_back({b,node.children.count(b)?node.children.at(b):0,v});
            }

            float den=1.f/(total+distinct);
            cells.push_back({node.link,node.len,start,(int)edges.size(),den,den*distinct});
        }
        prior.fill(cells[0].escape/256);
        for(auto [b,v]:nodes[0].freq)prior[b]+=v*cells[0].denominator;
    }
    int advance(int s,int b){
        while(s){
            const auto& c=cells[s];++probes;
            if(c.len<depth){
                int l=c.first,r=c.last;
                while(l<r){
                    int j=(l+r)/2;const auto& e=edges[j];++probes;
                    if(e.value==b){if(e.next)return e.next;break;}
                    if(e.value<b)l=j+1;else r=j;
                }
            }
            s=c.link;
        }
        ++probes;return root[b];
    }
    void emit(int s,Vec& p){
        // 256 multiplications for the prior. One multiply and add per sparse contribution.
        float coeff[8],a=1;int ids[8],n=0;
        while(s){
            auto& cell=cells[s];++probes;
            ids[n]=s;coeff[n++]=a*cell.denominator;a*=cell.escape;
            s=cell.link;ops+=2;
        }
        for(int i=0;i<256;i++)p[i]=a*prior[i];
        ops+=256;
        for(int k=0;k<n;k++){
            const auto &c=cells[ids[k]];++probes;
            for(int i=c.first;i<c.last;i++){
                ++probes;ops+=2;p[edges[i].value]+=edges[i].count*coeff[k];
            }
        }
    }
    size_t bytes()const{return sizeof(*this)+cells.capacity()*sizeof(Cell)+edges.capacity()*sizeof(Edge);}
};
struct Entry{U key=~0ULL;Vec p;int best;};
struct Model {
    Graph base;
    unique_ptr<Graph> general;
    vector<Entry> memo;
    bool direct;
    int state=0,other=0;
    int h[7]={};
    Vec tmp;
    long calls=0,hits=0;
    Model(const vector<Row>& tr,int d,int slots,bool extra,bool direct):base(tr,d,false),memo(slots),direct(direct){
        if(extra)general=make_unique<Graph>(tr,d,true);
    }
    void clear(){
        for(auto& e:memo)e.key=~0ULL;
        hits=calls=0;base.ops=base.probes=0;
        if(general)general->ops=general->probes=0;
    }
    void reset(){state=other=0;fill(h,h+7,-1);}
    const Vec& query(int b,int *best=nullptr){
        ++calls;
        if(direct){
            // Conventional recomputation of the context through the same transition index.
            for(int i=base.depth-1;i>0;i--)h[i]=h[i-1];
            h[0]=b;state=0;
            for(int i=base.depth-1;i>=0;i--)if(h[i]>=0)state=base.advance(state,h[i]);
        }else state=base.advance(state,b);
        if(general)other=general->advance(other,fold(b));
        bool use=general&&base.cells[state].len<base.depth;
        U key=(U(state)<<32)|(use?other:0);
        Entry* e=nullptr;
        if(!memo.empty()){
            U slot=(state*2654435761u)^(use?other*2246822519u:0);
            e=&memo[slot%memo.size()];++base.probes;
            if(e->key==key){
                hits++; if(best)*best=e->best;
                return e->p;
            }
        }
        Vec& out=e?e->p:tmp;
        base.emit(state,out);
        if(use){
            Vec aux;general->emit(other,aux);
            for(int i=0;i<256;i++)out[i]=.75f*out[i]+.25f*aux[i];
            base.ops+=768;
        }
        if(e)e->key=key;
        if(best){
            int arg=max_element(out.begin(),out.end())-out.begin();
            if(e){e->key=key;e->best=arg;}
            if(best)*best=arg;
        }
        return out;
    }
    size_t bytes(){return base.bytes()+(general?general->bytes():0)+memo.capacity()*sizeof(Entry)+sizeof(*this)-sizeof(base);}
};
volatile double guard=0;
double median(vector<double> x){sort(x.begin(),x.end());return x[x.size()/2];}
int main(int argc,char**argv){
    if(argc!=6)return 1;
    string seed=argv[1];int d=stoi(argv[2]),cap=stoi(argv[3]),extra=stoi(argv[4]),direct=stoi(argv[5]);
    auto tr=readset("tr"+seed+".bin",2048),te=readset("te"+seed+".bin",512);
    auto begin=Clock::now();
    Model m(tr,d,cap,extra,direct);
    double train=chrono::duration<double>(Clock::now()-begin).count();
    double loss=0,known=0,novel=0;long nk=0,nu=0,correct=0;
    for(auto& row:te){
        m.reset();
        for(int j=1;j<=96;j++){
            const auto& p=m.query(row[j-1]);
            if(abs(accumulate(p.begin(),p.end(),0.)-1)>.00001)throw logic_error("probability");
            double x=-log2((double)p[row[j]]);loss+=x;
            correct+=(max_element(p.begin(),p.end())-p.begin()==row[j]);
            if(j>=5){
                if(m.base.cells[m.state].len>=5){known+=x;nk++;}
                else{novel+=x;nu++;}
            }
        }
    }
    double ops=(m.base.ops+(extra?m.general->ops:0))/double(m.calls);
    double probes=(m.base.probes+(extra?m.general->probes:0))/double(m.calls);
    double hit=double(m.hits)/m.calls;
    vector<double> eval,gen;
    for(int r=0;r<7;r++){
        m.clear();double acc=0;
        auto start=Clock::now();
        for(auto& row:te){
            m.reset();
            for(int j=1;j<=96;j++)acc+=m.query(row[j-1])[row[j]];
        }
        eval.push_back(1e6*chrono::duration<double>(Clock::now()-start).count()/m.calls);
        guard=acc;
        m.clear();start=Clock::now();
        for(auto& row:te){
            m.reset();int b=row[0];
            for(int j=1;j<=96;j++)m.query(b,&b);
            acc+=b;
        }
        gen.push_back(1e6*chrono::duration<double>(Clock::now()-start).count()/m.calls);
        guard=acc;
    }
    rusage usage{};getrusage(RUSAGE_SELF,&usage);
    cout<<setprecision(12)<<seed<<','<<d<<','<<cap<<','<<extra<<','<<direct<<','<<m.base.cells.size()<<','<<m.base.edges.size()<<','<<loss/49152<<','<<known/nk<<','<<novel/nu<<','<<nu<<','<<correct/49152.<<','<<hit<<','<<ops<<','<<probes<<','<<m.bytes()<<','<<usage.ru_maxrss<<','<<train<<','<<median(eval)<<','<<median(gen)<<'\n';
}
