/** Three glass sheets in perspective, lit by a lamp. Plain WebGL 2, so no 3D library is downloaded. */

import { drawSheets } from './sheets';

const VERTEX = `#version 300 es
in vec2 corner;
uniform mat4 matrix;
out vec2 uv;
void main() {
  uv = corner + 0.5;
  gl_Position = matrix * vec4(corner * vec2(1.6, 1.0), 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D mask;
uniform vec2 lamp;      // in drawing buffer pixels
uniform float reach;    // radius of the light, in the same pixels
uniform float glass;    // how solid the sheet is
uniform float fade;
uniform vec3 inkColor;
uniform vec3 glassColor;
uniform vec3 accent;
out vec4 color;
void main() {
  // Distance to a rounded rectangle gives soft corners and the bright rim.
  vec2 q = abs((uv - 0.5) * vec2(1.6, 1.0)) - vec2(0.74, 0.44);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06;
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  float rim = inside * smoothstep(-0.006 - aa, -0.002, d);

  vec2 away = (gl_FragCoord.xy - lamp) / reach;
  float light = exp(-dot(away, away));
  vec2 m = texture(mask, uv).rg;

  float pane = glass * (0.7 + 0.9 * light);
  float ink = m.r * (0.32 + 0.5 * light);
  float edge = rim * (0.22 + 0.6 * light);
  float glow = m.g * (0.16 + 1.0 * light);
  vec3 lit = glassColor * pane + inkColor * (ink + edge) + accent * (glow + 0.05 * light * inside);
  float alpha = clamp(pane + ink + edge + glow, 0.0, 1.0);
  color = vec4(min(lit, vec3(alpha)), alpha) * inside * fade; // premultiplied
}`;

const THEMES = {
  dark: { ink: [0.86, 0.95, 0.94], glass: [0.62, 0.82, 0.82], accent: [1, 0.596, 0.22], solid: 0.07 },
  light: { ink: [0.1, 0.2, 0.2], glass: [1, 1, 1], accent: [0.85, 0.38, 0.02], solid: 0.4 },
};

export interface Frame {
  /** Lamp position, 0 to 1 from the top left of the canvas. */
  lampX: number;
  lampY: number;
  /** How far apart the sheets are. 0 is stacked, 1 is resting, more is pulled apart. */
  lift: number;
  /** Small turn that follows the pointer, about -1 to 1. */
  turnX: number;
  turnY: number;
  fade: number;
  theme: keyof typeof THEMES;
}

type Matrix = number[]; // column-major

const multiply = (a: Matrix, b: Matrix): Matrix =>
  Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[(i % 4) + k * 4] * b[Math.floor(i / 4) * 4 + k], 0));

function rotation(axis: 'x' | 'y' | 'z', angle: number): Matrix {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  if (axis === 'x') return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  if (axis === 'y') return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

const move = (x: number, y: number, z: number): Matrix => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const scale = (k: number): Matrix => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1];

function perspective(aspect: number): Matrix {
  const [near, far, f] = [0.1, 20, 1 / Math.tan(Math.PI / 9)];
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader error');
  return shader;
}

/** Throws when WebGL 2 is not available, so the caller can show the fallback. */
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) throw new Error('WebGL 2 is not available');

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Link error');
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const textures = drawSheets().map((source) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return texture;
  });

  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniform = {
    matrix: at('matrix'), lamp: at('lamp'), reach: at('reach'), glass: at('glass'), fade: at('fade'),
    ink: at('inkColor'), glassColor: at('glassColor'), accent: at('accent'),
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  return {
    draw(frame: Frame) {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);

      const aspect = width / height;
      const narrow = aspect < 1;
      const theme = THEMES[frame.theme];
      gl.uniform2f(uniform.lamp, frame.lampX * width, (1 - frame.lampY) * height);
      gl.uniform1f(uniform.reach, Math.max(height * 0.34, width * 0.2));
      gl.uniform1f(uniform.fade, frame.fade);
      gl.uniform3fv(uniform.ink, theme.ink);
      gl.uniform3fv(uniform.glassColor, theme.glass);
      gl.uniform3fv(uniform.accent, theme.accent);

      // Off to the right on wide screens, across the top on phones.
      const place = narrow ? move(0.12, 0.52, -3.2) : move(aspect * 0.42, 0.06, -3.2);
      const turn = multiply(
        multiply(rotation('y', -0.5 + frame.turnX * 0.1), rotation('x', -0.34 + frame.turnY * 0.08)),
        rotation('z', 0.14),
      );
      const model = multiply(multiply(place, turn), scale(narrow ? 0.72 : Math.min(1.3, aspect * 0.78)));
      const camera = multiply(perspective(aspect), model);
      textures.forEach((texture, n) => {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniformMatrix4fv(uniform.matrix, false, multiply(camera, move(0, 0, (n - 0.6) * 0.24 * frame.lift)));
        gl.uniform1f(uniform.glass, n === 0 ? theme.solid * 1.6 : theme.solid * 0.5);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
    },
    destroy() {
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteBuffer(corners);
      gl.deleteProgram(program);
    },
  };
}
