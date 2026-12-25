'use strict';
// Geometria: medidas na foto a partir de uma referência, perspectiva e coordenadas UTM.

/** Homografia que leva 4 pontos p (na foto) a 4 pontos q. Devolve 8 números. Resolve o sistema 8x8 por eliminação. */
function homografia(p, q) {
  const m = [];
  p.forEach(([x, y], i) => {
    const [u, v] = q[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let melhor = c;
    for (let l = c + 1; l < 8; l++) if (Math.abs(m[l][c]) > Math.abs(m[melhor][c])) melhor = l;
    [m[c], m[melhor]] = [m[melhor], m[c]];
    if (Math.abs(m[c][c]) < 1e-12) return null;                  // cantos alinhados: não há solução
    for (let l = 0; l < 8; l++) {
      if (l === c) continue;
      const k = m[l][c] / m[c][c];
      for (let j = c; j < 9; j++) m[l][j] -= k * m[c][j];
    }
  }
  return m.map((l, i) => l[8] / l[i]);
}
const projetar = (h, [x, y]) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w]; };
const cantos = (l, a) => [[0, 0], [l, 0], [l, a], [0, a]];

/** Medida de uma linha em metros: {m, certo}. certo = digitada pela pessoa; senão, calculada pela referência. */
function medidaDe(f, n) {
  if (n.valor) return {m: n.valor, certo: true};
  const pt = (x, y) => [x * f.larg, y * f.alt], a = pt(n.x, n.y), b = pt(n.cx, n.cy);
  if (f.plano) {                                                 // retângulo conhecido: desfaz a perspectiva
    const h = homografia(f.plano.p.map(([x, y]) => pt(x, y)), cantos(f.plano.l, f.plano.a));
    if (h) { const [x, y] = projetar(h, a), [u, v] = projetar(h, b); return {m: Math.hypot(u - x, v - y), certo: false}; }
  }
  const ref = f.notas.findLast(r => r.t === 'medida' && r.valor);
  if (!ref) return null;
  const px = Math.hypot((ref.cx - ref.x) * f.larg, (ref.cy - ref.y) * f.alt);
  return px ? {m: ref.valor * Math.hypot(b[0] - a[0], b[1] - a[1]) / px, certo: false} : null;
}
const virgula = (v, casas) => v.toFixed(casas).replace('.', ',');
function textoMedida(r) {
  if (!r) return '?';
  const t = r.m >= .995 ? virgula(r.m, 2) + ' m' : r.m >= .1 ? virgula(r.m * 100, r.certo && r.m * 100 % 1 > .04 ? 1 : 0) + ' cm' : virgula(r.m * 100, 1) + ' cm';
  return r.certo ? t : '≈ ' + t;
}
/** "2,10", "85 cm", "300mm" em metros. Sem unidade, vale a escolhida. */
function lerMedida(t, unidade) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*$/i.exec(t);
  return m ? +m[1].replace(',', '.') * {m: 1, cm: .01, mm: .001}[(m[2] || unidade).toLowerCase()] : 0;
}

/** Proporção real (largura / altura) de um retângulo visto em perspectiva: p são os 4 cantos na foto, em pixels.
 *  Método de Zhang e He. f é a distância focal; quando a foto não a revela, vale a típica de celular. */
function proporcao(p, larg, alt) {
  const v = ([x, y]) => [x - larg / 2, y - alt / 2, 1], [m1, m2, m4, m3] = p.map(v), x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], e = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = e(x(m1, m4), m3) / e(x(m2, m4), m3), k3 = e(x(m1, m4), m2) / e(x(m3, m4), m2), n2 = m2.map((c, i) => k2 * c - m1[i]), n3 = m3.map((c, i) => k3 * c - m1[i]), lado = Math.max(larg, alt);
  let f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  if (Math.abs(n2[2]) < .02 || Math.abs(n3[2]) < .02 || !(f2 > (.45 * lado) ** 2 && f2 < (4 * lado) ** 2)) f2 = (.76 * lado) ** 2;
  const q = n => (n[0] ** 2 + n[1] ** 2) / f2 + n[2] ** 2;
  return Math.sqrt(q(n2) / q(n3));
}

/** Endireita: o quadrilátero marcado vira um retângulo l x a (pixels). Cada ponto do destino busca sua cor na origem. */
function endireitar(tela, p, l, a) {
  const h = homografia(cantos(l, a), p), w = tela.width, alt = tela.height, de = tela.getContext('2d').getImageData(0, 0, w, alt).data;
  const saida = el('canvas', {width: l, height: a}), c = saida.getContext('2d'), img = c.createImageData(l, a), para = img.data;
  for (let y = 0, o = 0; y < a; y++) {
    for (let x = 0; x < l; x++, o += 4) {
      const d = h[6] * x + h[7] * y + 1, u = (h[0] * x + h[1] * y + h[2]) / d, v = (h[3] * x + h[4] * y + h[5]) / d;
      const x0 = limitar(u | 0, 0, w - 2), y0 = limitar(v | 0, 0, alt - 2), fx = limitar(u - x0, 0, 1), fy = limitar(v - y0, 0, 1), i = (y0 * w + x0) * 4, j = i + w * 4;
      const a1 = (1 - fx) * (1 - fy), a2 = fx * (1 - fy), a3 = (1 - fx) * fy, a4 = fx * fy;
      para[o] = de[i] * a1 + de[i + 4] * a2 + de[j] * a3 + de[j + 4] * a4;
      para[o + 1] = de[i + 1] * a1 + de[i + 5] * a2 + de[j + 1] * a3 + de[j + 5] * a4;
      para[o + 2] = de[i + 2] * a1 + de[i + 6] * a2 + de[j + 2] * a3 + de[j + 6] * a4;
      para[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return saida;
}

/** Coordenadas UTM (elipsoide GRS80: SIRGAS 2000, o mesmo do GPS para este uso). */
function utm(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k0 = .9996, e2 = f * (2 - f), el2 = e2 / (1 - e2), fuso = Math.floor((lon + 180) / 6) + 1;
  const r = Math.PI / 180, la = lat * r, A = (lon - (fuso * 6 - 183)) * r * Math.cos(la), T = Math.tan(la) ** 2, C = el2 * Math.cos(la) ** 2, N = a / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * la - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * la)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * la) - 35 * e2 ** 3 / 3072 * Math.sin(6 * la));
  const E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T ** 2 + 72 * C - 58 * el2) * A ** 5 / 120);
  const Y = k0 * (M + N * Math.tan(la) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24 + (61 - 58 * T + T ** 2 + 600 * C - 330 * el2) * A ** 6 / 720));
  return {fuso: fuso + (lat < 0 ? 'S' : 'N'), e: E, n: lat < 0 ? Y + 1e7 : Y};
}
function textoCoord(f, tipo = cfg.carimbo.coord) {
  if (f.lat == null || tipo === 'nao') return '';
  if (tipo === 'utm') { const u = utm(f.lat, f.lon); return `UTM ${u.fuso}  E ${Math.round(u.e)}  N ${Math.round(u.n)}`; }
  return `${virgula(f.lat, 5)}; ${virgula(f.lon, 5)}`;
}
