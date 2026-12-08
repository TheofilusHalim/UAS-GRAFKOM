"use strict";

import { ENV_BOUNDS } from "./environment.js";

/* =====================================================================
   CAMERA.JS - Sistem Kamera Lengkap & Cinematography Adegan Home Alone
   ===================================================================== */

const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vnorm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Fungsi interpolasi halus untuk gerakan kamera sinematik
const lerp = (a, b, t) => a + (b - a) * t;
const vlerp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const smooth = (t) => t * t * (3 - 2 * t);

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

function lookAt(eye, target, up) {
  const z = vnorm(vsub(eye, target));
  const x = vnorm(vcross(up, z));
  const y = vcross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -vdot(x, eye), -vdot(y, eye), -vdot(z, eye), 1,
  ]);
}

function mulMat4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}

export class CameraController {
  constructor(canvas) {
    this.canvas = canvas;
    this.mode = "FREE";

    // Posisi & Orientasi Mode FREE / TILT
    this.eye = [0.6, 2.2, 5.2];
    this.yaw = 0.08;
    this.pitch = -0.05;
    this.roll = 0.0;
    this.fov = 55; // Derajat (bisa ikut mengecil saat dramatic zoom di Cinema)

    // Parameter Mode ORBIT ROTATE
    this.orbitTarget = [0.0, 1.8, -2.5];
    this.orbitRadius = 6.8;
    this.orbitTheta = 0.35;
    this.orbitPhi = 1.22;

    this.isColliding = false;
    this.collisionInfo = "Aman";

    // Waktu & Label Shot untuk Mode CINEMATOGRAPHY
    this.cinemaTime = 0;
    this.cinemaShotLabel = "-";

    this.keys = {};
    this.isDragging = false;
    this.lastMouse = [0, 0];

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;

      if (k === "1") this.setMode("FREE");
      if (k === "2") this.setMode("ORBIT");
      if (k === "3") {
        this.cinemaTime = 0;
        this.setMode("CINEMA");
      }
      if (k === "r") this.roll = 0;
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });

    this.canvas.addEventListener("mousedown", (e) => {
      this.isDragging = true;
      this.lastMouse = [e.clientX, e.clientY];
    });

    window.addEventListener("mouseup", () => {
      this.isDragging = false;
    });

    window.addEventListener("mousemove", (e) => {
      if (!this.isDragging || this.mode === "CINEMA") return;
      const dx = e.clientX - this.lastMouse[0];
      const dy = e.clientY - this.lastMouse[1];
      this.lastMouse = [e.clientX, e.clientY];

      const sens = 0.005;
      if (this.mode === "FREE") {
        this.yaw -= dx * sens;
        this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * sens));
      } else if (this.mode === "ORBIT") {
        this.orbitTheta -= dx * sens;
        this.orbitPhi = Math.max(0.25, Math.min(1.52, this.orbitPhi - dy * sens));
      }
    });

    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (this.mode === "CINEMA") return;

      const delta = Math.sign(e.deltaY) * 0.5;
      if (this.mode === "ORBIT") {
        this.orbitRadius = Math.max(2.2, Math.min(11.0, this.orbitRadius + delta));
      } else {
        const fwd = this._getForwardVector();
        this.eye = vsub(this.eye, vmul(fwd, delta));
        this.applyCollision();
      }
    }, { passive: false });
  }

  setMode(newMode) {
    this.mode = newMode;
    this.fov = 55;
    if (newMode !== "CINEMA") {
      this.cinemaShotLabel = "-";
      this.roll = 0;
    }
  }

  _getForwardVector() {
    return [
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    ];
  }

  /* -------------------------------------------------------------------
     FITUR COLLISION: Anti tembus dinding rumah, pagar, salju, & tangga teras
     ------------------------------------------------------------------- */
  applyCollision() {
    const margin = 0.45;
    let hit = false;
    let reason = [];

    const minX = ENV_BOUNDS.minX + margin;
    const maxX = ENV_BOUNDS.maxX - margin;
    if (this.eye[0] < minX) { this.eye[0] = minX; hit = true; reason.push("Batas Kiri"); }
    if (this.eye[0] > maxX) { this.eye[0] = maxX; hit = true; reason.push("Batas Kanan"); }

    const minZ = ENV_BOUNDS.minZ + margin;
    const maxZ = ENV_BOUNDS.maxZ - margin;
    if (this.eye[2] < minZ) { this.eye[2] = minZ; hit = true; reason.push("Dinding Rumah"); }
    if (this.eye[2] > maxZ) { this.eye[2] = maxZ; hit = true; reason.push("Pagar Depan"); }

    const maxY = ENV_BOUNDS.maxY;
    if (this.eye[1] > maxY) { this.eye[1] = maxY; hit = true; reason.push("Batas Atas"); }

    let floorHeight = ENV_BOUNDS.minY;
    const p = ENV_BOUNDS.porch;

    if (this.eye[0] >= p.minX - 0.2 && this.eye[0] <= p.maxX + 0.2 && this.eye[2] <= p.endZ) {
      floorHeight = p.topY;
    } else if (this.eye[0] >= -1.6 && this.eye[0] <= 1.6 && this.eye[2] <= p.startZ && this.eye[2] > p.endZ) {
      const t = Math.min(1, Math.max(0, (p.startZ - this.eye[2]) / (p.startZ - p.endZ)));
      floorHeight = t * p.topY;
    }

    const minEyeY = floorHeight + 0.45;
    if (this.eye[1] < minEyeY) {
      this.eye[1] = minEyeY;
      hit = true;
      reason.push(floorHeight > 0 ? "Tangga/Teras Es" : "Tanah Salju");
    }

    this.isColliding = hit;
    this.collisionInfo = hit ? `TERDETEKSI (${reason.join(", ")})` : "Aman";
  }

  /* -------------------------------------------------------------------
     UPDATE TIAP FRAME
     ------------------------------------------------------------------- */
  update(dt) {
    const moveSpeed = 3.6 * dt;
    const rotSpeed = 1.4 * dt;

    if (this.mode === "FREE") {
      const fwd = this._getForwardVector();
      const flatFwd = vnorm([fwd[0], 0, fwd[2]]);
      const right = vnorm(vcross(flatFwd, [0, 1, 0]));

      if (this.keys["w"]) this.eye = vadd(this.eye, vmul(flatFwd, moveSpeed));
      if (this.keys["s"]) this.eye = vsub(this.eye, vmul(flatFwd, moveSpeed));
      if (this.keys["a"]) this.eye = vsub(this.eye, vmul(right, moveSpeed));
      if (this.keys["d"]) this.eye = vadd(this.eye, vmul(right, moveSpeed));

      if (this.keys[" "]) this.eye[1] += moveSpeed;
      if (this.keys["c"] || this.keys["control"]) this.eye[1] -= moveSpeed;

      if (this.keys["="] || this.keys["+"]) this.eye = vadd(this.eye, vmul(fwd, moveSpeed));
      if (this.keys["-"] || this.keys["_"]) this.eye = vsub(this.eye, vmul(fwd, moveSpeed));

      if (this.keys["arrowleft"])  this.yaw += rotSpeed;
      if (this.keys["arrowright"]) this.yaw -= rotSpeed;
      if (this.keys["arrowup"])    this.pitch = Math.min(1.45, this.pitch + rotSpeed);
      if (this.keys["arrowdown"])  this.pitch = Math.max(-1.45, this.pitch - rotSpeed);
      if (this.keys["q"])          this.roll -= rotSpeed;
      if (this.keys["e"])          this.roll += rotSpeed;

      this.applyCollision();
    } else if (this.mode === "ORBIT") {
      if (this.keys["arrowleft"])  this.orbitTheta -= rotSpeed;
      if (this.keys["arrowright"]) this.orbitTheta += rotSpeed;
      if (this.keys["="] || this.keys["+"]) this.orbitRadius = Math.max(2.2, this.orbitRadius - moveSpeed);
      if (this.keys["-"] || this.keys["_"]) this.orbitRadius = Math.min(11.0, this.orbitRadius + moveSpeed);

      this.eye = [
        this.orbitTarget[0] + this.orbitRadius * Math.sin(this.orbitPhi) * Math.sin(this.orbitTheta),
        this.orbitTarget[1] + this.orbitRadius * Math.cos(this.orbitPhi),
        this.orbitTarget[2] + this.orbitRadius * Math.sin(this.orbitPhi) * Math.cos(this.orbitTheta),
      ];
      this.applyCollision();
    } else if (this.mode === "CINEMA") {
      // KOREOGRAFI CINEMATOGRAPHY 24 DETIK SESUAI ADEGAN ASLI HOME ALONE
      this.cinemaTime = (this.cinemaTime + dt) % 24.0;
      const t = this.cinemaTime;

      if (t < 4.0) {
        // SHOT 1 (0-4s): Establishing Shot Tangga Es Teras Rumah dari Bawah
        const u = smooth(t / 4.0);
        this.cinemaShotLabel = "1/6: Tangga Teras Es";
        this.eye = vlerp([2.2, 0.85, 3.6], [1.2, 1.35, 2.2], u);
        this.orbitTarget = vlerp([0.0, 0.7, -1.2], [0.0, 1.5, -2.8], u);
        this.roll = 0.0;
        this.fov = 55;
      } else if (t < 8.0) {
        // SHOT 2 (4-8s): Tracking Penjahat Datang dari Jalan Setapak & Naik Tangga
        const u = smooth((t - 4.0) / 4.0);
        this.cinemaShotLabel = "2/6: Penjahat Mendekat & Naik Tangga";
        this.eye = vlerp([-1.6, 1.4, 5.8], [-1.3, 2.3, 0.2], u);
        this.orbitTarget = vlerp([0.0, 1.1, 3.5], [0.0, 2.3, -3.2], u);
        this.roll = Math.sin(u * Math.PI) * 0.04;
        this.fov = 55;
      } else if (t < 12.0) {
        // SHOT 3 (8-12s): Push-In & Zoom ke Gagang Pintu Merah Membara (Handle Panas)
        const u = smooth((t - 8.0) / 4.0);
        this.cinemaShotLabel = "3/6: Memegang Gagang Pintu Panas";
        this.eye = vlerp([-1.3, 2.3, 0.2], [-1.15, 2.55, -3.8], u);
        this.orbitTarget = vlerp([0.0, 2.3, -3.2], [-0.48, 2.65, -5.56], u);
        this.roll = 0.0;
        this.fov = lerp(55, 38, u); // Efek zoom-in dramatis ke gagang pintu
      } else if (t < 16.0) {
        // SHOT 4 (12-16s): Tangan Kebakar! Camera Shake + Tilt Roll + Pull-Back Cepat
        const u = (t - 12.0) / 4.0;
        const su = smooth(u);
        const shake = Math.exp(-u * 3.5) * Math.sin(u * 45.0) * 0.08; // Getaran kaget
        this.cinemaShotLabel = "4/6: Tangan Kebakar & Mundur";
        this.eye = vlerp([-1.15, 2.55, -3.8], [1.4, 2.7, -1.6], su);
        this.eye[0] += shake;
        this.eye[1] += shake * 0.7;
        this.orbitTarget = vlerp([-0.48, 2.65, -5.56], [0.0, 2.2, -3.8], su);
        this.roll = Math.sin(u * Math.PI) * 0.16; // Dutch angle miring dramatis
        this.fov = lerp(38, 56, su);
      } else if (t < 20.0) {
        // SHOT 5 (16-20s): Low-Angle Tracking Terpeleset Jatuh di Tangga Es ke Salju
        const u = smooth((t - 16.0) / 4.0);
        this.cinemaShotLabel = "5/6: Terpeleset Jatuh di Tangga Es";
        this.eye = vlerp([1.8, 2.2, -1.2], [2.1, 0.75, 2.4], u);
        this.orbitTarget = vlerp([0.0, 1.8, -3.0], [0.0, 0.45, 0.4], u);
        this.roll = -Math.sin(u * Math.PI) * 0.18; // Kamera ikut miring saat jatuh
        this.fov = 56;
      } else {
        // SHOT 6 (20-24s): Hero Ending Wide Shot (Tergeletak di Salju & Fasad Rumah)
        const u = smooth((t - 20.0) / 4.0);
        this.cinemaShotLabel = "6/6: Ending Shot Fasad Rumah";
        this.eye = vlerp([2.1, 0.75, 2.4], [0.4, 2.3, 6.4], u);
        this.orbitTarget = vlerp([0.0, 0.45, 0.4], [0.0, 2.2, -3.2], u);
        this.roll = 0.0;
        this.fov = 55;
      }

      this.applyCollision();
    }
  }

  getMatrices() {
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const proj = perspective((this.fov * Math.PI) / 180, aspect, 0.1, 60.0);

    let target;
    let up = [0, 1, 0];

    if (this.mode === "FREE") {
      const fwd = this._getForwardVector();
      target = vadd(this.eye, fwd);
      const right = vnorm(vcross(fwd, [0, 1, 0]));
      const orthoUp = vcross(right, fwd);
      up = vadd(vmul(orthoUp, Math.cos(this.roll)), vmul(right, Math.sin(this.roll)));
    } else {
      target = this.orbitTarget;
      const fwd = vnorm(vsub(target, this.eye));
      const right = vnorm(vcross(fwd, [0, 1, 0]));
      const orthoUp = vcross(right, fwd);
      up = vadd(vmul(orthoUp, Math.cos(this.roll)), vmul(right, Math.sin(this.roll)));
    }

    const view = lookAt(this.eye, target, up);
    return {
      view,
      proj,
      vp: mulMat4(proj, view),
      eye: this.eye,
    };
  }
}