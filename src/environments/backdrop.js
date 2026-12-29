import * as THREE from 'three';
// Distant scenery is painted by one heavy shader into a wide texture, in strips over several frames,
// then shown on a cheap dome. Runtime cost in the headset is a single texture lookup.
export const TIMES = {
  morning: { zen: '#6f9fce', hor: '#ffe2c0', sun: [0.34, '#ffe0b0'], sky: '#dfe8f5', day: 0.85, night: 0 }, midday: { zen: '#3f7fc8', hor: '#cfe4f2', sun: [0.9, '#fff6e2'], sky: '#eef4fb', day: 1, night: 0 },
  golden: { zen: '#5f8fc0', hor: '#ffd08a', sun: [0.2, '#ffc878'], sky: '#f2e2cc', day: 0.8, night: 0 }, sunset: { zen: '#4a5a94', hor: '#ff8f55', sun: [0.06, '#ff9a55'], sky: '#e6b8a4', day: 0.5, night: 0.25 },
  evening: { zen: '#1c2a55', hor: '#7d6a92', sun: [-0.08, '#8a7090'], sky: '#7f8cc0', day: 0.22, night: 0.8 }, night: { zen: '#060a1c', hor: '#1a2547', sun: [-0.4, '#30406a'], sky: '#4a5f96', day: 0.09, night: 1 }
};
const FRAG = `precision highp float; varying vec2 vUv; uniform int uView; uniform float uSpan,uE0,uE1,uNight,uDay,uWet,uSunE,uSunA,uSnow; uniform vec3 uZen,uHor,uSunC;
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);} float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f1(float x){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n1(x);x=x*2.03+7.1;a*=.5;}return s;} float f2(vec2 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float px; vec3 haze;
vec3 sky(float az,float el){ float t=clamp(el/1.1,0.,1.); vec3 c=mix(uHor,uZen,pow(t,.55)); vec2 d=vec2(az-uSunA,el-uSunE); float s=length(d); c+=uSunC*(exp(-s*5.)*.55+smoothstep(.035,.028,s)*1.5)*step(-.05,uSunE)*(1.-uWet*.9);
 float cl=f2(vec2(az*2.2+3.,el*7./(1.+el*1.5))+vec2(0.,1.)); cl=smoothstep(mix(.5,.25,uWet),.78,cl)*smoothstep(0.,.12,el); vec3 cc=mix(mix(uHor,vec3(1.),.55),uZen*.8,.35+.4*f2(vec2(az*4.,el*12.))); cc=mix(cc,cc*uSunC*1.1,.35)*mix(.12,1.,uDay); c=mix(c,cc,cl*.8);
 vec2 sp=vec2(az,el)*230.; float st=h2(floor(sp)); c+=vec3(1.,.95,.9)*step(.9965,st)*smoothstep(.45,.1,length(fract(sp)-.5))*uNight*(1.-uWet)*(1.-cl)*(.3+h1(st*99.)); return mix(c,mix(uHor,vec3(.5)*uDay+.03,.6),uWet*.55); }
void layer(inout vec3 c,float el,float ridge,vec3 col,float hz){ float m=smoothstep(-px,px,ridge-el); c=mix(c,mix(col*mix(.05,1.,uDay),haze,hz),m); }
float pine(float az,float f,float s){ float r=-9.; for(int k=0;k<3;k++){ float a=az*f+float(k)*.37; float i=floor(a),x=fract(a)-.5; float h=(.5+.5*h1(i+s+float(k)*31.)); float y=h*(1.-abs(x+(.2*(h1(i*3.+s)-.5)))*2.6); y-=.12*fract(y*9.)*step(.0,y); r=max(r,y);} return r; }
void main(){ float az=(vUv.x-.5)*uSpan, el=mix(uE0,uE1,vUv.y); px=(uE1-uE0)/1536.; vec3 c=sky(az,el); haze=mix(uHor,uZen,.25)*mix(.9,.75,uWet);
 if(uView==0){ // Tuscan hills and vineyards
  layer(c,el,.05+.11*f1(az*2.+1.),vec3(.36,.45,.55),.62); layer(c,el,.0+.10*f1(az*2.7+5.),vec3(.38,.46,.36),.42);
  for(int i=0;i<5;i++){ float k=float(i),r=-.02-.055*k+.11*f1(az*(2.+k*.4)+k*9.); vec3 g=mix(vec3(.42,.46,.2),vec3(.62,.52,.24),h1(k*3.)); float rows=sin((az*(26.-k*3.)+(el-r)*(18.+k*8.))*9.); float inrow=smoothstep(-.2,.5,rows)*step(.45,n2(vec2(az*3.+k*7.,k))); g=mix(g,vec3(.17,.28,.08),inrow*.8); g*=.75+.5*f2(vec2(az*30.,el*60.)+k); g*=.75+.6*smoothstep(-.08,.0,el-r); layer(c,el,r,g,.32-.06*k);
   float ca=az*(16.+k*2.)+k*3.3,ci=floor(ca),cx=abs(fract(ca)-.5); float cy=r+(.05+.03*k)*step(.72,h1(ci+k*17.))*(1.-pow(cx*(8.),2.)); if(cx<.13&&el>r-.012) layer(c,el,cy,vec3(.1,.17,.07)*(.8+.5*n2(vec2(az*300.,el*200.))),.22-.04*k); }
 } else if(uView==1){ // city at height
  c=mix(c,uHor,.2); layer(c,el,-.16,vec3(.1,.13,.18),.25);
  for(int i=0;i<6;i++){ float k=float(i),w=30.-k*3.7,a=az*w+k*13.7,ci=floor(a),x=fract(a); float hh=h1(ci*1.7+k*51.); float top=-.22-.03*k+(.06+.05*k)+ pow(hh,2.2)*(.36-.02*k); float inset=.06+.12*h1(ci+k); float step1=step(.5,h1(ci*5.+k)); float xx=abs(x-.5); top-=step1*step(.28,xx)*.05; float spire=step(.86,hh)*max(0.,.09*(1.-xx*30.)); top+=spire;
   if(xx<.5-inset*.6){ vec3 b=mix(vec3(.25,.28,.34),vec3(.42,.36,.32),h1(ci*9.+k)); b*=.7+.5*smoothstep(.0,.5,x); vec2 g=vec2(x*(9.+floor(6.*h1(ci+3.))),el*w*4.6); vec2 gi=floor(g),gf=fract(g); float wn=step(.22,gf.x)*step(gf.x,.8)*step(.3,gf.y)*step(gf.y,.8); float lit=step(.52,h2(gi+ci*3.1+k*7.)); vec3 col=b*mix(1.,.72,wn); float m=smoothstep(-px,px,top-el); c=mix(c,mix(col*mix(.07,1.,uDay),haze,.5-.08*k),m); c+=m*wn*lit*uNight*mix(vec3(1.,.72,.38),vec3(.75,.85,1.),step(.8,h2(gi*1.3+k)))*(.35+.75*h2(gi+9.))*(.55+.09*k); } }
 } else if(uView==2||uView==7||uView==5){ bool sn=uView==7; // mountains, mist and forest
  float big=.10+.34*exp(-pow((az-.25)*1.9,2.))+.10*f1(az*3.+2.); if(uView==5) big=.03+.08*f1(az*2.+4.);
  { float r=big+.05*(f1(az*14.)-.5); float s=f2(vec2(az*9.,el*9.))-.5; float slope=f1(az*22.+el*20.)-.5; vec3 rock=mix(vec3(.30,.33,.40),vec3(.42,.42,.46),slope+.5); float sl=sn?-.02:.24; vec3 cc=mix(rock,vec3(.93,.95,1.)*(.72+.5*(slope+.4)),smoothstep(sl-.06,sl+.08,el+s*.12)); layer(c,el,r,cc,.42); }
  layer(c,el,.02+.16*f1(az*2.6+8.),sn?vec3(.55,.62,.72):vec3(.25,.36,.36),.5);
  for(int i=0;i<4;i++){ float k=float(i); float base=.015-.07*k+.07*f1(az*2.2+k*5.); float t=pine(az,34.-k*7.,k*40.)*(.045+.03*k); vec3 g=mix(vec3(.13,.22,.15),vec3(.08,.15,.09),k/3.); g*=.75+.6*n2(vec2(az*190.,el*170.)); if(sn) g=mix(g,vec3(.85,.9,1.),.55*smoothstep(.35,.7,n2(vec2(az*90.,el*120.+k)))); if(uView==2&&i==2) g=mix(g,vec3(.55,.2,.12),step(.72,h1(floor(az*20.)+3.))*.7); layer(c,el,base+max(0.,t),g,(uView==2?.46:.3)-.11*k); float mist=smoothstep(.45,.8,f2(vec2(az*2.+k*3.,el*7.)))*exp(-pow((el-base+.02)*14.,2.)); c=mix(c,haze,mist*(uView==2?.75:.35)); }
  float gl=-.2+.03*f1(az*3.); if(uView==5){ if(el<-.06&&el>gl) { float v=sky(az,-el*1.).r; c=mix(sky(az,-el),vec3(.1,.2,.26),.35)*mix(.3,1.,uDay)+.05*n2(vec2(az*20.,el*400.)); } } layer(c,el,gl,sn?vec3(.86,.9,.98)*(.85+.25*f2(vec2(az*8.,el*20.))):vec3(.16,.24,.1)*(.7+.6*f2(vec2(az*50.,el*80.))),.05);
 } else if(uView==3){ // Paris rooftops
  layer(c,el,.02+.05*f1(az*3.),vec3(.45,.5,.6),.6); { float x=abs(az+.38); float t=.33-.0; float w=.006+.05*pow(clamp((t-el)/.33,0.,1.),2.4); if(el>-.05&&el<t&&x<w){ float lat=step(.45,fract((az+.38+el)*90.))+step(.45,fract((az+.38-el)*90.)); c=mix(c,vec3(.28,.25,.25)*mix(.12,1.,uDay)+uNight*vec3(.75,.5,.2)*.7,.35+.3*lat); } }
  for(int i=0;i<5;i++){ float k=float(i),w=11.-k*1.5,a=az*w+k*4.3,ci=floor(a),x=fract(a); float b=.01-.075*k+.05*h1(ci+k*9.), rh=.055+.012*k; float roof=b+rh*min(1.,min(x,1.-x)*9.); float ch=step(.55,h1(ci*3.+k))*step(abs(x-.3-.4*h1(ci)),.045)*.04; float top=roof+ch; vec3 wall=vec3(.80,.74,.63)*(.86+.2*n2(vec2(az*160.,el*160.))); vec3 slate=mix(vec3(.34,.39,.46),vec3(.42,.42,.45),h1(ci+2.))*(.85+.25*n2(vec2(az*40.,el*300.))); vec3 col=el>b?slate:wall; if(el>roof) col=vec3(.62,.36,.25);
   vec2 g=vec2(x*7.,(b-el)*w*1.9); vec2 gf=fract(g); float wn=el<b?step(.3,gf.x)*step(gf.x,.7)*step(.2,gf.y)*step(gf.y,.82):step(.34,gf.x)*step(gf.x,.66)*step(b+.012,el)*step(el,b+.034); float lit=step(.6,h2(floor(g)+ci)); if(el>roof) wn=0.; col=mix(col,vec3(.2,.24,.3),wn*.8); float m=smoothstep(-px,px,top-el); c=mix(c,mix(col*mix(.07,.95,uDay)*mix(vec3(1.),uSunC,.35),haze,.42-.09*k),m); c+=m*wn*lit*uNight*vec3(1.,.68,.32)*.8; }
 } else if(uView==4){ // ocean and islands
  if(el<0.){ float d=1./max(.004,-el); vec3 w=mix(vec3(.05,.42,.48),vec3(.03,.2,.38),smoothstep(-.35,-.02,el))*mix(.08,1.,uDay); float wv=f2(vec2(az*d*1.3,d*2.2)); w=mix(w,sky(az,-el*.6+.02),.35+.35*wv*smoothstep(-.4,0.,el)); w+=uSunC*exp(-pow((az-uSunA)*4.5,2.))*pow(n2(vec2(az*d*6.,d*7.)),4.)*1.4*step(-.05,uSunE); c=w; float sh=-.36+.03*sin(az*3.)+.01*sin(az*17.); if(el<sh) c=mix(vec3(.93,.95,.92),vec3(.86,.75,.55),smoothstep(0.,-.025,el-sh))*mix(.08,.95,uDay)*(.92+.15*n2(vec2(az*300.,el*400.))); }
  layer(c,el,-.01+.09*max(0.,exp(-pow((az-.75)*4.,2.)))*(.7+.6*f1(az*12.)),vec3(.2,.32,.24),.4); layer(c,el,-.012+.05*max(0.,exp(-pow((az+.9)*6.,2.)))*(.7+.6*f1(az*14.)),vec3(.3,.42,.45),.6);
 } else if(uView==6){ // orbit
  c=vec3(0.); for(int i=0;i<3;i++){ float f=170.+float(i)*130.; vec2 sp=vec2(az*cos(el),el)*f; vec2 id=floor(sp); float r=h2(id+float(i)*7.); vec2 o=vec2(h2(id+1.),h2(id+2.))*.6+.2; float b=step(.988,r)*smoothstep(.16+.1*h1(r*77.),0.,length(fract(sp)-o)); c+=b*mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h1(r*333.))*(.4+h1(r*55.)); }
  vec3 dir=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); vec3 ec=normalize(vec3(.1,-.62,-.78)); float cd=dot(dir,ec), R=.80; float ang=acos(clamp(cd,-1.,1.));
  vec3 L=normalize(vec3(-.75,.45,.35)); float s=sin(ang)/sin(R); if(s<1.){ vec3 t=normalize(dir-ec*cd); vec3 n=normalize(t*s-ec*sqrt(1.-s*s)); vec3 q=n*2.3+vec3(1.2,4.,2.); vec2 m=q.xy*1.1+q.z*.8; float land=f2(m*1.4+f2(m*2.)); vec3 g=mix(vec3(.02,.09,.24),vec3(.03,.2,.36),smoothstep(.35,.5,land)); vec3 ld=mix(vec3(.12,.24,.1),vec3(.45,.36,.2),smoothstep(.35,.7,f2(m*5.))); g=mix(g,ld,smoothstep(.5,.53,land)); float cl=f2(m*3.+2.*f2(m*2.3+5.)); cl=smoothstep(.48,.75,cl); g=mix(g,vec3(.96),cl*.92); float df=max(0.,dot(n,L)); float term=smoothstep(-.08,.35,dot(n,L)); vec3 e=g*df*1.35+g*.02; e+=vec3(1.,.7,.3)*step(.52,land)*pow(n2(m*160.),9.)*(1.-term)*1.8*(1.-cl); float rim=pow(s,14.); e+=vec3(.25,.55,1.)*rim*term*.9; c=e; } else c+=vec3(.25,.55,1.)*exp(-(s-1.)*55.)*.8*smoothstep(-.3,.5,dot(normalize(dir-ec*cd),L));
 }
 c=c/(1.+max(vec3(0.),c-.8)*.6); gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1.)),1.); }`;

export class Backdrop {
  constructor(renderer, { width = 4096, span = 220 }) {
    this.r = renderer; this.span = THREE.MathUtils.degToRad(span); this.e0 = -0.75; this.e1 = 1.1; this.w = width; this.h = Math.round(width * 0.375);
    this.rt = new THREE.WebGLRenderTarget(this.w, this.h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    this.u = { uView: { value: 0 }, uSpan: { value: this.span }, uE0: { value: this.e0 }, uE1: { value: this.e1 }, uNight: { value: 0 }, uDay: { value: 1 }, uWet: { value: 0 }, uSnow: { value: 0 }, uSunE: { value: 0.3 }, uSunA: { value: -0.5 }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.scene = new THREE.Scene(); this.quad.frustumCulled = false; this.scene.add(this.quad); this.cam = new THREE.Camera();
    const g = new THREE.SphereGeometry(60, 48, 24, Math.PI * 1.5 - this.span / 2, this.span, Math.PI / 2 - this.e1, this.e1 - this.e0);
    this.show = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: this.rt.texture }, uB: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D t; uniform float uB; void main(){ gl_FragColor=vec4(pow(texture2D(t,vec2(1.-v.x,v.y)).rgb,vec3(2.2))*uB,1.);\n#include <colorspace_fragment>\n}' });
    this.mesh = new THREE.Mesh(g, this.show); this.mesh.renderOrder = -10; this.row = -1; this.strip = 48;
  }
  paint(view, time, weather, sunAz) {
    const T = TIMES[time], u = this.u, set = (c, h) => c.setStyle(h, THREE.LinearSRGBColorSpace); u.uView.value = view; set(u.uZen.value, T.zen); set(u.uHor.value, T.hor); set(u.uSunC.value, T.sun[1]);
    u.uSunE.value = T.sun[0]; u.uSunA.value = sunAz; u.uNight.value = T.night; u.uDay.value = T.day; u.uWet.value = weather === 'clear' ? 0 : weather === 'snow' ? 0.6 : 1; this.row = 0;
  }
  get busy() { return this.row >= 0; }
  /** Paint a few strips. Called once per frame while busy. */
  step(all = false) {
    if (this.row < 0) return; const r = this.r, old = r.getRenderTarget(), ac = r.autoClear, xr = r.xr.enabled; r.autoClear = false; r.xr.enabled = false; this.rt.scissorTest = true;
    do { this.rt.texture.generateMipmaps = this.row === 0 || this.row + this.strip >= this.h; this.rt.scissor.set(0, this.row, this.w, this.strip); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); this.row += this.strip; } while (all && this.row < this.h);
    if (this.row >= this.h) this.row = -1; r.setRenderTarget(old); r.autoClear = ac; r.xr.enabled = xr;
  }
  dispose() { this.rt.dispose(); this.mat.dispose(); this.show.dispose(); this.mesh.geometry.dispose(); this.quad.geometry.dispose(); }
}
