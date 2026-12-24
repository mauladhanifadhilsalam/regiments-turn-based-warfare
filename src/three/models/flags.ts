import * as THREE from 'three';
import { Faction } from '../../game/types';

const ROMAN: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const toRoman = (n: number) => {
  let out = '';
  for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; }
  return out || 'I';
};

/** Shared time uniform so every flag waves with one update. */
export const flagUniforms = { uTime: { value: 0 } };

/** A heraldic eagle about (x, y), `s` tall: one head for Prussia, two for Russia, crowned in gold. */
const eagle = (g: CanvasRenderingContext2D, x: number, y: number, s: number, heads: 1 | 2, ink = '#1c1a1a') => {
  g.save();
  g.translate(x, y); g.scale(s, s);
  g.fillStyle = ink; g.strokeStyle = ink; g.lineCap = 'round';
  // Wings: a raised shoulder with five feathers fanned out below it.
  for (const k of [-1, 1]) {
    g.lineWidth = 0.085;
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.36;
      g.beginPath(); g.moveTo(k * 0.12, -0.12); g.quadraticCurveTo(k * 0.34, -0.36 + i * 0.05, k * (0.16 + Math.cos(a) * 0.36), -0.1 + Math.sin(a) * 0.4); g.stroke();
    }
    // Legs.
    g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(k * 0.06, 0.16); g.lineTo(k * 0.2, 0.32); g.stroke();
  }
  g.beginPath(); g.ellipse(0, 0, 0.135, 0.25, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-0.05, 0.18); g.lineTo(-0.16, 0.47); g.lineTo(0, 0.42); g.lineTo(0.16, 0.47); g.lineTo(0.05, 0.18); g.closePath(); g.fill(); // tail
  for (const k of heads === 2 ? [-1, 1] : [1]) {
    const hx = heads === 2 ? k * 0.105 : 0.01;
    g.lineWidth = 0.1;
    g.beginPath(); g.moveTo(0, -0.16); g.quadraticCurveTo(hx * 0.3, -0.28, hx, -0.35); g.stroke();
    g.beginPath(); g.arc(hx, -0.365, 0.066, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(hx + k * 0.04, -0.41); g.lineTo(hx + k * 0.16, -0.35); g.lineTo(hx + k * 0.04, -0.33); g.closePath(); g.fill(); // beak
  }
  g.fillStyle = '#d9b44a';
  const crown = (cx: number, cy: number, w: number) => { g.beginPath(); g.moveTo(cx - w, cy - w); g.lineTo(cx - w * 0.5, cy - w * 0.35); g.lineTo(cx, cy - w * 1.3); g.lineTo(cx + w * 0.5, cy - w * 0.35); g.lineTo(cx + w, cy - w); g.lineTo(cx + w * 0.8, cy + w * 0.5); g.lineTo(cx - w * 0.8, cy + w * 0.5); g.closePath(); g.fill(); };
  crown(heads === 2 ? 0 : 0.01, -0.47, 0.085);
  g.restore();
};

/** Laurel branches curling round a medallion. */
const laurel = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  for (const k of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = Math.PI / 2 - k * (0.22 + i * 0.29);
    g.beginPath(); g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 3.6, 1.7, a + k * 1.05, 0, Math.PI * 2); g.fill();
  }
};

/** Four arms widening from the centre to the edges of a flag. */
const flaredCross = (g: CanvasRenderingContext2D, w: number, h: number, inner: number, outer: number, color: string) => {
  g.fillStyle = color;
  const cx = w / 2, cy = h / 2, o = outer * (h / w);
  g.beginPath(); g.moveTo(cx - inner, cy); g.lineTo(cx - outer, 0); g.lineTo(cx + outer, 0); g.lineTo(cx + inner, cy); g.lineTo(cx + outer, h); g.lineTo(cx - outer, h); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx, cy - inner); g.lineTo(0, cy - o - 4); g.lineTo(0, cy + o + 4); g.lineTo(cx, cy + inner); g.lineTo(w, cy + o + 4); g.lineTo(w, cy - o - 4); g.closePath(); g.fill();
};

/** The metal of each army's borders and fringes. */
const FRINGE: Record<Faction, string> = { british: '#d9b44a', french: '#d9b44a', prussian: '#c9ccd1', russian: '#d9b44a' };

/**
 * Regimental colours drawn on a canvas: British colours with a union canton, French
 * 1804-pattern lozenge colours, white Prussian colours with the King's eagle, or Russian
 * 1803-pattern colours with the double-headed eagle on an orange medallion.
 * The field uses the regiment's own `standardColor` from the game state.
 */
export const makeFlagTexture = (nation: Faction, field: string, number: number, guidon = false) => {
  const w = 128, h = 88;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = field;
  g.fillRect(0, 0, w, h);
  if (nation === 'british') {
    const cw = 56, ch = 40;
    g.save();
    g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
    g.fillStyle = '#1b2a5e'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = '#f2f0ea'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(cw, ch); g.moveTo(cw, 0); g.lineTo(0, ch); g.stroke();
    g.strokeStyle = '#c8102e'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(cw, ch); g.moveTo(cw, 0); g.lineTo(0, ch); g.stroke();
    g.fillStyle = '#f2f0ea'; g.fillRect(cw / 2 - 7, 0, 14, ch); g.fillRect(0, ch / 2 - 7, cw, 14);
    g.fillStyle = '#c8102e'; g.fillRect(cw / 2 - 4, 0, 8, ch); g.fillRect(0, ch / 2 - 4, cw, 8);
    g.restore();
    g.strokeStyle = '#d9b44a'; g.lineWidth = 4;
    g.beginPath(); g.arc(86, 50, 20, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d9b44a';
    g.font = 'bold 20px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(toRoman(number), 86, 51);
  } else if (nation === 'prussian') {
    // White silk with a flame of the regiment's own colour from each corner, and the King's eagle in green laurel.
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h);
    g.fillStyle = field;
    for (const sx of [0, w]) for (const sy of [0, h]) {
      const dx = sx ? -1 : 1, dy = sy ? -1 : 1;
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + dx * 27, sy); g.lineTo(w / 2, h / 2); g.lineTo(sx, sy + dy * 19); g.closePath(); g.fill();
    }
    g.fillStyle = '#f2f0ea'; g.beginPath(); g.ellipse(w / 2, h / 2, 33, 31, 0, 0, Math.PI * 2); g.fill();
    laurel(g, w / 2, h / 2, 29, '#5f7f45');
    eagle(g, w / 2, h / 2 + 2, 50, 1);
  } else if (nation === 'russian') {
    // White corners, a cross in the regiment's own colour, and the Emperor's eagle.
    g.fillStyle = '#efece2'; g.fillRect(0, 0, w, h);
    flaredCross(g, w, h, 8, 30, field);
    g.fillStyle = '#d98a2b'; g.beginPath(); g.ellipse(w / 2, h / 2, 25, 24, 0, 0, Math.PI * 2); g.fill();
    laurel(g, w / 2, h / 2, 23, '#f0d27a');
    eagle(g, w / 2, h / 2 + 1, 37, 2);
    for (const [cx, cy] of [[17, 15], [w - 17, 15], [17, h - 15], [w - 17, h - 15]]) laurel(g, cx, cy, 6.5, '#b8922e');
  } else {
    g.fillStyle = '#f4f1e8';
    g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w - 6, h / 2); g.lineTo(w / 2, h - 4); g.lineTo(6, h / 2); g.closePath(); g.fill();
    g.fillStyle = '#1f3a8f';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 0); g.lineTo(0, 18); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(w, h); g.lineTo(w - 26, h); g.lineTo(w, h - 18); g.closePath(); g.fill();
    g.fillStyle = '#c8102e';
    g.beginPath(); g.moveTo(w, 0); g.lineTo(w - 26, 0); g.lineTo(w, 18); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, h); g.lineTo(26, h); g.lineTo(0, h - 18); g.closePath(); g.fill();
    g.fillStyle = '#b8922e';
    g.font = 'bold 26px Georgia, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${number}e`, w / 2, h / 2 + 1);
  }
  g.strokeStyle = FRINGE[nation];
  g.lineWidth = 5;
  g.strokeRect(2.5, 2.5, w - 5, h - 5);
  if (guidon) {
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(w + 1, 10); g.lineTo(w * 0.68, h / 2); g.lineTo(w + 1, h - 10); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

const FLAG_SHADER_HEAD = /* glsl */ `
  uniform float uTime;
  uniform float uFlagW;
  vec3 flagDisp(vec3 p) {
    float fx = clamp(p.x / uFlagW, 0.0, 1.0);
    float ph = modelMatrix[3][0] * 2.3 + modelMatrix[3][2] * 1.7;
    float w = sin(p.x * 15.0 - uTime * 6.5 + ph) * 0.6 + sin(p.x * 27.0 - uTime * 10.0 + p.y * 12.0 + ph) * 0.25;
    return vec3(0.0, -fx * fx * uFlagW * 0.09, w * 0.11 * uFlagW * fx);
  }
`;

export const makeFlagMesh = (tex: THREE.Texture, width: number, height: number, guidon = false) => {
  const geo = new THREE.PlaneGeometry(width, height, 14, 6);
  geo.translate(width / 2, -height / 2, 0);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    side: THREE.DoubleSide,
    roughness: 0.85,
    alphaTest: guidon ? 0.5 : 0,
    transparent: false,
  });
  const flagW = { value: width };
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = flagUniforms.uTime;
    shader.uniforms.uFlagW = flagW;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FLAG_SHADER_HEAD}`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 fp0 = position + flagDisp(position);
        vec3 fpx = position + vec3(0.01, 0.0, 0.0); fpx += flagDisp(fpx);
        vec3 fpy = position + vec3(0.0, 0.01, 0.0); fpy += flagDisp(fpy);
        vec3 objectNormal = normalize(cross(fpx - fp0, fpy - fp0));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif
      `)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += flagDisp(position);');
  };
  mat.customProgramCacheKey = () => (guidon ? 'flag-guidon' : 'flag');
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
};

export const disposeFlagMesh = (m: THREE.Mesh) => {
  m.geometry.dispose();
  const mat = m.material as THREE.MeshStandardMaterial;
  mat.map?.dispose();
  mat.dispose();
};

/** Plain ownership banners for command centres, depots and the capture point (null = unclaimed). */
export const makeBannerTexture = (nation: Faction | null) => {
  const w = 128, h = 84;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  if (nation === 'british') {
    g.fillStyle = '#22408a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2f0ea'; g.lineWidth = 12;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
    g.fillStyle = '#f2f0ea'; g.fillRect(w / 2 - 10, 0, 20, h); g.fillRect(0, h / 2 - 10, w, 20);
    g.fillStyle = '#c8102e'; g.fillRect(w / 2 - 5, 0, 10, h); g.fillRect(0, h / 2 - 5, w, 10);
  } else if (nation === 'french') {
    g.fillStyle = '#1f3a8f'; g.fillRect(0, 0, w / 3, h);
    g.fillStyle = '#f4f1e8'; g.fillRect(w / 3, 0, w / 3, h);
    g.fillStyle = '#c8102e'; g.fillRect((2 * w) / 3, 0, w / 3 + 1, h);
    g.fillStyle = '#b8922e';
    g.beginPath(); g.arc(w / 2, h / 2, 13, 0, Math.PI * 2); g.fill();
  } else if (nation === 'prussian') {
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#222226'; g.fillRect(0, 0, w, 13); g.fillRect(0, h - 13, w, 13);
    eagle(g, w / 2, h / 2 + 1, 52, 1);
  } else if (nation === 'russian') {
    // The Emperor's standard: a black double-headed eagle on gold.
    g.fillStyle = '#e0b03a'; g.fillRect(0, 0, w, h);
    eagle(g, w / 2, h / 2 + 2, 68, 2);
    g.fillStyle = '#b22f26'; g.beginPath(); g.ellipse(w / 2, h / 2 + 2, 6, 8, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = '#e9e5d9'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#9b968a'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  }
  if (nation) {
    g.strokeStyle = nation === 'russian' ? '#222226' : FRINGE[nation]; g.lineWidth = 5; g.strokeRect(2.5, 2.5, w - 5, h - 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};
