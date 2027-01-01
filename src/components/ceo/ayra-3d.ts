/**
 * AYRA in three dimensions. Her own portrait is laid over a surface shaped by the depth of her
 * face (nose forward, ears and hair back), so when she turns, her nose, cheeks and hair shift
 * against each other as a real head does. Her head turns on her neck; her shoulders follow less.
 * Expressions are the same patches the flat picture uses, read from one sheet.
 */

import type { AvatarFrame } from "@/lib/ceo/avatar/frame";

/** Each expression: where it sits on the portrait and where it is on the sheet (x, y, w, h). */
export const FACES = [
  {
    name: "smile",
    at: [0.347222, 0.4375, 0.298611, 0.101562],
    uv: [0.003906, 0.00432, 0.251953, 0.168467],
  },
  {
    name: "happy",
    at: [0.288194, 0.317383, 0.423611, 0.234375],
    uv: [0.259766, 0.00432, 0.357422, 0.388769],
  },
  {
    name: "thinking",
    at: [0.288194, 0.3125, 0.423611, 0.109375],
    uv: [0.621094, 0.00432, 0.357422, 0.181425],
  },
  {
    name: "left",
    at: [0.288194, 0.3125, 0.423611, 0.109375],
    uv: [0.003906, 0.397408, 0.357422, 0.181425],
  },
  {
    name: "right",
    at: [0.288194, 0.3125, 0.423611, 0.109375],
    uv: [0.365234, 0.397408, 0.357422, 0.181425],
  },
  {
    name: "down",
    at: [0.288194, 0.3125, 0.423611, 0.109375],
    uv: [0.003906, 0.583153, 0.357422, 0.181425],
  },
  {
    name: "calm",
    at: [0.288194, 0.3125, 0.423611, 0.109375],
    uv: [0.365234, 0.583153, 0.357422, 0.181425],
  },
  {
    name: "oh",
    at: [0.381944, 0.451497, 0.234375, 0.10026],
    uv: [0.726562, 0.583153, 0.197754, 0.166307],
  },
  {
    name: "ah",
    at: [0.381944, 0.451497, 0.234375, 0.10026],
    uv: [0.003906, 0.768898, 0.197754, 0.166307],
  },
  {
    name: "ee",
    at: [0.364583, 0.451497, 0.269097, 0.136719],
    uv: [0.205566, 0.768898, 0.227051, 0.226782],
  },
  {
    name: "closed",
    at: [0.308449, 0.336914, 0.385995, 0.078125],
    uv: [0.436523, 0.768898, 0.325684, 0.12959],
  },
] as const;
export type FaceName = (typeof FACES)[number]["name"];

export type Ayra3D = {
  draw: (frame: AvatarFrame, faces: readonly number[], listening: number, jaw: number) => void;
  dispose: () => void;
};

const N = FACES.length;
/** Where the mouth shapes start: her other expressions are laid under them. */
const MOUTHS = 7;
const CLOSED = N - 1;

// The new faces: eyes and brows, then mouth and cheeks, of each, as boxes on her portrait.
const EXPRESSIONS = ["laugh", "surprised", "sad", "angry", "smirk"] as const;
const crop = (x0: number, y0: number, x1: number, y1: number) => [
  (408 + x0 * (912 / 1024)) / 1728,
  (880 + y0 * (912 / 1024)) / 3072,
  ((x1 - x0) * (912 / 1024)) / 1728,
  ((y1 - y0) * (912 / 1024)) / 3072,
];
const E = EXPRESSIONS.length;
const EX_AT = EXPRESSIONS.flatMap(() => [...crop(130, 60, 894, 460), ...crop(170, 440, 850, 980)]);
const EX_UV = EXPRESSIONS.flatMap((_, i) => {
  const x = (i * 384 + 1) / 1920;
  return [x, 1 / 480, 382 / 1920, 200 / 480, x, 205 / 480, 340 / 1920, 270 / 480];
});

const VERT = `#version 300 es
in vec2 a_uv;
uniform sampler2D u_depth;
uniform vec3 u_rot;
uniform vec2 u_shift;
uniform float u_scale;
uniform float u_breath;
uniform float u_jaw;
uniform float u_shoulders;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  float d = texture(u_depth, a_uv).r;
  float relief = clamp((d - 0.35) / 0.55, 0.0, 1.0);
  // 1 on her head, easing to 0 below her neck.
  float head = smoothstep(0.66, 0.5, a_uv.y);
  float w = mix(0.3, 1.0, head);
  // Units of the portrait's height, y down, z towards the viewer.
  vec3 p = vec3((a_uv.x - 0.5) * 0.5625, a_uv.y - 0.5, (relief - 0.85) * 0.15 * mix(0.45, 1.0, head));
  // Breathing lifts and widens her chest a little; her head rides on it.
  float chest = smoothstep(0.56, 0.92, a_uv.y);
  p.x *= 1.0 + 0.007 * u_breath * chest;
  p.y -= 0.0035 * u_breath * (0.35 + chest);
  // Her jaw drops a little as her mouth opens: only between her lower lip and her chin.
  float jaw = smoothstep(0.488, 0.508, a_uv.y) * (1.0 - smoothstep(0.55, 0.578, a_uv.y))
    * (1.0 - smoothstep(0.07, 0.15, abs(a_uv.x - 0.496)));
  p.y += 0.0055 * u_jaw * jaw;
  // Her shoulders rise and fall on their own, apart from her head and neck.
  float shoulder = smoothstep(0.6, 0.74, a_uv.y) * smoothstep(0.1, 0.32, abs(a_uv.x - 0.5));
  p.y -= 0.004 * u_shoulders * shoulder;
  // She turns about the base of her neck.
  vec3 pivot = vec3(0.0, 0.1, -0.07);
  vec3 q = (p - pivot) * u_scale;
  float r = u_rot.z * w, a = u_rot.y * w, b = u_rot.x * w;
  q.xy = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r));
  q.yz = vec2(q.y * cos(a) - q.z * sin(a), q.y * sin(a) + q.z * cos(a));
  q.xz = vec2(q.x * cos(b) + q.z * sin(b), -q.x * sin(b) + q.z * cos(b));
  q += pivot;
  q.xy += u_shift * mix(0.5, 1.0, head);
  float k = 2.2 / (2.2 - q.z);
  gl_Position = vec4(q.x * k / 0.28125, -q.y * k / 0.5, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_portrait;
uniform sampler2D u_listening;
uniform sampler2D u_faces;
uniform float u_listen;
uniform vec4 u_at[${N}];
uniform vec4 u_uv[${N}];
uniform float u_on[${N}];
uniform sampler2D u_expr;
uniform vec4 u_exat[${E * 2}];
uniform vec4 u_exuv[${E * 2}];
uniform float u_exon[${E * 2}];
uniform vec2 u_wink;
uniform vec2 u_brow;
uniform vec2 u_corner;
uniform float u_cheek;
uniform float u_upper;
out vec4 color;
float spot(vec2 at, vec2 r) {
  vec2 d = (v_uv - at) / r;
  return exp(-dot(d, d));
}
void main() {
  // Brows, cheeks and mouth corners lift: each spot shows what lies a little below it.
  // Her brows lift from just above them down to her lashes and never further, so the sample can
  // not reach her eyes and stretch them.
  float brow = 0.006 * (u_brow.x * spot(vec2(0.395, 0.338), vec2(0.08, 0.022))
    + u_brow.y * spot(vec2(0.600, 0.338), vec2(0.08, 0.022)));
  float lift =
    min(brow, max(0.0, 0.354 - v_uv.y) * 0.6)
    + 0.007 * u_cheek * (spot(vec2(0.375, 0.432), vec2(0.07, 0.028))
      + spot(vec2(0.625, 0.432), vec2(0.07, 0.028)))
    + 0.008 * (u_corner.x * spot(vec2(0.432, 0.49), vec2(0.035, 0.017))
      + u_corner.y * spot(vec2(0.565, 0.49), vec2(0.035, 0.017)));
  vec2 p = v_uv + vec2(0.0, lift);
  vec3 c = texture(u_portrait, p).rgb;
  // Taken here, outside any branch: inside one, the patches get thin lines along their edges.
  vec2 dx = dFdx(v_uv);
  vec2 dy = dFdy(v_uv);
  if (u_listen > 0.003) c = mix(c, texture(u_listening, p).rgb, u_listen);
  for (int i = 0; i < ${MOUTHS}; i++) {
    float on = u_on[i];
    vec2 q = (p - u_at[i].xy) / u_at[i].zw;
    if (on < 0.003) continue;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
    vec2 k = u_uv[i].zw / u_at[i].zw;
    vec4 s = textureGrad(u_faces, u_uv[i].xy + q * u_uv[i].zw, dx * k, dy * k);
    c = mix(c, s.rgb, s.a * on);
  }
  for (int i = 0; i < ${E * 2}; i++) {
    if (u_exon[i] < 0.003) continue;
    vec2 q = (p - u_exat[i].xy) / u_exat[i].zw;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
    vec2 k = u_exuv[i].zw / u_exat[i].zw;
    vec4 s = textureGrad(u_expr, u_exuv[i].xy + q * u_exuv[i].zw, dx * k, dy * k);
    float on = u_exon[i];
    // Part-way, only the brows move: two half-drawn pairs of eyes would show as a ghost.
    if (i % 2 == 0) on = mix(on, smoothstep(0.5, 0.9, on), smoothstep(0.4, 0.52, q.y));
    c = mix(c, s.rgb, s.a * on);
  }
  for (int i = ${MOUTHS}; i < ${N}; i++) {
    float on = u_on[i];
    vec2 q = (p - u_at[i].xy) / u_at[i].zw;
    if (i == ${CLOSED}) {
      // One eye alone for a wink, and her brows stay as the expression has them.
      float left = smoothstep(0.56, 0.44, q.x);
      on = max(on, max(u_wink.x * left, u_wink.y * (1.0 - left)));
      on *= mix(1.0, smoothstep(0.12, 0.3, q.y), u_upper);
    }
    if (on < 0.003) continue;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) continue;
    vec2 k = u_uv[i].zw / u_at[i].zw;
    vec4 s = textureGrad(u_faces, u_uv[i].xy + q * u_uv[i].zw, dx * k, dy * k);
    c = mix(c, s.rgb, s.a * on);
  }
  // Her hair is white and clean, and her skin has a soft, fresh glow.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float hi = max(c.r, max(c.g, c.b));
  float sat = (hi - min(c.r, min(c.g, c.b))) / max(hi, 0.001);
  float warm = smoothstep(0.035, 0.11, c.r - c.b);
  float hair = smoothstep(0.26, 0.5, l) * (1.0 - smoothstep(0.14, 0.26, sat)) * (1.0 - warm);
  vec3 white = vec3(min(1.0, pow(l, 0.66) * 1.04)) * vec3(0.99, 0.998, 1.015);
  c = mix(c, white, hair * 0.85);
  c += (1.0 - c) * vec3(0.16, 0.13, 0.11) * warm * smoothstep(0.3, 0.65, l);
  color = vec4(c, 1.0);
}`;

const load = (src: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error(`image ${src}`));
    img.src = src;
  });

/** Sets her up on the canvas; gives null where the browser can't draw her this way. */
export async function createAyra3D(
  canvas: HTMLCanvasElement,
  art: { portrait: string; listening: string; faces: string; depth: string; expressions: string },
  lost: () => void,
): Promise<Ayra3D | null> {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!gl) return null;
  let images: HTMLImageElement[];
  try {
    images = await Promise.all(
      [art.portrait, art.listening, art.faces, art.depth, art.expressions].map(load),
    );
  } catch {
    return null;
  }
  const shader = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = shader(gl.VERTEX_SHADER, VERT);
  const fs = shader(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  // A fine grid, so the surface bends smoothly.
  const COLS = 96;
  const ROWS = 170;
  const uv = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
  for (let y = 0, i = 0; y <= ROWS; y++)
    for (let x = 0; x <= COLS; x++) {
      uv[i++] = x / COLS;
      uv[i++] = y / ROWS;
    }
  const idx = new Uint16Array(COLS * ROWS * 6);
  for (let y = 0, i = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const a = y * (COLS + 1) + x;
      const b = a + COLS + 1;
      idx.set([a, b, a + 1, a + 1, b, b + 1], i);
      i += 6;
    }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_uv");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  const textures = images.map((img, unit) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // The depth map stays smooth; her pictures get mipmaps so she is crisp at any size.
    if (unit === 3) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    else {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    return t;
  });
  const u = (name: string) => gl.getUniformLocation(prog, name);
  gl.uniform1i(u("u_portrait"), 0);
  gl.uniform1i(u("u_listening"), 1);
  gl.uniform1i(u("u_faces"), 2);
  gl.uniform1i(u("u_depth"), 3);
  gl.uniform4fv(u("u_at"), new Float32Array(FACES.flatMap((f) => [...f.at])));
  gl.uniform4fv(u("u_uv"), new Float32Array(FACES.flatMap((f) => [...f.uv])));
  gl.uniform1i(u("u_expr"), 4);
  gl.uniform4fv(u("u_exat"), new Float32Array(EX_AT));
  gl.uniform4fv(u("u_exuv"), new Float32Array(EX_UV));
  const uExOn = u("u_exon");
  const uWink = u("u_wink");
  const uBrow = u("u_brow");
  const uCorner = u("u_corner");
  const uCheek = u("u_cheek");
  const uUpper = u("u_upper");
  const exOn = new Float32Array(E * 2);
  const uRot = u("u_rot");
  const uShift = u("u_shift");
  const uScale = u("u_scale");
  const uBreath = u("u_breath");
  const uListen = u("u_listen");
  const uJaw = u("u_jaw");
  const uShoulders = u("u_shoulders");
  const uOn = u("u_on");
  const on = new Float32Array(N);
  const rad = Math.PI / 180;
  let gone = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    gone = true;
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    draw(frame, faces, listening, jaw) {
      // In 3D her head really turns, so it can turn further than the flat picture could tilt.
      const { head } = frame;
      if (gone) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      // Set up again on each draw: a second set-up on the same canvas may have run since.
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      textures.forEach((t, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3f(uRot, head.yaw * 1.7 * rad, head.pitch * 1.6 * rad, head.roll * 1.1 * rad);
      gl.uniform2f(uShift, (head.x / 100) * 0.5625, head.y / 100);
      gl.uniform1f(uScale, head.scale);
      gl.uniform1f(uBreath, frame.breath);
      gl.uniform1f(uJaw, jaw);
      gl.uniform1f(uShoulders, frame.shoulders);
      gl.uniform1f(uListen, listening);
      for (let i = 0; i < N; i++) on[i] = faces[i] ?? 0;
      const d = frame.detail;
      const clip = (v: number) => Math.min(1, Math.max(0, v));
      // Lips that are speaking take over from the expression's mouth.
      const talk = clip(1 - frame.open * 2.5 * (frame.viseme === "closed" ? 0 : 1));
      EXPRESSIONS.forEach((name, i) => {
        exOn[i * 2] = clip(d?.[`${name}Up`] ?? 0);
        // A half-drawn second mouth looks like a ghost, so a mouth arrives quickly or not at all.
        const mouth = clip((clip(d?.[`${name}Low`] ?? 0) - 0.3) / 0.3);
        // While she speaks, her mouth belongs to the words alone, so no grin flashes between them.
        exOn[i * 2 + 1] = frame.mode === "speaking" ? 0 : mouth;
      });
      const upper = clip(exOn.reduce((sum, v, i) => (i % 2 ? sum : sum + v), 0));
      const lower = clip(exOn.reduce((sum, v, i) => (i % 2 ? sum + v : sum), 0));
      const happy = d?.happy ?? 0;
      // Her earlier faces make way for the new ones where they cover the same place.
      FACES.forEach((face, i) => {
        const have = on[i] ?? 0;
        if (face.name === "smile")
          on[i] = Math.max(have, d?.smile ?? 0) * (1 - lower) * (1 - happy) * talk;
        else if (face.name === "happy") on[i] = Math.max(have, happy) * (1 - upper);
        else if (face.name === "thinking") on[i] = Math.max(have, d?.think ?? 0) * (1 - upper);
        else if (i < MOUTHS) on[i] = have * (1 - upper);
      });
      on[CLOSED] = Math.max(on[CLOSED] ?? 0, d?.shut ?? 0);
      gl.uniform1fv(uExOn, exOn);
      gl.uniform2f(uWink, clip(d?.winkL ?? 0), clip(d?.winkR ?? 0));
      gl.uniform2f(uBrow, d?.browL ?? 0, d?.browR ?? 0);
      gl.uniform2f(uCorner, d?.cornerL ?? 0, d?.cornerR ?? 0);
      gl.uniform1f(uCheek, d?.cheek ?? 0);
      gl.uniform1f(uUpper, upper);
      gl.uniform1fv(uOn, on);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gone = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const t of textures) gl.deleteTexture(t);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(prog);
    },
  };
}
