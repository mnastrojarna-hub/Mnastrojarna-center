/* Vlna 28, SI28-04 – jádro aerodynamického tunelu (vlastní kód MCADu).
 *
 * Mřížkový Boltzmann D3Q19: srážka s rekurzivní regularizací 3. řádu (z druhých momentů se obnoví i třetí), stěna podle Bouzidiho
 * s proměřenou vzdáleností povrchu, síla z výměny hybnosti na stěně, vnořené sítě s polovičním krokem (hodnoty na rozhraní: kubicky
 * v prostoru, lineárně v čase, nerovnovážná část přepočtená podle doby relaxace). Ukládají se odchylky od klidu (h = f − w), aby
 * stačila jednoduchá přesnost. Překlad: node scripts/cad-lbm-build.mjs → lbm.wasm.ts (zdroj a překlad hlídá zkouška).
 */
#include <wasm_simd128.h>
#define EXPORT(n) __attribute__((export_name(#n)))
#define Q 19
#define LEVELS 10
typedef float F;
typedef v128_t V;
extern unsigned char __heap_base;

static const int C[Q][3] = {{0,0,0},{1,0,0},{-1,0,0},{0,1,0},{0,-1,0},{0,0,1},{0,0,-1},{1,1,0},{-1,-1,0},{1,-1,0},{-1,1,0},{1,0,1},{-1,0,-1},{1,0,-1},{-1,0,1},{0,1,1},{0,-1,-1},{0,1,-1},{0,-1,1}};
static const int OPP[Q] = {0,2,1,4,3,6,5,8,7,10,9,12,11,14,13,16,15,18,17};
#define W0 (1.f/3.f)
#define W1 (1.f/18.f)
#define W2 (1.f/36.f)

typedef struct { int n0, n1; F *m[2][10]; } Face; /* momenty hrubé sítě na stěně vnořeného bloku, s jednou řadou navíc */
typedef struct {
  int n[3], N, cur, flat, child;
  F *a[2]; F *mask; F *acc[4];
  F tau, cs2, fx;
  int at[3], m[3];            /* poloha a velikost vnořeného bloku v této síti (v okách) */
  Face face[6];
  int links; int *lf; int *lq; F *q; F *v; int *ls;
  int ports; int *pi, *pk; F *pv; int *span; /* SI28-05: ústí kanálu (vstup, výstup) a rozsah tekutiny v řádcích */
} Level;
static Level L[LEVELS];
static int levels, outer; static F U[3]; static F forceAcc[3];
static F *tmp;
static void table(void);

static F sqrtF(F x) { return __builtin_sqrtf(x); }

EXPORT(heap) int heap(void) { return (int)&__heap_base; }
/* o = [nx, ny, nz, flat, mask, a0, a1, acc] */
EXPORT(level) void level(int k, int nx, int ny, int nz, int flat, F *a0, F *a1, F *mask, F *acc, F tau, F cs2, F fx) {
  Level *l = &L[k];
  l->n[0] = nx; l->n[1] = ny; l->n[2] = nz; l->N = nx * ny * nz; l->flat = flat; l->cur = 0; l->child = 0;
  l->a[0] = a0; l->a[1] = a1; l->mask = mask; l->tau = tau; l->cs2 = cs2; l->fx = fx; l->links = 0; l->ports = 0; l->span = 0;
  for (int i = 0; i < 4; i++) l->acc[i] = acc + (long)i * l->N;
  levels = k + 1;
}
EXPORT(setup) void setup(int bounds, F ux, F uy, F uz, F *t) { outer = bounds; U[0] = ux; U[1] = uy; U[2] = uz; tmp = t; table(); }
EXPORT(speed) void speed(F ux) { U[0] = ux; }
EXPORT(physics) void physics(int k, F tau, F cs2) { L[k].tau = tau; L[k].cs2 = cs2; }
EXPORT(links) void links(int k, int n, int *lf, int *ls, int *dir, F *q, F *v) { Level *l = &L[k]; l->links = n; l->lf = lf; l->ls = ls; l->lq = dir; l->q = q; l->v = v; }
/* SI28-05: spoje `idx`, které míří do ústí: kind 1 = vstup s rychlostí (val = 6 w c·u), 2 + 4·číslo = výstup (val pro U = 1) */
static F portScale = 1;
/* výstup: předepsaný tvar rychlosti, jehož velikost U řídí tlak u ústí: U = průměr + c·(ρ' − zadání). Kolísání tak zvukovou vlnu
   pohltí a průměr se posouvá, dokud tlak není zadaný. Tlaková podmínka v uzlech se pod narážejícím proudem rozkmitá. */
#define MOUTHS 64
#define CS 0.57735f
static struct { F target, p, w, mean, u, now; } mouth[MOUTHS]; static int mouths; static F mouthRate;
EXPORT(mouth) void setMouth(int n, F target, F rate) { __builtin_memset(&mouth[n], 0, sizeof mouth[n]); mouth[n].target = target; mouths = n + 1; mouthRate = rate; }
EXPORT(ports) void ports(int k, int n, int *idx, int *kind, F *val, int *span) { Level *l = &L[k]; l->ports = n; l->pi = idx; l->pk = kind; l->pv = val; l->span = span; }
EXPORT(open) void openPorts(F scale) { portScale = scale; }
EXPORT(current) F *current(int k) { return L[k].a[L[k].cur]; }
EXPORT(force) F *force(void) { return forceAcc; }

/* momenty → populace (odchylky); r, j, A = druhý moment bez tlaku (ρuu + zbytek), T = třetí momenty */
typedef struct { F r, j[3], a[6]; } Mom; /* a: xx yy zz xy xz yz */
static inline void third(const F u[3], F rho, const F p[6], F t[6]) {
  /* p = ponechaná nerovnovážná část druhých momentů; t: xxy, yzz, xzz, xyy, yyz, xxz */
  F x = u[0], y = u[1], z = u[2];
  t[0] = rho*x*x*y + 2*x*p[3] + y*p[0];
  t[1] = rho*y*z*z + 2*z*p[5] + y*p[2];
  t[2] = rho*x*z*z + 2*z*p[4] + x*p[2];
  t[3] = rho*x*y*y + 2*y*p[3] + x*p[1];
  t[4] = rho*y*y*z + 2*y*p[5] + z*p[1];
  t[5] = rho*x*x*z + 2*x*p[4] + z*p[0];
}
/* zápis po srážce do pole b na místo id; m = momenty před srážkou, a[] = ρuu + Πneq */
static inline void store(F *b, int N, int id, F r, const F u[3], const F keep[6]) {
  F rho = 1 + r, j[3] = {rho*u[0], rho*u[1], rho*u[2]}, A[6], t[6];
  A[0] = rho*u[0]*u[0] + keep[0]; A[1] = rho*u[1]*u[1] + keep[1]; A[2] = rho*u[2]*u[2] + keep[2];
  A[3] = rho*u[0]*u[1] + keep[3]; A[4] = rho*u[0]*u[2] + keep[4]; A[5] = rho*u[1]*u[2] + keep[5];
  third(u, rho, keep, t);
  F tr = (A[0] + A[1] + A[2]) / 3;
  for (int i = 0; i < Q; i++) {
    F x = C[i][0], y = C[i][1], z = C[i][2], w = i ? i < 7 ? W1 : W2 : W0;
    F h = r + 3*(x*j[0] + y*j[1] + z*j[2]) + 4.5f*(x*x*A[0] + y*y*A[1] + z*z*A[2] + 2*(x*y*A[3] + x*z*A[4] + y*z*A[5]) - tr);
    F hy = (x*x - 1.f/3)*y, hyz = (z*z - 1.f/3)*y, hx = (z*z - 1.f/3)*x, hxy = (y*y - 1.f/3)*x, hz = (y*y - 1.f/3)*z, hzx = (x*x - 1.f/3)*z;
    h += 4.5f*(3*(hy + hyz)*(t[0] + t[1]) + (hy - hyz)*(t[0] - t[1]) + 3*(hx + hxy)*(t[2] + t[3]) + (hx - hxy)*(t[2] - t[3]) + 3*(hz + hzx)*(t[4] + t[5]) + (hz - hzx)*(t[4] - t[5]));
    b[(long)i*N + id] = w*h;
  }
}
/* tatáž přeměna jako tabulka: populace = Σ koeficient · (r, j, A, T) */
static F COEF[Q][16];
static void table(void) {
  for (int i = 0; i < Q; i++) {
    F x = C[i][0], y = C[i][1], z = C[i][2], w = i ? i < 7 ? W1 : W2 : W0, d = 1.f/3, *o = COEF[i];
    F hy = (x*x - d)*y, hyz = (z*z - d)*y, hx = (z*z - d)*x, hxy = (y*y - d)*x, hz = (y*y - d)*z, hzx = (x*x - d)*z;
    F v[16] = {1, 3*x, 3*y, 3*z, 4.5f*(x*x - d), 4.5f*(y*y - d), 4.5f*(z*z - d), 9*x*y, 9*x*z, 9*y*z,
      4.5f*(3*(hy + hyz) + hy - hyz), 4.5f*(3*(hy + hyz) - hy + hyz), 4.5f*(3*(hx + hxy) + hx - hxy), 4.5f*(3*(hx + hxy) - hx + hxy), 4.5f*(3*(hz + hzx) + hz - hzx), 4.5f*(3*(hz + hzx) - hz + hzx)};
    for (int k = 0; k < 16; k++) o[k] = w*(v[k] > 1e-5f || v[k] < -1e-5f ? v[k] : 0);
  }
}
/* momenty před srážkou v uzlu: populace přitečou z okolí; vrací r, u, Πneq (bez stopy) */
static inline void gather(const Level *l, const F *b, int id, F o[10]) {
  const int nx = l->n[0], nxy = nx * l->n[1], N = l->N;
  F r = 0, jx = 0, jy = 0, jz = 0, p[6] = {0};
  for (int i = 0; i < Q; i++) {
    int cx = C[i][0], cy = C[i][1], cz = C[i][2];
    F h = b[(long)i*N + id - cx - cy*nx - cz*nxy];
    r += h; jx += cx*h; jy += cy*h; jz += cz*h;
    p[0] += cx*cx*h; p[1] += cy*cy*h; p[2] += cz*cz*h; p[3] += cx*cy*h; p[4] += cx*cz*h; p[5] += cy*cz*h;
  }
  F rho = 1 + r, u = (jx + .5f*l->fx)/rho, v = jy/rho, w = jz/rho;
  p[0] -= r/3 + rho*u*u; p[1] -= r/3 + rho*v*v; p[2] -= r/3 + rho*w*w; p[3] -= rho*u*v; p[4] -= rho*u*w; p[5] -= rho*v*w;
  F t = (p[0] + p[1] + p[2])/3;
  o[0] = r; o[1] = u; o[2] = v; o[3] = w; o[4] = p[0] - t; o[5] = p[1] - t; o[6] = p[2] - t; o[7] = p[3]; o[8] = p[4]; o[9] = p[5];
}
static inline F tauOf(const Level *l, F rho, const F p[6]) {
  if (l->cs2 <= 0) return l->tau; /* model QR (cs2 < 0) se používá jen na jediné síti bez vnoření */
  F s = sqrtF(p[0]*p[0] + p[1]*p[1] + p[2]*p[2] + 2*(p[3]*p[3] + p[4]*p[4] + p[5]*p[5]));
  return .5f*(l->tau + sqrtF(l->tau*l->tau + 25.455844f*l->cs2*s/rho));
}
/* nerovnovážná část z jedné sítě na druhou a rovnou po srážce; k = poměr rychlostí deformace (do jemné ½, do hrubé 2) */
static inline void passOn(const Level *from, const Level *to, const F o[10], F k, F keep[6]) {
  F t0 = tauOf(from, 1 + o[0], o + 4), t1 = to->tau;
  if (to->cs2 > 0) t1 += (t0 - from->tau)*(to->cs2/(from->cs2 > 0 ? from->cs2 : to->cs2))*k;
  F s = k*t1/t0*(1 - 1/t1);
  for (int i = 0; i < 6; i++) keep[i] = s*o[4 + i];
}

#define A(x,y) wasm_f32x4_add(x,y)
#define S(x,y) wasm_f32x4_sub(x,y)
#define M(x,y) wasm_f32x4_mul(x,y)
#define K(x) wasm_f32x4_splat(x)
#define LD(p) wasm_v128_load(p)
#define ST(p,v) wasm_v128_store(p,v)

typedef struct { V tau, cs2, w1, fx; int les; } Cst;
static inline void cell(F *const *s, F *const *d, const F *mask, int x, const Cst *c) {
  V h0 = LD(s[0]+x), h1 = LD(s[1]+x), h2 = LD(s[2]+x), h3 = LD(s[3]+x), h4 = LD(s[4]+x), h5 = LD(s[5]+x), h6 = LD(s[6]+x), h7 = LD(s[7]+x), h8 = LD(s[8]+x), h9 = LD(s[9]+x), h10 = LD(s[10]+x), h11 = LD(s[11]+x), h12 = LD(s[12]+x), h13 = LD(s[13]+x), h14 = LD(s[14]+x), h15 = LD(s[15]+x), h16 = LD(s[16]+x), h17 = LD(s[17]+x), h18 = LD(s[18]+x);
  V a78 = A(h7,h8), a9 = A(h9,h10), b1 = A(h11,h12), b3 = A(h13,h14), c5 = A(h15,h16), c7 = A(h17,h18);
  V d78 = S(h7,h8), d9 = S(h9,h10), e1 = S(h11,h12), e3 = S(h13,h14), g5 = S(h15,h16), g7 = S(h17,h18);
  V sx = A(h1,h2), sy = A(h3,h4), sz = A(h5,h6), xy = A(a78,a9), xz = A(b1,b3), yz = A(c5,c7);
  V r = A(A(A(h0,sx),A(sy,sz)),A(A(xy,xz),yz));
  V jx = A(A(S(h1,h2),A(d78,d9)),A(e1,e3)), jy = A(A(S(h3,h4),S(d78,d9)),A(g5,g7)), jz = A(A(S(h5,h6),S(e1,e3)),S(g5,g7));
  V one = K(1.f), third_ = K(1.f/3.f), two = K(2.f);
  V rho = A(r,one), inv = wasm_f32x4_div(one,rho);
  V ux = M(A(jx,M(c->fx,K(.5f))),inv), uy = M(jy,inv), uz = M(jz,inv);
  V rx = M(rho,ux), ry = M(rho,uy), rz = M(rho,uz);
  V exx = M(rx,ux), eyy = M(ry,uy), ezz = M(rz,uz), exy = M(rx,uy), exz = M(rx,uz), eyz = M(ry,uz);
  V p3 = M(r,third_);
  V pxx = S(A(sx,A(xy,xz)),A(p3,exx)), pyy = S(A(sy,A(xy,yz)),A(p3,eyy)), pzz = S(A(sz,A(xz,yz)),A(p3,ezz));
  V pxy = S(S(a78,a9),exy), pxz = S(S(b1,b3),exz), pyz = S(S(c5,c7),eyz);
  V t = M(A(A(pxx,pyy),pzz),third_);
  pxx = S(pxx,t); pyy = S(pyy,t); pzz = S(pzz,t);
  V k = c->w1;
  if (c->les == 2) { /* SI28-05: QR model – vazkost podsíťových vírů z determinantu deformace; v čistém smyku (trubka, stěna) je přesně 0 */
    V s2 = A(A(A(M(pxx,pxx),M(pyy,pyy)),M(pzz,pzz)),M(two,A(A(M(pxy,pxy),M(pxz,pxz)),M(pyz,pyz))));
    V det = A(S(M(pxx,S(M(pyy,pzz),M(pyz,pyz))),M(pxy,S(M(pxy,pzz),M(pyz,pxz)))),M(pxz,S(M(pxy,pyz),M(pyy,pxz))));
    V D = wasm_f32x4_div(wasm_f32x4_max(det,K(0)),A(s2,K(1e-24f)));
    V te = M(K(.5f),A(c->tau,wasm_f32x4_sqrt(A(M(c->tau,c->tau),M(M(c->cs2,D),inv)))));
    k = S(one,wasm_f32x4_div(one,te));
  } else if (c->les) {
    V s2 = A(A(A(M(pxx,pxx),M(pyy,pyy)),M(pzz,pzz)),M(two,A(A(M(pxy,pxy),M(pxz,pxz)),M(pyz,pyz))));
    V te = M(K(.5f),A(c->tau,wasm_f32x4_sqrt(A(M(c->tau,c->tau),M(M(c->cs2,wasm_f32x4_sqrt(s2)),inv)))));
    k = S(one,wasm_f32x4_div(one,te));
  }
  /* zdroj hybnosti (Guo): druhý moment (1 − 1/2τ)(uF + Fu) */
  V fs = M(M(c->fx,K(.5f)),A(one,k));
  pxx = M(pxx,k); pyy = M(pyy,k); pzz = M(pzz,k); pxy = M(pxy,k); pxz = M(pxz,k); pyz = M(pyz,k);
  V x2 = M(ux,two), y2 = M(uy,two), z2 = M(uz,two);
  V txxy = A(M(exx,uy),A(M(x2,pxy),M(uy,pxx))), tyzz = A(M(ezz,uy),A(M(z2,pyz),M(uy,pzz)));
  V txzz = A(M(ezz,ux),A(M(z2,pxz),M(ux,pzz))), txyy = A(M(eyy,ux),A(M(y2,pxy),M(ux,pyy)));
  V tyyz = A(M(eyy,uz),A(M(y2,pyz),M(uz,pyy))), txxz = A(M(exx,uz),A(M(x2,pxz),M(uz,pxx)));
  V axx = A(A(exx,pxx),M(fs,x2)), ayy = A(eyy,pyy), azz = A(ezz,pzz), axy = A(A(exy,pxy),M(fs,uy)), axz = A(A(exz,pxz),M(fs,uz)), ayz = A(eyz,pyz);
  /* první moment po srážce: j + F */
  V gx = M(A(jx,c->fx),K(3.f)), gy = M(jy,K(3.f)), gz = M(jz,K(3.f));
  V c45 = K(4.5f), tr = S(r,M(K(1.5f),A(A(axx,ayy),azz)));
  /* třetí momenty: osové směry a úhlopříčky (koeficienty z rozvoje nahoře) */
  V nine = K(9.f), m1 = K(W1), m2 = K(W2), m0 = K(W0), nc = K(-9.f), msk = LD(mask+x);
  m1 = M(m1,msk); m2 = M(m2,msk); m0 = M(m0,msk);
  V fx = A(gx,M(nc,A(txyy,txzz))), fy = A(gy,M(nc,A(txxy,tyzz))), fz = A(gz,M(nc,A(txxz,tyyz)));
  V qx = A(tr,M(c45,axx)), qy = A(tr,M(c45,ayy)), qz = A(tr,M(c45,azz));
  ST(d[0]+x, M(m0,tr));
  ST(d[1]+x, M(m1,A(qx,fx))); ST(d[2]+x, M(m1,S(qx,fx)));
  ST(d[3]+x, M(m1,A(qy,fy))); ST(d[4]+x, M(m1,S(qy,fy)));
  ST(d[5]+x, M(m1,A(qz,fz))); ST(d[6]+x, M(m1,S(qz,fz)));
  /* úhlopříčky */
  V Y = A(gy,M(nine,txxy)), X = A(gx,M(nine,txyy));
  V e = A(qx,M(c45,ayy)), f = M(nine,axy);
  ST(d[7]+x, M(m2,A(A(e,f),A(X,Y)))); ST(d[8]+x, M(m2,S(A(e,f),A(X,Y))));
  ST(d[9]+x, M(m2,A(S(e,f),S(X,Y)))); ST(d[10]+x, M(m2,S(S(e,f),S(X,Y))));
  X = A(gx,M(nine,txzz)); V Z = A(gz,M(nine,txxz));
  e = A(qx,M(c45,azz)); f = M(nine,axz);
  ST(d[11]+x, M(m2,A(A(e,f),A(X,Z)))); ST(d[12]+x, M(m2,S(A(e,f),A(X,Z))));
  ST(d[13]+x, M(m2,A(S(e,f),S(X,Z)))); ST(d[14]+x, M(m2,S(S(e,f),S(X,Z))));
  Y = A(gy,M(nine,tyzz)); Z = A(gz,M(nine,tyyz));
  e = A(qy,M(c45,azz)); f = M(nine,ayz);
  ST(d[15]+x, M(m2,A(A(e,f),A(Y,Z)))); ST(d[16]+x, M(m2,S(A(e,f),A(Y,Z))));
  ST(d[17]+x, M(m2,A(S(e,f),S(Y,Z)))); ST(d[18]+x, M(m2,S(S(e,f),S(Y,Z))));
}
static void row(F *const *s, F *const *d, const F *mask, int x0, int x1, const Cst *c) {
  int x = x0;
  for (; x + 4 <= x1; x += 4) cell(s, d, mask, x, c);
  if (x < x1) cell(s, d, mask, x1 - 4, c); /* překryv: čte se starý a píše nový krok, opakování nevadí */
}
static void sweep(Level *l) {
  const int nx = l->n[0], ny = l->n[1], nz = l->n[2], nxy = nx*ny, N = l->N;
  F *a = l->a[l->cur], *b = l->a[1 - l->cur];
  Cst c = {K(l->tau), K(l->cs2 < 0 ? -36*l->cs2 : 25.455844f*l->cs2), K(1 - 1/l->tau), K(l->fx), l->cs2 < 0 ? 2 : l->cs2 > 0};
  const Level *h = l->child ? l + 1 : 0;
  F *s[Q], *d[Q];
  for (int z = 1; z < nz - 1; z++) for (int y = 1; y < ny - 1; y++) {
    int id = nx*(y + ny*z);
    if (l->span && l->span[2*(y + ny*z)] >= l->span[2*(y + ny*z) + 1]) continue;
    for (int i = 0; i < Q; i++) { s[i] = a + (long)i*N + id - C[i][0] - C[i][1]*nx - C[i][2]*nxy; d[i] = b + (long)i*N + id; }
    int in = h && y >= l->at[1] + 2 && y <= l->at[1] + l->m[1] - 2 && (l->flat || (z >= l->at[2] + 2 && z <= l->at[2] + l->m[2] - 2));
    if (in) { row(s, d, l->mask + id, 1, l->at[0] + 2, &c); row(s, d, l->mask + id, l->at[0] + l->m[0] - 1, nx - 1, &c); }
    else if (l->span) row(s, d, l->mask + id, l->span[2*(y + ny*z)], l->span[2*(y + ny*z) + 1], &c);
    else row(s, d, l->mask + id, 1, nx - 1, &c);
  }
  l->cur = 1 - l->cur;
}
/* zeď: hodnota, která se od povrchu vrátí, se připraví do místa, odkud ji uzel při přítoku čte */
static void walls(Level *l) {
  F *a = l->a[l->cur]; const long N = l->N; const int nx = l->n[0], nxy = nx*l->n[1];
  double fx = 0, fy = 0, fz = 0;
  for (int k = 0; k < l->links; k++) {
    int i = l->lq[k], o = OPP[i], id = l->lf[k]; F q = l->q[k];
    F h = a[i*N + id], v = q < .5f ? 2*q*h + (1 - 2*q)*a[i*N + id - C[i][0] - C[i][1]*nx - C[i][2]*nxy] : (h + (2*q - 1)*a[o*N + id])/(2*q);
    l->v[k] = v; h += v;
    fx += C[i][0]*h; fy += C[i][1]*h; fz += C[i][2]*h;
  }
  for (int p = 0; p < l->ports; p++) {
    int k = l->pi[p], i = l->lq[k], id = l->lf[k]; F h = a[i*N + id];
    F *out = l->pv + l->ports + p; /* kolik tudy odteklo (součet přes kroky) */
    if (l->pk[p] == 1) { l->v[k] = h - portScale*l->pv[p]; *out += portScale*l->pv[p]; continue; }
    int m = l->pk[p] >> 2; F r = 0, w = i < 7 ? W1 : W2;
    for (int c = 0; c < Q; c++) r += a[c*N + id];
    F u = h - w*r + (1 + r)*.5f*mouth[m].u*l->pv[p]; /* zpět jde rovnováha s tlakem uzlu a předepsanou rychlostí – přesný odtok se v rohu ústí rozkmitá */
    mouth[m].p += w*r; mouth[m].w += w;
    l->v[k] = h - u; *out += u;
  }
  if (l->ports) for (int m = 0; m < mouths; m++) if (mouth[m].w > 0) {
    mouth[m].now += .08f*(mouth[m].p/mouth[m].w - mouth[m].now); /* uzel u ústí reaguje na odtok hned – bez vyhlazení by se smyčka rozkmitala */
    F d = CS*(mouth[m].now - portScale*mouth[m].target);
    mouth[m].u = mouth[m].mean + d; mouth[m].mean += mouthRate*d; mouth[m].p = mouth[m].w = 0;
  }
  for (int k = 0; k < l->links; k++) a[OPP[l->lq[k]]*N + l->ls[k]] = l->v[k];
  forceAcc[0] = fx; forceAcc[1] = fy; forceAcc[2] = fz;
}
/* opakování ve směru k: krajní vrstvy = protější vnitřní */
static void wrap(Level *l, int k) {
  F *a = l->a[l->cur]; const int nx = l->n[0], ny = l->n[1], nz = l->n[2];
  for (int i = 0; i < Q; i++) {
    F *g = a + (long)i*l->N;
    if (k == 2) { int m = nx*ny; __builtin_memcpy(g, g + (long)(nz-2)*m, m*4u); __builtin_memcpy(g + (long)(nz-1)*m, g + m, m*4u); }
    if (k == 1) for (int z = 0; z < nz; z++) { F *p = g + (long)z*nx*ny; __builtin_memcpy(p, p + (ny-2)*nx, nx*4u); __builtin_memcpy(p + (ny-1)*nx, p + nx, nx*4u); }
    if (k == 0) for (int y = 0; y < ny*nz; y++) { F *p = g + (long)y*nx; p[0] = p[nx-2]; p[nx-1] = p[1]; }
  }
}
/* okraj největší sítě: vstup a boky mají rychlost proudu, výstup tlak okolí */
static void edge(Level *l, int k, int hi) {
  F *a = l->a[l->cur]; const int *n = l->n; const int st[3] = {1, n[0], n[0]*n[1]};
  const int p = (k + 1) % 3, q = (k + 2) % 3, in = hi ? -st[k] : st[k]; const long N = l->N;
  static const F none[6] = {0};
  for (int j = 0; j < n[q]; j++) for (int i = 0; i < n[p]; i++) {
    int id = (hi ? n[k]-1 : 0)*st[k] + i*st[p] + j*st[q], nb = id + in;
    F r = 0, u[3] = {0};
    for (int m = 0; m < Q; m++) { F h = a[m*N + nb]; r += h; for (int c = 0; c < 3; c++) u[c] += C[m][c]*h; }
    if (k == 0 && hi) { for (int c = 0; c < 3; c++) u[c] /= 1 + r; r = 0; } else for (int c = 0; c < 3; c++) u[c] = U[c];
    store(a, l->N, id, r, u, none);
  }
}
/* stěna bloku s: 0/1 = x, 2/3 = y, 4/5 = z */
static int faceNode(const Level *l, int s, int i, int j) {
  int k = s >> 1, p[3]; p[k] = l->at[k] + (s & 1 ? l->m[k] : 0);
  int a = (k + 1) % 3, b = (k + 2) % 3;
  p[a] = l->at[a] + i - 1; p[b] = l->at[b] + j - 1;
  if (l->flat) p[2] = 1;
  return p[0] + l->n[0]*(p[1] + l->n[1]*p[2]);
}
static void sample(Level *l) {
  for (int s = 0; s < (l->flat ? 4 : 6); s++) {
    Face *f = &l->face[s];
    for (int c = 0; c < 10; c++) { F *t = f->m[0][c]; f->m[0][c] = f->m[1][c]; f->m[1][c] = t; }
    for (int j = 0; j < f->n1; j++) for (int i = 0; i < f->n0; i++) {
      F o[10]; gather(l, l->a[l->cur], faceNode(l, s, i, j), o);
      for (int c = 0; c < 10; c++) f->m[1][c][j*f->n0 + i] = o[c];
    }
  }
}
EXPORT(nest) F *nest(int k, int x, int y, int z, int mx, int my, int mz, F *at) {
  Level *l = &L[k]; l->child = 1; l->at[0] = x; l->at[1] = y; l->at[2] = z; l->m[0] = mx; l->m[1] = my; l->m[2] = mz;
  for (int s = 0; s < (l->flat ? 4 : 6); s++) {
    int d = s >> 1; Face *f = &l->face[s];
    f->n0 = l->m[(d + 1) % 3] + 3; f->n1 = l->m[(d + 2) % 3] + 3;
    if (l->flat) { if (d == 0) f->n1 = 3; else f->n0 = 3; }
    for (int t = 0; t < 2; t++) for (int c = 0; c < 10; c++) { f->m[t][c] = at; at += f->n0*f->n1; }
  }
  return at;
}
/* okraj jemné sítě z hrubé; half = čas uprostřed hrubého kroku */
static void fill(Level *l, int half) {
  Level *c = l + 1; F *b = c->a[c->cur]; const int st[3] = {1, c->n[0], c->n[0]*c->n[1]};
  const int FLAT = l->flat;
  for (int s = 0; s < (FLAT ? 4 : 6); s++) {
    Face *f = &l->face[s]; int k = s >> 1, a = (k + 1) % 3, e = (k + 2) % 3;
    int na = FLAT && a == 2 ? 3 : 2*l->m[a] + 1, ne = FLAT && e == 2 ? 3 : 2*l->m[e] + 1;
    int fa = FLAT && a == 2, fe = FLAT && e == 2;
    F *out = tmp, *mid = tmp + 10L*na*ne;
    for (int q = 0; q < 10; q++) {
      F *m0 = f->m[0][q], *m1 = f->m[1][q], *g = out + (long)q*na*ne;
      for (int j = 0; j < f->n1; j++) {
        F src[f->n0]; for (int i = 0; i < f->n0; i++) { F v1 = m1[j*f->n0 + i]; src[i] = half ? .5f*(m0[j*f->n0 + i] + v1) : v1; }
        F *o = mid + (long)j*na;
        if (fa) { for (int i = 0; i < na; i++) o[i] = src[i]; continue; }
        for (int i = 0; i < na; i += 2) o[i] = src[i/2 + 1];
        for (int i = 1; i < na; i += 2) { int g0 = i/2; o[i] = .5625f*(src[g0+1] + src[g0+2]) - .0625f*(src[g0] + src[g0+3]); }
      }
      for (int j = 0; j < ne; j++) {
        F *o = g + (long)j*na;
        if (fe) { for (int i = 0; i < na; i++) o[i] = mid[(long)j*na + i]; continue; }
        F *r0 = mid + (long)(j/2)*na, *r1 = r0 + na, *r2 = r1 + na, *r3 = r2 + na;
        if (j & 1) for (int i = 0; i < na; i++) o[i] = .5625f*(r1[i] + r2[i]) - .0625f*(r0[i] + r3[i]);
        else for (int i = 0; i < na; i++) o[i] = r1[i];
      }
    }
    /* po řádcích: převod momentů, pak populace jako součin s předem spočítanými koeficienty (překladač to vektorizuje) */
    int base = (s & 1 ? c->n[k] - 1 : 0)*st[k]; const long T = (long)na*ne;
    F B[16][na], h[na];
    for (int j = 0; j < ne; j++) {
      const F *restrict r = out + (long)j*na, *restrict ux = r + T, *restrict uy = ux + T, *restrict uz = uy + T;
      const F t0c = l->tau, t0f = c->tau, les = 25.455844f*l->cs2, ratio = l->cs2 > 0 ? .5f*c->cs2/l->cs2 : 0;
      for (int i = 0; i < na; i++) {
        const F *o = r + i; F rho = 1 + o[0], u[3] = {ux[i], uy[i], uz[i]}, p[6], tt[6];
        for (int q = 0; q < 6; q++) p[q] = o[(4 + q)*T];
        F s2 = p[0]*p[0] + p[1]*p[1] + p[2]*p[2] + 2*(p[3]*p[3] + p[4]*p[4] + p[5]*p[5]);
        F tc = .5f*(t0c + sqrtF(t0c*t0c + les*sqrtF(s2)/rho)), tf = t0f + (tc - t0c)*ratio, g = .5f*(tf - 1)/tc;
        for (int q = 0; q < 6; q++) p[q] *= g;
        third(u, rho, p, tt);
        B[0][i] = o[0]; B[1][i] = rho*u[0]; B[2][i] = rho*u[1]; B[3][i] = rho*u[2];
        B[4][i] = rho*u[0]*u[0] + p[0]; B[5][i] = rho*u[1]*u[1] + p[1]; B[6][i] = rho*u[2]*u[2] + p[2];
        B[7][i] = rho*u[0]*u[1] + p[3]; B[8][i] = rho*u[0]*u[2] + p[4]; B[9][i] = rho*u[1]*u[2] + p[5];
        for (int q = 0; q < 6; q++) B[10 + q][i] = tt[q];
      }
      for (int m = 0; m < Q; m++) {
        for (int i = 0; i < na; i++) h[i] = COEF[m][0]*B[0][i];
        for (int q = 1; q < 16; q++) { const F g = COEF[m][q]; if (g != 0) for (int i = 0; i < na; i++) h[i] += g*B[q][i]; }
        F *restrict w = b + (long)m*c->N + base + j*st[e]; const int sa = st[a];
        if (sa == 1) for (int i = 0; i < na; i++) w[i] = h[i]; else for (int i = 0; i < na; i++) w[(long)i*sa] = h[i];
      }
    }
  }
}
/* vrstva hrubých uzlů jedno oko uvnitř bloku z jemné sítě */
static void restrictTo(Level *l) {
  Level *c = l + 1; F *from = c->a[1 - c->cur], *b = l->a[l->cur];
  int z0 = l->flat ? 0 : 1, z1 = l->flat ? 0 : l->m[2] - 1;
  for (int z = z0; z <= z1; z++) for (int y = 1; y < l->m[1]; y++) {
    int edgeRow = y == 1 || y == l->m[1] - 1 || (!l->flat && (z == z0 || z == z1));
    for (int x = 1; x < l->m[0]; x += edgeRow ? 1 : l->m[0] - 2) {
      F o[10], keep[6];
      int id = 2*x + c->n[0]*(2*y + c->n[1]*(l->flat ? 1 : 2*z));
      gather(c, from, id, o); passOn(c, l, o, 2.f, keep);
      store(b, l->N, l->at[0] + x + l->n[0]*(l->at[1] + y + l->n[1]*(l->flat ? 1 : l->at[2] + z)), o[0], o + 1, keep);
    }
  }
}
static void step(int k) {
  Level *l = &L[k];
  if (outer & 8) { walls(l); sweep(l); return; } /* dutina: kraj sítě je celý v materiálu */
  if (l->flat) wrap(l, 2); else if (!k && (outer & 4)) wrap(l, 2);
  if (!k && (outer & 2)) wrap(l, 1);
  if (!k && (outer & 1)) wrap(l, 0);
  if (l->child) sample(l);
  if (l->links) walls(l);
  sweep(l);
  if (!k) { for (int d = 1; d < 3; d++) if (!(outer & (1 << d)) && !(d == 2 && l->flat)) { edge(l, d, 0); edge(l, d, 1); } if (!(outer & 1)) { edge(l, 0, 0); edge(l, 0, 1); } }
  if (l->child) {
    step(k + 1); fill(l, 1);
    step(k + 1); fill(l, 0);
    if (L[k + 1].flat) wrap(&L[k + 1], 2);
    restrictTo(l);
  }
}
/* n kroků největší sítě; do out se po každém kroku zapíše síla (průměr posledních kroků nejjemnější sítě stačí okamžitý) */
EXPORT(run) void run(int n, F *out) { for (int i = 0; i < n; i++) { step(0); for (int c = 0; c < 3; c++) out[3*i + c] = forceAcc[c]; } }
/* klid nebo rovnoměrný proud ve všech sítích, i na rozhraních */
EXPORT(start) void start(F ux, F uy, F uz) {
  static const F none[6] = {0};
  for (int k = 0; k < levels; k++) {
    Level *l = &L[k]; F u[3] = {ux, uy, uz};
    for (int id = 0; id < l->N; id++) { if (l->mask[id] > 0) { store(l->a[0], l->N, id, 0, u, none); store(l->a[1], l->N, id, 0, u, none); } else for (int i = 0; i < Q; i++) l->a[0][(long)i*l->N + id] = l->a[1][(long)i*l->N + id] = 0; }
    l->cur = 0;
    if (l->child) { sample(l); sample(l); }
  }
}
/* součet hustoty a hybnosti pro průměr v čase */
EXPORT(collect) void collect(void) {
  for (int k = 0; k < levels; k++) {
    Level *l = &L[k]; F *a = l->a[l->cur]; const long N = l->N;
    /* kanál: jen řádky s tekutinou (délka úseku je násobek čtyř), plný materiál nese nuly */
    const long rows = l->span ? N/l->n[0] : 1;
    for (long o = 0; o < rows; o++) for (long id = l->span ? o*l->n[0] + l->span[2*o] : 0, e = l->span ? o*l->n[0] + l->span[2*o+1] : N; id < e; id += 4) {
      V h[Q]; for (int i = 0; i < Q; i++) h[i] = LD(a + i*N + id);
      V r = h[0], jx = K(0), jy = K(0), jz = K(0);
      for (int i = 1; i < Q; i++) r = A(r,h[i]);
      jx = A(S(h[1],h[2]),A(A(S(h[7],h[8]),S(h[9],h[10])),A(S(h[11],h[12]),S(h[13],h[14]))));
      jy = A(S(h[3],h[4]),A(S(S(h[7],h[8]),S(h[9],h[10])),A(S(h[15],h[16]),S(h[17],h[18]))));
      jz = A(S(h[5],h[6]),A(S(S(h[11],h[12]),S(h[13],h[14])),S(S(h[15],h[16]),S(h[17],h[18]))));
      ST(l->acc[0]+id,A(LD(l->acc[0]+id),r)); ST(l->acc[1]+id,A(LD(l->acc[1]+id),jx)); ST(l->acc[2]+id,A(LD(l->acc[2]+id),jy)); ST(l->acc[3]+id,A(LD(l->acc[3]+id),jz));
    }
  }
}
EXPORT(forget) void forget(void) { for (int k = 0; k < levels; k++) for (int i = 0; i < 4; i++) for (long id = 0; id < L[k].N; id++) L[k].acc[i][id] = 0; }
