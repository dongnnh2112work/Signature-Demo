"use client";

import { useEffect, useRef, useState } from "react";
import { event } from "@/lib/event";
import {
  GLSL_COMMON,
  QUAD,
  QUAD_VERT,
  glAttribs,
  glBuffer,
  glProgram,
  glTexture,
  loadImage,
} from "@/lib/led/gl";
import { LIGHT_RECT, STAGE_HEIGHT, STAGE_WIDTH, STAR_CENTER } from "@/lib/led/stage";
import { mulberry32 } from "@/lib/signatures/layout";

/**
 * The living background, drawn from the designer's own art:
 * - ribbons ripple, and light runs along them;
 * - the gold streaks are made of comets that race in from both wings;
 * - thousands of sparks stream along the streaks and into the star;
 * - an aura of light grows around the star with its energy.
 *
 * Without WebGL the plain artwork underneath simply stays visible.
 */
const FRAG = `${GLSL_COMMON}
varying vec2 p;
uniform sampler2D uBg, uLight;
uniform float t, energy, boost, aura;
const vec2 C = vec2(${STAR_CENTER.cx.toFixed(1)}, ${STAR_CENTER.cy.toFixed(1)});

// A comet of light: d = distance left to the star, tail stretches behind it.
float comet(float d, float speed, float phase, float tail){
  float k = fract(t*speed + phase);
  float head = mix(2150., -500., k);
  float behind = d - head;
  return behind < 0. ? exp(behind*.03) : exp(-behind/tail);
}

void main(){
  vec2 rel = p - C;
  float d = abs(rel.x);

  // Ribbons ripple toward the star. The podium and the sky stay still.
  float wing = smoothstep(150., 900., d) * smoothstep(120., 330., p.y);
  float calm = 1. - smoothstep(700., 760., p.y) * (1. - smoothstep(690., 780., d));
  float sway = wing * calm;
  vec2 q = p;
  q.y += sway * (15.*sin(d*.0042 + t*1.15) + 7.*sin(d*.0107 + t*1.9 + 1.7*sign(rel.x)));
  q.x += sway * 7.*sin(p.y*.012 + t*.9);
  vec3 col = texture2D(uBg, q/STAGE).rgb;

  // A sheen slides along the cloth.
  float lum = dot(col, vec3(.35,.45,.2));
  float sheen = pow(.5+.5*sin(d*.0052 + p.y*.004 + t*1.5), 10.);
  col += col * sheen * sway * 1.1 * smoothstep(.08,.4,lum);

  // God rays fan out from the top, slowly.
  vec2 top = p - vec2(C.x, -160.);
  float a = atan(top.x, top.y);
  float rays = noise(a*9. + t*.22)*noise(a*17. - t*.31);
  col += vec3(.20,.36,1.) * rays * .55 * smoothstep(1.25,.1,abs(a)) * smoothstep(900.,80.,p.y);

  // Gold streaks: a dim line, with comets racing along it into the star.
  vec2 l = p;
  l.y += smoothstep(60.,700.,d) * (17.*sin(d*.0034 + t*1.5) + 8.*sin(d*.0091 + t*2.4));
  vec2 luv = (l - vec2(${LIGHT_RECT.left}.,${LIGHT_RECT.top}.))/vec2(${LIGHT_RECT.width}.,${LIGHT_RECT.height}.);
  vec4 light = luv.y > 0. && luv.y < 1. ? texture2D(uLight, luv) : vec4(0.);
  float side = rel.x > 0. ? .37 : 0.;
  float run = comet(d, .30, side, 420.) + comet(d, .30, side+.5, 300.) + .7*comet(d, .43, side+.21, 200.);
  float grain = noise(d*.022 + t*7.) * noise(d*.006 + t*2.6);
  float power = .30 + run*(1.15 + .5*energy) + grain*.75 + boost*.6;
  col = col*(1. - light.a*min(1.,power)*.55) + light.rgb*power;
  col += vec3(1.,.72,.3) * light.a * max(0., run-.55) * .55;

  vec3 glow = vec3(0.);
  // Aura around the star, wider and brighter as it fills.
  float r = length(rel);
  float ang = atan(rel.y, rel.x);
  float e = aura * (.12 + .88*energy) + boost*.9;
  float breathe = 1. + .07*sin(t*2.2);
  float reach = (230. + 330.*energy + 300.*boost) * breathe;
  float halo = exp(-pow(r/reach, 1.6));
  float spokes = noise(ang*5.1 + t*.35 + 40.)*noise(ang*8.9 - t*.5 + 80.);
  float seam = smoothstep(3.14159, 2.8, abs(ang));
  spokes = mix(.25, spokes, seam);
  float shine = spokes * exp(-r/(reach*1.15)) * 2.6;
  vec3 gold = mix(vec3(1.,.50,.08), vec3(1.,.80,.36), halo*halo);
  glow += gold * e * (halo*.60 + shine*(.25 + .55*energy));
  // Rings of energy leave the star.
  for (int i=0;i<3;i++){
    float k = fract(t*.28 + float(i)/3.);
    float rr = 330. + k*(260. + 1150.*energy);
    float ring = exp(-pow((r-rr)/(10.+46.*k), 2.));
    glow += gold * ring * (1.-k)*(1.-k) * e * .5;
  }
  // Gold over blue turns mauve: warm the room first, then screen the light on.
  float warm = min(1., dot(glow, vec3(.6)));
  col = mix(col, vec3(dot(col, vec3(.4,.4,.25)))*vec3(1.,.66,.28), warm*warm*.6);
  glow = min(glow, vec3(1.));
  col = col + glow*(1.-min(col, vec3(1.)));
  gl_FragColor = vec4(col, 1.);
}`;

/** Points travel along the streak's own curve (left wing; mirrored on the right). */
const PATH: [number, number][] = [
  [-240, 150],
  [0, 283],
  [220, 385],
  [470, 415],
  [690, 445],
  [870, 565],
  [1040, 675],
  [1210, 720],
  [1420, 705],
  [1650, 610],
  [STAR_CENTER.cx, STAR_CENTER.cy],
];

const VERT_POINTS = `${GLSL_COMMON}
attribute vec4 aSeed; attribute vec3 aKind;
uniform float t, energy, boost, px;
uniform vec2 path[${PATH.length}];
varying vec4 vCol;
vec2 at(float u){
  float f = clamp(u,0.,.9999)*${(PATH.length - 1).toFixed(1)}; int i = int(f); f = fract(f);
  vec2 a,b,c,d; b = path[i]; c = path[i+1];
  a = i>0 ? path[i-1] : b; d = i<${PATH.length - 2} ? path[i+2] : c;
  return .5*((2.*b)+(-a+c)*f+(2.*a-5.*b+4.*c-d)*f*f+(-a+3.*b-3.*c+d)*f*f*f);
}
void main(){
  vec2 s; float size, bright;
  if (aKind.x < .5) {
    // Streams: threads of sparks that weave around the streak, then dive in.
    float stream = aKind.y;
    float lag = aSeed.x*.16;
    float k = fract(t*(.16+.05*hash(stream)) + hash(stream+9.) - lag);
    float u = k;
    s = at(u);
    vec2 n = at(min(1.,u+.01)) - s; n = normalize(vec2(-n.y,n.x)+1e-4);
    float open = (1.-smoothstep(.72,1.,u));
    float weave = sin(u*(7.+5.*hash(stream+3.)) + t*1.3 + stream*2.1);
    s += n * open * (weave*(26.+70.*hash(stream+5.)) + (aSeed.y-.5)*(8.+60.*aSeed.x));
    bright = (1.-aSeed.x*.85) * smoothstep(0.,.05,u) * (1.-smoothstep(.93,1.,u));
    size = mix(9., 3., aSeed.x) * (.7+.8*aSeed.z);
    bright *= .55 + .7*energy + boost;
  } else {
    // Dust in depth: near motes are big, soft and fast.
    float z = aSeed.z;
    float k = fract(t*(.028+.06*z*z) + aSeed.x);
    float ang = aSeed.y*6.2831 + k*.9;
    float r = mix(2100., 260., k);
    s = vec2(${STAR_CENTER.cx.toFixed(1)},${STAR_CENTER.cy.toFixed(1)}) + vec2(cos(ang)*r, sin(ang)*r*.42 + 60.*sin(t*.5+aSeed.w*9.));
    size = mix(5., 34., z*z*z);
    float tw = .55+.45*sin(t*(1.5+3.*aSeed.w)+aSeed.x*40.);
    bright = tw*mix(.75,.22,z)*sin(k*3.14159);
  }
  if (aKind.z > .5) s.x = STAGE.x - s.x;
  gl_Position = toClip(s);
  gl_PointSize = max(1.5, size*px*2.2);
  vCol = vec4(mix(vec3(1.,.58,.16), vec3(1.,.93,.7), aSeed.w), bright);
}`;

const FRAG_POINTS = `precision mediump float; varying vec4 vCol;
void main(){ float r = length(gl_PointCoord-.5)*2.; float g = exp(-r*r*5.) + .7*exp(-r*r*40.);
 gl_FragColor = vec4(vCol.rgb*vCol.a*g*(1.-smoothstep(.8,1.,r)), 1.); }`;

const STREAMS = 22;
const PER_STREAM = 150;
const DUST = 260;

function pointData() {
  const rng = mulberry32(2027);
  const out: number[] = [];
  for (let s = 0; s < STREAMS; s += 1) {
    for (let i = 0; i < PER_STREAM; i += 1) {
      out.push(i / PER_STREAM, rng(), rng(), rng(), 0, s, s % 2);
    }
  }
  for (let i = 0; i < DUST; i += 1) {
    out.push(rng(), rng(), rng(), rng(), 1, 0, 0);
  }
  return new Float32Array(out);
}

export type BackdropLook = {
  /** Star energy, 0 to 1. */
  energy: number;
  /** Aura strength: 0 hides it (QR frame), 1 shows it. */
  aura: number;
  /** Extra power while the star charges or the reward is up. */
  boost: number;
};

export function LedBackdrop({ look, scale }: { look: BackdropLook; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef(look);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    lookRef.current = look;
  }, [look]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || scale <= 0) {
      return;
    }
    const k = Math.min(1, scale * window.devicePixelRatio);
    canvas.width = Math.round(STAGE_WIDTH * k);
    canvas.height = Math.round(STAGE_HEIGHT * k);
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) {
      return;
    }
    let stopped = false;
    let raf = 0;
    const onLost = (e: Event) => {
      e.preventDefault();
      setReady(false);
    };
    const onRestored = () => setAttempt((n) => n + 1);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    void Promise.all([loadImage(event.ledBackgroundSrc), loadImage(event.ledLightSrc)])
      .then(([bg, light]) => {
        if (stopped || gl.isContextLost()) {
          return;
        }
        const scene = glProgram(gl, QUAD_VERT.replace("attribute", "precision highp float; attribute"), FRAG);
        const points = glProgram(gl, VERT_POINTS, FRAG_POINTS);
        const quad = glBuffer(gl, QUAD);
        const data = pointData();
        const dots = glBuffer(gl, data);
        const textures = [glTexture(gl, bg), glTexture(gl, light)];
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const now = { ...lookRef.current };
        let time = 20;
        let last = performance.now();

        const draw = () => {
          const at = performance.now();
          const dt = Math.min(0.05, (at - last) / 1000);
          last = at;
          for (const key of ["energy", "aura", "boost"] as const) {
            now[key] += (lookRef.current[key] - now[key]) * (1 - Math.exp(-dt * 2.6));
          }
          // The whole scene runs faster as the star charges.
          if (!still) time += dt * (1 + 0.5 * now.energy + 0.9 * now.boost);

          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.disable(gl.BLEND);
          gl.useProgram(scene.program);
          glAttribs(gl, scene.program, quad, [["aPos", 2]]);
          textures.forEach((texture, i) => {
            gl.activeTexture(gl.TEXTURE0 + i);
            gl.bindTexture(gl.TEXTURE_2D, texture);
          });
          gl.uniform1i(scene.u("uBg"), 0);
          gl.uniform1i(scene.u("uLight"), 1);
          gl.uniform1f(scene.u("t"), time);
          gl.uniform1f(scene.u("energy"), now.energy);
          gl.uniform1f(scene.u("aura"), now.aura);
          gl.uniform1f(scene.u("boost"), now.boost);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.useProgram(points.program);
          glAttribs(gl, points.program, dots, [
            ["aSeed", 4],
            ["aKind", 3],
          ]);
          gl.uniform1f(points.u("t"), time);
          gl.uniform1f(points.u("energy"), now.energy);
          gl.uniform1f(points.u("boost"), now.boost);
          gl.uniform1f(points.u("px"), k);
          gl.uniform2fv(points.u("path"), new Float32Array(PATH.flat()));
          gl.drawArrays(gl.POINTS, 0, data.length / 7);
          if (!still) raf = window.requestAnimationFrame(draw);
        };
        draw();
        setReady(true);
      })
      .catch((err) => console.error("LED backdrop:", err));

    return () => {
      stopped = true;
      window.cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [scale, attempt]);

  return (
    <canvas
      ref={ref}
      data-led-backdrop={ready ? "live" : "still"}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity: ready ? 1 : 0, transition: "opacity 0.6s ease" }}
    />
  );
}
