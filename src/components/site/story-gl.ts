import type { Motion } from "./motion";

/**
 * Draws the scroll story: six pieces of real footage on one canvas, joined by shader transitions
 * (drum door, spin, steam, iron stroke, cloth fold).
 *
 * Clips after the hero carry a cloth mask under the picture (picture 1600x900, mask 800x450 bottom left),
 * which is how the visitor's chosen colour goes on real cloth while creases and light stay as filmed.
 */
export const CLIPS = [
  { name: "hero", mask: false, focus: [0.62, 0.45], lum: 1 },
  { name: "wash", mask: true, focus: [0.51, 0.508], lum: 0.36 },
  { name: "dry", mask: true, focus: [0.6, 0.45], lum: 0.8 },
  { name: "steam", mask: true, focus: [0.46, 0.6], lum: 0.55 },
  { name: "press", mask: false, focus: [0.36, 0.5], lum: 1 },
  { name: "fold", mask: true, focus: [0.46, 0.55], lum: 0.2 },
] as const;
/** When each clip hands over to the next, in story units. */
export const CUTS = [[0.12, 1.5], [2.7, 3.6], [4.7, 5.5], [6.6, 7.4], [8.4, 9.2]] as const;
export const STORY_END = 11.2;
const FOLD = CLIPS.length - 1;
const GLASS_R = 0.393; // door glass radius as a share of the wash clip's height
const PIC = 16 / 9;

const VERT = "attribute vec2 p;varying vec2 s;void main(){s=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}";
const FRAG = `precision highp float;
varying vec2 s;
uniform sampler2D A,B;
uniform vec2 res;uniform vec3 vA,vB,tint;uniform vec2 mA,mB;uniform float mode,p,time,calm;
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 q){float a=0.,w=.5;for(int i=0;i<5;i++){a+=w*noise(q);q=q*2.03+vec2(1.7,9.2);w*=.5;}return a;}
vec2 uvOf(vec2 q,vec3 v){float ar=res.x/res.y;vec2 k=ar>${PIC.toFixed(5)}?vec2(1.,${PIC.toFixed(5)}/ar):vec2(ar/${PIC.toFixed(5)},1.);
 vec2 h=k/v.z*.5;vec2 c=vec2(h.x<.5?clamp(v.x,h.x,1.-h.x):v.x,h.y<.5?clamp(v.y,h.y,1.-h.y):v.y);return c+(q-.5)*2.*h;}
vec3 pick(sampler2D t,vec2 uv,vec2 m){uv=1.-abs(1.-mod(uv,2.));uv=clamp(uv,.002,.998);
 vec3 c=texture2D(t,m.x>.5?vec2(uv.x,uv.y*.66667):uv).rgb;
 if(m.x>.5){float k=smoothstep(.06,.7,texture2D(t,vec2(uv.x*.5,.66667+uv.y*.33333)).r);
  float l=pow(dot(c,vec3(.3,.59,.11))/m.y,1.35);vec3 d=tint*l;d=mix(d,vec3(1.),smoothstep(1.05,2.6,l)*.55);c=mix(c,clamp(d,0.,1.),k);}
 return c;}
vec3 a(vec2 q){return pick(A,uvOf(q,vA),mA);}
vec3 b(vec2 q){return pick(B,uvOf(q,vB),mB);}
vec2 spin(vec2 q,float r){vec2 d=(q-.5)*vec2(res.x/res.y,1.);r*=smoothstep(1.3,0.,length(d));float c=cos(r),n=sin(r);
 return mat2(c,-n,n,c)*d*vec2(res.y/res.x,1.)+.5;}
void main(){
 vec3 c;float ar=res.x/res.y;
 if(mode<.5)c=a(s);
 else if(mode<1.5){ // the sunny line is seen through the door glass, then the drum takes over
  vec2 u=uvOf(s,vB);float d=length((u-vec2(.51,.508))*vec2(${PIC.toFixed(5)},1.))/${GLASS_R};
  float px=vB.z*${GLASS_R}*res.y*max(1.,ar/${PIC.toFixed(5)});float in_=smoothstep(1.,1.-3./px-.004,d);
  vec3 m=pick(B,u,mB);vec2 bulge=(s-.5)*(1.-.12*p*(1.-d*d))+.5;
  vec3 h=a(bulge);h*=1.-.55*smoothstep(.72,1.,d)*smoothstep(.0,.3,p);h+=.10*smoothstep(.35,0.,abs(d-.86+.1*sin(atan(u.y-.5,u.x-.51)*2.)))*smoothstep(.1,.5,p);
  c=mix(m,mix(h,m,smoothstep(.62,.98,p+.10*(fbm(u*7.)-.5))),in_);}
 else if(mode<2.5&&calm>.5)c=mix(a(s),b(s),smoothstep(.25,.75,p));
 else if(mode<2.5){float e=p*p*(3.-2.*p),w=sin(p*3.14159);vec3 x=vec3(0.),y=vec3(0.);
  for(int i=0;i<8;i++){float j=(float(i)+hash(s*res))/8.-.5;x+=a(spin(s,3.2*e+j*w*.9));y+=b(spin(s,-3.2*(1.-e)+j*w*.9));}
  c=mix(x,y,smoothstep(.35,.65,p))/8.;}
 else if(mode<3.5){vec2 q=s*vec2(ar,1.);float n=fbm(q*2.4+vec2(time*.1,time*.35+p*1.5));float w=sin(p*3.14159);
  c=mix(a(s+(n-.5)*.05*w),b(s+(n-.5)*.05*w),smoothstep(-.12,.12,p*1.5-.25-n));
  c=mix(c,vec3(.95,.96,.97),clamp(w*1.25*smoothstep(.25,.75,n+w*.3),0.,.93));}
 else if(mode<4.5){float n=fbm(s*vec2(ar,1.)*5.+vec2(0.,time*.6));float x=(s.x+(s.y-.5)*.22-(p*1.5-.25));
  float heat=smoothstep(.22,0.,abs(x));vec2 q=s+vec2((n-.5)*.03*heat,0.);c=mix(b(q),a(q),smoothstep(-.004,.004,x));
  c*=1.-.5*smoothstep(.05,0.,x)*step(0.,x);c=mix(c,vec3(1.),step(x,0.)*smoothstep(-.3,0.,x)*smoothstep(.3,.8,n)*.8*sin(p*3.14159));}
 else{float e=p*p*(3.-2.*p),f=1.-e*1.02;float y=s.y+.012*sin(s.x*7.+p*4.)*sin(p*3.14159);
  if(y>f){c=b(s);c*=1.-.45*smoothstep(.12,0.,y-f)*(1.-p);}
  else{c=a(s);float t=2.*f-1.;if(y>t){float k=(f-y)/max(.001,1.-f);vec3 g=a(vec2(s.x,2.*f-y));
    c=mix(vec3(dot(g,vec3(.3,.59,.11))),g,.55)*(.72+.34*smoothstep(0.,.35,k)-.12*smoothstep(.75,1.,k))+.06;}
   else c*=1.-.45*smoothstep(.1,0.,t-y);}}
 float shade=max(smoothstep(.75,0.,s.x)*smoothstep(-.1,.75,s.y)*.72,smoothstep(.62,1.,s.y)*.42);
 shade=max(shade,smoothstep(.68,1.,s.x)*smoothstep(.3,.75,s.y)*.55);
 c*=1.-shade;c*=1.-.22*smoothstep(.55,1.05,length((s-.5)*vec2(1.,.9)));
 gl_FragColor=vec4(c,1.);}`;

type Clip = { video: HTMLVideoElement; tex: WebGLTexture; live: boolean; fresh: boolean; still: HTMLImageElement };
export type StoryGL = ReturnType<typeof createStoryGL>;

export function createStoryGL(canvas: HTMLCanvasElement, hero: HTMLVideoElement, motion: Motion) {
  const reduced = motion === "still";
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("no webgl");
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const loc = { A: u("A"), B: u("B"), res: u("res"), vA: u("vA"), vB: u("vB"), tint: u("tint"), mA: u("mA"), mB: u("mB"), mode: u("mode"), p: u("p"), time: u("time"), calm: u("calm") };
  gl.uniform1i(loc.A, 0);
  gl.uniform1i(loc.B, 1);

  let dead = false, running = false, raf = 0, t = 0;
  const tint = [0.1, 0.2, 0.55], want = [...tint];
  const mouse = [0, 0], at = [0, 0];

  const upload = (tex: WebGLTexture, src: TexImageSource) => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
  };
  const watched = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
  const clips: Clip[] = CLIPS.map((c, i) => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([40, 44, 52]));
    const video = i === 0 ? hero : Object.assign(document.createElement("video"), { muted: true, loop: i !== FOLD, playsInline: true, preload: "none" });
    if (i > 0) video.src = `/site/story/${c.name}.mp4`;
    // a still of the first frame stands in until the clip can play
    const still = new Image();
    const clip: Clip = { video, tex, live: false, fresh: true, still };
    still.onload = () => {
      if (dead || clip.live) return;
      upload(tex, still);
      if (!running) draw(0);
    };
    // copying a frame to the graphics card is the slow part, so do it only when the clip has a new one
    if (watched) {
      const seen = () => {
        clip.fresh = true;
        if (!dead) video.requestVideoFrameCallback(seen);
      };
      video.requestVideoFrameCallback(seen);
    }
    if (i < 2) still.src = `/site/story/${c.name}.jpg`;
    return clip;
  });

  // fetch the later clips one after another once the hero is on its way, so the first screen is not slowed
  let queue = 1;
  const next = () => {
    if (dead || reduced || queue >= clips.length) return;
    const v = clips[queue++].video;
    v.addEventListener("canplaythrough", next, { once: true });
    v.addEventListener("error", next, { once: true });
    v.preload = "auto";
    v.load();
  };
  const loadStills = () => clips.forEach((c, i) => { if (!c.still.src) c.still.src = `/site/story/${CLIPS[i].name}.jpg`; });
  const starter = window.setTimeout(() => { loadStills(); next(); }, 1200);

  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const where = () => {
    let i = 0;
    while (i < CUTS.length && t >= CUTS[i][1]) i++;
    const cut = CUTS[i];
    return { i, p: cut && t > cut[0] ? (t - cut[0]) / (cut[1] - cut[0]) : 0 };
  };
  /** Framing of a clip right now: focus x, y and zoom. */
  const view = (i: number, p: number, leaving: boolean): [number, number, number] => {
    const from = i ? CUTS[i - 1][0] : 0, to = i < CUTS.length ? CUTS[i][1] : STORY_END;
    const life = Math.min(1, Math.max(0, (t - from) / (to - from)));
    const ar = canvas.width / canvas.height;
    let z = 1.04 + (reduced ? 0 : life * 0.1);
    let [x, y] = CLIPS[i].focus as readonly [number, number];
    if (i === 1) {
      // the whole door has to fit, also on a tall phone
      const fit = Math.min(1.04, (0.45 * ar) / GLASS_R);
      const far = (0.5 * Math.hypot(ar, 1) * 1.1) / GLASS_R / Math.max(1, ar / PIC);
      z = fit * (1 + life * 0.05);
      if (!leaving && p > 0 && p < 1) z = fit * Math.pow(far / fit, 1 - ease(p));
      if (leaving && motion === "full") z *= 1 + 2 * p * p;
    }
    if (ar < 1 && i === 2) x = 0.7;
    if (ar < 1 && i === FOLD) x = 0.5;
    if (i === 0) z = 1.02 + 0.16 * Math.min(1, t / CUTS[0][1]);
    x += at[0] * 0.012;
    y += at[1] * 0.012;
    return [x, y, z];
  };

  const visible = (i: number) => {
    const w = where();
    return i === w.i || (w.p > 0 && i === w.i + 1);
  };
  const feed = (i: number) => {
    const { video: v } = clips[i];
    if (!reduced) {
      if (i === FOLD) {
        // the shirt is laid on the pile by the visitor's scroll
        const goal = Math.min(1, Math.max(0, (t - CUTS[4][0] - 0.35) / 1.75)) * Math.max(0, (v.duration || 0) - 0.08);
        if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - goal) > 0.03) v.currentTime = goal;
      } else if (v.paused && v.readyState >= 2) void v.play().catch(() => {});
    }
    if (v.readyState >= 2 && clips[i].fresh && !(reduced && i > 0)) {
      upload(clips[i].tex, v);
      clips[i].live = true;
      clips[i].fresh = !watched;
    }
  };

  const draw = (now: number) => {
    if (dead) return;
    const w = where();
    for (let k = 0; k < 3; k++) tint[k] += (want[k] - tint[k]) * 0.09;
    for (let k = 0; k < 2; k++) at[k] += (mouse[k] - at[k]) * 0.05;
    clips.forEach((c, i) => {
      if (visible(i)) feed(i);
      else if (i !== FOLD && !c.video.paused) c.video.pause();
    });
    const b = Math.min(w.i + 1, FOLD);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, clips[w.i].tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, clips[b].tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(loc.res, canvas.width, canvas.height);
    gl.uniform3fv(loc.vA, view(w.i, w.p, w.p > 0));
    gl.uniform3fv(loc.vB, view(b, w.p, false));
    gl.uniform3fv(loc.tint, tint);
    gl.uniform2f(loc.mA, CLIPS[w.i].mask ? 1 : 0, CLIPS[w.i].lum);
    gl.uniform2f(loc.mB, CLIPS[b].mask ? 1 : 0, CLIPS[b].lum);
    gl.uniform1f(loc.mode, w.p > 0 ? w.i + 1 : 0);
    gl.uniform1f(loc.p, reduced && w.p > 0 ? (w.p < 0.5 ? 0.001 : 0.999) : w.p);
    gl.uniform1f(loc.time, now / 1000);
    gl.uniform1f(loc.calm, motion === "full" ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (now: number) => {
    if (!running) return;
    draw(now);
    raf = requestAnimationFrame(loop);
  };
  const resize = () => {
    // the footage is 1600 wide, so more than about two million pixels only costs speed
    const d = Math.min(window.devicePixelRatio || 1, Math.max(0.75, Math.sqrt(2e6 / Math.max(1, canvas.clientWidth * canvas.clientHeight))));
    canvas.width = Math.round(canvas.clientWidth * d);
    canvas.height = Math.round(canvas.clientHeight * d);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!running) draw(0);
  };
  resize();

  return {
    setTime(v: number) {
      t = v;
      if (v > 0.05) loadStills();
      if (!running) draw(0);
    },
    setTint(hex: string) {
      for (let k = 0; k < 3; k++) want[k] = parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16) / 255;
      if (reduced || !running) { tint.splice(0, 3, ...want); if (!running) draw(0); }
    },
    setPointer(x: number, y: number) { mouse[0] = x; mouse[1] = y; },
    setRunning(on: boolean) {
      if (on === running) return;
      running = on;
      if (on) raf = requestAnimationFrame(loop);
      else { cancelAnimationFrame(raf); clips.forEach((c) => c.video.pause()); }
    },
    resize,
    dispose() {
      dead = true;
      running = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(starter);
      clips.forEach((c, i) => {
        c.video.pause();
        if (i > 0) { c.video.removeAttribute("src"); c.video.load(); }
        gl.deleteTexture(c.tex);
      });
      gl.deleteProgram(prog);
    },
  };
}
