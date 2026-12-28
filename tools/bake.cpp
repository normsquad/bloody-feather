// Light baker: path-traces the sky, bounced sunlight and lamps into a lightmap and a grid of light probes.
// Direct sunlight is left out because the game renders it live with soft shadows.
// Build: g++ -O3 -march=native -ffast-math -std=c++17 -pthread bake.cpp -o bake     Usage: bake in.bin out.bin samples
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <thread>
#include <atomic>
#include <algorithm>
#include <cstdint>
#include <cstring>
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x+b.x,a.y+b.y,a.z+b.z}; } static inline V operator-(V a, V b) { return {a.x-b.x,a.y-b.y,a.z-b.z}; }
static inline V operator*(V a, float s) { return {a.x*s,a.y*s,a.z*s}; } static inline V operator*(V a, V b) { return {a.x*b.x,a.y*b.y,a.z*b.z}; }
static inline float dot(V a, V b) { return a.x*b.x+a.y*b.y+a.z*b.z; } static inline V cross(V a, V b) { return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x}; }
static inline V norm(V a) { return a*(1.f/std::sqrt(dot(a,a)+1e-20f)); }
struct Tri { V a, e1, e2, n, col, emi; }; struct Node { float lo[3], hi[3]; int link, count; };
static std::vector<Tri> T; static std::vector<Node> N; static V SUN, SUNE, ZEN, HOR, GND, GLOW, CLD; static float GP, CK; struct Lamp { V p, c; }; static std::vector<Lamp> LP;
struct Rng { uint64_t s; uint32_t next() { s = s*6364136223846793005ULL+1442695040888963407ULL; uint32_t x = ((s>>18)^s)>>27, r = s>>59; return (x>>r)|(x<<((-r)&31)); } float f() { return (next()>>8)*(1.f/16777216.f); } };
static int build(std::vector<int>&id, std::vector<V>&c, int s, int e, std::vector<Tri>&src) {
  int me = N.size(); N.push_back({}); Node n; for (int a=0;a<3;a++) { n.lo[a]=1e9; n.hi[a]=-1e9; } V cl{1e9,1e9,1e9}, ch{-1e9,-1e9,-1e9};
  for (int i=s;i<e;i++) { Tri&t=src[id[i]]; V p[3]={t.a,t.a+t.e1,t.a+t.e2}; for (auto&q:p) { float v[3]={q.x,q.y,q.z}; for (int a=0;a<3;a++) { n.lo[a]=std::min(n.lo[a],v[a]); n.hi[a]=std::max(n.hi[a],v[a]); } } V k=c[id[i]]; cl={std::min(cl.x,k.x),std::min(cl.y,k.y),std::min(cl.z,k.z)}; ch={std::max(ch.x,k.x),std::max(ch.y,k.y),std::max(ch.z,k.z)}; }
  if (e-s<=4) { n.link=s; n.count=e-s; N[me]=n; return me; }
  float best=1e30f; int bax=-1; float bpos=0; const int B=16;
  for (int a=0;a<3;a++) { float lo=(&cl.x)[a], ex=(&ch.x)[a]-lo; if (ex<1e-5f) continue; struct Bin { int n=0; float lo[3]={1e9,1e9,1e9}, hi[3]={-1e9,-1e9,-1e9}; } b[B];
    for (int i=s;i<e;i++) { Tri&t=src[id[i]]; int k=std::min(B-1,(int)(((&c[id[i]].x)[a]-lo)/ex*B)); b[k].n++; V p[3]={t.a,t.a+t.e1,t.a+t.e2}; for (auto&q:p) for (int d=0;d<3;d++) { b[k].lo[d]=std::min(b[k].lo[d],(&q.x)[d]); b[k].hi[d]=std::max(b[k].hi[d],(&q.x)[d]); } }
    auto area=[](Bin&q){ float x=q.hi[0]-q.lo[0],y=q.hi[1]-q.lo[1],z=q.hi[2]-q.lo[2]; return x<0?0.f:x*y+y*z+z*x; }; auto mrg=[](Bin&q,Bin&r){ q.n+=r.n; for (int d=0;d<3;d++) { q.lo[d]=std::min(q.lo[d],r.lo[d]); q.hi[d]=std::max(q.hi[d],r.hi[d]); } };
    float ra[B]; int rn[B]; Bin acc; for (int k=B-1;k>0;k--) { mrg(acc,b[k]); ra[k]=area(acc); rn[k]=acc.n; } acc=Bin(); for (int k=0;k<B-1;k++) { mrg(acc,b[k]); if (!acc.n||!rn[k+1]) continue; float cost=acc.n*area(acc)+rn[k+1]*ra[k+1]; if (cost<best) { best=cost; bax=a; bpos=lo+ex*(k+1)/B; } } }
  int mid; if (bax<0) mid=(s+e)/2; else { mid=std::partition(id.begin()+s,id.begin()+e,[&](int i){ return (&c[i].x)[bax]<bpos; })-id.begin(); if (mid==s||mid==e) mid=(s+e)/2; }
  build(id,c,s,mid,src); n.link=build(id,c,mid,e,src); n.count=0; N[me]=n; return me;
}
struct Hit { float t; int i; };
static bool trace(V o, V d, float tmax, Hit&h, bool any) {
  float inv[3]={1.f/(std::fabs(d.x)<1e-9f?1e-9f:d.x),1.f/(std::fabs(d.y)<1e-9f?1e-9f:d.y),1.f/(std::fabs(d.z)<1e-9f?1e-9f:d.z)}; int st[96], sp=0; st[sp++]=0; h.t=tmax; h.i=-1;
  while (sp) { int id=st[--sp]; const Node&n=N[id]; float x1=(n.lo[0]-o.x)*inv[0],x2=(n.hi[0]-o.x)*inv[0],y1=(n.lo[1]-o.y)*inv[1],y2=(n.hi[1]-o.y)*inv[1],z1=(n.lo[2]-o.z)*inv[2],z2=(n.hi[2]-o.z)*inv[2];
    float tn=std::max(std::max(std::min(x1,x2),std::min(y1,y2)),std::min(z1,z2)), tf=std::min(std::min(std::max(x1,x2),std::max(y1,y2)),std::max(z1,z2)); if (tf<0||tn>tf||tn>h.t) continue;
    if (!n.count) { const Node&r=N[n.link]; (void)r; int ax=std::fabs(d.x)>std::fabs(d.y)?(std::fabs(d.x)>std::fabs(d.z)?0:2):(std::fabs(d.y)>std::fabs(d.z)?1:2); bool leftFirst=(&d.x)[ax]>0? N[id+1].lo[ax]<=N[n.link].lo[ax] : N[id+1].hi[ax]>=N[n.link].hi[ax]; if (leftFirst) { st[sp++]=n.link; st[sp++]=id+1; } else { st[sp++]=id+1; st[sp++]=n.link; } continue; }
    for (int i=n.link;i<n.link+n.count;i++) { const Tri&t=T[i]; V p=cross(d,t.e2); float det=dot(t.e1,p); if (std::fabs(det)<1e-12f) continue; float iv=1/det; V s=o-t.a; float u=dot(s,p)*iv; if (u<0||u>1) continue; V q=cross(s,t.e1); float v=dot(d,q)*iv; if (v<0||u+v>1) continue; float tt=dot(t.e2,q)*iv; if (tt>1e-4f&&tt<h.t) { h.t=tt; h.i=i; if (any) return true; } } }
  return h.i>=0;
}
// must stay in step with skyBase() in js/render/world.js; clouds are folded in as an average colour
static V sky(V d) { float up=d.y; if (up<0) return GND*0.8f; float k=std::pow(up,0.55f); V c=HOR*(1-k)+ZEN*k; float g=std::max(0.f,dot(d,SUN)); return c*(1-CK)+CLD*CK+GLOW*(std::pow(g,GP)*0.5f); }
static V cosDir(V n, Rng&r) { float u=r.f(), v=r.f()*6.2831853f, s=std::sqrt(u); V t=std::fabs(n.x)>0.5f?V{0,1,0}:V{1,0,0}; V b=norm(cross(n,t)); t=cross(b,n); return norm(t*(s*std::cos(v))+b*(s*std::sin(v))+n*std::sqrt(std::max(0.f,1-u))); }
static V direct(V p, V n, Rng&r) { V L{0,0,0}; float nl=dot(n,SUN); Hit h; if (nl>0) { V d=norm(SUN+V{r.f()-.5f,r.f()-.5f,r.f()-.5f}*0.02f); if (!trace(p,d,1e9,h,true)) L=L+SUNE*nl; }
  if (!LP.empty()) { int k=std::min((int)LP.size()-1,(int)(r.f()*LP.size())); V q=LP[k].p+V{(r.f()-.5f)*.5f,0,(r.f()-.5f)*.5f}-p; float d2=dot(q,q); if (d2<900) { V d=norm(q); float c=dot(n,d); if (c>0&&d.y>0.02f&&!trace(p,d,std::sqrt(d2)-0.12f,h,true)) L=L+LP[k].c*(c*(0.25f+0.75f*d.y)/(d2+0.15f)*LP.size()); } } return L; }
// radiance arriving along d
static V radiance(V o, V d, Rng&r, bool&back, float&dist) { V thr{1,1,1}, L{0,0,0}; back=false;
  for (int b=0;b<5;b++) { Hit h; if (!trace(o,d,1e9,h,false)) { if (!b) dist=1e9; L=L+thr*sky(d); break; } const Tri&t=T[h.i]; if (!b) dist=h.t; V n=t.n; bool bf=dot(n,d)>0; if (bf) { if (!b) back=true; n=n*-1.f; } L=L+thr*V{std::min(t.emi.x,3.f),std::min(t.emi.y,3.f),std::min(t.emi.z,3.f)}; V p=o+d*h.t+n*0.004f; thr=thr*t.col; L=L+thr*direct(p,n,r)*(1.f/3.14159265f); if (b>1) { float q=std::max(thr.x,std::max(thr.y,thr.z)); if (r.f()>q) break; thr=thr*(1/q); } d=cosDir(n,r); o=p; }
  float m=std::max(L.x,std::max(L.y,L.z)); if (m>12) L=L*(12/m); return L; }
int main(int c, char**v) { FILE*f=fopen(v[1],"rb"); int spp=atoi(v[3]); uint32_t hd[4]; if (fread(hd,4,4,f)!=4) return 1; float s[23]; if (fread(s,4,23,f)!=23) return 1; SUN={s[0],s[1],s[2]}; SUNE={s[3],s[4],s[5]}; ZEN={s[6],s[7],s[8]}; HOR={s[9],s[10],s[11]}; GND={s[12],s[13],s[14]}; GLOW={s[15],s[16],s[17]}; GP=s[18]; CLD={s[19],s[20],s[21]}; CK=s[22];
  std::vector<Tri> src(hd[0]); for (auto&t:src) { float b[15]; if (fread(b,4,15,f)!=15) return 1; V p{b[0],b[1],b[2]},q{b[3],b[4],b[5]},r{b[6],b[7],b[8]}; t={p,q-p,r-p,norm(cross(q-p,r-p)),{b[9],b[10],b[11]},{b[12],b[13],b[14]}}; }
  std::vector<float> tx(hd[1]*6), pr(hd[2]*3); if (fread(tx.data(),4,tx.size(),f)!=tx.size()||fread(pr.data(),4,pr.size(),f)!=pr.size()) return 1; for (uint32_t i=0;i<hd[3];i++) { float b[6]; if (fread(b,4,6,f)!=6) return 1; LP.push_back({{b[0],b[1],b[2]},{b[3],b[4],b[5]}}); } fclose(f);
  std::vector<int> id(src.size()); std::vector<V> cen(src.size()); for (size_t i=0;i<src.size();i++) { id[i]=i; cen[i]=src[i].a+(src[i].e1+src[i].e2)*(1/3.f); } build(id,cen,0,src.size(),src); for (int i:id) T.push_back(src[i]);
  std::vector<float> out(hd[1]*4), po(hd[2]*13); std::atomic<uint32_t> nx{0}; auto work=[&](int) { for (;;) { uint32_t a=nx.fetch_add(512); if (a>=hd[1]) break; for (uint32_t i=a;i<std::min(hd[1],a+512);i++) { V n{tx[i*6+3],tx[i*6+4],tx[i*6+5]}; if (dot(n,n)<0.5f) continue; Rng r{i*7919ull+13}; r.next(); V p{tx[i*6],tx[i*6+1],tx[i*6+2]}; V E{0,0,0}; int bk=0, m=spp; for (int k=0;k<m;k++) { bool b; float d; V L=radiance(p,cosDir(n,r),r,b,d); if (b&&d<3) { bk++; continue; } E=E+L; if (k==15&&bk>10) { m=16; break; } }
      // lamps light surfaces directly too
      V D{0,0,0}; if (!LP.empty()) for (int k=0;k<48;k++) { Hit h; int j=k%LP.size(); V q=LP[j].p+V{(r.f()-.5f)*.5f,0,(r.f()-.5f)*.5f}-p; float d2=dot(q,q); if (d2>900) continue; V d=norm(q); float cc=dot(n,d); if (cc>0&&d.y>0.02f&&!trace(p,d,std::sqrt(d2)-0.12f,h,true)) D=D+LP[j].c*(cc*(0.25f+0.75f*d.y)/(d2+0.15f)*(LP.size()/48.f)); }
      int g=m-bk; E=E*(3.14159265f/std::max(1,g))+D; out[i*4]=E.x; out[i*4+1]=E.y; out[i*4+2]=E.z; out[i*4+3]=(float)g/m; } } };
  std::vector<std::thread> th; int nt=std::thread::hardware_concurrency(); for (int i=0;i<nt;i++) th.emplace_back(work,i); for (auto&t:th) t.join(); th.clear(); nx=0;
  auto pw=[&](int) { for (;;) { uint32_t i=nx.fetch_add(1); if (i>=hd[2]) break; Rng r{i*104729ull+7}; r.next(); V p{pr[i*3],pr[i*3+1],pr[i*3+2]}; float sh[12]={0}; int bk=0, M=spp*2; for (int k=0;k<M;k++) { float z=1-2*r.f(), a=r.f()*6.2831853f, s=std::sqrt(std::max(0.f,1-z*z)); V d{s*std::cos(a),z,s*std::sin(a)}; bool b; float ds; V L=radiance(p,d,r,b,ds); if (b&&ds<4) { bk++; continue; } float Y[4]={1,d.x,d.y,d.z}; for (int q=0;q<4;q++) { sh[q*3]+=L.x*Y[q]; sh[q*3+1]+=L.y*Y[q]; sh[q*3+2]+=L.z*Y[q]; } }
      for (auto&l:LP) { V q=l.p-p; float d2=dot(q,q); Hit h; V d=norm(q); if (d2<400&&d.y>0.02f&&!trace(p,d,std::sqrt(d2)-0.12f,h,true)) { V L=l.c*((0.25f+0.75f*d.y)/(d2+0.15f)); float Y[4]={1,d.x,d.y,d.z}; for (int q2=0;q2<4;q2++) { float w=(float)M/12.566f; sh[q2*3]+=L.x*Y[q2]*w; sh[q2*3+1]+=L.y*Y[q2]*w; sh[q2*3+2]+=L.z*Y[q2]*w; } } }
      // irradiance: E(n) = pi*avg(L) + 2*pi*avg(L*d).n
      float g=std::max(1,M-bk); for (int q=0;q<12;q++) po[i*13+q]=sh[q]/g*(q<3?3.14159265f:6.2831853f); po[i*13+12]=(float)(M-bk)/M; } };
  for (int i=0;i<nt;i++) th.emplace_back(pw,i); for (auto&t:th) t.join();
  f=fopen(v[2],"wb"); fwrite(out.data(),4,out.size(),f); fwrite(po.data(),4,po.size(),f); fclose(f); printf("baked %u texels, %u probes, %zu tris\n",hd[1],hd[2],T.size()); }
