"use strict";

/* =====================================================================
   ENVIRONMENT.JS - Teras Depan Luar Rumah McCallister (Home Alone)
   Adegan Tangga Teras Licin & Gagang Pintu Panas (Malam Bersalju)
   ===================================================================== */

// Kontrak Batas Area Luar Rumah (Untuk Camera Collision di camera.js)
export const ENV_BOUNDS = {
  minX: -6.5,
  maxX: 6.5,
  minY: 0.0,
  maxY: 7.5,
  minZ: -5.8, // Dinding depan rumah McCallister
  maxZ: 8.5,  // Pagar halaman depan
  porch: {
    minX: -4.2,
    maxX: 4.2,
    startZ: 0.0,   // Awal tangga teras (Y = 0.0)
    endZ: -3.0,    // Ujung atas tangga / awal beranda (Y = 1.6)
    houseZ: -5.8,  // Dinding pintu rumah
    topY: 1.6,
  },
};

/* ------------------------------ Helper Matematika ------------------------------ */
const M4 = {
  identity: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
    }
    return o;
  },
  translate(x, y, z) {
    const m = M4.identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  },
  scale(x, y, z) {
    const m = M4.identity();
    m[0] = x; m[5] = y; m[10] = z;
    return m;
  },
  rotX(a) {
    const m = M4.identity(), c = Math.cos(a), s = Math.sin(a);
    m[5] = c; m[6] = s; m[9] = -s; m[10] = c;
    return m;
  },
  rotY(a) {
    const m = M4.identity(), c = Math.cos(a), s = Math.sin(a);
    m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
    return m;
  },
  rotZ(a) {
    const m = M4.identity(), c = Math.cos(a), s = Math.sin(a);
    m[0] = c; m[1] = s; m[4] = -s; m[5] = c;
    return m;
  },
  normalMat(m) {
    const A = (i, j) => m[j * 4 + i];
    const C00 = A(1, 1) * A(2, 2) - A(1, 2) * A(2, 1);
    const C01 = -(A(1, 0) * A(2, 2) - A(1, 2) * A(2, 0));
    const C02 = A(1, 0) * A(2, 1) - A(1, 1) * A(2, 0);
    const C10 = -(A(0, 1) * A(2, 2) - A(0, 2) * A(2, 1));
    const C11 = A(0, 0) * A(2, 2) - A(0, 2) * A(2, 0);
    const C12 = -(A(0, 0) * A(2, 1) - A(0, 1) * A(2, 0));
    const C20 = A(0, 1) * A(1, 2) - A(0, 2) * A(1, 1);
    const C21 = -(A(0, 0) * A(1, 2) - A(0, 2) * A(1, 0));
    const C22 = A(0, 0) * A(1, 1) - A(0, 1) * A(1, 0);
    let det = A(0, 0) * C00 + A(0, 1) * C01 + A(0, 2) * C02;
    det = Math.abs(det) < 1e-12 ? 1 : det;
    const C = [[C00, C01, C02], [C10, C11, C12], [C20, C21, C22]];
    const o = new Float32Array(9);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) o[j * 3 + i] = C[i][j] / det;
    }
    return o;
  },
};

function xf(pos, scale, rot = null) {
  let m = M4.translate(pos[0], pos[1], pos[2]);
  if (rot) {
    if (rot[1]) m = M4.mul(m, M4.rotY(rot[1]));
    if (rot[0]) m = M4.mul(m, M4.rotX(rot[0]));
    if (rot[2]) m = M4.mul(m, M4.rotZ(rot[2]));
  }
  return M4.mul(m, M4.scale(scale[0], scale[1], scale[2]));
}

function beamMatrix(p0, p1, thicknessX, thicknessZ) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const y = [dx / len, dy / len, dz / len];
  let ref = Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const cx = ref[1] * y[2] - ref[2] * y[1];
  const cy = ref[2] * y[0] - ref[0] * y[2];
  const cz = ref[0] * y[1] - ref[1] * y[0];
  const cl = Math.hypot(cx, cy, cz) || 1;
  const x = [cx / cl, cy / cl, cz / cl];
  const z = [
    x[1] * y[2] - x[2] * y[1],
    x[2] * y[0] - x[0] * y[2],
    x[0] * y[1] - x[1] * y[0],
  ];
  return new Float32Array([
    x[0] * thicknessX, x[1] * thicknessX, x[2] * thicknessX, 0,
    y[0] * len,        y[1] * len,        y[2] * len,        0,
    z[0] * thicknessZ, z[1] * thicknessZ, z[2] * thicknessZ, 0,
    (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5, 1,
  ]);
}

/* ------------------------------ Generator Mesh Primitif ------------------------------ */
function createBoxMesh() {
  const m = { pos: [], nor: [], idx: [] };
  const faces = [
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ];
  faces.forEach(([n, u, v]) => {
    const base = m.pos.length / 3;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, c]) => {
      m.pos.push(
        (n[0] + u[0] * a + v[0] * c) * 0.5,
        (n[1] + u[1] * a + v[1] * c) * 0.5,
        (n[2] + u[2] * a + v[2] * c) * 0.5
      );
      m.nor.push(n[0], n[1], n[2]);
    });
    m.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return m;
}

function createCylinderMesh(slices = 28) {
  const m = { pos: [], nor: [], idx: [] };
  for (let j = 0; j <= slices; j++) {
    const th = (j / slices) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    m.pos.push(c, -0.5, s, c, 0.5, s);
    m.nor.push(c, 0, s, c, 0, s);
  }
  for (let j = 0; j < slices; j++) {
    const a = 2 * j;
    m.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return m;
}

function createConeMesh(slices = 32) {
  const m = { pos: [], nor: [], idx: [] };
  for (let j = 0; j <= slices; j++) {
    const th = (j / slices) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    const len = Math.hypot(c, 1, s);
    m.pos.push(c, 0, s, 0, 1, 0);
    m.nor.push(c / len, 1 / len, s / len, c / len, 1 / len, s / len);
  }
  for (let j = 0; j < slices; j++) {
    const a = 2 * j;
    m.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  return m;
}

function createSphereMesh(stacks = 16, slices = 24) {
  const m = { pos: [], nor: [], idx: [] };
  for (let i = 0; i <= stacks; i++) {
    const phi = (i / stacks) * Math.PI;
    for (let j = 0; j <= slices; j++) {
      const th = (j / slices) * Math.PI * 2;
      const x = Math.sin(phi) * Math.cos(th);
      const y = Math.cos(phi);
      const z = Math.sin(phi) * Math.sin(th);
      m.pos.push(x, y, z);
      m.nor.push(x, y, z);
    }
  }
  for (let i = 0; i < stacks; i++) {
    for (let j = 0; j < slices; j++) {
      const a = i * (slices + 1) + j, b = a + slices + 1;
      m.idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return m;
}

function uploadMesh(gl, data) {
  const makeBuf = (target, arr) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(target, buf);
    gl.bufferData(target, arr, gl.STATIC_DRAW);
    return buf;
  };
  return {
    pos: makeBuf(gl.ARRAY_BUFFER, new Float32Array(data.pos)),
    nor: makeBuf(gl.ARRAY_BUFFER, new Float32Array(data.nor)),
    idx: makeBuf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data.idx)),
    count: data.idx.length,
  };
}

/* ------------------------------ Palet Warna Luar Rumah Malam Hari ------------------------------ */
const PALETTE = {
  snowGround:  [0.82, 0.88, 0.96],
  stoneWalk:   [0.36, 0.39, 0.44],
  brickRed:    [0.52, 0.18, 0.14],
  trimWhite:   [0.92, 0.93, 0.95],
  roofSlate:   [0.16, 0.19, 0.24],
  doorGreen:   [0.10, 0.28, 0.17],
  hotKnobRed:  [1.00, 0.28, 0.06], // Gagang pintu menyala merah panas
  ironBlack:   [0.14, 0.15, 0.18],
  lampWarm:    [1.00, 0.88, 0.55],
  warmRoom:    [0.95, 0.72, 0.35],
  treeGreen:   [0.08, 0.32, 0.13],
  trunkBrown:  [0.28, 0.17, 0.09],
  iceBlue:     [0.65, 0.88, 1.00], // Lapisan es licin di tangga
  windowGlass: [0.75, 0.90, 1.00],
};

/* =====================================================================
   KELAS UTAMA ENVIRONMENT LUAR RUMAH
   ===================================================================== */
export class HomeAloneEnvironment {
  constructor(gl, uniforms, aPos, aNor) {
    this.gl = gl;
    this.U = uniforms;
    this.aPos = aPos;
    this.aNor = aNor;

    // Ubah ke false saat Anggota 3 sudah menggabungkan characters.js
    this.showPlaceholders = false;

    this.meshes = {
      box: uploadMesh(gl, createBoxMesh()),
      cyl: uploadMesh(gl, createCylinderMesh()),
      cone: uploadMesh(gl, createConeMesh()),
      sphere: uploadMesh(gl, createSphereMesh()),
    };
  }

  drawMesh(geom, modelMat, color, opts) {
    opts = opts || {};
    const gl = this.gl;
    gl.uniformMatrix4fv(this.U.uModel, false, modelMat);
    if (this.U.uNormalMat) {
      gl.uniformMatrix3fv(this.U.uNormalMat, false, M4.normalMat(modelMat));
    }
    gl.uniform3fv(this.U.uColor, color);
    if (this.U.uAlpha) gl.uniform1f(this.U.uAlpha, opts.alpha ?? 1.0);
    if (this.U.uShine) gl.uniform1f(this.U.uShine, opts.shine ?? 24.0);
    if (this.U.uSpec)  gl.uniform1f(this.U.uSpec, opts.spec ?? 0.2);

    gl.bindBuffer(gl.ARRAY_BUFFER, geom.pos);
    gl.vertexAttribPointer(this.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, geom.nor);
    gl.vertexAttribPointer(this.aNor, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, geom.idx);
    gl.drawElements(gl.TRIANGLES, geom.count, gl.UNSIGNED_SHORT, 0);
  }

  box(pos, scale, color, rot = null, opts = null) {
    this.drawMesh(this.meshes.box, xf(pos, scale, rot), color, opts);
  }

  /* -------------------------------------------------------------------
     PASS 1: GAMBAR SEMUA OBJEK PADAT (OPAQUE)
     ------------------------------------------------------------------- */
  drawOpaque() {
    // 1. Hamparan Halaman Bersalju (Y = 0) & Jalan Setapak Batu Menuju Tangga
    this.box([0, -0.15, 1.5], [22.0, 0.3, 20.0], PALETTE.snowGround, null, { shine: 20, spec: 0.25 });
    this.box([0, 0.01, 4.5],  [2.8, 0.03, 9.0],  PALETTE.stoneWalk, null, { shine: 35, spec: 0.3 });

    // 2. Tangga Teras Depan Rumah (8 Anak Tangga dari Z = 0.0 ke -3.0, Y = 0.0 ke 1.6)
    const steps = 8;
    const dz = 3.0 / steps;
    const dy = 1.6 / steps;
    for (let i = 0; i < steps; i++) {
      const topY = (i + 1) * dy;
      const cz = -(i + 0.5) * dz;
      // Badan tangga bata
      this.box([0, topY * 0.5, cz], [2.8, topY, dz], PALETTE.brickRed);
      // Bibir batu pijakan tangga
      this.box([0, topY + 0.01, cz + 0.02], [2.88, 0.04, dz + 0.04], PALETTE.stoneWalk, null, { shine: 60, spec: 0.5 });
    }

    // Dinding pembatas samping tangga & Pegangan Besi Hitam (Handrail)
    [-1.5, 1.5].forEach((sx) => {
      this.box([sx, 0.45, -0.1], [0.22, 0.9, 0.22], PALETTE.brickRed);
      this.box([sx, 0.94, -0.1], [0.28, 0.08, 0.28], PALETTE.trimWhite);
      // Pegangan besi miring
      this.drawMesh(
        this.meshes.box,
        beamMatrix([sx, 0.95, -0.1], [sx, 2.55, -3.0], 0.06, 0.06),
        PALETTE.ironBlack,
        { shine: 70, spec: 0.6 }
      );
      // Tiang vertikal pegangan
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        const py = 0.4 + u * 1.6;
        const pz = -0.1 - u * 2.9;
        this.drawMesh(this.meshes.cyl, xf([sx, py + 0.35, pz], [0.025, 0.75, 0.025]), PALETTE.ironBlack);
      }
    });

    // 3. Beranda Teras Atas (Porch Platform: X = -4.2 s/d +4.2, Z = -3.0 s/d -5.8, Y = 1.6)
    this.box([0, 0.8, -4.4],   [8.4, 1.6, 2.8], PALETTE.brickRed);
    this.box([0, 1.62, -4.4],  [8.6, 0.08, 2.9], PALETTE.stoneWalk, null, { shine: 45, spec: 0.4 });

    // Pilar Putih Teras & Atap Kanopi Beranda
    [-3.8, -1.6, 1.6, 3.8].forEach((px) => {
      this.drawMesh(this.meshes.cyl, xf([px, 3.3, -3.2], [0.18, 3.4, 0.18]), PALETTE.trimWhite, { shine: 30, spec: 0.2 });
      this.box([px, 1.72, -3.2], [0.46, 0.2, 0.46], PALETTE.trimWhite);
      this.box([px, 4.95, -3.2], [0.46, 0.2, 0.46], PALETTE.trimWhite);
    });
    // Atap Kanopi Teras & Pedimen Segitiga
    this.box([0, 5.25, -4.3], [9.0, 0.45, 3.2], PALETTE.trimWhite);
    this.box([0, 5.65, -4.3], [9.3, 0.35, 3.4], PALETTE.roofSlate);

    // 4. Fasad Dinding Depan Rumah McCallister (Z = -5.8)
    // Dinding bata di sekeliling pintu & dua jendela besar
    this.box([0, 4.5, -6.0],     [13.0, 6.0, 0.4], PALETTE.brickRed);
    this.box([0, 7.8, -6.0],     [13.6, 0.7, 0.6], PALETTE.roofSlate);

    // Pintu Utama di Tengah (X = 0, Y = 1.6 s/d 4.0, Z = -5.78)
    this.box([0, 2.8, -5.75],    [1.6, 2.45, 0.18], PALETTE.trimWhite); // Kusen pintu
    this.box([0, 2.78, -5.72],   [1.36, 2.32, 0.14], PALETTE.doorGreen, null, { shine: 40, spec: 0.35 });
    // Karangan bunga Natal (Wreath) di pintu
    this.drawMesh(this.meshes.sphere, xf([0, 3.25, -5.62], [0.32, 0.32, 0.08]), PALETTE.treeGreen);
    this.drawMesh(this.meshes.sphere, xf([0, 3.0, -5.58], [0.08, 0.12, 0.05]), [0.85, 0.1, 0.1]); // Pita merah

    // GAGANG PINTU PANAS MENYALA MERAH (Objek Utama Adegan!) di [-0.48, 2.65, -5.58]
    this.drawMesh(
      this.meshes.sphere,
      xf([-0.48, 2.65, -5.56], [0.09, 0.09, 0.09]),
      PALETTE.hotKnobRed,
      { shine: 100, spec: 1.0 }
    );

    // 5. Interior Hangat di Balik Dua Jendela Besar (Terlihat menembus kaca transparan!)
    [-2.75, 2.75].forEach((wx) => {
      // Bingkai kusen jendela putih
      this.box([wx, 2.95, -5.76], [1.65, 2.1, 0.16], PALETTE.trimWhite);
      // Latar ruangan hangat di dalam jendela
      this.box([wx, 2.95, -5.73], [1.45, 1.9, 0.05], PALETTE.warmRoom, null, { shine: 10, spec: 0.1 });
      // Palang kisi-kisi jendela
      this.box([wx, 2.95, -5.67], [0.05, 1.9, 0.04], PALETTE.trimWhite);
      this.box([wx, 2.95, -5.67], [1.45, 0.05, 0.04], PALETTE.trimWhite);
    });
    // Siluet pohon Natal menyala di dalam jendela kanan
    this.drawMesh(this.meshes.cone, xf([2.75, 2.15, -5.70], [0.55, 1.4, 0.1]), PALETTE.treeGreen);

    // 6. Lampu Dinding Teras (Sconces) Kiri & Kanan Pintu
    [-1.1, 1.1].forEach((lx) => {
      this.box([lx, 3.4, -5.65], [0.12, 0.25, 0.15], PALETTE.ironBlack);
      this.drawMesh(this.meshes.sphere, xf([lx, 3.45, -5.52], [0.1, 0.14, 0.1]), PALETTE.lampWarm, { shine: 90, spec: 0.9 });
    });

    // 7. Tiang Lampu Taman Klasik di Kiri Depan Tangga (Sumber Cahaya & Bayangan)
    this.drawMesh(this.meshes.cyl, xf([-2.4, 1.4, 1.2], [0.07, 2.8, 0.07]), PALETTE.ironBlack, { shine: 60, spec: 0.5 });
    this.box([-2.4, 0.15, 1.2], [0.35, 0.3, 0.35], PALETTE.ironBlack);
    this.drawMesh(this.meshes.sphere, xf([-2.4, 2.9, 1.2], [0.16, 0.2, 0.16]), PALETTE.lampWarm, { shine: 100, spec: 1.0 });

    // 8. Pohon Cemara Bersalju & Pagar Halaman Depan
    [
      [-4.8, 1.8, 1.3],
      [4.6, 1.5, 1.4],
      [5.2, -2.5, 1.6],
      [-5.3, -2.2, 1.5],
    ].forEach(([tx, tz, sc]) => {
      this.drawMesh(this.meshes.cyl, xf([tx, 0.4 * sc, tz], [0.18 * sc, 0.8 * sc, 0.18 * sc]), PALETTE.trunkBrown);
      this.drawMesh(this.meshes.cone, xf([tx, 0.7 * sc, tz], [1.1 * sc, 1.5 * sc, 1.1 * sc]), PALETTE.treeGreen);
      this.drawMesh(this.meshes.cone, xf([tx, 1.5 * sc, tz], [0.85 * sc, 1.3 * sc, 0.85 * sc]), PALETTE.snowGround);
    });

    // Pagar depan halaman (Z = 8.5) dengan celah jalan masuk
    [-4.2, 4.2].forEach((fx) => {
      this.box([fx, 0.55, 8.5], [4.8, 0.08, 0.08], PALETTE.trimWhite);
      this.box([fx, 0.25, 8.5], [4.8, 0.08, 0.08], PALETTE.trimWhite);
      for (let x = fx - 2.2; x <= fx + 2.2; x += 0.35) {
        this.box([x, 0.45, 8.5], [0.08, 0.9, 0.06], PALETTE.trimWhite);
      }
    });

    // 9. Karakter Dummy Sementara (Sesuai posisi Harry & Marv di video)
    if (this.showPlaceholders) {
      // Dummy Harry di teras depan pintu memegang gagang pintu panas (Y = 1.6)
      this.box([-0.25, 2.45, -4.9], [0.5, 1.7, 0.4], [0.2, 0.25, 0.38]);
      // Dummy Marv terpeleset di tengah tangga teras (Y = 0.8)
      this.box([0.45, 1.55, -1.5], [0.55, 1.75, 0.4], [0.25, 0.35, 0.22], [0.35, 0.2, -0.25]);
    }
  }

  /* -------------------------------------------------------------------
     PASS 2: GAMBAR OBJEK TRANSPARAN (Lapisan Es Licin Tangga & Kaca)
     ------------------------------------------------------------------- */
  drawTransparent() {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);

    // 1. Lapisan Es Licin Transparan di Anak Tangga & Teras (Penyebab pencuri terpeleset!)
    const steps = 8;
    const dz = 3.0 / steps;
    const dy = 1.6 / steps;
    for (let i = 0; i < steps; i++) {
      const topY = (i + 1) * dy;
      const cz = -(i + 0.5) * dz;
      this.box([0, topY + 0.035, cz + 0.02], [2.75, 0.018, dz], PALETTE.iceBlue, null, {
        alpha: 0.45,
        shine: 100,
        spec: 0.95,
      });
    }
    // Lapisan es licin di atas lantai teras depan pintu
    this.box([0, 1.665, -4.3], [4.5, 0.018, 2.5], PALETTE.iceBlue, null, {
      alpha: 0.42,
      shine: 100,
      spec: 0.95,
    });

    // 2. Kaca Jendela Besar Kiri & Kanan (Memperlihatkan ruang hangat di dalam rumah)
    [-2.75, 2.75].forEach((wx) => {
      this.box([wx, 2.95, -5.65], [1.46, 1.9, 0.02], PALETTE.windowGlass, null, {
        alpha: 0.35,
        shine: 96,
        spec: 0.9,
      });
    });

    // 3. Kaca Lentera Tiang Lampu Taman
    this.drawMesh(this.meshes.sphere, xf([-2.4, 2.9, 1.2], [0.24, 0.28, 0.24]), PALETTE.lampWarm, {
      alpha: 0.4,
      shine: 90,
      spec: 0.85,
    });

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}