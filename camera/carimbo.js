'use strict';
// Desenho do carimbo e das marcações, e os dados que vão gravados dentro da foto.
// O programa "Fotos do iPhone" do PC lê esses dados e usa o mesmo desenho.

const COR = {vermelho: '#e0212b', branco: '#ffffff', escuro: '#14202e', suave: '#46525f', marinho: '#16324f', azul: '#0b57d0'};
const fonte = (tam, forte) => `${forte ? 700 : 400} ${Math.max(tam, 6)}px -apple-system, system-ui, "Segoe UI", Roboto, sans-serif`;

function quebrar(ctx, texto, largura) {
  const linhas = [];
  for (const paragrafo of texto.trim().split('\n')) {
    let atual = '';
    for (let palavra of paragrafo.split(/\s+/)) {
      while (palavra.length > 1 && ctx.measureText(palavra).width > largura) {      // palavra maior que a linha
        let n = palavra.length;
        while (n > 1 && ctx.measureText(palavra.slice(0, n)).width > largura) n--;
        if (atual) { linhas.push(atual); atual = ''; }
        linhas.push(palavra.slice(0, n));
        palavra = palavra.slice(n);
      }
      const junto = (atual + ' ' + palavra).trim();
      if (ctx.measureText(junto).width <= largura) atual = junto;
      else { linhas.push(atual); atual = palavra; }
    }
    linhas.push(atual);
  }
  return linhas;
}

// --- marcações sobre a foto ---

/** Traço com contorno branco, para aparecer sobre qualquer fundo. */
function riscar(ctx, caminho, cor, esp, u) {
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [c, l] of [[COR.branco, esp + 5 * u], [cor, esp]]) { ctx.beginPath(); caminho(); ctx.strokeStyle = c; ctx.lineWidth = l; ctx.stroke(); }
}
function desenharSeta(ctx, de, ate, u, cor = COR.vermelho) {
  const dist = Math.hypot(ate[0] - de[0], ate[1] - de[1]);
  if (dist < 6 * u) return;
  const dx = (ate[0] - de[0]) / dist, dy = (ate[1] - de[1]) / dist;
  const cabeca = Math.min(34 * u, dist * .7), asa = Math.min(14 * u, dist * .3), haste = Math.min(3.6 * u, dist * .08);
  const base = [ate[0] - dx * cabeca, ate[1] - dy * cabeca];
  const pontos = [[de, haste], [base, haste], [base, asa], [ate, 0], [base, -asa], [base, -haste], [de, -haste]].map(([p, k]) => [p[0] - dy * k, p[1] + dx * k]);
  ctx.beginPath();
  pontos.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COR.branco;
  ctx.lineWidth = 5 * u;
  ctx.stroke();
  ctx.fillStyle = cor;
  ctx.fill();
}
/** Caixa branca com texto, centrada em (cx, cy) e sempre dentro da foto. Devolve [x0, y0, x1, y1]. */
function desenharCaixa(ctx, larg, alt, cx, cy, texto, u, cor, apagado) {
  ctx.font = fonte(24 * u, true);
  const linhas = quebrar(ctx, texto, larg * (larg >= alt ? .34 : .5)), passo = 31 * u, folga = 12 * u;
  const cl = Math.max(...linhas.map(t => ctx.measureText(t).width)) + 2 * folga, ca = passo * linhas.length + 1.2 * folga;
  const x0 = limitar(cx - cl / 2, 3 * u, Math.max(larg - cl - 3 * u, 0)), y0 = limitar(cy - ca / 2, 3 * u, Math.max(alt - ca - 3 * u, 0));
  ctx.beginPath();
  ctx.roundRect(x0, y0, cl, ca, 8 * u);
  ctx.fillStyle = COR.branco;
  ctx.fill();
  ctx.strokeStyle = cor;
  ctx.lineWidth = 3 * u;
  ctx.stroke();
  ctx.fillStyle = apagado ? COR.suave : COR.escuro;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  linhas.forEach((t, i) => ctx.fillText(t, x0 + folga, y0 + .6 * folga + passo * (i + .5)));
  return [x0, y0, x0 + cl, y0 + ca];
}
/** Esconde rosto ou placa: quadriculado grosso. */
function borrar(ctx, larg, alt, n) {
  const x = Math.min(n.x, n.cx) * larg, y = Math.min(n.y, n.cy) * alt, l = Math.abs(n.cx - n.x) * larg, a = Math.abs(n.cy - n.y) * alt;
  if (l < 2 || a < 2) return;
  const lado = Math.max(l, a) / 9, p = el('canvas', {width: Math.max(1, Math.round(l / lado)), height: Math.max(1, Math.round(a / lado))});
  p.getContext('2d').drawImage(ctx.canvas, x, y, l, a, 0, 0, p.width, p.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(p, 0, 0, p.width, p.height, x, y, l, a);
  ctx.imageSmoothingEnabled = true;
}
/** Desenha todas as marcações. Devolve, para cada uma, a caixa de texto (ou null), para o dedo achar. */
function desenharNotas(ctx, larg, alt, f, sel) {
  const u = Math.max(larg, alt) / 1000, caixas = [];
  f.notas.forEach(n => n.t === 'borrar' && borrar(ctx, larg, alt, n));
  f.notas.forEach((n, i) => {
    const a = [n.x * larg, n.y * alt], b = [n.cx * larg, n.cy * alt], cor = i === sel ? COR.azul : COR.vermelho, texto = (n.texto || '').trim();
    let caixa = null;
    if (n.t === 'lapis') riscar(ctx, () => n.p.forEach(([x, y], k) => k ? ctx.lineTo(x * larg, y * alt) : ctx.moveTo(x * larg, y * alt)), cor, 6 * u, u);
    else if (n.t === 'borrar') { if (i === sel) riscar(ctx, () => ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), cor, 2 * u, u); }
    else if (n.t === 'circulo') {
      const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2;
      riscar(ctx, () => ctx.ellipse(c[0], c[1], rx, ry, 0, 0, 7), cor, 6 * u, u);
      if (texto) caixa = desenharCaixa(ctx, larg, alt, c[0], c[1] + ry + 34 * u > alt - 24 * u ? c[1] - ry - 34 * u : c[1] + ry + 34 * u, texto, u, cor);
    } else if (n.t === 'medida') {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * 15 * u, ny = (b[0] - a[0]) / d * 15 * u;
      riscar(ctx, () => { ctx.moveTo(...a); ctx.lineTo(...b); for (const [x, y] of [a, b]) { ctx.moveTo(x - nx, y - ny); ctx.lineTo(x + nx, y + ny); } }, COR.azul, 4.5 * u, u);
      const deitada = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), folga = d > 260 * u ? 0 : 36 * u;             // linha curta: o número sai do lado
      caixa = desenharCaixa(ctx, larg, alt, (a[0] + b[0]) / 2 + (deitada ? 0 : folga * 2), (a[1] + b[1]) / 2 - (deitada ? folga : 0), textoMedida(medidaDe(f, n)) + (texto ? ' ' + texto : ''), u, i === sel ? COR.vermelho : COR.azul);
    } else if (!texto && i !== sel) {                             // seta sem texto
      desenharSeta(ctx, b, a, u);
      caixa = [b[0] - 12 * u, b[1] - 12 * u, b[0] + 12 * u, b[1] + 12 * u];
    } else {
      // a caixa é medida antes para a seta sair da borda dela, e desenhada por cima
      ctx.save(); ctx.globalAlpha = 0; const q = desenharCaixa(ctx, larg, alt, ...b, texto || 'Escreva aqui', u, cor); ctx.restore();
      const meio = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], dx = a[0] - meio[0], dy = a[1] - meio[1];
      const k = Math.min(dx ? (q[2] - q[0]) / 2 / Math.abs(dx) : 9e9, dy ? (q[3] - q[1]) / 2 / Math.abs(dy) : 9e9);
      if (k < 1) desenharSeta(ctx, [meio[0] + dx * k, meio[1] + dy * k], a, u);
      caixa = desenharCaixa(ctx, larg, alt, ...b, texto || 'Escreva aqui', u, cor, !texto);
    }
    caixas.push(caixa);
  });
  return caixas;
}

// --- faixa com os dados da obra ---

/** Calcula o conteúdo da faixa para esta largura. u é a unidade de tamanho da foto. */
function medirFaixa(ctx, f, larg, u) {
  const m = 18 * u, data = dataHora(f.quando, f.fuso), itens = [];
  const lh = 92 * u, logo = LOGO ? Math.min(lh / LOGO.naturalHeight, larg * .24 / LOGO.naturalWidth) : 0, ll = logo ? LOGO.naturalWidth * logo : 0;
  const util = larg - 2 * m - (ll ? ll + m : 0);
  const titulo = f.obra ? 'Obra: ' + f.obra : 'Obra não informada';
  ctx.font = fonte(23 * u);
  const lData = ctx.measureText(data).width;
  ctx.font = fonte(30 * u, true);
  const aoLado = ctx.measureText(titulo).width <= util - lData - 1.5 * m;       // a data vai ao lado do nome quando os dois cabem
  const por = (texto, tam, forte, cor, passo, largura = util) => {
    ctx.font = fonte(tam * u, forte);
    quebrar(ctx, texto, largura).forEach(t => itens.push({t, fo: fonte(tam * u, forte), cor, passo: passo * u}));
  };
  por(titulo, 30, true, COR.escuro, 39);
  if (aoLado) itens[0].data = [data, util - lData];
  if (f.comodo || f.disciplina || f.situacao) {
    ctx.font = fonte(21 * u, true);
    const lTag = f.situacao ? ctx.measureText(f.situacao).width + 24 * u : 0;
    por([f.comodo, f.disciplina].filter(Boolean).join(' · ') || ' ', 26, true, COR.marinho, 36, util - lTag - m);
    if (f.situacao) { const l = itens.findLast(i => i.cor === COR.marinho); ctx.font = l.fo; l.tag = [f.situacao, l.t.trim() ? ctx.measureText(l.t).width + 14 * u : 0, lTag]; }
  }
  if (f.endereco && cfg.carimbo.endereco) por(f.endereco, 23, false, COR.suave, 30);
  if (!aoLado) por(data, 23, false, COR.suave, 30);
  ctx.font = fonte(20 * u);
  const mais = [cfg.carimbo.numero && f.num ? 'Foto ' + f.num : '', textoCoord(f), cfg.carimbo.resp].filter(Boolean).reduce((l, t) => {           // quebra entre os dados, não no meio deles
    if (l.length && ctx.measureText(l.at(-1) + '  ·  ' + t).width <= util) l[l.length - 1] += '  ·  ' + t; else l.push(t);
    return l;
  }, []);
  for (const t of mais) por(t, 20, false, COR.suave, 28);
  if (f.obs) por('Obs.: ' + f.obs, 23, false, COR.escuro, 30);
  const texto = itens.reduce((s, i) => s + i.passo, 0) + 26 * u;
  return {itens, m, u, logo, ll, altura: Math.round(Math.max(texto, logo ? LOGO.naturalHeight * logo + 30 * u : 0))};
}
function pintarFaixa(ctx, x, larg, y0) {
  const {u, m} = x;
  ctx.fillStyle = COR.branco;
  ctx.fillRect(0, y0, larg, x.altura);
  ctx.fillStyle = COR.marinho;
  ctx.fillRect(0, y0, larg, Math.max(4 * u, 1));
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let y = y0 + 13 * u;
  for (const i of x.itens) {
    const meio = y + i.passo / 2;
    ctx.font = i.fo;
    ctx.fillStyle = i.cor;
    ctx.fillText(i.t, m, meio);
    if (i.data) { ctx.font = fonte(23 * u); ctx.fillStyle = COR.suave; ctx.fillText(i.data[0], m + i.data[1], meio); }
    if (i.tag) {
      ctx.beginPath();
      ctx.roundRect(m + i.tag[1], meio - 15 * u, i.tag[2], 30 * u, 7 * u);
      ctx.fillStyle = SITUACOES[i.tag[0]] || COR.suave;
      ctx.fill();
      ctx.font = fonte(21 * u, true);
      ctx.fillStyle = COR.branco;
      ctx.fillText(i.tag[0], m + i.tag[1] + 12 * u, meio);
    }
    y += i.passo;
  }
  if (x.logo) { const l = LOGO.naturalWidth * x.logo, a = LOGO.naturalHeight * x.logo; ctx.drawImage(LOGO, larg - m - l, y0 + 2 * u + (x.altura - a) / 2, l, a); }
}

/** Foto com as marcações e, embaixo, a faixa com os dados. A faixa não cobre a imagem. */
function compor(imagem, larg, alt, f, sel, tela = el('canvas')) {
  let ctx = tela.getContext('2d'), x = null;
  if (f.carimbo) {
    x = medirFaixa(ctx, f, larg, Math.max(larg, alt) / 1000);
    const k = Math.sqrt(16.5e6 / (larg * (alt + x.altura)));     // limite do iPhone para uma imagem desenhada
    if (k < 1) { larg = Math.floor(larg * k); alt = Math.floor(alt * k); x = medirFaixa(ctx, f, larg, Math.max(larg, alt) / 1000); }
  }
  tela.width = larg;
  tela.height = alt + (x?.altura || 0);
  ctx = tela.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagem, 0, 0, larg, alt);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, larg, alt);
  ctx.clip();
  const caixas = desenharNotas(ctx, larg, alt, f, sel);
  ctx.restore();
  if (x) pintarFaixa(ctx, x, larg, alt);
  return {tela, caixas, larg, alt};
}

/** Clareia e dá contraste. claro e contraste vão de -100 a 100. */
function ajustarLuz(tela, a) {
  if (!a || (!a.claro && !a.contraste)) return tela;
  const c = tela.getContext('2d'), img = c.getImageData(0, 0, tela.width, tela.height), d = img.data, t = new Uint8ClampedArray(256), g = 2 ** (-a.claro / 60), k = 1 + a.contraste / 100;
  for (let i = 0; i < 256; i++) t[i] = ((i / 255) ** g - .5) * k * 255 + 127.5;
  for (let i = 0; i < d.length; i += 4) { d[i] = t[d[i]]; d[i + 1] = t[d[i + 1]]; d[i + 2] = t[d[i + 2]]; }
  c.putImageData(img, 0, 0);
  return tela;
}
/** Sugere claridade e contraste olhando a distribuição dos tons. */
function luzAutomatica(tela) {
  const p = reduzir(tela, tela.width, tela.height, 0, 200), d = p.getContext('2d').getImageData(0, 0, p.width, p.height).data, h = new Array(256).fill(0);
  for (let i = 0; i < d.length; i += 4) h[Math.round(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11)]++;
  const total = d.length / 4, corte = q => { let s = 0; return h.findIndex(v => (s += v) >= q * total); }, meio = Math.max(corte(.5), 4), faixa = Math.max(corte(.98) - corte(.02), 20);
  return {claro: limitar(Math.round(60 * Math.log2(Math.log(meio / 255) / Math.log(.46))), -10, 90), contraste: limitar(Math.round((215 / faixa - 1) * 60), 0, 40)};
}

// --- dados gravados na foto (EXIF): data, local, obra e observações ---

const asciiJson = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
/** O que o programa do PC lê. */
const ficha = f => ({'camera-de-obra': 2, obra: f.obra, endereco: f.endereco, comodo: f.comodo, disciplina: f.disciplina, situacao: f.situacao, num: f.num, lat: f.lat, lon: f.lon,
  obraLat: f.obraLat, obraLon: f.obraLon, obs: f.obs, notas: f.notas.filter(n => n.texto || n.t === 'medida').map(n => ({texto: n.t === 'medida' ? enxuto(textoMedida(medidaDe(f, n)) + ' ' + (n.texto || '')) : n.texto})),
  quando: Math.round(f.quando / 1000), carimbada: f.carimbo, largura: f.saiLarg, altura: f.saiAlt, alturaFoto: f.saiFoto});

function blocoIfd(entradas, base) {
  entradas.sort((a, b) => a[0] - b[0]);
  const tabela = 2 + entradas.length * 12 + 4, v = new DataView(new ArrayBuffer(tabela)), dados = [];
  v.setUint16(0, entradas.length, true);
  entradas.forEach(([tag, tipo, qtd, bytes], i) => {
    const p = 2 + i * 12;
    v.setUint16(p, tag, true);
    v.setUint16(p + 2, tipo, true);
    v.setUint32(p + 4, qtd, true);
    if (bytes.length <= 4) bytes.forEach((b, k) => v.setUint8(p + 8 + k, b));
    else {
      v.setUint32(p + 8, base + tabela + dados.length, true);
      for (const b of bytes) dados.push(b);
      if (dados.length % 2) dados.push(0);
    }
  });
  return [...new Uint8Array(v.buffer), ...dados];
}
const CAMERA0 = [0x010F, 0x0110], CAMERA1 = [0x829A, 0x829D, 0x8822, 0x8827, 0x9201, 0x9202, 0x9203, 0x9204, 0x9207, 0x9209, 0x920A, 0xA001, 0xA402, 0xA403, 0xA405, 0xA432, 0xA433, 0xA434];
/** Lê do JPEG da câmera a posição e os dados da lente (modelo, exposição, ISO…), já na ordem de bytes que montarExif usa. */
function lerExif(dados) {
  const v = new DataView(dados), sai = {volta: 0, ifd0: [], exif: [], cortes: []};
  try {
    for (let p = 2; p + 4 < v.byteLength && v.getUint8(p) === 0xFF && v.getUint8(p + 1) !== 0xDA;) {
      const tam = v.getUint16(p + 2) + 2;
      if (v.getUint8(p + 1) === 0xE1 && v.getUint32(p + 4) === 0x45786966) {
        const t = p + 10, le = v.getUint16(t) === 0x4949, larg = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8}, passo = {3: 2, 4: 4, 5: 4, 9: 4, 10: 4};
        const ler = (onde, quer, guarda) => {
          let sub = 0;
          for (let i = 0, n = v.getUint16(t + onde, le); i < n; i++) {
            const e = t + onde + 2 + i * 12, tag = v.getUint16(e, le), tipo = v.getUint16(e + 2, le), q = v.getUint32(e + 4, le), b = q * (larg[tipo] || 0);
            if (tag === 0x8769) sub = v.getUint32(e + 8, le);
            if (tag === 0x0112) sai.volta = {1: 0, 6: 1, 3: 2, 8: 3}[v.getUint16(e + 8, le)] ?? 0;
            if (!quer.includes(tag) || !b || b > 200) continue;
            const o = b > 4 ? t + v.getUint32(e + 8, le) : e + 8, bytes = [...new Uint8Array(dados, o, b)], k = passo[tipo];
            if (k && !le) for (let x = 0; x < b; x += k) bytes.splice(x, k, ...bytes.slice(x, x + k).reverse());
            guarda.push([tag, tipo, q, bytes]);
          }
          return sub;
        };
        const sub = ler(v.getUint32(t + 4, le), CAMERA0, sai.ifd0);
        if (sub) ler(sub, CAMERA1, sai.exif);
        sai.cortes.push([p, p + tam]);
      }
      p += tam;
    }
  } catch { /* EXIF fora do padrão: segue sem ele */ }
  return sai;
}
function montarExif(f, volta = 0, cam = {ifd0: [], exif: []}) {
  const txt = (tag, s) => { const b = [...new TextEncoder().encode(s), 0]; return [tag, 2, b.length, b]; };
  const windows = (tag, s) => { const b = []; for (let i = 0; i <= s.length; i++) { const c = i < s.length ? s.charCodeAt(i) : 0; b.push(c & 255, c >> 8); } return [tag, 1, b.length, b]; };
  const l32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24], curto = (tag, n) => [tag, 3, 1, [n & 255, n >> 8]];
  const fracoes = (tag, lista) => [tag, 5, lista.length, lista.flatMap(([a, b]) => [...l32(a), ...l32(b)])];
  const p = partes(f.quando, f.fuso), data = `${p.a}:${p.m}:${p.d} ${p.h}:${p.n}:${p.s}`, af = Math.abs(f.fuso), fuso = `${f.fuso < 0 ? '-' : '+'}${dois(Math.floor(af / 60))}:${dois(af % 60)}`;
  const x = ficha(f), titulo = f.obra ? `Obra: ${f.obra}${f.comodo ? ' - ' + f.comodo : ''}` : f.comodo;
  const recados = [f.disciplina, f.situacao, f.endereco, f.obs, ...x.notas.map(n => n.texto)].filter(t => t && t.trim()).join('; ');
  const comentario = [...new TextEncoder().encode('ASCII\0\0\0' + asciiJson(x))];
  const ifd0 = (pExif, pGps) => blocoIfd([curto(0x0112, [1, 6, 3, 8][volta]), ...cam.ifd0, txt(0x0131, 'Camera de Obra'), txt(0x0132, data),
    ...(titulo ? [txt(0x010E, titulo + (recados ? '. ' + recados : '')), windows(0x9C9B, titulo)] : []), ...(recados ? [windows(0x9C9C, recados)] : []), ...(cfg.carimbo.resp ? [txt(0x013B, cfg.carimbo.resp)] : []),
    [0x8769, 4, 1, l32(pExif)], ...(f.lat != null ? [[0x8825, 4, 1, l32(pGps)]] : [])], 8);
  const exif = base => blocoIfd([[0x9000, 7, 4, [48, 50, 51, 50]], txt(0x9003, data), txt(0x9004, data), txt(0x9010, fuso), txt(0x9011, fuso), txt(0x9012, fuso), [0x9286, 7, comentario.length, comentario], ...cam.exif], base);
  const gms = v => { v = Math.abs(v); const g = Math.floor(v), mi = Math.floor((v - g) * 60), s = ((v - g) * 60 - mi) * 60; return [[g, 1], [mi, 1], [Math.round(s * 10000), 10000]]; };
  const gps = base => f.lat == null ? [] : blocoIfd([[0, 1, 4, [2, 3, 0, 0]], txt(1, f.lat < 0 ? 'S' : 'N'), fracoes(2, gms(f.lat)), txt(3, f.lon < 0 ? 'W' : 'E'), fracoes(4, gms(f.lon)),
    ...(f.altitude != null ? [[5, 1, 1, [f.altitude < 0 ? 1 : 0]], fracoes(6, [[Math.round(Math.abs(f.altitude) * 10), 10]])] : []), ...(f.precisao ? [fracoes(0x1F, [[Math.round(f.precisao * 100), 100]])] : [])], base);
  const pExif = 8 + ifd0(0, 0).length, pGps = pExif + exif(pExif).length;
  const tiff = [0x49, 0x49, 42, 0, 8, 0, 0, 0, ...ifd0(pExif, pGps), ...exif(pExif), ...gps(pGps)], tam = tiff.length + 8;
  if (tam > 65000) return montarExif({...f, obs: f.obs.slice(0, 300), notas: f.notas.filter(n => n.texto).slice(0, 10).map(n => ({t: 'seta', texto: n.texto.slice(0, 200)}))}, volta, cam);     // limite do JPEG
  return new Uint8Array([0xFF, 0xE1, tam >> 8, tam & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}
/** Põe os dados no começo do JPEG, no lugar dos que ele tinha. quartos: voltas a mais para endireitar. de: arquivo da câmera de onde vêm os dados da lente. */
function comExif(dados, f, quartos = 0, de = dados) {
  const j = new Uint8Array(dados), tem = lerExif(dados), seg = montarExif(f, (tem.volta + quartos) % 4, de === dados ? tem : lerExif(de)), partes = [j.subarray(0, 2), seg];
  let p = 2;
  for (const [a, b] of tem.cortes) { partes.push(j.subarray(p, a)); p = b; }
  partes.push(j.subarray(p));
  const out = new Uint8Array(partes.reduce((s, x) => s + x.length, 0));
  partes.reduce((o, x) => (out.set(x, o), o + x.length), 0);
  return out.buffer;
}
/** Vídeo MP4: os dados vão numa caixa livre no fim do arquivo, que os tocadores ignoram. */
function comFicha(dados, f) {
  const j = new TextEncoder().encode(asciiJson(ficha(f))), out = new Uint8Array(dados.byteLength + 8 + j.length);
  out.set(new Uint8Array(dados));
  new DataView(out.buffer).setUint32(dados.byteLength, 8 + j.length);
  out.set([0x66, 0x72, 0x65, 0x65], dados.byteLength + 4);
  out.set(j, dados.byteLength + 8);
  return out.buffer;
}
/** Data e hora originais de uma foto escolhida da fototeca, se ela trouxer. */
function lerDataDoExif(bytes) {
  const texto = new TextDecoder('latin1').decode(bytes.subarray(0, 131072));
  const achados = [...texto.matchAll(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/g)].filter(m => +m[1] > 1990).sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (!achados.length) return null;
  const m = achados[0];
  return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}
