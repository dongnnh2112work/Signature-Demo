"use client";

import { useEffect, useRef } from "react";
import { event } from "@/lib/event";
import {
  GLSL_COMMON,
  QUAD,
  QUAD_VERT,
  glAttribs,
  glBuffer,
  glProgram,
  loadImage,
} from "@/lib/led/gl";
import { REWARD_STYLES, type RewardStyle } from "@/lib/led/reward";
import { REWARD_RECT, STAGE_HEIGHT, STAGE_WIDTH, STAR_CENTER } from "@/lib/led/stage";
import { mulberry32, type Rect } from "@/lib/signatures/layout";

const COUNT = 22000;
/** Keep drawing this long after the reveal (embers, last sparks). */
const AFTER_S = 5;

/**
 * Each particle leaves a wish (aFrom) and, in "gold", lands on the pixel of
 * the +100 art it is coloured after (aTo, aCol). t = seconds since the start,
 * T = the moment of the reveal.
 */
const VERT = `${GLSL_COMMON}
attribute vec2 aFrom, aTo; attribute vec3 aCol; attribute vec4 aRnd;
uniform float t, T, style, px;
varying vec4 vCol;
const vec2 C = vec2(${STAR_CENTER.cx.toFixed(1)}, ${STAR_CENTER.cy.toFixed(1)});
const float SQ = .42;
// Orbit on a flat ellipse, so nothing leaves the 4:1 stage.
vec2 orbit(vec2 from, float turn, float shrink){
  vec2 r = (from - C)/vec2(1., SQ);
  float a = atan(r.y, r.x) + turn, l = length(r)*shrink;
  return C + vec2(cos(a), sin(a)*SQ)*l;
}
void main(){
  vec3 gold = mix(vec3(1.,.55,.14), vec3(1.,.92,.66), aRnd.w);
  vec2 s = aFrom; float size = 5. + 7.*aRnd.z*aRnd.z; float b = 0.;
  if (t < T) {
    if (style < .5) {
      float d0 = aRnd.x*1.5;
      float k = clamp((t-d0)/(T-.42-d0), 0., 1.);
      s = orbit(aFrom, k*k*(5.5+3.*aRnd.y), 1.-pow(k,1.7));
      b = smoothstep(0.,.06,k)*(1.-smoothstep(.97,1.,k))*(.4+1.1*k);
      size *= mix(1.1,.6,k);
    } else if (style < 1.5) {
      float wave = floor(aRnd.x*7.)/7.;
      float d0 = wave*(T-1.1) + aRnd.y*.10;
      float k = clamp((t-d0-aRnd.z*.16)/.62, 0., 1.);
      s = mix(aFrom, C, pow(k,2.6));
      s.y += (aRnd.w-.5)*16.*(1.-k);
      b = smoothstep(0.,.1,k)*(1.-smoothstep(.98,1.,k))*(1.5-aRnd.z);
      size = mix(14.,5.,aRnd.z);
    } else {
      // Crumble, whirl round the star, then build the letters row by row.
      float d0 = .15 + aRnd.x*.75;
      float k = clamp((t-d0)/2.3, 0., 1.);
      vec2 swirl = orbit(aFrom, k*k*(3.-2.*k)*(4.6+1.2*aRnd.y), mix(1., .30+.34*aRnd.z, k*k*(3.-2.*k)));
      swirl += vec2(sin(t*3.+aRnd.y*40.), cos(t*2.6+aRnd.x*40.))*(10.+30.*k);
      float row = smoothstep(300.,640.,aTo.y)*.65 + (aTo.x-1250.)/1100.*.45;
      float land = clamp((t - 2.15 - row - aRnd.x*.35)/1.15, 0., 1.);
      float e = land*land*(3.-2.*land);
      s = mix(swirl, aTo, e);
      s += vec2(-(aTo.y-swirl.y), aTo.x-swirl.x)*.22*sin(e*3.14159);
      gold = mix(gold, aCol*vec3(1.,.90,.66), e*e);
      b = smoothstep(0.,.25,t-d0)*mix(.75,.95,e) * (1. + .6*exp(-pow((land-.98)*14.,2.)));
      size = mix(size*1.1, 6.6, e);
    }
  } else {
    // The blast: sparks thrown out, slowed by the air, then falling.
    float q = t-T;
    float a = aRnd.x*6.2831, v = mix(260., 2300., aRnd.y*aRnd.y);
    float slow = (1.-exp(-2.4*q))/2.4;
    vec2 from = style > 1.5 ? aTo : C;
    s = from + vec2(cos(a), sin(a)*.62)*v*slow + vec2(0., 95.*q*q*aRnd.z);
    float life = 1.1 + 3.2*aRnd.z;
    b = max(0., 1.-q/life); b *= b*(.65+.35*sin(q*(8.+20.*aRnd.w)+aRnd.x*50.))*1.5;
    if (style > 1.5 && aRnd.w < .55) b *= max(0., 1.-q*3.);
    size *= 1.15;
    // Clear the letters quickly: the +100 must read at once.
    float outside = smoothstep(.75, 1.25, length((s-C)/vec2(600.,380.)));
    b *= mix(1., outside, smoothstep(.12,.5,q));
  }
  gl_Position = b > .003 ? toClip(s) : vec4(9.,9.,0.,1.);
  gl_PointSize = max(1.5, size*px*2.);
  vCol = vec4(gold, b);
}`;

const POINT_FRAG = `precision mediump float; varying vec4 vCol; uniform float soft;
void main(){ float r = length(gl_PointCoord-.5)*2.; if (r>1.) discard;
 float g = mix(exp(-r*r*5.) + .6*exp(-r*r*30.), 1.-smoothstep(.55,1.,r), soft);
 vec3 c = vCol.rgb*vCol.a*g; gl_FragColor = vec4(c, g*vCol.a*mix(.25,.95,soft)); }`;

const LIGHT_FRAG = `${GLSL_COMMON}
varying vec2 p; uniform float t, T, style;
const vec2 C = vec2(${STAR_CENTER.cx.toFixed(1)}, ${STAR_CENTER.cy.toFixed(1)});
float ring(float r, float q, float speed, float w){
  float R = speed*(1.-exp(-1.9*q))/1.9; return q<0. ? 0. : exp(-pow((r-R)/(w+q*70.),2.))*exp(-q*2.1);
}
void main(){
  vec2 rel = p-C; float r = length(rel), a = atan(rel.y,rel.x);
  vec3 c = vec3(0.); float dark = 0.;
  float k = clamp(t/T,0.,1.); float q = t-T;
  float seam = smoothstep(3.1415,2.9,abs(a));
  float spoke = noise(a*7.+t*.9+30.)*noise(a*15.-t*1.3+90.)*seam + .12*(1.-seam);
  vec3 gold = vec3(1.,.74,.32), hot = vec3(1.,.95,.82);
  if (t < T) {
    if (style < .5) {
      // The room darkens into the hole; an accretion glow tightens round it.
      dark = .86*smoothstep(.12,.88,k);
      vec2 el = rel/vec2(1.,.42); float er = length(el), ea = atan(el.y,el.x);
      float R = mix(1500., 40., pow(k,1.6));
      float arms = pow(.5+.5*sin(ea*3. + log(er+30.)*5. + t*(5.+9.*k)), 3.);
      c += gold*arms*exp(-pow(er/R,2.))*.55*smoothstep(0.,.35,k)*(1.-smoothstep(.9,.93,k));
      c += hot*exp(-r/(20.+120.*k))*1.3*k*k*(1.-smoothstep(.885,.92,k));
      // One point of light left in the dark.
      float point = smoothstep(.90,.93,k);
      c += hot*point*(exp(-r/16.)*2.2 + exp(-abs(rel.y)/3.)*exp(-abs(rel.x)/(180.*(1.-k)*10.+30.))*1.2);
    } else if (style < 1.5) {
      dark = .5*smoothstep(0.,.8,k);
      // Beams race in along fixed directions, faster and denser.
      float n = 46.; float id = floor((a/6.2831+.5)*n); float f = fract((a/6.2831+.5)*n)-.5;
      float sp = .8+1.6*hash(id); float h = fract(t*sp*(.6+k)+hash(id+7.));
      float head = mix(2100.,150.,h*h);
      float beam = exp(-pow(f*(3.+r*.010),2.)*9.)*(r>head ? exp(-(r-head)/(260.+500.*k)) : 0.);
      c += mix(gold,hot,hash(id+3.))*beam*step(hash(id+floor(t*sp*(.6+k)+hash(id+7.))*3.), .25+.75*k)*1.5;
      // Light leaks out of the star, more and more.
      c += hot*spoke*exp(-r/(140.+900.*k*k*k))*4.5*k*k;
      c += hot*exp(-r/(60.+230.*k*k))*k*k*1.5;
    } else {
      dark = .62*smoothstep(.1,.5,k);
      c += gold*exp(-pow(r/(380.+120.*sin(t*4.)),2.))*.30*smoothstep(.15,.5,k)*(1.-smoothstep(.6,.85,k));
      c += hot*exp(-r/260.)*.8*smoothstep(.9,1.,k);
    }
  } else {
    float big = style < .5 ? 1.25 : style < 1.5 ? 1.15 : .85;
    dark = .25*exp(-q*1.6);
    c += hot*exp(-q*9.)*1.15*big;                                   // white-out
    c += hot*exp(-r/(700.*(1.-exp(-q*7.))+60.))*exp(-q*4.2)*1.8*big; // fireball
    c += mix(gold,hot,.5)*ring(r,q,4200.,26.)*1.5*big;              // shock front
    c += gold*ring(r,q-.13,3000.,46.)*1.0*big;
    c += vec3(1.,.5,.2)*ring(r,q-.3,2200.,70.)*.6*big;
    float sweep = exp(-q*.75);
    c += gold*spoke*exp(-r/(1500.*(1.-exp(-q*4.))+80.))*3.*sweep*big*mix(1., smoothstep(200.,620.,r), smoothstep(.2,.7,q));
    // Anamorphic flare across the whole wall.
    c += vec3(1.,.8,.5)*exp(-abs(rel.y)/(5.+26.*exp(-q*3.)))*exp(-abs(rel.x)/1500.)*1.6*exp(-q*2.4)*big;
  }
  float lum = clamp(max(c.r,max(c.g,c.b)),0.,1.);
  float alpha = max(dark, 0.); alpha = alpha + (1.-alpha)*lum*.75;
  gl_FragColor = vec4(min(c,vec3(1.)), alpha);
}`;

/** Rough outline of the star and letters on the 896×448 sample: leaves out ribbons and streaks. */
function onReward(x: number, y: number) {
  const star = y < 345 ? x > 285 && x < 615 : x > 385 && x < 515 && y < 398;
  const line1 = y > 105 && y <= 215 && x > 244 && x < 650;
  const line2 = y > 215 && y < 326 - (x - 177) * 0.07 && x > 177 && x < 690;
  return star || line1 || line2;
}

/** Picks spots on the +100 art to build it from, with their colours. */
function sampleReward(image: HTMLImageElement, rng: () => number) {
  const w = 896;
  const h = 448;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const spots: [number, number, number, number, number][] = [];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      // Gold and red are the star and the letters; blue is the room.
      if (r > 110 && r > b + 45 && onReward(x, y)) {
        spots.push([
          REWARD_RECT.left + (x / w) * REWARD_RECT.width,
          REWARD_RECT.top + (y / h) * REWARD_RECT.height,
          r / 255,
          g / 255,
          b / 255,
        ]);
      }
    }
  }
  return Array.from({ length: COUNT }, () => spots[Math.floor(rng() * spots.length)]);
}

export function LedRewardFx({
  style,
  from,
  scale,
}: {
  style: RewardStyle;
  /** Where the wishes are when they take off. */
  from: readonly Rect[];
  scale: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Fixed at take-off: this component is mounted once per reveal.
  const startRef = useRef({ style, from, scale });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) {
      return;
    }
    const start = startRef.current;
    const k = Math.min(1, start.scale * window.devicePixelRatio);
    canvas.width = Math.round(STAGE_WIDTH * k);
    canvas.height = Math.round(STAGE_HEIGHT * k);
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) {
      return;
    }
    const began = performance.now();
    const T = REWARD_STYLES[start.style].flyMs / 1000;
    const index = Object.keys(REWARD_STYLES).indexOf(start.style);
    let stopped = false;
    let raf = 0;

    void loadImage(event.ledRewardBurstSrc)
      .then((image) => {
        if (stopped || gl.isContextLost()) {
          return;
        }
        const rng = mulberry32(100);
        const spots = sampleReward(image, rng);
        const boxes = start.from.length
          ? start.from
          : [{ left: 0, top: 0, width: STAGE_WIDTH, height: STAGE_HEIGHT }];
        const data = new Float32Array(COUNT * 11);
        for (let i = 0; i < COUNT; i += 1) {
          const box = boxes[i % boxes.length];
          const spot = spots[i] ?? [STAR_CENTER.cx, STAR_CENTER.cy, 1, 0.8, 0.4];
          data.set(
            [
              box.left + rng() * box.width,
              box.top + rng() * box.height,
              ...spot,
              rng(),
              rng(),
              rng(),
              rng(),
            ],
            i * 11,
          );
        }
        const light = glProgram(gl, QUAD_VERT.replace("attribute", "precision highp float; attribute"), LIGHT_FRAG);
        const points = glProgram(gl, VERT, POINT_FRAG);
        const quad = glBuffer(gl, QUAD);
        const dots = glBuffer(gl, data);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.viewport(0, 0, canvas.width, canvas.height);

        const draw = () => {
          const t = (performance.now() - began) / 1000;
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          if (t > T + AFTER_S) {
            return;
          }
          gl.useProgram(light.program);
          glAttribs(gl, light.program, quad, [["aPos", 2]]);
          gl.uniform1f(light.u("t"), t);
          gl.uniform1f(light.u("T"), T);
          gl.uniform1f(light.u("style"), index);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          gl.useProgram(points.program);
          glAttribs(gl, points.program, dots, [
            ["aFrom", 2],
            ["aTo", 2],
            ["aCol", 3],
            ["aRnd", 4],
          ]);
          gl.uniform1f(points.u("t"), t);
          gl.uniform1f(points.u("T"), T);
          gl.uniform1f(points.u("style"), index);
          gl.uniform1f(points.u("px"), k);
          // Letters need solid grains to read; light needs soft ones.
          gl.uniform1f(points.u("soft"), start.style === "gold" && t < T ? Math.min(1, Math.max(0, (t - 2.4) / 1.6)) : 0);
          gl.drawArrays(gl.POINTS, 0, COUNT);
          raf = window.requestAnimationFrame(draw);
        };
        draw();
      })
      .catch((err) => console.error("LED reward:", err));

    return () => {
      stopped = true;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-40 h-full w-full" />;
}
