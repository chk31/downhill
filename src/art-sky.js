// 名画回廊の空。1つの球に、絵ごとの描き方（mode）を切り替えて塗る
import * as THREE from '../lib/three.module.min.js';
const raw = h => { const c = new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace); return new THREE.Vector3(c.r, c.g, c.b); };
export function artSky() {
  const u = { mode: { value: 0 }, t: { value: 0 }, f: { value: raw('#fff') }, a: { value: raw('#fff') }, b: { value: raw('#fff') }, c: { value: raw('#fff') }, e: { value: raw('#fff') } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(6500, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float mode,t;uniform vec3 f,a,b,c,e;
float H(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*95.43);}
float N(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(H(i),H(i+vec2(1,0)),q.x),mix(H(i+vec2(0,1)),H(i+1.),q.x),q.y);}
vec3 pal(float k){k=fract(k*.37+.11)*4.;return k<1.?a:k<2.?b:k<3.?c:mix(a,e,.6);}
void main(){vec3 n=normalize(d);float el=asin(clamp(n.y,-1.,1.)),az=atan(n.x,n.z);vec3 q=a;float edge=.09;
if(mode<.5)q=a;
else if(mode<1.5){vec2 p=vec2(az*17.,el*34.);p+=.5*sin(p.yx*.9);vec2 i=floor(p);float r=H(i),k=H(i+9.);q=mix(a,b,smoothstep(0.,.8,el+(r-.5)*.5));q=mix(q,k>.5?c:e,step(.62,H(i+4.))*.55*(1.-el*.5));}
else if(mode<2.5){q=mix(a,b,smoothstep(0.,.55,el));float w=N(vec2(az*2.3,el*15.))+.35*N(vec2(az*7.,el*30.));q=mix(q,c,smoothstep(.86,.88,w)*.75);q=mix(q,e,smoothstep(.2,.0,el)*.35);q+=(H(floor(gl_FragCoord.xy*.7))-.5)*.02;}
else if(mode<3.5){float psi=el+.05*sin(az*4.+el*5.)+.03*sin(az*9.-el*8.),glow=0.,core=0.;
 for(int k=0;k<13;k++){float g=float(k);vec2 s=vec2((g+.5)/13.*6.283-3.1416+(H(vec2(g,3.))-.5)*.3,.2+.62*H(vec2(g,7.)));float z=k==6?.13:.045+.05*H(vec2(g,1.));vec2 v=vec2(az-s.x,el-s.y);v.x*=cos(s.y);float l=length(v);psi+=z*1.5*exp(-l*l/(z*z*5.));glow=max(glow,exp(-l/z*.75));core=max(core,smoothstep(z*.5,z*.36,l));}
 vec2 v=vec2((az+.55)*.9,el-.42);float l=length(v);psi+=.3*exp(-l*l/.045)+.04*atan(v.y,v.x)*exp(-l*l/.06);v=vec2((az+.15)*.9,el-.36);l=length(v);psi-=.2*exp(-l*l/.03);
 float y=(psi+t*.004)*52.,i=floor(y),g=fract(y),s=H(vec2(i,floor(az*13.+el*5.+H(vec2(i,2.))*10.)));q=mix(a,b,s);q=mix(q,c,step(.8,s)*.8);q*=.72+.28*smoothstep(0.,.3,g)*smoothstep(1.,.7,g);q=mix(q,e,glow*(.55+.45*s));q=mix(q,vec3(1.,.95,.72),core);}
else if(mode<4.5){float y=el*8.+1.2*sin(az*1.6+el*4.+t*.05)+.6*sin(az*3.3-el*6.+1.)+.25*sin(az*9.+el*11.),i=floor(y),g=fract(y);q=mix(pal(i),pal(i+1.),smoothstep(.6,1.,g));q*=.93+.07*sin(y*31.);edge=.05;}
else if(mode<5.5){vec2 p=vec2(az*2.6+.4,el*3.9+.3),i=floor(p),g=fract(p);float r=H(i+3.);if(r>.55&&g.y>.5){i.y+=.5;g.y=(g.y-.5)*2.;}r=H(i+17.);q=r>.93?c:r>.86?b:r>.78?e:a;float w=.045;if(g.x<w||g.y<w*1.4)q=vec3(.08);edge=.02;}
else{vec2 p=vec2(az*24.,el*30.),i=floor(p);q=mix(a,b,H(i));q=mix(q,c,step(.88,H(i+5.))*.7);vec2 z=vec2(az*2.4,el*2.7+.25),k=floor(z),g=fract(z)-.5;float r=length(g),s=H(k)>.5?1.:-1.,w=fract(r*7.-s*atan(g.y,g.x)/6.2832);q=mix(q,e,smoothstep(.42,.5,w)*smoothstep(.98,.9,w)*step(r,.47)*.62);}
q=mix(f,q,smoothstep(-.01,edge,el));gl_FragColor=vec4(pow(clamp(q,0.,1.),vec3(2.2)),1.);
#include <colorspace_fragment>
}` }));
  m.renderOrder = -1; m.frustumCulled = false;
  return { mesh: m, u, set(o) { u.mode.value = o.mode; ['f', 'a', 'b', 'c', 'e'].forEach((k, i) => u[k].value.copy(o.raw[i])); } };
}
export const rawColors = l => l.map(raw);
