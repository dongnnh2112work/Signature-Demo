/** Small WebGL helpers shared by the LED backdrop and the reward effect. */
import { STAGE_HEIGHT, STAGE_WIDTH } from "./stage.ts";

export function glProgram(gl: WebGLRenderingContext, vert: string, frag: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    u(name: string) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name) ?? null;
    },
  };
}

export function glBuffer(gl: WebGLRenderingContext, data: Float32Array) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

/** Binds one interleaved float buffer to named attributes. */
export function glAttribs(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  buffer: WebGLBuffer | null,
  layout: [name: string, size: number][],
) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = layout.reduce((n, [, size]) => n + size, 0) * 4;
  let offset = 0;
  for (const [name, size] of layout) {
    const at = gl.getAttribLocation(program, name);
    if (at >= 0) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
    }
    offset += size * 4;
  }
}

export function glTexture(gl: WebGLRenderingContext, image: HTMLImageElement) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return texture;
}

export async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Full-stage triangle pair, in clip space. */
export const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);

/** Vertex shader for QUAD: `p` is the position in stage pixels. */
export const QUAD_VERT = `
attribute vec2 aPos; varying vec2 p;
void main(){ p = vec2(aPos.x*.5+.5, .5-aPos.y*.5)*vec2(${STAGE_WIDTH}.,${STAGE_HEIGHT}.); gl_Position = vec4(aPos,0.,1.); }`;

/** GLSL: stage pixels to clip space, plus value noise. */
export const GLSL_COMMON = `
precision highp float;
const vec2 STAGE = vec2(${STAGE_WIDTH}.,${STAGE_HEIGHT}.);
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float noise(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(hash(i),hash(i+1.),f); }
vec4 toClip(vec2 s){ return vec4(s.x/STAGE.x*2.-1., 1.-s.y/STAGE.y*2., 0., 1.); }
`;
