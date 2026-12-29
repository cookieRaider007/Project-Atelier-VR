// GLSL for the oil paint simulation. See PAINT_ENGINE.md for the model.
// Surface textures: A = wet pigment (K.rgb, S) x thickness, B = dry colour (sqrt-encoded rgb, alpha),
// C = (wet thickness, dry thickness). Brush textures: P = pigment load, V = volume.
export const VERT = `#version 300 es
uniform vec4 uRect; uniform vec2 uTarget;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1); vec2 p=uRect.xy+c*uRect.zw; gl_Position=vec4(p/uTarget*2.-1.,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
`;
export const KM = `
vec3 kmInf(vec4 p){ vec3 a=p.rgb/max(p.a,1e-4); return 1.+a-sqrt(a*a+2.*a); }
vec3 kmOver(vec4 p, vec3 bg){ // p already multiplied by thickness
  float S=max(p.a,1e-4); vec3 a=1.+p.rgb/S; vec3 b=sqrt(max(a*a-1.,vec3(1e-6))); vec3 x=clamp(b*S,vec3(1e-5),vec3(20.));
  vec3 e=exp(-2.*x); vec3 c=b*(1.+e)/(1.-e); return clamp((1.-bg*(a-c))/(a-bg+c),0.,1.); }
`;

// Shared by the canvas pass and the brush pass, so both sides of every exchange agree.
const CONTACT = `
uniform sampler2D sA,sB,sC,uP,uV,uNoise,uGrainTex;
uniform vec2 uOrg;            // surface pixel of scratch texel 0,0
uniform vec2 uC,uAx,uHalf,uMove; // centre px, brush u axis, half size px, displacement px
uniform vec4 uShape;          // kind, clumps, softness, seed
uniform vec4 uPress;          // pressure, tilt gradient along u, reach, grain influence
uniform vec4 uRate;           // deposit, pickup, smear, blur
uniform vec4 uBris;           // bristle variation, density, capacity, dryness threshold
uniform vec4 uKnife;          // mode, gap, max height, level rate
uniform float uGrainScale;
float n2(vec2 p){ return texture(uNoise,p).r; }
float shape(vec2 l){
  float k=uShape.x, s=max(uShape.z,.02), d;
  if(k<.5){ d=length(l); }                                             // round
  else if(k<1.5){ vec2 q=abs(l); d=max(q.x,q.y); }                      // flat, bright, knife
  else if(k<2.5){ d=pow(pow(abs(l.x),2.6)+pow(abs(l.y),2.),1./2.3); }   // filbert
  else if(k<3.5){ float r=length(vec2(l.x,l.y*.6-.55*(1.-l.x*l.x)*.6)); d=max(abs(l.x),abs(l.y+.5*l.x*l.x-.25)*1.35);} // fan
  else if(k<4.5){ vec2 q=vec2(l.x,l.y-l.x*.55); d=max(abs(q.x),abs(q.y)*1.8); } // angular
  else { d=length(l)+(n2(l*.35+uShape.w)-.5)*.7; }                      // sponge, ragged
  return 1.-smoothstep(1.-s,1.,d);
}
float bristle(vec2 l){
  vec2 m=length(uMove)>1e-3?normalize(uMove):vec2(0.,1.); vec2 mp=vec2(-m.y,m.x);
  vec2 ay=vec2(-uAx.y,uAx.x); vec2 w=uAx*l.x*uHalf.x+ay*l.y*uHalf.y; float lat=dot(w,mp)/max(uHalf.x,uHalf.y);
  float fine=n2(vec2(lat*uBris.y*.5+uShape.w,uShape.w*.37)), clump=n2(vec2(lat*uBris.y*.13+uShape.w*1.7,.2+uShape.w));
  float cell=n2(l*uBris.y*.22+uShape.w); float b=fine*.45+clump*.35+cell*.2;
  b=clamp((b-.5)*2.1+.5,0.,1.);
  if(uShape.y>.5){ float f=abs(fract((l.x*.5+.5)*uShape.y+.3*(cell-.5))-.5)*2.; b*=1.-smoothstep(.35,.85,f); }
  return b;
}
float contact(vec2 l, vec2 px, vec4 c, float vb, out float br){
  float m=shape(l); br=bristle(l); if(m<=0.) return 0.;
  float p=clamp(uPress.x+l.x*uPress.y,0.,1.2); if(p<=.001) return 0.;
  float g=texture(uGrainTex,px*uGrainScale).r-.5;
  float relief=clamp((c.r+c.g)*.12,0.,.5);
  float full=clamp(vb/max(uBris.z,1e-3)*4.,0.,1.);
  float t=p*uPress.z+m*.35-(1.-br)*uBris.x+g*uPress.w*(1.+uBris.w*(1.-full))+relief*uPress.w-uBris.w*(1.-full)*.55;
  return m*smoothstep(0.,.35,t);
}
struct Ex{ float dep; float pick; };
Ex exchange(float c,float br,float vb,float hw){
  Ex e; e.dep=0.; e.pick=0.;
  if(uKnife.x>.5&&uKnife.x<1.5){ // palette knife: level paint towards a plane
    float T=uKnife.y*(.75+.5*br);
    if(hw>T) e.pick=clamp((hw-T)*uKnife.w*c/max(hw,1e-4),0.,.95); else e.dep=min((T-hw)*uKnife.w*c,vb*.35)/max(vb,1e-4);
    float sw=.05*c; e.pick=min(e.pick+sw*step(.02,hw),.95); e.dep=min(e.dep+uRate.x*c*.3,.9);
  } else {
    e.dep=uRate.x*c*(.3+1.4*br)/(1.+hw/max(uKnife.z,.01));
    e.pick=uRate.y*c*clamp((uBris.z*1.15-vb)/uBris.z*3.,0.,1.);
  }
  return e;
}`;

export const FS = {
  copy: HEAD + `uniform sampler2D sA,sB,sC; uniform vec2 uOrg; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy+uOrg); a=texelFetch(sA,p,0); b=texelFetch(sB,p,0); c=texelFetch(sC,p,0); }`,

  dab: HEAD + KM + CONTACT + `
uniform vec4 uSel; uniform float uSelKind; uniform vec4 uInk; uniform vec4 uGround; uniform vec2 uScratch;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
vec2 suv(vec2 p){ return clamp((p-uOrg),vec2(.5),uScratch-.5)/vec2(textureSize(sA,0)); }
void main(){
  vec2 px=gl_FragCoord.xy, d=px-uC, ay=vec2(-uAx.y,uAx.x), l=vec2(dot(d,uAx),dot(d,ay))/uHalf;
  if(abs(l.x)>1.02||abs(l.y)>1.02) discard;
  if(uSelKind>.5){ vec2 q=(px-uSel.xy)/uSel.zw; if(uSelKind<1.5? any(greaterThan(abs(q),vec2(1.))) : dot(q,q)>1.) discard; }
  ivec2 ip=ivec2(px-uOrg); vec4 A=texelFetch(sA,ip,0),B=texelFetch(sB,ip,0),C=texelFetch(sC,ip,0);
  vec4 P=texture(uP,l*.5+.5); float vb=texture(uV,l*.5+.5).r, br;
  float c=contact(l,px,C,vb,br); if(c<=.0005) discard;
  float mode=uKnife.x;
  if(mode>1.5&&mode<2.5){ // charcoal, graphite, pen: straight onto the dry surface, skating over wet paint
    float a=c*uInk.a*(1.-smoothstep(.15,.8,C.r)); vec3 dst=B.rgb*B.rgb; float na=a+B.a*(1.-a);
    oA=A; oB=vec4(sqrt((uInk.rgb*a+dst*B.a*(1.-a))/max(na,1e-3)),na); oC=C; return; }
  if(mode>2.5&&mode<3.5){ float r=clamp(c*uRate.y*2.,0.,1.); oA=A*(1.-r); oB=mix(B,uGround,r); if(uGround.a<.5) oB.rgb=B.rgb; oC=vec4(C.rg*(1.-r),0.,1.); return; } // eraser
  if(mode>3.5){ float r=clamp(c*uRate.y*2.,0.,1.); oA=A*(1.-r); float dr=r*uPress.x*.25; oB=mix(B,uGround,dr); if(uGround.a<.5) oB.rgb=B.rgb; oC=vec4(C.r*(1.-r),C.g*(1.-r*.6),0.,1.); return; } // scraper
  // drag: wet paint is carried along by the bristles and pushed outwards into a ridge
  float w=clamp(c*uRate.z*(.55+.9*br),0.,.97);
  vec2 back=px-uMove*(.6+.8*br);
  if(length(uMove)>.01){ vec2 m=normalize(uMove),mp=vec2(-m.y,m.x); float lat=dot(d,mp); back-=mp*sign(lat)*min(abs(lat),1.)*uPress.x*.35*min(length(uMove),4.)*.25; }
  vec4 qa=texture(sA,suv(back)); float qh=texture(sC,suv(back)).r;
  if(uRate.w>.001){ float r=max(1.5,min(uHalf.x,uHalf.y)*.16); vec4 ba=vec4(0.); float bh=0.;
    for(int i=0;i<6;i++){ float t=float(i)*1.0472+br; vec2 o=vec2(cos(t),sin(t))*r; ba+=texture(sA,suv(back+o)); bh+=texture(sC,suv(back+o)).r; }
    float f=clamp(uRate.w,0.,1.); qa=mix(qa,ba/6.,f); qh=mix(qh,bh/6.,f); }
  vec4 na=mix(A,qa,w); float hw=mix(C.r,qh,w);
  Ex e=exchange(c,br,vb,hw);
  oA=na*(1.-e.pick)+P*e.dep; float nh=hw*(1.-e.pick)+vb*e.dep;
  oB=B; oC=vec4(min(nh,24.),C.g,0.,1.);
}`,

  brush: HEAD + CONTACT + `
uniform vec2 uScratch; uniform float uSpread,uFill; layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;
void main(){
  vec2 uv=gl_FragCoord.xy/64., l=uv*2.-1.; ivec2 ip=ivec2(gl_FragCoord.xy); vec4 P=texelFetch(uP,ip,0); float vb=texelFetch(uV,ip,0).r;
  float t=1./64.; vec4 bp=(texture(uP,uv+vec2(t,0.))+texture(uP,uv-vec2(t,0.))+texture(uP,uv+vec2(0.,t))+texture(uP,uv-vec2(0.,t)))*.25;
  float bv=(texture(uV,uv+vec2(t,0.)).r+texture(uV,uv-vec2(t,0.)).r+texture(uV,uv+vec2(0.,t)).r+texture(uV,uv-vec2(0.,t)).r)*.25;
  P=mix(P,bp,uSpread); vb=mix(vb,bv,uSpread);
  vec2 ay=vec2(-uAx.y,uAx.x), px=uC+uAx*l.x*uHalf.x+ay*l.y*uHalf.y, sp=px-uOrg; float br;
  bool inside=all(greaterThan(sp,vec2(0.)))&&all(lessThan(sp,uScratch));
  if(!inside){ oP=P; oV=vec4(vb,0.,0.,1.); return; }
  vec2 suv=sp/vec2(textureSize(sA,0)); vec4 A=texture(sA,suv),C=texture(sC,suv);
  float c=contact(l,px,C,vb,br); Ex e=exchange(c,br,vb,C.r);
  if(uFill>.5&&C.r>.02){ // on the palette bristles soak up paint quickly and turn over towards the pile's colour
    float k=clamp(uRate.y*c*3.,0.,.9)*smoothstep(.02,.5,C.r), full=uBris.z*min(1.,C.r*.55), v=mix(vb,max(vb,full),k); vec4 mine=vb>1e-3?P/vb:A/C.r; oP=mix(mine,A/C.r,vb>1e-3?k:1.)*v; oV=vec4(v,0.,0.,1.); return; }
  if(uFill>.5) e.dep*=.3; // rubbing beside the pile leaves less behind than a stroke does
  oP=max(P*(1.-e.dep)+A*e.pick,0.); oV=vec4(max(vb*(1.-e.dep)+C.r*e.pick,0.),0.,0.,1.);
}`,

  // Load, rinse or wipe a brush.
  brushFill: HEAD + `uniform sampler2D uP,uV,uNoise; uniform vec4 uPig,uPig2; uniform vec4 uF; // keep, add volume, split, streak
layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;
void main(){ ivec2 ip=ivec2(gl_FragCoord.xy); vec2 uv=gl_FragCoord.xy/64.; vec4 P=texelFetch(uP,ip,0)*uF.x; float v=texelFetch(uV,ip,0).r*uF.x;
 float n=texture(uNoise,uv*1.3+.2).r; float add=uF.y*(1.-uF.w*n); vec4 pg=mix(uPig,uPig2,uF.z*smoothstep(.42,.58,uv.x+(n-.5)*.12)); oP=P+pg*add; oV=vec4(v+add,0.,0.,1.); }`,

  brushStat: HEAD + KM + `uniform sampler2D uP,uV; uniform float uCap; out vec4 o; void main(){ vec4 p=vec4(0.); float v=0.; ivec2 b=ivec2(gl_FragCoord.xy)*8; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ p+=texelFetch(uP,b+ivec2(i,j),0); v+=texelFetch(uV,b+ivec2(i,j),0).r; } v/=64.; p/=64.; o=vec4(v>1e-4?pow(kmInf(p/max(v,1e-4)),vec3(1./2.2)):vec3(0.),clamp(v/uCap,0.,1.)); }`,

  // Squeeze a tube: a swirled dome of paint.
  blob: HEAD + `uniform sampler2D sA,sB,sC; uniform vec2 uOrg,uC; uniform float uR,uH,uSeed; uniform vec4 uPig;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){ vec2 d=(gl_FragCoord.xy-uC)/uR; ivec2 ip=ivec2(gl_FragCoord.xy-uOrg); vec4 A=texelFetch(sA,ip,0),C=texelFetch(sC,ip,0); float r=length(d), a=atan(d.y,d.x)+uSeed;
 float edge=1.+.08*sin(a*3.)+.05*sin(a*5.+1.); float dome=sqrt(max(0.,1.-pow(r/edge,2.))); float h=uH*dome*(.8+.2*sin(r*13.-a)); if(h<=0.) discard;
 oA=A+uPig*h; oB=texelFetch(sB,ip,0); oC=vec4(min(C.r+h,24.),C.g,0.,1.); }`,

  // Move a fraction of the wet paint into the dry layer.
  dry: HEAD + KM + `uniform sampler2D sA,sB,sC,uNoise; uniform vec2 uOrg; uniform float uF; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){ ivec2 ip=ivec2(gl_FragCoord.xy-uOrg); vec4 A=texelFetch(sA,ip,0),B=texelFetch(sB,ip,0),C=texelFetch(sC,ip,0);
 float f=C.r<.02?1.:uF; vec4 w=A*f; vec3 dst=B.rgb*B.rgb*B.a;
 vec3 k=kmOver(w,dst), wh=kmOver(w,dst+(1.-B.a)); float a=clamp(1.-dot(wh-k,vec3(1./3.)),0.,1.); vec3 col=a>.002?k/a:B.rgb*B.rgb;
 float n=(texture(uNoise,gl_FragCoord.xy/61.).r-.5)/255.; oA=A*(1.-f); oB=C.r>.0005?vec4(clamp(sqrt(clamp(col,0.,1.))+n,0.,1.),a):B; oC=vec4(C.r*(1.-f),C.g+C.r*f*.92,0.,1.); }`,

  clear: HEAD + `uniform vec4 uGround; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c; void main(){ a=vec4(0.); b=uGround; c=vec4(0.,0.,0.,1.); }`,

  // One layer over the accumulated picture.
  accum: HEAD + KM + `uniform sampler2D sA,sB,sC,uAcc,uAccH; uniform vec2 uOrg; uniform float uOpacity,uFirst; uniform int uBlend;
layout(location=0) out vec4 oCol; layout(location=1) out vec4 oH;
vec3 blend(vec3 b,vec3 s){ if(uBlend==1) return b*s; if(uBlend==2) return 1.-(1.-b)*(1.-s); if(uBlend==3) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b)); return s; }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy), p=q+ivec2(uOrg); p=clamp(p,ivec2(0),textureSize(sA,0)-1);
 vec4 bg=uFirst>.5?vec4(0.):texelFetch(uAcc,q,0); vec4 bh=uFirst>.5?vec4(0.):texelFetch(uAccH,q,0); vec3 below=bg.rgb*bg.rgb;
 vec4 A=texelFetch(sA,p,0),B=texelFetch(sB,p,0),C=texelFetch(sC,p,0); vec3 dry=B.rgb*B.rgb;
 float body=C.r>1e-4?1.-exp(-(A.r+A.g+A.b+A.a)/max(C.r,1e-3)*1.2):0.; float cov=clamp(max(B.a,1.-exp(-(A.r+A.g+A.b+A.a)*.8)),0.,1.);
 vec3 r; if(uBlend==0){ vec3 g=mix(below,dry,B.a); r=C.r>1e-4?kmOver(A,g):g; r=mix(below,r,uOpacity); }
 else { vec3 g=mix(vec3(1.),dry,B.a); g=C.r>1e-4?kmOver(A,g):g; vec3 e=blend(sqrt(below),sqrt(g)); r=mix(below,e*e,cov*uOpacity); }
 float al=bg.a+(1.-bg.a)*cov*uOpacity; float wh=C.r*mix(.25,1.,body);
 oCol=vec4(sqrt(clamp(r,0.,1.)),al); oH=vec4(bh.r+(wh+C.g)*uOpacity, max(bh.g*(1.-cov*uOpacity),clamp(C.r*1.5,0.,1.)*uOpacity),0.,1.); }`,

  // Accumulated colour and height to the two display textures.
  final: HEAD + `uniform sampler2D uAcc,uAccH,uGrainTex; uniform vec2 uOrg; uniform float uGrainScale,uRelief,uWeave; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oN;
float H(ivec2 q){ q=clamp(q,ivec2(0),textureSize(uAccH,0)-1); float h=texelFetch(uAccH,q,0).r; float g=texture(uGrainTex,(vec2(q)+uOrg+.5)*uGrainScale).r; return h*uRelief+g*uWeave/(1.+h*1.2); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy-uOrg); vec4 c=texelFetch(uAcc,q,0); vec3 l=c.rgb*c.rgb; vec3 s=mix(l*12.92,1.055*pow(max(l,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,l));
 float dx=H(q+ivec2(1,0))-H(q-ivec2(1,0)), dy=H(q+ivec2(0,1))-H(q-ivec2(0,1)); vec2 n=vec2(-dx,-dy)*.5; n/=sqrt(1.+dot(n,n));
 oCol=vec4(s,c.a); oN=vec4(n*.5+.5, texelFetch(uAccH,q,0).g, clamp(H(q)/12.,0.,1.)); }`,

  // Lossless packing of a 128px tile (20 half/byte channels) into 256x256 RGBA8, and back.
  pack: HEAD + `uniform sampler2D sA,sB,sC; uniform vec2 uOrg; out vec4 o; vec4 b2(vec2 v){ uint u=packHalf2x16(v); return vec4(float(u&255u),float((u>>8)&255u),float((u>>16)&255u),float(u>>24))/255.; }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy), t=q%128, p=t+ivec2(uOrg); ivec2 s=q/128; if(any(greaterThanEqual(p,textureSize(sA,0)))){ o=vec4(0.); return; }
 if(s==ivec2(0,0)) o=b2(texelFetch(sA,p,0).rg); else if(s==ivec2(1,0)) o=b2(texelFetch(sA,p,0).ba); else if(s==ivec2(0,1)) o=texelFetch(sB,p,0); else o=b2(texelFetch(sC,p,0).rg); }`,
  unpack: HEAD + `uniform sampler2D uT; uniform vec2 uOrg; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
vec2 h2(vec4 v){ uvec4 u=uvec4(round(v*255.)); return unpackHalf2x16(u.x|(u.y<<8)|(u.z<<16)|(u.w<<24)); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy-uOrg); a=vec4(h2(texelFetch(uT,q,0)),h2(texelFetch(uT,q+ivec2(128,0),0))); b=texelFetch(uT,q+ivec2(0,128),0); c=vec4(h2(texelFetch(uT,q+ivec2(128,128),0)),0.,1.); }`,

  // Merge an upper layer into a lower one (normal blending, paint keeps its body).
  merge: HEAD + KM + `uniform sampler2D sA,sB,sC,tA,tB,tC; uniform vec2 uOrg; uniform float uOpacity; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), q=p-ivec2(uOrg); vec4 A=texelFetch(sA,q,0),B=texelFetch(sB,q,0),C=texelFetch(sC,q,0), U=texelFetch(tA,p,0),V=texelFetch(tB,p,0),W=texelFetch(tC,p,0);
 float ua=V.a*uOpacity; vec4 w=ua>.004?A*(1.-ua):A; float na=ua+B.a*(1.-ua); vec3 low=B.rgb*B.rgb; vec3 col=na>1e-3?(V.rgb*V.rgb*ua+low*B.a*(1.-ua))/na:low;
 oA=w+U*uOpacity; oB=vec4(sqrt(col),na); oC=vec4(C.r*(1.-ua)+W.r*uOpacity,C.g+W.g*uOpacity,0.,1.); }`,

  flip: HEAD + `uniform sampler2D sA,sB,sC; uniform vec4 uM; uniform vec2 uSize; layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
void main(){ vec2 s=vec2(textureSize(sA,0)); vec2 u=gl_FragCoord.xy/uSize-.5; u=vec2(dot(uM.xy,u),dot(uM.zw,u))+.5; ivec2 p=clamp(ivec2(u*s),ivec2(0),ivec2(s)-1); a=texelFetch(sA,p,0); b=texelFetch(sB,p,0); c=texelFetch(sC,p,0); }`,

  shrink: HEAD + `uniform sampler2D uT; uniform vec4 uSrc; uniform vec2 uTargetPx; uniform float uLod; out vec4 o; void main(){ vec2 u=gl_FragCoord.xy/uTargetPx; o=textureLod(uT,uSrc.xy+u*uSrc.zw,uLod); }`,

  // Canvas materials. kind: 0 linen 1 cotton 2 rough 3 smooth 4 wood 5 paper 6 palette
  grain: HEAD + `uniform int uKind; uniform sampler2D uNoise; out vec4 o; const float N=512.;
float n(vec2 p,float f){ return texture(uNoise,p*f).r; }
float weave(vec2 u,float t,float irr){ vec2 w=u*t; w+=irr*(vec2(n(u,3.),n(u.yx,3.))-.5); vec2 c=floor(w), f=fract(w)-.5; float over=mod(c.x+c.y,2.); float a=cos(f.x*3.14159)*(.7+.3*cos(f.y*3.14159)), b=cos(f.y*3.14159)*(.7+.3*cos(f.x*3.14159)); float th=mix(a,b,over); return th*.75+.25*n(u,over>.5?7.:9.); }
void main(){ vec2 u=gl_FragCoord.xy/N; float h=.5;
 if(uKind==0) h=weave(u,96.,.5); else if(uKind==1) h=weave(u,64.,.7); else if(uKind==2) h=weave(u,40.,1.2); else if(uKind==3) h=.5+.12*(n(u,6.)-.5);
 else if(uKind==4) h=.5+.35*(texture(uNoise,vec2(u.x*6.,u.y*.25)).r-.5)+.1*(n(u,8.)-.5); else if(uKind==5) h=.5+.8*(n(u,5.)*.5+n(u,11.)*.3+n(u,2.)*.2-.5); else h=.5;
 o=vec4(clamp(h,0.,1.)); }`
};
