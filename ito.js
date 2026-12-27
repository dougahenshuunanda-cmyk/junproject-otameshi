/* 一本の赤い糸：画面の中で本当に動く3D（動画ではない）。形のデータは ito-data.js、部品は全部ここに書いてある
   p：今の場所（-1 映像 → 0 糸の始まり → 1 車 → 2 ミシン → 3 コンテナ → 4 取扱いジャンル → 5 全体）。絵は p だけで決まるので、行きも戻りも同じ道を通る */
const Ito = (() => {
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), win = (v, a, b) => clamp((v - a) / (b - a), 0, 1), ease = x => x * x * (3 - 2 * x), mixn = (a, b, t) => a + (b - a) * t;
const LAST = 5, R = .0165, FOV = 28, F = 1 / Math.tan(FOV * Math.PI / 360);
/* ---- ここを直せば、かかる秒数が変わる ---- */
const SEC = [2.3, 3.5, 3.5, 3.5, 3.4, 3.8], BACK = .55; // SEC：映像→0、0→1、… のそれぞれの秒数　BACK：戻る時は、この割合の時間で

/* ================= 計算の道具 ================= */
const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const look = (e, t) => { const z = norm(sub(e, t)), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };
const persp = (f, asp, n, r, sx, sy) => new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -sx, -sy, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); // sx,sy：真ん中を、画面のどこに置くか（-1〜1）
const ortho = (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
const ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const place = (x, y, z, yaw = 0, s = 1) => { const c = Math.cos(yaw) * s, d = Math.sin(yaw) * s; return new Float32Array([c, 0, -d, 0, 0, s, 0, 0, d, 0, c, 0, x, y, z, 1]); };
const about = (c, m) => mul(mul(place(...c), m), place(-c[0], -c[1], -c[2])), rotX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }, rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
const at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
// なめらかな線（点を通る）。同じ間かくの点にして返す
const curve = (P, ds) => {
  const out = []; for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], l = [[a, b], [b, c], [c, d]].map(([x, y]) => Math.max(len(sub(y, x)), 1e-6) ** .5), n = 26;
    const g = k => { const m1 = l[0] > 2e-3 ? ((b[k] - a[k]) / l[0] - (c[k] - a[k]) / (l[0] + l[1]) + (c[k] - b[k]) / l[1]) * l[1] : (c[k] - b[k]) * .6, m2 = l[2] > 2e-3 ? ((c[k] - b[k]) / l[1] - (d[k] - b[k]) / (l[1] + l[2]) + (d[k] - c[k]) / l[2]) * l[1] : (c[k] - b[k]) * .6; return [m1, m2]; }, G = [g(0), g(1), g(2)];
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t; out.push([0, 1, 2].map(k => (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * G[k][0] + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * G[k][1])); }
  } out.push(P[P.length - 1]);
  if (!ds) return out; const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + len(sub(out[i], out[i - 1])));
  const T = L[L.length - 1], n = Math.max(2, Math.round(T / ds)), o = []; let k = 0; for (let i = 0; i <= n; i++) { const s = T * i / n; while (k < L.length - 2 && L[k + 1] < s) k++; o.push(lerp(out[k], out[k + 1], clamp((s - L[k]) / (L[k + 1] - L[k] || 1), 0, 1))); } return o;
};
// w×h の紙を、画面の4つの角に合わせてゆがめる（床の文字）
const warp = (w, h, [a, b, c, d]) => {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1], k = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / k, H = (dx1 * sy - sx * dy1) / k;
  return `matrix3d(${[(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + H * d[0]) / h, (d[1] - a[1] + H * d[1]) / h, 0, H / h, 0, 0, 1, 0, a[0], a[1], 0, 1].map(v => +v.toFixed(7)).join()})`;
};

/* ================= 画面の部品（糸・影・針・布） ================= */
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DShadow;\n';
// 糸の1点を読む。S：ここまで出来ている長さ　W：ゆるんでいる長さ（先の方ほど、ふわっと広がっている）　PT：動く部品（車輪、とびらなど）
const PLACE = `uniform sampler2D T0,T1;uniform ivec2 span;uniform int skip,kind;uniform mat4 M,PT[4];uniform float S,W,amp,time;uniform vec3 from,mid;
vec3 oct(vec2 e){vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);return normalize(v);}
vec3 place(int i,out vec3 N,out vec3 k,out float s,out float hide){i=clamp(i,0,span.y-1)+span.x;ivec2 q=ivec2(i&1023,i>>10);vec4 p=texelFetch(T0,q,0),n=texelFetch(T1,q,0);N=oct(n.xy*2.-1.);s=p.w;float e=1.-clamp((S-s)/W,0.,1.);
 int f=int(n.w*255.+.5),g=f>>6;k=vec3(n.z,e,float((f>>5)&1));hide=float(f&31)/31.*(1.-smoothstep(.02,.3,e));if(g>0){p.xyz=(PT[g]*vec4(p.xyz,1.)).xyz;N=mat3(PT[g])*N;}
 if(e>0.){float z=e*e*(3.-2.*e);vec3 w=vec3(sin(s*.31+time*1.1),.6*sin(s*.23+2.1+time*.9),sin(s*.27+4.2-time));
  if(kind==1)p.xyz+=w*amp*z;else{vec3 c=p.xyz-mid;p.xyz+=normalize(c+vec3(0.,.25,0.))*amp*z*(.8+.35*sin(s*.09+time*.5))+w*amp*.40*z;float a=z*z*1.1;p.xz=mid.xz+mat2(cos(a),sin(a),-sin(a),cos(a))*(p.xz-mid.xz);p.y=max(p.y,.03+.10*z);p.xyz=mix(p.xyz,from,z*z*z*.45);}}
 return(M*vec4(p.xyz,1.)).xyz;}`;
const VS = HEAD + `layout(location=0)in vec2 a;${PLACE}uniform mat4 VP;uniform vec3 eye;uniform float R,px,flat_;out vec3 vN,vT,vP,vF;out vec3 vK;out float vS,vPx;out vec2 vA;
void main(){int i=gl_InstanceID*skip;vec3 n0,n1,n2,n3,k0,k1,k2,k3;float s0,s1,s2,s3,h0,h1,h2,h3;vec3 A=place(i-skip,n0,k0,s0,h0),B=place(i,n1,k1,s1,h1),C=place(i+skip,n2,k2,s2,h2),D=place(i+2*skip,n3,k3,s3,h3);
 bool z=a.y>.5;vec3 P=z?C:B,T=normalize(z?normalize(C-B)+normalize(D-C+1e-6):normalize(C-B)+normalize(B-A+1e-6)),N=mat3(M)*(z?n2:n1);N=normalize(N-T*dot(N,T));vec3 X=cross(T,N);float t=a.x*6.2831853,s=z?s2:s1,c=cos(t),d=sin(t);
 if(s>S)P=mix(B,C,clamp((S-s1)/max(s2-s1,1e-5),0.,1.));float r=S-s<0.?0.:R*length(M[0].xyz)*(1.-(z?h2:h1))*smoothstep(-.02,.12,(S-s)/max(min(W,1.),.001)+.0001);float dist=flat_>0.?1.:distance(eye,P);vPx=r*px/dist;float m=max(1.,.62/max(vPx,.01));
 vN=N*c+X*d;vF=N;vT=T;vS=s;vK=z?k2:k1;vA=vec2(c,d);vP=P+vN*r*m;gl_Position=S<s1||min(h1,h2)>.97?vec4(2.,2.,2.,1.):VP*vec4(vP,1.);}`;
// 光：上の左手前からの明るい光と、白い部屋のまわりからの光。糸は、より（3本より）と細い毛の向きで光る
const LIGHT = `uniform sampler2DShadow SH;uniform mat4 LV;uniform vec3 L,eye;uniform float shOn,flat_;
float shade(vec3 p,float rad){vec4 q=LV*vec4(p,1.);vec3 c=q.xyz*.5+.5;if(shOn<.5||any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.))))return 1.;float s=0.,g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
 for(int i=0;i<TAP;i++){float r=sqrt((float(i)+.5)/float(TAP)),a=float(i)*2.3999632+g;s+=texture(SH,vec3(c.xy+vec2(cos(a),sin(a))*r*rad,c.z-.0012));}return s/float(TAP);}`;
const tap = n => HEAD + `#define TAP ${n}\n`;
const FS = tap(6) + LIGHT + `uniform vec3 col;uniform float R;uniform vec2 fog;uniform sampler2D NZ;in vec3 vN,vT,vP,vF;in vec3 vK;in float vS,vPx;in vec2 vA;out vec4 o;
void main(){vec3 n=normalize(vN),t=normalize(vT),v=flat_>0.?vec3(0.,0.,1.):normalize(eye-vP),b=cross(t,n);float near=smoothstep(.75,2.4,vPx),close=smoothstep(3.,9.,vPx),ang=atan(vA.y,vA.x),K=.60/R,ph=(ang-vS*K)*1.5,cs=cos(ph),sn=sin(ph)*sign(cs),h=abs(cs);
 vec2 uv=vec2((ang-vS*K*.55)*.6366,vS*K*.11);float f1=texture(NZ,uv*vec2(1.,.5)).r-.5,f2=texture(NZ,uv*vec2(3.,.33)+.37).r-.5;
 float dent=1.-smoothstep(0.,.42,h);vec3 g=(b*(-sn*1.5)+t*(sn*.90))*(.35+.65*h);n=normalize(n-g*.55*near+b*(f1*.6+f2*.8)*mix(near*.6,1.,close));
 vec3 fd=normalize(t+b*.45*near);float vE=vK.y,strand=mix(smoothstep(-.25,.9,dot(normalize(vN),vF)),1.,max(vE*.85,vK.z)),ao=mix(vK.x,1.,vE*.7);
 float sh=shade(vP+vF*R*2.2+L*R*2.,.0032),nl=dot(n,L),dif=clamp((nl+.28)/1.28,0.,1.);dif*=dif*.3+.7;dif*=sh;
 vec3 H=normalize(L+v);float th=dot(fd,H),tl=dot(fd,L),sp=pow(sqrt(max(0.,1.-th*th)),26.)*sqrt(max(0.,1.-tl*tl))*smoothstep(-.1,.5,nl)*sh;
 float sky=.5+.5*n.y;vec3 amb=mix(vec3(.62,.50,.50),vec3(.78,.83,.95),sky)*(.12+.88*ao*ao);amb*=mix(vec3(1.),vec3(1.05,.45,.45),(1.-ao)*.8);
 dif+=vK.z*(1.-dif)*.62*max(dot(n,normalize(v-t*dot(v,t)+1e-4)),0.);vec3 al=col*(1.+f1*.7*near+f2*.6*mix(near*.5,1.,close))*(1.-dent*.62*near);vec3 c=al*(dif*vec3(1.34,1.28,1.2)+amb*.50)*mix(.22,1.,strand);
 c+=vec3(1.,.36,.33)*sp*.17*mix(.3,1.,strand)*ao*(1.-dent*.7*near);float rim=pow(1.-clamp(dot(n,v),0.,1.),2.6);c+=vec3(.8,.10,.10)*rim*.10*mix(.1,1.,strand)*(.2+.8*ao);
 float d=distance(eye,vP),fg=smoothstep(fog.x,fog.y,d);c=c/(1.+max(max(c.r,c.g),c.b)*.10);c=pow(max(c,0.),vec3(1./2.2));c=mix(c,vec3(.976,.980,.986),fg);float al2=1.-smoothstep(.80,1.,fg);o=vec4(c*al2,al2);}`;
// 影のもと（光から見た、いちばん手前の深さ）。糸は平たい帯でかく
const VD = HEAD + `layout(location=0)in vec2 a;${PLACE}uniform mat4 VP;uniform vec3 L;uniform float R;out float vY;void main(){int i=gl_InstanceID*skip;vec3 n1,n2,k1,k2;float s1,s2,h1,h2;vec3 B=place(i,n1,k1,s1,h1),C=place(i+skip,n2,k2,s2,h2);bool z=a.y>.5;vec3 P=z?C:B,T=normalize(C-B+1e-5),X=normalize(cross(T,L));P+=X*(a.x-.5)*2.3*R*length(M[0].xyz);vY=P.y;gl_Position=S<s2||max(h1,h2)>.5?vec4(2.,2.,2.,1.):VP*vec4(P,1.);}`;
const FD = HEAD + `in float vY;uniform float top;out vec4 o;void main(){o=vec4(clamp(1.-vY/top,0.,1.));}`;
const VQ = HEAD + `layout(location=0)in vec2 a;out vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;
const FB = HEAD + `in vec2 uv;uniform sampler2D A;uniform vec2 dir;out vec4 o;void main(){vec4 s=vec4(0.);float w=0.;for(int i=-9;i<=9;i++){float x=float(i)/9.,g=exp(-x*x*3.2);s+=texture(A,uv+dir*x)*g;w+=g;}o=s/w;}`;
// 床：影だけを、すきとおった黒で重ねる（下にある文字にも影が落ちる）
const VF = HEAD + `layout(location=0)in vec2 a;uniform mat4 VP;uniform vec4 area;out vec3 vP;void main(){vP=vec3(area.x+a.x*area.z,0.,area.y+a.y*area.z);gl_Position=VP*vec4(vP,1.);}`;
const FF = tap(22) + LIGHT + `in vec3 vP;uniform sampler2D C1,C2;uniform vec4 box;uniform float soft,dark;out vec4 o;void main(){vec2 u=(vP.xz-box.xy)/box.z*.5+.5;float k=1.-shade(vP,soft),e=smoothstep(0.,.06,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));float a=texture(C1,u).r*e,b=texture(C2,u).r*e;
 float s=1.-(1.-k*.34)*(1.-min(1.,a*1.15)*.30)*(1.-min(1.,b*1.5)*.34);s*=dark;vec3 c=mix(vec3(.12,.06,.14),vec3(.42,.02,.06),clamp(b*1.4+a*.4,0.,1.)*.75);o=vec4(c*s,s);}`;
// 紙の上に落ちる、糸の影（始まりの場面と、下のページ）。離れるほど、うすく広がる
const VR = HEAD + `layout(location=0)in vec2 a;${PLACE}uniform mat4 VP;uniform float R,pz,soft,flat_;out float vX,vH;void main(){int i=gl_InstanceID*skip;vec3 n1,n2,k1,k2;float s0,s1,s2,h0,h1,h2;vec3 A=place(i-skip,n1,k1,s0,h0),D=place(i+2*skip,n1,k1,s0,h0),B=place(i,n1,k1,s1,h1),C=place(i+skip,n2,k2,s2,h2);bool z=a.y>.5;vec3 P=z?C:B;vec2 T=normalize((z?D.xy-B.xy:C.xy-A.xy)+1e-5),X=vec2(-T.y,T.x);float h=P.z-pz,w=R*(1.-(z?h2:h1))*1.25+max(h,0.)*soft;
 vec3 q=vec3(P.xy+vec2(.24,-.42)*max(h,0.)+X*(a.x*2.-1.)*w,pz);vX=a.x*2.-1.;vH=h<-R*.5?0.:R*1.1/w*smoothstep(-R*.5,R,h+R*.6)/(1.+h/R*.012)*smoothstep(0.,.45,S-(z?s2:s1))*(flat_>.5?smoothstep(0.,.25,z?s2:s1)*.8:1.);gl_Position=S<s2||max(h1,h2)>.97?vec4(2.,2.,2.,1.):VP*vec4(q,1.);}`;
const FR = HEAD + `in float vX,vH;uniform float dark;out vec4 o;void main(){float k=1.-vX*vX;k*=k*vH*dark;o=vec4(vec3(.16,.02,.08)*k,k);}`;
// 針（金属）と、青い布
const VM = HEAD + `layout(location=0)in vec3 a;layout(location=1)in vec3 b;uniform mat4 VP,M;out vec3 vN,vP,vA;void main(){vA=a;vP=(M*vec4(a,1.)).xyz;vN=mat3(M)*b;gl_Position=VP*vec4(vP,1.);}`;
const FM = tap(4) + LIGHT + `in vec3 vN,vP,vA;out vec4 o;void main(){vec3 n=normalize(vN),v=flat_>0.?vec3(0.,0.,1.):normalize(eye-vP),r=reflect(-v,n);float h=r.y*.5+.5,x=r.x*.5+.5;vec3 c=mix(vec3(.10,.12,.17),vec3(.93,.95,1.),smoothstep(.44,.60,h+.06*sin(x*9.)));c=mix(c,vec3(.30,.34,.44),smoothstep(.72,.98,h)*.75);c=mix(c,vec3(.55,.10,.14),smoothstep(.40,.18,h)*.5);
 float sp=pow(max(dot(r,L),0.),60.);c+=sp*1.6;float f=pow(1.-max(dot(n,v),0.),4.);c=mix(c,vec3(.9,.93,1.),f*.6);o=vec4(min(c,1.),1.);}`;
const CLOTH = `uniform float fl;vec3 cloth(vec2 q){float x=q.x,z=q.y,f=clamp((z-.62)/.95,0.,1.),dr=f*f*(3.-2.*f),k=clamp((-z-.62)/.9,0.,1.),bk=k*k*(3.-2.*k),am=.015+.075*clamp(abs(z)-.55,0.,1.);return vec3(x,.232-(dr+bk)*.205+am*(.5+.5*sin(x*7.3+1.1+z*.9))*clamp((abs(z)-.5)/.5,0.,1.),z);}`;
const VC = HEAD + CLOTH + `layout(location=0)in vec2 a;uniform mat4 VP,M;out vec3 vN,vP;out vec2 vQ;void main(){vec2 q=vec2(mix(-1.97,-.28,a.x),mix(-1.50,1.55,a.y));vec3 p=cloth(q),d=cloth(q+vec2(.01,0.))-p,e=cloth(q+vec2(0.,.01))-p;vQ=q;vP=(M*vec4(p,1.)).xyz;vN=mat3(M)*normalize(cross(e,d));gl_Position=VP*vec4(vP,1.);}`;
const FC = tap(8) + LIGHT + `in vec3 vN,vP;in vec2 vQ;uniform float feed,show;uniform vec2 fog;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(eye-vP);if(!gl_FrontFacing)n=-n;vec2 w=vec2(vQ.x,vQ.y+feed)*88.;vec2 c=fract(w*vec2(1.,1.))-.5;float tw=step(.5,fract((floor(w.x)+floor(w.y))*.5)),px=length(fwidth(w)),k=1.-smoothstep(.35,1.2,px);float hgt=tw>.5?1.-abs(c.x)*2.:1.-abs(c.y)*2.;
 float sh=shade(vP+n*.03,.0045),nl=clamp((dot(n,L)+.2)/1.2,0.,1.)*sh;float edge=min(min(vQ.x+1.97,-.28-vQ.x),min(vQ.y+1.50,1.55-vQ.y)),hem=smoothstep(.055,.062,abs(edge-.0)+.0);
 vec3 al=mix(vec3(.003,.040,.300),vec3(.008,.085,.52),mix(.5,hgt,k));n=normalize(n+vec3(c.x*(tw>.5?1.4:.0),0.,c.y*(tw>.5?.0:1.4))*k*.7);al*=mix(.80,1.,hem);vec3 cc=al*(nl*1.25+.38*(.6+.4*n.y));float fz=pow(1.-abs(dot(n,v)),3.);cc+=vec3(.03,.07,.24)*fz*.7;cc=pow(cc,vec3(1./2.2));float g=smoothstep(fog.x,fog.y,distance(eye,vP));cc=mix(cc,vec3(.976,.980,.986),g);o=vec4(cc,1.)*show*(1.-smoothstep(.80,1.,g));}`;

let going = null, gl = null, cv = null, prog = {}, geo = {}, tex = {}, fb = {}, ready = false, dead = false, DATA = null;
const build = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p[t] = h; } gl.linkProgram(p); return p; };
const finish = p => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error([gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map(t => gl.getShaderInfoLog(p[t])).join('') + gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } return { p, u }; };
const vao = (d, size, idx) => { const a = gl.createVertexArray(), n = size.reduce((x, y) => x + y, 0); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); let o = 0; size.forEach((k, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, n * 4, o * 4); o += k; }); if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); } gl.bindVertexArray(null); return { a, n: idx ? idx.length : d.length / n }; };
const texture = (int, fmt, typ, w, h, d, f = gl.NEAREST, wr = gl.CLAMP_TO_EDGE) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, typ, d); const mip = f === 'mip'; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return t; };
const target = (t, d) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; };
// 線のまわりに筒を作る（針）
const pipe = (P, rad, n, closed) => { const v = [], ix = []; P.forEach((p, i) => { const a = P[closed ? (i - 1 + P.length) % P.length : Math.max(0, i - 1)], b = P[closed ? (i + 1) % P.length : Math.min(P.length - 1, i + 1)], t = norm(sub(b, a)), x = norm(cross([0, 0, 1], t)), y = cross(t, x), r = rad(i / (P.length - 1)); for (let j = 0; j <= n; j++) { const q = j / n * Math.PI * 2, m = add([x[0] * Math.cos(q), x[1] * Math.cos(q), x[2] * Math.cos(q)], y, Math.sin(q)); v.push(...add(p, m, r), ...m); } }); const m = P.length + (closed ? 0 : -1); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = (i + 1) % P.length * (n + 1) + j; ix.push(a, b, a + 1, a + 1, b, b + 1); } return { v, ix }; };

/* ================= 形のデータ ================= */
const OBJ = {}; let ptsN = 0; // OBJ：形の名前 → 場所、点の数、長さなど
const inflate = async s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); };
const unpack = raw => {
  const list = window.ITO_DATA.list, total = list.reduce((a, o) => a + o.n, 0), rows = Math.ceil(total / 1024), H = rows + 16, A = new Float32Array(1024 * H * 4), B = new Uint8Array(1024 * H * 4); let o = 0, at0 = 0;
  for (const it of list) {
    const n = it.n, q = [0, 0, 0], v = [0, 0, 0]; let s = 0, nx = 0, ny = 0, ao = 0; const c = i => raw.subarray(o + n * i, o + n * i + n), pl = Array.from({ length: 10 }, (_, i) => c(i)), P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) { const z = pl[k * 2][i] | pl[k * 2 + 1][i] << 8; v[k] += (z >> 1) ^ -(z & 1); q[k] = (q[k] + v[k]) & 65535; P[i * 3 + k] = it.lo[k] + q[k] / 65535 * (it.hi[k] - it.lo[k]); }
      if (i) s += Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]); nx = (nx + pl[6][i]) & 255; ny = (ny + pl[7][i]) & 255; ao = (ao + pl[8][i]) & 255;
      const j = (at0 + i) * 4; A[j] = P[i * 3]; A[j + 1] = P[i * 3 + 1]; A[j + 2] = P[i * 3 + 2]; A[j + 3] = s; B[j] = nx; B[j + 1] = ny; B[j + 2] = ao; B[j + 3] = pl[9][i];
    }
    OBJ[it.k] = { ...it, at: at0, len: s, first: [...P.slice(0, 3)], last: [...P.slice(-3)], mid: [0, 1, 2].map(k => (it.lo[k] + it.hi[k]) / 2 * (k === 1 ? .8 : 1)) }; o += n * 10; at0 += n;
  }
  ptsN = rows * 1024; return { A, B, H };
};
/* つなぐ糸（場所は画面の形で変わるので、ここで作る） */
const LINK = {}; let used = 0; const ROOM = 16 * 1024;
const octo = n => { const l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / l, y = n[1] / l; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return [x * 127.5 + 127.5, y * 127.5 + 127.5]; };
const store = (name, P, hide, room) => { // P：点の並び（同じ間かく）
  const n = P.length, k = LINK[name]; let at0 = k && k.room >= n ? k.at : -1; if (at0 < 0) { room = Math.max(n, room || 0); at0 = ptsN + used; used += room; if (used > ROOM) { console.warn('糸の置き場がいっぱい', name); return; } } else room = k.room;
  const A = new Float32Array(n * 4), B = new Uint8Array(n * 4); let s = 0, N = null; const S = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = norm(sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])); if (!N) N = norm(cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)); const d = dot(N, t); N = norm([N[0] - t[0] * d, N[1] - t[1] * d, N[2] - t[2] * d]); if (i) s += len(sub(P[i], P[i - 1])); S[i] = s; A.set([...P[i], s], i * 4); const e = octo(N); B.set([e[0], e[1], 255, 32 + Math.round((hide ? hide[i] : 0) * 31)], i * 4); }
  if (gl) for (let i = 0; i < n;) { const x = (at0 + i) & 1023, y = (at0 + i) >> 10, w = Math.min(1024 - x, n - i); for (const [t, f, ty, d] of [[tex.T0, gl.RGBA, gl.FLOAT, A], [tex.T1, gl.RGBA, gl.UNSIGNED_BYTE, B]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, 1, f, ty, d.subarray(i * 4, (i + w) * 4)); } i += w; }
  return LINK[name] = { at: at0, n, room, len: s, P, S };
};
const along = (k, s) => { let a = 0, b = k.n - 1; while (a < b - 1) { const m = (a + b) >> 1; k.S[m] <= s ? a = m : b = m; } return lerp(k.P[a], k.P[b], clamp((s - k.S[a]) / (k.S[b] - k.S[a] || 1), 0, 1)); };

/* ================= 置き場所（よこ長とたて長） ================= */
let thick = 14, vw = 1, vh = 1, ch = 1, tall = false, SET = null, POSE = [], ITEMS = [], yaw = 0;
const DEG = Math.PI / 180;
const setup = () => {
  const w = !tall;
  SET = w ? { car: [-8.3, -4.2, -36], mc: [7.6, -4.3, 22], ct: [7.9, 4.2, -50], gd: [-8.0, 4.7], gx: 2.25, gz: 3.3, word: [0, -.1, 1.58] } : { car: [-2.1, -7.2, -40], mc: [2.45, -7.0, 24], ct: [2.1, 5.6, -58], gd: [-2.35, 7.6], gx: 2.0, gz: 3.15, word: [-.02, -.6, 1.0] };
  const g = SET.gd, X = SET.gx, Z = SET.gz, G = w ? [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]], Y = [14, 16, -28, 6, -34, 10];
  ITEMS = ['kasa', 'kuma', 'isu', 'supana', 'kuruma_s', 'shatsu'].map((k, i) => ({ k, x: g[0] + (w ? G[i][0] : G[i][0] - .5) * X, z: g[1] + (w ? G[i][1] - .5 : G[i][1] - 1) * Z, yaw: Y[i] }));
};
const LEAN = { kasa: mul(place(.42, .02, .30), mul(place(0, 0, 0, -142 * DEG), mul(rotX(52 * DEG), place(0, 0, 0, 142 * DEG)))) }; // かさは、開いて床に置いた向き
const objM = k => { const m = objM0(k); return LEAN[k] ? mul(m, LEAN[k]) : m; };
const objM0 = k => { const s = OBJ[k].sc, y = yaw; if (k === 'kuruma') return place(SET.car[0], 0, SET.car[1], SET.car[2] * DEG + y, s); if (k === 'mishin') return place(SET.mc[0], 0, SET.mc[1], SET.mc[2] * DEG + y, s); if (k === 'kontena') return place(SET.ct[0], 0, SET.ct[1], SET.ct[2] * DEG + y, s); if (k === 'shishu') return place(SET.word[0], 0, SET.word[1], 0, SET.word[2]); const it = ITEMS.find(o => o.k === k); return place(it.x, 0, it.z, it.yaw * DEG + y, s); };
const corners = (k, grow = 1) => { const o = OBJ[k], m = objM(k), out = []; for (const x of [o.lo[0], o.hi[0]]) for (const y of [o.lo[1], o.hi[1]]) for (const z of [o.lo[2], o.hi[2]]) out.push(at(m, [x * grow, y, z * grow])); return out; };
// カメラ：at（見る所）、el（見下ろす角度）、d（はなれ方）、sx sy（画面のどこに置くか）
const camera = c => { const a = (c.az || 0), e = c.el * DEG, eye = add(c.at, [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], c.d), V = look(eye, c.at); return { eye, VP: mul(persp(F, vw / vh, Math.max(.05, c.d * .02), c.d * 6 + 30, c.sx || 0, c.sy || 0), V), d: c.d }; };
const toScreen = (VP, p) => { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [((VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w * .5 + .5) * vw, (.5 - (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w * .5) * vh, w]; };
const frame = (pts, el, [x0, x1, y0, y1]) => { // 点が全部、画面の四角（ドット）に入る所にカメラを置く
  const c = [0, 1, 2].map(k => (Math.min(...pts.map(p => p[k])) + Math.max(...pts.map(p => p[k]))) / 2), o = { at: c, el, d: 9, sx: 0, sy: 0 };
  for (let i = 0; i < 14; i++) { const V = camera(o).VP, q = pts.map(p => toScreen(V, p)), a = Math.min(...q.map(v => v[0])), b = Math.max(...q.map(v => v[0])), t = Math.min(...q.map(v => v[1])), u = Math.max(...q.map(v => v[1])); o.d *= mixn(1, Math.max((b - a) / (x1 - x0), (u - t) / (y1 - y0)), .8); o.sx += ((x0 + x1) / 2 - (a + b) / 2) / vw * 2 * .9; o.sy -= ((y0 + y1) / 2 - (t + u) / 2) / vh * 2 * .9; }
  return o;
};
const HEADH = () => vh < 480 && vw > vh ? 66 : Math.min(92, vh * .13);

/* ================= 文字（本物の文字。床に寝かせる物、始まりの大きな文字） ================= */
let FLOOR = [], BOARD = null, chars = [];
const ground = (o, sx, sy) => { const f = F, a = o.el * DEG, C = camera(o), x = (sx / vw * 2 - 1 - o.sx) * vw / vh / f, y = (1 - sy / vh * 2 - o.sy) / f, d = [x, Math.cos(a) * y - Math.sin(a), -Math.sin(a) * y - Math.cos(a)]; return add(C.eye, d, -C.eye[1] / d[1]); }; // 画面の点の下にある、床の場所
const STRETCH = 1.5;
const floorText = first => {
  const w = !tall; if (first) { FLOOR = [1, 2, 3, 4].map(i => ({ el: $('fl' + i), on: [i], x: 0, z: 0, w: 1 })).concat(ITEMS.map((it, i) => ({ el: $('gl' + i), x: it.x, z: it.z + (w ? 1.02 : .98), h: .27, on: [4] }))); for (const f of FLOOR) { f.el.style.fontSize = '40px'; f.nw = f.el.offsetWidth; f.nh = f.el.offsetHeight; if (f.h) f.w = f.nw / f.nh * f.h; } const g = FLOOR[3]; g.x = SET.gd[0]; g.z = SET.gd[1] - (w ? SET.gz * .5 + 2.45 : SET.gz + 2.3); g.w = w ? 4.4 : 3.3; const c = SET.car, m = SET.mc, t = SET.ct, k = w ? 1 : .8; [[c[0] + (w ? -.6 : .35), c[1] + (w ? 2.75 : 3.35), 4.4 * k], [m[0] + (w ? 1.55 : -.25), m[1] + (w ? 2.9 : 2.7), 3.8 * k], [t[0] - (w ? 3.7 : -.2), t[1] + (w ? .55 : 3.45), (w ? 4.0 : 3.7) * k], [g.x - (w ? 1.55 : .2), SET.gd[1] - (w ? SET.gz * .5 + 1.75 : SET.gz + 1.55), 4.2 * k]].forEach((v, i) => { FLOOR[i].sk = v; }); return; }
  for (let i = 0; i < 3; i++) { const f = FLOOR[i], o = POSE[i + 1], px = w ? [.375, .345, .345][i] * vw : [.88, .80, .80][i] * vw, x0 = w ? .042 * vw : (vw - px) / 2, yb = w ? vh * .925 : vh * .735, a = ground(o, x0, yb), b = ground(o, x0 + px, yb); f.w = b[0] - a[0]; f.x = (a[0] + b[0]) / 2; f.z = a[2] - f.w * f.nh / f.nw * STRETCH / 2; }
};
const quad = (f, st, sky = 0) => { const k = f.sk && sky, w = k ? mixn(f.w, f.sk[2], k) : f.w * (1 + sky * .12), x = k ? mixn(f.x, f.sk[0], k) : f.x, z = k ? mixn(f.z, f.sk[1], k) : f.z, h = w * f.nh / f.nw * st; return [[x - w / 2, 0, z - h / 2], [x + w / 2, 0, z - h / 2], [x + w / 2, 0, z + h / 2], [x - w / 2, 0, z + h / 2]]; };

/* ================= 画面の大きさが変わった時に、全部置き直す ================= */
const layout = () => {
  if (!DATA) return; const T = $('thread'); vw = T.clientWidth; vh = $('stage').clientHeight; ch = T.clientHeight; if (!vw || !vh) return; tall = vw / vh < 1.02; document.documentElement.classList.toggle('itall', tall); size(); setup(); floorText(true);
  const top = HEADH(), w = !tall, box = w ? [.31, .87, top + vh * .04, vh * .80] : [.05, .95, top + vh * .10, vh * .56], rect = b => [b[0] * vw, b[1] * vw, b[2], b[3]], g6 = ITEMS.flatMap(i => corners(i.k)), save = yaw; yaw = 0;
  POSE = [null, frame(corners('kuruma', .86), w ? 19 : 22, rect(box)), frame([...corners('mishin', .84), ...(w ? [[SET.mc[0] + .9, 0, SET.mc[1] + 2.1]] : [])], w ? 21 : 24, rect(w ? [.36, .95, top + vh * .03, vh * .90] : [.07, .93, top + vh * .07, vh * .56])), frame([...corners('kontena', .86)], w ? 21 : 25, rect(w ? [.31, .97, top + vh * .03, vh * .83] : [.04, .97, top + vh * .07, vh * .55])),
    frame([...g6, ...quad(FLOOR[3], STRETCH), ...FLOOR.slice(4).flatMap(f => quad(f, STRETCH))], w ? 41 : 46, rect(w ? [.08, .92, top + (vh < 480 ? 10 : 0), vh * .955] : [.05, .95, top + vh * .02, vh * .93])), null];
  floorText(); POSE[5] = frame([...corners('kuruma', .8), ...corners('mishin', .8), ...corners('kontena', .8), ...g6, ...corners('shishu'), ...FLOOR.flatMap(f => quad(f, 1.15, 1))], w ? 53 : 60, rect(w ? [.045, .955, top + (vh < 480 ? 34 : vh * .085), vh * .955] : [.04, .96, top + vh * .12, vh * .935]));
  // 始まりの場面：画面にぴったり平行な「紙」。紙の上の1ドットが、世界の何倍か = u
  const th = clamp(vw * .0125, 9, 18), u = R * 2 / th, bx = SET.car[0] - (w ? 9.4 : 6.4), by = 1.35, bz = SET.car[1] + 1.2, D0 = F * vh / 2 * u; BOARD = { u, x: bx, y: by, z: bz, D: D0 }; POSE[0] = { at: [bx, by, bz], el: 0, d: D0, sx: 0, sy: 0 };
  yaw = save; const pl = $('plate').getBoundingClientRect(); thick = pl.height ? pl.height / 106 * 9.6 : 14; words(); links(); pageThread();
};
// 画面の点(sx,sy)を、太さ k 倍に見える深さに置く
const spot = (sx, sy, k) => { const { u, x, y, z, D } = BOARD, t = 1 / k; return [x + (sx - vw / 2) * u * t, y + (vh / 2 - sy) * u * t, z + D - D * t]; };
const words = () => { // 大きな文字を1字ずつに分ける。糸の下になる字と、上になる字
  if (!chars.length) for (const h of [$('t0h'), $('t0u')]) { const s = h.dataset.text.split('|').map(l => [...l].map(c => `<span>${c}</span>`).join('')).join('<br>'); h.innerHTML = s; }
  const a = [...$('t0h').children].filter(e => e.tagName === 'SPAN'), b = [...$('t0u').children].filter(e => e.tagName === 'SPAN'); const y0 = a[0].offsetTop; chars = a.map((e, i) => ({ e, o: b[i], x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight, line: e.offsetTop > y0 + 4 ? 1 : 0 }));
  const h = $('t0h'), hx = h.offsetLeft, hy = h.offsetTop; for (const c of chars) { c.x += hx; c.y += hy; const up = c.line === 0 && chars.indexOf(c) % 2 === 1; c.e.style.visibility = up ? 'hidden' : ''; c.o.style.visibility = up ? '' : 'hidden'; }
};
const soft = (P, w, n) => { for (; n > 0; n--) { const Q = P.map(p => p.slice()); for (let i = 1; i < P.length - 1; i++) { const k = Math.min(w, i, P.length - 1 - i); for (let a = 0; a < 3; a++) P[i][a] = (Q[i - k][a] + Q[i + k][a]) * .25 + Q[i][a] * .5; } } return P; }; // かどを丸く（両はしは動かさない）
const links = moved => { // つなぐ糸を引く。moved：形を回している時は、その形につながる所だけ引き直す
  const M = {}, E = {}, B = {}; for (const k in OBJ) { M[k] = objM(k); E[k] = at(M[k], OBJ[k].last); B[k] = at(M[k], OBJ[k].first); }
  const y = R * 1.02, bk = i => FLOOR[i].z - FLOOR[i].w * FLOOR[i].nh / FLOOR[i].nw * STRETCH / 2 - .32, go = (name, P, room) => (!moved || moved.includes(name)) && store(name, soft(curve(P, .035), 3, 3), null, room), w = !tall, c = SET.car, m = SET.mc, t = SET.ct, g = SET.gd, W = SET.word;
  // 0：マークの赤い線の先 → 左を下りて → 文字をぬって → 車へ
  if (!moved || moved.includes('c0')) {
    const mk = $('itomark').getBoundingClientRect(), off = $('ito').getBoundingClientRect(), s = mk.height / 114, X = mk.left - off.left + (-3.48 + 17) * s, Y = mk.top - off.top + 72 * s, k0 = 9.6 * s / (R * 2 / BOARD.u), l = chars.filter(q => q.line === 0), a = l[0], z = l[l.length - 1], ym = a.y + a.h * .54, fs = a.h, x1 = z.x + z.w * .62;
    const Q = [[X, Y, k0], [X - 1.4 * s * 3, Y - 11 * s * 1.5, k0], [X - 17 * s, Y - 25 * s, k0 * 1.02], [Math.max(7, X - 34 * s), Y - 5 * s, k0 * 1.08], [Math.max(8, X - 34 * s), Y + 60 * s, k0 * 1.3], [Math.max(12, a.x * .40), ym - fs * (w ? .95 : .9), .62], [Math.max(10, a.x - fs * (w ? .42 : .10)), ym + fs * .02, .86]];
    l.forEach((q, i) => Q.push([q.x + q.w * .5, ym + fs * (i ? .035 * (i % 2 ? -1 : 1) : .27), i % 2 ? .985 : 1.03]));
    const nx = w ? vw * .70 : vw * .62, ny = w ? Math.min(vh * .80, ym + fs * 2.7) : vh * .72; Q.push([x1 + fs * (w ? .55 : .18), ym + fs * .18, 1.04], [Math.min(vw * (w ? .93 : .95), x1 + fs * (w ? 1.1 : .32)), ym + fs * .95, 1.10], [mixn(x1, nx, .5), ym + fs * 1.62, 1.15], ...(w ? [[vw * .535, ny - fs * .74, 1.13], [vw * .47, ny - fs * .50, 1.13], [vw * .472, ny - fs * .10, 1.13], [vw * .545, ny + fs * .10, 1.12]] : [[vw * .30, mixn(ym + fs * 1.9, ny, .5), 1.16], [vw * .34, ny + fs * .08, 1.15]]), [nx, ny, 1.07]);
    const P = curve(Q.map(q => [q[0] / 100, q[1] / 100, Math.log(q[2]) * 2])).map(q => spot(q[0] * 100, q[1] * 100, Math.exp(q[2] / 2))), rest = P.length; let L0 = 0; for (let i = 1; i < P.length; i++) L0 += len(sub(P[i], P[i - 1]));
    const e = P[P.length - 1], A = B.kuruma, tail = [e, add(e, [.55, -.10, .1]), [e[0] + 1.6, .30, e[2] + .25], ...(w ? [[mixn(e[0], A[0], .40), y, bk(0) - .25], [mixn(e[0], A[0], .60), y, bk(0) + .02], [mixn(e[0], A[0], .82), y, bk(0) - .22]] : [[mixn(e[0], A[0], .50), y, bk(0) - .75]]), add(A, [-1.1, -A[1] + y, .62]), add(A, [-.28, -A[1] * .55, .16]), A];
    const all = store('c0', soft(curve([...P.filter((_, i) => i % 3 === 0), ...tail.slice(P.length % 3 === 1 ? 1 : 0)], .02), 5, 4), null, 2400); if (all) { let bi = 0, bd = 9; for (let i = 0; i < all.n; i++) { const d = len(sub(all.P[i], e)); if (d < bd) { bd = d; bi = i; } } L0 = all.S[bi]; all.rest = L0; all.cut = all.S.findIndex(v => v > L0 - .2); }
  }
  const hang = (e, a, b, h) => [e, add(e, [a * .35, h * .55, b * .35]), add(e, [a, h, b])];
  // 1：車のリボンの先 → ミシン
  { const e = E.kuruma, b = B.mishin; go('c1', [e, add(e, [.10, .02, .12]), add(e, [.42, .16, .30]), add(e, [.80, .02, .42]), [e[0] + 1.25, y + .02, e[2] + .95], ...(w ? [[mixn(e[0], b[0], .30), y, c[1] + 2.6], [mixn(e[0], b[0], .46), y, c[1] + 1.2], [mixn(e[0], b[0], .40), y, c[1] + .5], [mixn(e[0], b[0], .36), y, c[1] + 1.35], [mixn(e[0], b[0], .56), y, m[1] + 1.6], [FLOOR[1].x - FLOOR[1].w * .3, y, bk(1) - .1], [FLOOR[1].x + FLOOR[1].w * .25, y, bk(1) + .02]] : [[mixn(e[0], b[0], .5), y, c[1] + 2.4]]), add(b, [-.9, -b[1] + y, 1.1]), add(b, [-.25, -b[1] * .3, .35]), b], 900); }
  // 2：縫い終わりの糸 → コンテナ
  { const e = E.mishin, b = B.kontena; go('c2', [e, add(e, [-.05, -.02, .09]), [e[0] + .02, y + .01, e[2] + .26], [e[0] + .50, y, e[2] + .42], [e[0] + 1.3, y, e[2] + .22], [e[0] + 2.2, y, e[2] + .42], ...(w ? [[m[0] + 3.3, y, m[1] + 1.75], [m[0] + 4.25, y, mixn(m[1], t[1], .42)], [m[0] + 2.2, y, mixn(m[1], t[1], .50)], [m[0] + 1.2, y, mixn(m[1], t[1], .43)], [m[0] - .1, y, mixn(m[1], t[1], .52)], [t[0] - 2.6, y, t[1] - 1.9]] : [[m[0] + 1.75, y, m[1] + 2.5], [m[0] + 1.85, y, mixn(m[1], t[1], .5)], [m[0] + 1.3, y, t[1] - 3]]), add(b, [-.5, -b[1] + y, -.8]), add(b, [-.12, -b[1] * .4, -.3]), b], 1100); }
  // 3：箱から → 品物へ。品物どうしも一本でつなぐ
  { const e = E.kontena, b = B.kasa; go('c3', [e, add(e, [.10, .05, .06]), [e[0] + .30, y + .12, e[2] + .16], [e[0] + .30, y, e[2] + .50], [e[0] - .35, y, e[2] + .72], [e[0] - 1.3, y, e[2] + .62], ...(w ? [[t[0] - 2.4, y, t[1] + 3.0], [mixn(t[0], g[0], .38), y, t[1] + 2.5], [mixn(t[0], g[0], .50), y, t[1] + .9], [mixn(t[0], g[0], .62), y, t[1] - .5], [g[0] + SET.gx * 1.25, y, b[2] - .95], [g[0] + .2, y, b[2] - .98], [g[0] - SET.gx * .6, y, b[2] - .92]] : [[t[0] - 1.75, y, t[1] + 2.9], [t[0] - 2.25, y, t[1] + 1.9], [-.15, y, mixn(t[1] + 1, g[1] - SET.gz, .5)], [g[0] + .3, y, b[2] - 1.15]]), add(b, [.35, -b[1] + y, -.45]), b], 1200); }
  for (let i = 0; i < 5; i++) { const a = ITEMS[i], n = ITEMS[i + 1], e = E[a.k], b = B[n.k], down = Math.abs(n.z - a.z) > .1, fz = Math.max(a.z, e[2]) + .62; go('g' + i, [e, [e[0] + .05, Math.max(y, e[1] * .5), e[2] + .06], [mixn(e[0], a.x + .62, .7), y, mixn(e[2], a.z + .55, .6)], ...(down ? [[a.x + .80, y, a.z + 1.12], [a.x + .30, y, a.z + 1.58], [mixn(a.x, n.x, .42), y, a.z + 1.68], [mixn(a.x, n.x, .80), y, a.z + 1.66]] : [[mixn(a.x, n.x, .5) + .1, y, a.z + .30], [mixn(a.x, n.x, .5) + .05, y, a.z - .15]]), [b[0] - .35, y, b[2] - .25], [mixn(b[0], n.x, .1) - .05, Math.min(b[1], y + b[1] * .4), b[2] - .04], b], 420); }
  // 4：シャツ → 「Junproject」の字 → 5：手前へ来て、下のページへ
  { const e = E.shatsu, b = B.shishu, l = W[0] - 4.1 * W[2]; go('c4', [e, add(e, [.1, -.05, .1]), [e[0] + .5, y, e[2] + .5], ...(w ? [[g[0] + SET.gx * 1.75, y, g[1] + SET.gz * .3], [g[0] + SET.gx * 1.72, y, g[1] - SET.gz * .7], [l - .2, y, W[1] + 2.0], [l - .75, y, W[1] + 1.1], [l - .7, y, W[1] + .2]] : [[g[0] + 2.05, y, g[1] + 1.5], [.1, y, W[1] + 3.0], [l + .5, y, W[1] + 2.0], [l - .15, y, W[1] + 1.1]]), add(b, [-.35, .0, .05]), b], 700); }
  if (POSE[5]) { const e = E.shishu, C = camera(POSE[5]), ex = vw * (w ? .5 : .52), dir = q => { const P = POSE[5], f = F, a = P.el * DEG, xs = (q[0] / vw * 2 - 1 - P.sx) * vw / vh / f, ys = (1 - q[1] / vh * 2 - P.sy) / f; return [xs, Math.cos(a) * ys - Math.sin(a), -Math.sin(a) * ys - Math.cos(a)]; }, near = (sx, sy, th) => { const dz = F * vh / 2 * R * 2.6 / (th / 14 * thick); return add(C.eye, dir([sx, sy]), dz); };
    go('c5', [e, add(e, [.25, .02, .05]), [e[0] + .9, y, e[2] + .5], [e[0] + .4, y, e[2] + 1.5], ...(w ? [[W[0] + 2.2, y, W[1] + 2.0], [W[0] + .9, .15, W[1] + 3.0]] : [[W[0] + 1.6, y, W[1] + 2.1], [W[0] + .7, .15, W[1] + 3.0]]), near(ex - vw * (w ? .035 : .0), vh * .80, 6.5), near(ex, vh * .97, 11), near(ex, vh * 1.06, 13.5), near(ex, vh * 1.25, 14)], 900); }
};

/* ================= 時間割：p から、それぞれの糸の出来ぐあいを決める ================= */
const growth = (o, g) => { // g 0〜1 → 出来ている長さ S と、ゆるんでいる長さ W。はじめは横顔の線をゆっくり、その後どんどん速く
  if (g <= 0) return null; if (g >= 1) return { S: 1e9, W: 1 }; const L = o.len, W0 = L * .34, a = Math.min(L * .12, 9 / o.sc), h = win(g, .20, 1), W = mixn(.6 / o.sc, W0, ease(win(g, .16, .5))); return { S: g < .2 ? a * g / .2 : a + (L + W0 - a) * (h * h * (1.9 - .9 * h)), W };
};
const plan = p => { const q = {}, set = (k, a, b) => { q[k] = win(p, a, b); }; q.c0 = p; set('kuruma', .29, .97); set('mishin', 1.29, 1.97); set('kontena', 2.29, 2.95); ITEMS.forEach((it, i) => set(it.k, 3.26 + i * .09, 3.26 + i * .09 + .27)); set('shishu', 4.36, 4.93); return q; };
const lineS = (k, p) => { const L = LINK[k].len, r = LINK[k].rest || 0, at2 = (a, b) => ease(win(p, a, b)); if (k === 'c0') return p < 0 ? r * at2(-.62, -.02) : p >= .34 ? 1e9 : r + (L - r) * at2(0, .34); if (k[0] === 'c') { const i = +k[1], hang = [0, .95, 2.0, 1.7, 0, 0][i]; if (i === 5) return p >= 5 ? 1e9 : L * at2(4.72, 5); if (i === 4) return p >= 4.4 ? 1e9 : L * at2(4.0, 4.4); return p < i ? hang * at2(i - .07, i) : p >= i + .34 ? 1e9 : hang + (L - hang) * at2(i, i + .34); } const i = +k[1]; return p >= 3.44 + i * .09 ? 1e9 : L * win(p, 3.38 + i * .09, 3.44 + i * .09); };

/* ================= 1枚をかく ================= */
const Lx = norm([-.42, .86, .5]), SM = 2048, CS = 256, COL = [.74, .0022, .016]; let ratio = 1, time = 0, door = 0, sew = 0;
const size = () => { const T = $('thread'), r = Math.min(devicePixelRatio || 1, 2) * ratio, w = Math.round(vw * r), h = Math.round(ch * r); if (T.width !== w || T.height !== h) { T.width = w; T.height = h; } };
const bind = (p, t, i, k) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[k], i); };
const parts = k => { // 動く部品
  const o = OBJ[k], P = new Float32Array(64); for (let i = 0; i < 4; i++) P.set(ONE, i * 16); if (!o) return P;
  if (k === 'kontena') { const [hx, hz] = o.hinge; P.set(about([hx, 0, hz], place(0, 0, 0, -o.open[0] * DEG * (1 - door))), 16); P.set(about([hx, 0, -hz], place(0, 0, 0, o.open[1] * DEG * (1 - door))), 32); }
  if (k === 'mishin') { P.set(about(o.wheel, rotX(sew * Math.PI * 2)), 16); P.set(place(0, .085 * (.5 + .5 * Math.cos(sew * Math.PI * 2)) - .02, 0), 32); P.set(place(0, .004, -(sew % 1) * .105), 48); }
  return P;
};
const strings = (pr, list, VP, extra) => { // 糸を全部かく
  gl.useProgram(pr.p); bind(pr, tex.T0, 0, 'T0'); bind(pr, tex.T1, 1, 'T1'); gl.uniformMatrix4fv(pr.u.VP, false, VP); gl.uniform1f(pr.u.time, time); extra?.(pr);
  for (const o of list) { const n = Math.floor((o.n - 1) / o.skip); gl.uniform2i(pr.u.span, o.at, o.n); gl.uniform1i(pr.u.skip, o.skip); gl.uniform1i(pr.u.kind, o.kind); gl.uniformMatrix4fv(pr.u.M, false, o.M); gl.uniformMatrix4fv(pr.u.PT, false, o.PT); gl.uniform1f(pr.u.S, o.S); gl.uniform1f(pr.u.W, o.W); gl.uniform1f(pr.u.amp, o.amp); gl.uniform3fv(pr.u.from, o.from); gl.uniform3fv(pr.u.mid, o.mid); gl.uniform1f(pr.u.R, o.R); o.count = n; pr.draw(o, n); }
};
const still0 = parts('');
const scene = p => { // p の時に見える糸の一覧
  const g = plan(p), out = [], all = p > 4, F_ = tall ? 2 : 1, sc = { kuruma: 1, mishin: 2, kontena: 3, shishu: 5 }, fat = 1 + .75 * ease(win(p, 4.1, 4.9));
  for (const k of ['kuruma', 'mishin', 'kontena', ...ITEMS.map(i => i.k), 'shishu']) { const o = OBJ[k], c = sc[k] || 4; if (!all && Math.abs(p - c) >= 1) continue; const q = growth(o, g[k]); if (!q) continue; const b = LINK[{ kuruma: 'c0', mishin: 'c1', kontena: 'c2' }[k]]; out.push({ k, at: o.at, n: o.n, M: objM(k), PT: parts(k), kind: 0, ...q, amp: (c === 5 ? .22 : c === 4 ? .38 : 1.05) / o.sc, from: c === 5 ? [o.lo[0], .5, 0] : [o.mid[0] - o.hi[0] * .9, o.hi[1] * 1.1, o.hi[2]], mid: o.mid, R: o.r, skip: all && p > 4.3 ? (k === 'kontena' ? 3 : 2) : k === 'kontena' ? F_ : 1 }); }
  const near = { c0: [-1, 1.2], c1: [.9, 2.2], c2: [1.9, 3.2], c3: [2.9, 4.2], c4: [4, 9], c5: [4.6, 9] };
  for (const k in LINK) { if (k === 'pg' || k === 'nd') continue; const r = near[k] || [3.4, 9]; if (p < r[0] || (!all && p > r[1]) || k === 'c0' && p > 4 && p < 4.05) continue; const S = lineS(k, p); if (S <= 0) continue; const o = LINK[k], e = S < 1e8; const cut = k === 'c0' && p > 1.5 ? o.cut : 0; out.push({ k, at: o.at + cut, n: o.n - cut, M: ONE, PT: still0, kind: 1, S, W: e ? Math.min(1.5, S * .7 + .01) : 1, amp: e ? (k === 'c0' && p <= 0 ? .035 : .06) : 0, from: [0, 0, 0], mid: [0, 0, 0], R: R * (k === 'c5' ? mixn(fat, 1, .6) : fat), skip: 1 }); }
  return out;
};
const pose = p => {
  if (p <= 0) return { ...POSE[0] }; const i = Math.min(LAST - 1, Math.floor(p)), a = POSE[i], b = POSE[i + 1], u = i > 3 ? ease(ease(win(p - i, .04, .92)) * .7 + win(p - i, 0, 1) * .3) : mixn(ease(win(p - i, .02, .56)), ease(win(p - i, 0, .98)), .25), hop = Math.sin(Math.PI * u) * (i === 0 ? .0 : i === 4 ? 0 : .30);
  const n = 'c' + i, lead = i > 3 ? 0 : (i ? .72 : .92) * ease(win(p - i, .03, .16)) * (1 - ease(win(p - i, .24, .44))), base = lerp(a.at, b.at, u), S = lead ? Math.min(lineS(n, p), LINK[n].len) : 0;
  return { at: lead ? lerp(base, along(LINK[n], S), lead) : base, el: mixn(a.el, b.el, u) + hop * 22, d: Math.exp(mixn(Math.log(a.d), Math.log(b.d), u)) * (1 + hop), sx: mixn(a.sx, b.sx, u), sy: mixn(a.sy, b.sy, u) };
};
const focus = p => { const c = [[BOARD.x + 3, BOARD.z, 3], [SET.car[0], SET.car[1], 3.4], [SET.mc[0], SET.mc[1], 3.1], [SET.ct[0] + .3, SET.ct[1] + .2, 3.7], [SET.gd[0], SET.gd[1], tall ? 4.6 : 4.3], [0, tall ? 1 : .4, tall ? 11 : 10.8]], i = clamp(Math.floor(p), 0, LAST - 1), u = ease(win(p - i, .15, .5)); return lerp(c[i], c[i + 1], p >= LAST ? 1 : p <= 0 ? 0 : i === 4 ? ease(win(p, 4, 4.5)) : u); };
let still2 = 0, lastKey = '', seen = [0, 0], owe = 0, tilt = [0, 0], cam = null, lift = 0;
const needle = (p, C) => { // 針：いちばん先のつなぐ糸の先に付ける
  let k = null, S = 0; for (const n of ['c0', 'c1', 'c2', 'c3', 'c4', 'c5']) { if (!LINK[n]) continue; const s = lineS(n, p); if (s > .001 && s < 1e8) { k = n; S = Math.min(s, LINK[n].len); } } if (!k) return null;
  const o = LINK[k], a = along(o, S), b = along(o, Math.max(0, S - .12)), am = k === 'c0' && p <= 0 ? .035 : .06, w = s => [Math.sin(s * .31 + time * 1.1) * am, .6 * Math.sin(s * .23 + 2.1 + time * .9) * am, Math.sin(s * .27 + 4.2 - time) * am], A = add(a, w(S)), t = norm(sub(A, add(b, w(S - .12), .85))), end = o.len - S, z = k === 'c5' ? 0 : ease(win(S, .05, .5)) * (k === 'c0' || k[0] === 'c' ? ease(win(end, .02, .6)) : 1); if (z <= 0) return null;
  const up = Math.abs(t[1]) < .95 ? [0, 1, 0] : [1, 0, 0], x = norm(cross(up, t)), y = cross(t, x), s = z * mixn(tall ? .34 : .40, tall ? .62 : .74, k === 'c0' ? ease(win(p, .05, .35)) : 1); return new Float32Array([y[0] * s, y[1] * s, y[2] * s, 0, t[0] * s, t[1] * s, t[2] * s, 0, x[0] * s, x[1] * s, x[2] * s, 0, A[0], A[1], A[2], 1]);
};
const draw = (p, up) => { // up：下のページへ動いた分（ドット）
  const c = pose(p); c.az = tilt[0] * .07 * win(p, 0, .3); c.el += tilt[1] * 2.2 * win(p, .1, .5); const C = camera(c); cam = C; const list = scene(p), T = $('thread'), w = T.width, h = T.height, [fx, fz, fr] = focus(p), floor = p > .02, nd = needle(p, C), mis = list.find(o => o.k === 'mishin'), clothOn = mis ? ease(win(p < 2 ? p : p > 4 ? 2 : 2 - (p - 2) * 0, 1.72, 1.95)) : 0;
  const LV = mul(ortho(fr, fr, .1, 60), look(add([fx, .6, fz], Lx, 28), [fx, .6, fz])), rib = pr => { gl.uniform3fv(pr.u.L, Lx); }; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  if (floor) {
    prog.dep.draw = (o, n) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(geo.flat.a);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb.sh); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT); strings(prog.dep, list, LV, rib); if (clothOn > .5) { gl.useProgram(prog.cloth.p); gl.uniformMatrix4fv(prog.cloth.u.VP, false, LV); gl.uniformMatrix4fv(prog.cloth.u.M, false, mis.M); gl.bindVertexArray(geo.cloth.a); gl.drawElements(gl.TRIANGLES, geo.cloth.n, gl.UNSIGNED_SHORT, 0); }
    const BX = fr * 1.06; gl.bindVertexArray(geo.flat.a); gl.bindFramebuffer(gl.FRAMEBUFFER, fb.c[0]); gl.viewport(0, 0, CS, CS); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); strings(prog.dep, list, new Float32Array([1 / BX, 0, 0, 0, 0, 0, .2, 0, 0, 1 / BX, 0, 0, -fx / BX, -fz / BX, -1, 1]), pr => { gl.uniform1f(pr.u.top, 1.5); gl.uniform3f(pr.u.L, 0, 1, 0); });
    gl.disable(gl.DEPTH_TEST); gl.useProgram(prog.blur.p); gl.bindVertexArray(geo.quad.a); for (const [s, d, X, Y] of [[0, 1, .126 / BX, 0], [1, 2, 0, .126 / BX], [2, 1, .468 / BX, 0], [1, 3, 0, .468 / BX]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb.c[d]); bind(prog.blur, tex.C[s], 0, 'A'); gl.uniform2f(prog.blur.u.dir, X, Y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    var box = [fx, fz, BX];
  }
  const VP = C.VP, hs = Math.round(h * vh / ch);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, h - hs + Math.round(up * h / ch), w, hs); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const light = pr => { bind(pr, tex.SH, 4, 'SH'); gl.uniformMatrix4fv(pr.u.LV, false, LV); gl.uniform3fv(pr.u.L, Lx); gl.uniform3fv(pr.u.eye, C.eye); gl.uniform1f(pr.u.shOn, floor ? 1 : 0); gl.uniform1f(pr.u.flat_, 0); };
  const f0 = p < 1 ? mixn(200, C.d + 3.2, win(p, .5, 1) ** .3) : C.d + 3.2 + 60 * win(p, 4.05, 4.6) ** 2, f1 = f0 + 4 + C.d * .15;
  gl.disable(gl.DEPTH_TEST);
  if (floor) { const f = prog.floor; gl.useProgram(f.p); light(f); gl.uniformMatrix4fv(f.u.VP, false, VP); gl.uniform4f(f.u.area, fx, fz, fr * 2.2, 0); gl.uniform4f(f.u.box, ...box, 0); bind(f, tex.C[2], 2, 'C1'); bind(f, tex.C[3], 3, 'C2'); gl.uniform1f(f.u.soft, .044 / fr); gl.uniform1f(f.u.dark, ease(win(p, .05, .5))); gl.bindVertexArray(geo.quad.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  if (p < .6) { const q = list.filter(o => o.k === 'c0'); prog.rib.draw = (o, n) => { gl.uniform1f(prog.rib.u.flat_, o.k === 'nd' ? 1 : 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }; gl.bindVertexArray(geo.flat.a); gl.blendEquation(gl.MAX); if (nd) { const e = [nd[12], nd[13], nd[14]], t = [nd[4], nd[5], nd[6]], o = store('nd', Array.from({ length: 14 }, (_, i) => add(e, t, i / 13)), null, 16); q.push({ ...q[0], k: 'nd', at: o.at, n: 14, S: o.len, W: .001, amp: 0, R: R * .8 }); }
    strings(prog.rib, q, VP, pr => { gl.uniform1f(pr.u.pz, BOARD.z - .02); gl.uniform1f(pr.u.soft, .062); gl.uniform1f(pr.u.dark, .5 * (1 - win(p, .1, .4))); }); gl.blendEquation(gl.FUNC_ADD); }
  gl.enable(gl.DEPTH_TEST);
  if (clothOn > 0) { const f = prog.cloth; gl.useProgram(f.p); light(f); gl.uniformMatrix4fv(f.u.VP, false, VP); gl.uniformMatrix4fv(f.u.M, false, mis.M); gl.uniform1f(f.u.feed, (sew % 1) * .105 * 1); gl.uniform1f(f.u.show, clothOn); gl.uniform2f(f.u.fog, f0, f1); gl.bindVertexArray(geo.cloth.a); gl.drawElements(gl.TRIANGLES, geo.cloth.n, gl.UNSIGNED_SHORT, 0); }
  gl.enable(gl.CULL_FACE); gl.bindVertexArray(geo.ring.a); prog.main.draw = (o, n) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, geo.ring.n, n);
  strings(prog.main, list, VP, pr => { light(pr); bind(pr, tex.NZ, 5, 'NZ'); gl.uniform1f(pr.u.px, F * hs / 2); gl.uniform2f(pr.u.fog, f0, f1); gl.uniform3fv(pr.u.col, COL); }); gl.disable(gl.CULL_FACE);
  if (nd) { const f = prog.metal; gl.useProgram(f.p); light(f); gl.uniformMatrix4fv(f.u.VP, false, VP); gl.uniformMatrix4fv(f.u.M, false, nd); gl.bindVertexArray(geo.needle.a); gl.drawElements(gl.TRIANGLES, geo.needle.n, gl.UNSIGNED_SHORT, 0); }
  gl.bindVertexArray(null);
};

/* ================= 下のページ（会社概要・お問い合わせ）：画面の外へ出た糸が、そのまま続く ================= */
const PG = { S: 0, len: 0, key: null, top: -1, drawn: '' };
const pageThread = () => { // 本物の文字や用紙の場所を測って、そこを通る道を作る（単位はドット。上が正の向き）
  const box = id => { const r = (typeof id === 'string' ? document.querySelector(id) : id).getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height, r: r.right, b: r.bottom + scrollY }; };
  const pl = box('#plate'), h = box('#company h2'), dl = box('#company dl'), c = box('#contact'), tel = box('#contact .tel'), fm = box('#form'), bt = box('#form button'), wide = tel.y > fm.y - 10 || tel.x + tel.w < fm.x, Rp = thick / 2, k = pl.h / 106; PG.R = Rp;
  // 3Dの場面から出てくる所
  const C = camera(POSE[5]).VP, q = LINK.c5.P.map(p => toScreen(C, p)); let i = q.findIndex((v, j) => j > q.length * .4 && v[1] >= vh); if (i < 1) i = q.length - 1; const u = clamp((vh - q[i - 1][1]) / (q[i][1] - q[i - 1][1] || 1), 0, 1), x0 = mixn(q[i - 1][0], q[i][0], u), j = Math.max(0, i - 6), sl = (q[i][0] - q[j][0]) / Math.max(1, q[i][1] - q[j][1]);
  const mark = (x, y) => [pl.x + (x - .1584 * y + 17) * k, pl.y + y * k], P = [[x0, vh], [x0 + sl * 26, vh + 26]], add2 = (...a) => P.push(...a), pin = mark(81, 0);
  if (wide) add2([mixn(x0, h.r + 60, .16), mixn(vh, h.y, .82)], [mixn(x0, h.r + 60, .74), h.y + h.h * .28], [h.r + 34, h.y + h.h * .72], [Math.min(h.r + 4, pin[0] + 40), mixn(h.b, pl.y, .42)]); else add2([mixn(x0, pin[0], .45), mixn(vh, pin[1], .45)], [pin[0] + 2, pin[1] - 26]);
  add2(mark(81, 2), mark(81, 20), mark(81, 38)); for (let a = 0; a <= 160; a += 16) { const t = a * DEG; add2(mark(43 + 38 * Math.cos(t), 55 + 38 * Math.sin(t))); } // マークの赤い線
  const ML = Math.max(Rp + 2.5, wide ? pl.x - 58 : 8), end = P[P.length - 1]; let taper = 0;
  if (wide) add2([end[0] - 16 * k, end[1] - 13 * k], [ML + 4, end[1] + 6 * k], [ML + 1, end[1] + 58 * k]); else add2([end[0] - 12 * k, end[1] - 9 * k], [end[0] - 26 * k, end[1] + 14 * k], [end[0] - 60 * k, pl.b + 12], [ML + 40, pl.b + 16], [ML + 4, dl.y + 34]);
  const inn = wide ? 13 : 9, fx = fm.x + inn, fr = fm.r - inn, ft = fm.y + inn, fb = fm.b - inn, by = bt.y + bt.h / 2, n0 = P.length;
  if (wide) { for (let y = Math.max(dl.y + (dl.b - dl.y) * .55, end[1] + 58 * k + 110); y < c.y - 20; y += 190) add2([ML + 7 * Math.sin(y * .02), y]); add2([ML + 3, c.y + 30], [ML - 3, mixn(c.y, tel.y, .6)], [ML + 12, tel.b - 14], [tel.x + 12, tel.b + 12], [tel.x + tel.w * .5, tel.b + 15], [tel.r + 6, tel.b + 10], [mixn(tel.r, fm.x, .62), mixn(tel.b, by, .55)], [fm.x - 40, by - 8]); if (tel.b + 40 > by) { P.pop(); P.pop(); add2([mixn(tel.r, fm.x, .6), by - 4]); } }
  else { for (let y = dl.y + 220; y < fm.y - 40; y += 210) add2([ML + 1.5 * Math.sin(y * .02), y]); add2([ML, fm.y + 10], [ML, by - 90], [ML + 1, by - 30]); }
  const toXYZ = (p, z) => [p[0], -p[1], z], A = curve(P.map(p => toXYZ(p, Rp + 3)), 3), nA = A.length; soft(A, 4, 2);
  // 用紙のふちを、ぐるっと一周ぬう
  const rr = 16, ring = [[fx, by - (wide ? 0 : 6)]]; const arc = (cx, cy, a0, a1) => { for (let a = 0; a <= 4; a++) { const t = mixn(a0, a1, a / 4) * DEG; ring.push([cx + rr * Math.cos(t), cy + rr * Math.sin(t)]); } };
  ring.push([fx, mixn(by, ft, .5)]); arc(fx + rr, ft + rr, 180, 270); arc(fr - rr, ft + rr, 270, 360); arc(fr - rr, fb - rr, 0, 90); const e1 = wide ? 1 : .56, stop = Math.min(fr - 30, bt.r + (wide ? 262 : 158)); ring.push([mixn(fr - rr, stop, .5), fb], [stop, fb]);
  const seg = []; for (let a = 0; a < ring.length - 1; a++) { const p = ring[a], q2 = ring[a + 1], L = Math.hypot(q2[0] - p[0], q2[1] - p[1]), n = Math.max(1, Math.round(L / 3)); for (let b = 0; b < n; b++) seg.push([mixn(p[0], q2[0], b / n), mixn(p[1], q2[1], b / n)]); } seg.push([stop, fb]);
  const go = curve([toXYZ(A[nA - 1].map((v, a) => a === 1 ? -v : v), Rp + 3), ...(wide ? [toXYZ([fm.x - 12, by - 1], Rp), toXYZ([fx - 3, by - 10], 5), toXYZ([fx, by - 28], 2)] : [toXYZ([fx - 5, by - 12], 5), toXYZ([fx, by - 30], 2)])], 3), last = curve([toXYZ([stop, fb], 2), toXYZ([stop - 26 * e1, fb - 3], 7), toXYZ([stop - 58 * e1, mixn(fb, by, .55)], 10), toXYZ([stop - 98 * e1, by + 2], 11), toXYZ([stop - 132 * e1, by], 11)], 3);
  const ST = Math.max(3.2, Rp * .40), full = [...A.slice(0, -120), ...soft([...A.slice(-120), ...go.slice(1)], 7, 5)], h0 = 1 - ST / Rp, hide = [], N = full.length; let L = 0; const acc = [0]; for (let a = 1; a < N; a++) acc.push(L += len(sub(full[a], full[a - 1]))); // だんだん細くして、ぬい糸の太さにする
  const l0 = acc[Math.min(N - 1, Math.max(0, full.findIndex(p => -p[1] > dl.y + 40 && p[0] < ML + 30)))]; for (let a = 0; a < N; a++) hide.push(h0 * ease(win(acc[a], l0, l0 + (L - l0) * .55)));
  const skip = seg.findIndex(p => p[1] < by - (wide ? 28 : 30)); let d = 0; const dash = wide ? 19 : 15, gap = wide ? 11 : 9; for (let a = Math.max(1, skip); a < seg.length; a++) { d += Math.hypot(seg[a][0] - seg[a - 1][0], seg[a][1] - seg[a - 1][1]); const m = d % (dash + gap), on = m < dash ? Math.sin(Math.PI * m / dash) : 0; full.push([seg[a][0], -seg[a][1], ST * (.2 + on * .9)]); hide.push(m < dash ? 1 - (1 - h0) * Math.min(1, on * 2.6 + .15) : 1); }
  const nR = full.length; for (let a = 1; a < last.length; a++) { full.push(last[a]); hide.push(h0); }
  const o = store('pg', full, hide, 3400); if (!o) return; PG.len = o.len; PG.ring = o.S[N - 1]; PG.wide = wide; PG.ST = ST;
  // どこまで下へ動かしたら、どこまで糸がのびるか
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight), K = new Float32Array(full.length); let m = 0; for (let a = 0; a < N; a++) K[a] = m = Math.max(m, Math.min(max - 90, -full[a][1] - ch * .84)); const e2 = clamp(fm.b - ch * .95, m + 60, max - 4); for (let a = N; a < full.length; a++) K[a] = mixn(m, e2, (o.S[a] - PG.ring) / (o.len - PG.ring)); PG.key = K; PG.drawn = '';
};
const pageS = (top, dt, jump) => { const K = PG.key, o = LINK.pg; if (!K) return; let a = 0, b = K.length - 1; if (top <= 0) b = 0; else if (top >= K[b]) a = b; else while (a < b - 1) { const m = (a + b) >> 1; K[m] <= top ? a = m : b = m; } const to = top <= 0 ? 0 : o.S[a], d = to - PG.S; PG.S = jump || Math.abs(d) < .5 ? to : PG.S + clamp(d * (1 - Math.exp(-dt / .22)), -9000 * dt, Math.max(1700, d * 2.4) * dt); };
const page = top => {
  const o = LINK.pg, r = $('thread').width / vw, VP = new Float32Array([2 / vw, 0, 0, 0, 0, 2 / ch, 0, 0, 0, 0, -1 / 400, 0, -1, 1 + 2 * top / ch, 0, 1]), S = PG.S; if (S <= 0) return; gl.viewport(0, 0, $('thread').width, $('thread').height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const it = { k: 'pg', at: o.at, n: o.n, M: ONE, PT: still0, kind: 1, S: S >= o.len ? 1e9 : S, W: 1, amp: 0, from: [0, 0, 0], mid: [0, 0, 0], R: PG.R, skip: 1 }, flat = pr => { bind(pr, tex.SH, 4, 'SH'); gl.uniform1f(pr.u.shOn, 0); gl.uniform1f(pr.u.flat_, 1); gl.uniform3fv(pr.u.L, Lx); gl.uniform3f(pr.u.eye, 0, 0, 0); };
  gl.disable(gl.DEPTH_TEST); gl.blendEquation(gl.MAX); prog.rib.draw = (o, n) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.bindVertexArray(geo.flat.a); strings(prog.rib, [it], VP, pr => { gl.uniform1f(pr.u.pz, 0); gl.uniform1f(pr.u.soft, .5); gl.uniform1f(pr.u.dark, .42); gl.uniform1f(pr.u.flat_, 0); }); gl.blendEquation(gl.FUNC_ADD);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindVertexArray(geo.ring.a); prog.main.draw = (o, n) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, geo.ring.n, n); strings(prog.main, [it], VP, pr => { flat(pr); bind(pr, tex.NZ, 5, 'NZ'); gl.uniform1f(pr.u.px, r); gl.uniform2f(pr.u.fog, 1e8, 2e8); gl.uniform3fv(pr.u.col, COL); }); gl.disable(gl.CULL_FACE);
  const a = along(o, S), b = along(o, Math.max(0, S - 16)), t = norm([a[0] - b[0], a[1] - b[1], 0]), s = (PG.wide ? 108 : 74) * ease(win(S, 6, 70)), M = new Float32Array([t[1] * s, -t[0] * s, 0, 0, t[0] * s, t[1] * s, 0, 0, 0, 0, s, 0, a[0], a[1], a[2] + 6, 1]); if (s > 1) { const f = prog.metal; gl.useProgram(f.p); flat(f); gl.uniformMatrix4fv(f.u.VP, false, VP); gl.uniformMatrix4fv(f.u.M, false, M); gl.bindVertexArray(geo.needle.a); gl.drawElements(gl.TRIANGLES, geo.needle.n, gl.UNSIGNED_SHORT, 0); } gl.bindVertexArray(null);
};

/* ================= 文字を、カメラに合わせて動かす ================= */
let face = ''; const lab = [...document.querySelectorAll('#itolb .lb')].map(el => ({ el, k: el.dataset.o, a: JSON.parse(el.dataset.a), off: JSON.parse(el.dataset.d), on: +el.dataset.on, ln: null }));
const type = p => {
  const V = cam.VP, sky = ease(win(p, 4.3, 4.95));
  // 始まりの紙
  const o0 = p < 1 ? 1 - win(p, .03, .20) : 0; for (const id of ['t0', 't0bi']) { const e = $(id); e.style.visibility = o0 > 0 && p > -1 ? 'visible' : 'hidden'; e.style.opacity = o0; if (o0 > 0) { if (p <= 0) e.style.transform = 'none'; else { const q = [[0, 0], [vw, 0], [vw, vh], [0, vh]].map(([x, y]) => toScreen(V, spot(x, y, 1))); e.style.transform = q.some(v => v[2] < .02) ? 'scale(0)' : warp(vw, vh, q); } } }
  for (const f of FLOOR) { const s = f.on[0], a = Math.max(ease(win(p, s - .34, s - .02)) * (1 - win(p, s + .06, s + .5)), sky); const on = a > .01, st = mixn(STRETCH, 1.15, sky); if (!on) { if (f.vis) { f.vis = false; f.el.style.visibility = 'hidden'; } continue; }
    const q = quad(f, st, sky).map(v => toScreen(V, v)); if (q.some(v => v[2] < .05)) { f.el.style.visibility = 'hidden'; f.vis = false; continue; } if (!f.fs || f.fsk !== vw + '/' + vh) { const C = camera(POSE[s]).VP, r = quad(f, STRETCH).map(v => toScreen(C, v)); f.fs = clamp(40 * Math.hypot(r[2][0] - r[3][0], r[2][1] - r[3][1]) / f.nw * 1.05, 8, 220); f.fsk = vw + '/' + vh; f.el.style.fontSize = f.fs + 'px'; }
    f.vis = true; f.el.style.visibility = 'visible'; f.el.style.opacity = a; f.el.style.transform = warp(f.nw * f.fs / 40, f.nh * f.fs / 40, q); }
  for (const e of document.querySelectorAll('#ito .cap')) { const s = +e.dataset.on, a = s === 5 ? ease(win(p, 4.7, 5)) : ease(win(p, s - .16, s)) * (1 - win(p, s, s + .14)); e.style.visibility = a > .01 ? 'visible' : 'hidden'; e.style.opacity = a; e.style.setProperty('--u', (1 - a) * 18 + 'px'); }
  for (const l of lab) { const a = tall ? 0 : ease(win(p, l.on - .12, l.on)) * (1 - win(p, l.on, l.on + .10)) * (1 - win(Math.abs(yaw - Math.round(yaw / 6.28319) * 6.28319), .10, .38)); l.el.style.visibility = a > .01 ? 'visible' : 'hidden'; if (a <= .01) continue; const q = toScreen(V, at(objM(l.k), l.a)), u = vw / 1440, x = l.off[0] * u, y = Math.max(l.off[1] * u, HEADH() + 16 - q[1]); l.el.style.opacity = a; l.el.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; const L = Math.hypot(x, y); l.el.style.setProperty('--l', L * a + 'px'); l.el.style.setProperty('--r', Math.atan2(y, x) + 'rad'); l.el.style.setProperty('--x', x + 'px'); l.el.style.setProperty('--y', y + 'px'); }
};

/* ================= 始める・動かす ================= */
const init = async () => {
  cv = $('thread'); if (!window.ITO_DATA) await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'ito-data.js?20261227c'; s.onload = ok; s.onerror = ng; document.head.append(s); });
  DATA = unpack(await inflate(window.ITO_DATA.z)); window.ITO_DATA = null;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; }); cv.addEventListener('webglcontextrestored', () => { start().catch(fail); }); await start();
};
const start = async () => {
  gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) throw Error('WebGL2 がない');
  const raw = { main: build(VS, FS), dep: build(VD, FD), blur: build(VQ, FB), floor: build(VF, FF), rib: build(VR, FR), metal: build(VM, FM), cloth: build(VC, FC) }, px = gl.getExtension('KHR_parallel_shader_compile'); if (px) for (let i = 0; i < 200 && !Object.values(raw).every(p => gl.getProgramParameter(p, px.COMPLETION_STATUS_KHR)); i++) await new Promise(r => setTimeout(r, 25)); // できるまで、画面を止めずに待つ
  if (gl.isContextLost()) return; for (const k in raw) prog[k] = finish(raw[k]);
  const { A, B, H } = DATA; tex.T0 = texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, 1024, H, A); tex.T1 = texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, 1024, H, B);
  const nz = new Uint8Array(65536); { let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, g = Array.from({ length: 65536 }, r); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let v = 0; for (let k = -6; k <= 6; k++) v += g[((y + k + 256) % 256) * 256 + x] * Math.exp(-k * k / 14); nz[y * 256 + x] = clamp((v / 6.6 - .5) * 420 + 128, 0, 255); } } tex.NZ = texture(gl.R8, gl.RED, gl.UNSIGNED_BYTE, 256, 256, nz, 'mip', gl.REPEAT);
  const SIDE = matchMedia('(pointer:coarse)').matches ? 7 : 10; geo.ring = vao(Array.from({ length: SIDE + 1 }, (_, i) => [i / SIDE, 1, i / SIDE, 0]).flat(), [2]); geo.flat = vao([0, 0, 0, 1, 1, 0, 1, 1], [2]); geo.quad = vao([-1, -1, 1, -1, -1, 1, 1, 1], [2]);
  { const nx = 40, nz2 = 90, v = [], ix = []; for (let j = 0; j <= nz2; j++) for (let i = 0; i <= nx; i++) v.push(i / nx, j / nz2); for (let j = 0; j < nz2; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } geo.cloth = vao(v, [2], ix); }
  { const r = .021, body = pipe(Array.from({ length: 30 }, (_, i) => [0, .13 + i / 29 * .87, 0]), t => t > .72 ? r * (1 - ((t - .72) / .28) ** 1.5) + .0006 : r, 14), ring = pipe(Array.from({ length: 40 }, (_, i) => { const a = i / 40 * Math.PI * 2; return [Math.sin(a) * .030, .02 - Math.cos(a) * .125, 0]; }), () => r * .62, 10, true), n = body.v.length / 6; geo.needle = vao([...body.v, ...ring.v], [3, 3], [...body.ix, ...ring.ix.map(i => i + n)]); }
  tex.SH = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex.SH); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  fb.sh = target(null, tex.SH); tex.C = [0, 1, 2, 3].map(() => texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, CS, CS, null, gl.LINEAR)); const d = texture(gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, CS, CS, null); fb.c = tex.C.map((t, i) => target(t, i ? null : d));
  for (const k in LINK) delete LINK[k]; used = 0; ready = true; layout(); cv.classList.add('on'); document.documentElement.classList.add('itook'); api.onready?.();
};
const fail = e => { console.warn('3Dの糸を使わずに、絵で続けます', e); dead = true; ready = false; document.documentElement.classList.add('noito'); api.onready?.(); };
const api = { LAST, SEC, BACK, p: -1, get ready() { return ready; }, get dead() { return dead; }, init: () => going ||= init().catch(fail), layout: () => { if (ready) layout(); },
  // dt：前の1枚からの秒　up：下のページへ動いた分　look：[左右,上下] のかたむき　turn：指で回した角度
  frame(p, dt, up, look2, turn, calm) {
    if (!ready) return; const key = p + '/' + turn + '/' + up + '/' + cv.width + 'x' + cv.height; still2 = key === lastKey && Math.abs(look2[0] - seen[0]) + Math.abs(look2[1] - seen[1]) < .002 ? still2 + 1 : 0; lastKey = key; seen = [...look2]; owe += dt; if (still2 > 20 && still2 % 2) return; dt = Math.min(owe, .06); owe = 0; time += dt; const d = p >= 2.99 ? 1 : p < 2.9 ? 0 : ease(win(p, 2.9, 2.99)); door += (d - door) * (1 - Math.exp(-dt / .28)); if (p > 1.9 && p < 2.4 || p > 4.5) sew += dt * 2.2; else if (sew % 1 > .02) sew += Math.min(dt * 2.2, 1 - sew % 1);
    if (turn !== yaw) { yaw = turn; const s = Math.round(p); links([['c0'], ['c0', 'c1'], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'g0', 'g1', 'g2', 'g3', 'g4', 'c4'], []][clamp(s, 0, 5)]); }
    const k = 1 - win(up, 0, 60); tilt = [look2[0] * k, look2[1] * k]; pageS(up, dt, calm); if (up < vh) { draw(p, up); type(p); if (up > 0) page(up); PG.drawn = ''; } else { const now = up + '/' + PG.S; if (now !== PG.drawn) { PG.drawn = now; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); page(up); } }
  }, quality(k) { ratio = clamp(ratio * k, .5, 1); size(); return ratio; }, screen: q => toScreen(cam.VP, q), door: v => { door = v; }, poke: o => { if ('sew' in o) sew = o.sew; if ('time' in o) time = o.time; } };
return api;
})();
