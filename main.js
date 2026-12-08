"use strict";

import { HomeAloneEnvironment } from "./environment.js";
import { CameraController } from "./camera.js";

const canvas = document.getElementById("glcanvas");
const gl = canvas.getContext("webgl");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener("resize", resize);
resize();

gl.enable(gl.DEPTH_TEST);

// Shader sementara (nantinya diganti shader ADS + Shadow milik Anggota 1)
const vs = `
attribute vec3 aPos, aNor;
uniform mat4 uModel, uVP;
varying vec3 vN;
void main() {
  vN = aNor;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}`;

const fs = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
varying vec3 vN;
void main() {
  vec3 n = normalize(vN);
  float d1 = max(dot(n, normalize(vec3(0.4, 0.9, 0.6))), 0.0);
  float d2 = max(dot(n, normalize(vec3(-0.6, 0.3, -0.5))), 0.0);
  float light = 0.28 + d1 * 0.65 + d2 * 0.25;
  gl_FragColor = vec4(uColor * light, uAlpha);
}`;

const mkS = (t, s) => {
  const sh = gl.createShader(t);
  gl.shaderSource(sh, s);
  gl.compileShader(sh);
  return sh;
};
const prog = gl.createProgram();
gl.attachShader(prog, mkS(gl.VERTEX_SHADER, vs));
gl.attachShader(prog, mkS(gl.FRAGMENT_SHADER, fs));
gl.linkProgram(prog);
gl.useProgram(prog);

const aPos = gl.getAttribLocation(prog, "aPos");
const aNor = gl.getAttribLocation(prog, "aNor");
gl.enableVertexAttribArray(aPos);
gl.enableVertexAttribArray(aNor);

const U = {
  uModel: gl.getUniformLocation(prog, "uModel"),
  uVP: gl.getUniformLocation(prog, "uVP"),
  uColor: gl.getUniformLocation(prog, "uColor"),
  uAlpha: gl.getUniformLocation(prog, "uAlpha"),
};

const env = new HomeAloneEnvironment(gl, U, aPos, aNor);
const cam = new CameraController(canvas);

// Hubungkan tombol klik di HUD
document.getElementById("btn-free").onclick = () => cam.setMode("FREE");
document.getElementById("btn-orbit").onclick = () => cam.setMode("ORBIT");
document.getElementById("btn-cinema").onclick = () => { cam.cinemaTime = 0; cam.setMode("CINEMA"); };

const hudMode = document.getElementById("hud-mode");
const hudPos = document.getElementById("hud-pos");
const hudCol = document.getElementById("hud-col");
const hudShot = document.getElementById("hud-shot");

let lastTime = performance.now();

function render(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  cam.update(dt);
  const { vp, eye } = cam.getMatrices();

  // Update tampilan HUD
  hudMode.textContent = cam.mode;
  hudPos.textContent = `${eye[0].toFixed(1)}, ${eye[1].toFixed(1)}, ${eye[2].toFixed(1)}`;
  hudCol.textContent = cam.collisionInfo;
  hudCol.className = cam.isColliding ? "colliding" : "safe";
  hudShot.textContent = cam.cinemaShotLabel;

  document.getElementById("btn-free").classList.toggle("active", cam.mode === "FREE");
  document.getElementById("btn-orbit").classList.toggle("active", cam.mode === "ORBIT");
  document.getElementById("btn-cinema").classList.toggle("active", cam.mode === "CINEMA");

  gl.clearColor(0.07, 0.09, 0.14, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix4fv(U.uVP, false, vp);

  env.drawOpaque();
  env.drawTransparent();

  requestAnimationFrame(render);
}
requestAnimationFrame(render);