'use strict';
// Desenho do carimbo e das setas, e os dados que vão gravados dentro da foto.
// O desenho é igual ao do programa "Fotos do iPhone" do PC.

const COR = {vermelho: '#e0212b', branco: '#ffffff', escuro: '#14202e', suave: '#46525f', marinho: '#16324f'};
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

function desenharSeta(ctx, de, ate, u) {
  const dist = Math.hypot(ate[0] - de[0], ate[1] - de[1]);
  if (dist < 6 * u) return;
  const dx = (ate[0] - de[0]) / dist, dy = (ate[1] - de[1]) / dist;
  const cabeca = Math.min(34 * u, dist * .7), asa = Math.min(14 * u, dist * .3), haste = Math.min(3.6 * u, dist * .08);
  const base = [ate[0] - dx * cabeca, ate[1] - dy * cabeca];
  const pontos = [[de, haste], [base, haste], [base, asa], [ate, 0], [base, -asa], [base, -haste], [de, -haste]]
    .map(([p, k]) => [p[0] - dy * k, p[1] + dx * k]);
  ctx.beginPath();
  pontos.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p));
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COR.branco;
  ctx.lineWidth = 5 * u;
  ctx.stroke();
  ctx.fillStyle = COR.vermelho;
  ctx.fill();
}

/** Desenha setas e caixas de texto. Devolve onde ficou cada caixa, para o dedo achar. */
function desenharNotas(ctx, larg, alt, notas, escolhida) {
  const u = Math.max(larg, alt) / 1000;
  return notas.map((nota, n) => {
    const ponta = [nota.x * larg, nota.y * alt], centro = [nota.cx * larg, nota.cy * alt], texto = nota.texto.trim();
    if (!texto && n !== escolhida) {
      desenharSeta(ctx, centro, ponta, u);
      return [centro[0] - 12 * u, centro[1] - 12 * u, centro[0] + 12 * u, centro[1] + 12 * u];
    }
    ctx.font = fonte(24 * u, true);
    const linhas = quebrar(ctx, texto || 'Escreva a observação', larg * (larg >= alt ? .34 : .5));
    const passo = 31 * u, folga = 12 * u;
    const cl = Math.max(...linhas.map(t => ctx.measureText(t).width)) + 2 * folga, ca = passo * linhas.length + 1.2 * folga;
    const x0 = Math.min(Math.max(centro[0] - cl / 2, 3 * u), Math.max(larg - cl - 3 * u, 0));
    const y0 = Math.min(Math.max(centro[1] - ca / 2, 3 * u), Math.max(alt - ca - 3 * u, 0));
    const meio = [x0 + cl / 2, y0 + ca / 2], dx = ponta[0] - meio[0], dy = ponta[1] - meio[1];
    const k = Math.min(dx ? cl / 2 / Math.abs(dx) : 9e9, dy ? ca / 2 / Math.abs(dy) : 9e9);
    if (k < 1) desenharSeta(ctx, [meio[0] + dx * k, meio[1] + dy * k], ponta, u);
    ctx.beginPath();
    ctx.roundRect(x0, y0, cl, ca, 8 * u);
    ctx.fillStyle = COR.branco;
    ctx.fill();
    ctx.strokeStyle = n === escolhida ? '#0b57d0' : COR.vermelho;
    ctx.lineWidth = (n === escolhida ? 5 : 3) * u;
    ctx.stroke();
    ctx.fillStyle = texto ? COR.escuro : COR.suave;
    ctx.textBaseline = 'middle';
    linhas.forEach((t, i) => ctx.fillText(t, x0 + folga, y0 + .6 * folga + passo * (i + .5)));
    return [x0, y0, x0 + cl, y0 + ca];
  });
}

/** Foto com as setas e, embaixo, a faixa com obra, endereço, data e observação. A faixa não cobre a imagem. */
function compor(imagem, larg, alt, f, escolhida, tela = document.createElement('canvas')) {
  let ctx = tela.getContext('2d');
  const u = Math.max(larg, alt) / 1000, m = 18 * u, util = larg - 2 * m, linhas = [];
  let faixa = 0, aoLado = false, lData = 0;
  const data = dataHora(f.quando, f.fuso);
  if (f.carimbo) {
    ctx.font = fonte(23 * u);
    lData = ctx.measureText(data).width;
    aoLado = util - lData - 2 * m > .45 * util;
    const por = (texto, forte, cor, passo, largura) => {
      const fo = fonte((forte ? 30 : 23) * u, forte);
      ctx.font = fo;
      quebrar(ctx, texto, largura).forEach(t => linhas.push([t, fo, cor, passo * u]));
    };
    por(f.obra ? 'Obra: ' + f.obra : 'Obra não informada', true, COR.escuro, 39, aoLado ? util - lData - 2 * m : util);
    if (f.endereco) por(f.endereco, false, COR.suave, 30, util);
    if (!aoLado) por(data, false, COR.suave, 30, util);
    if (f.obs) por('Obs.: ' + f.obs, false, COR.escuro, 30, util);
    faixa = Math.round(linhas.reduce((s, l) => s + l[3], 0) + 26 * u);
  }
  tela.width = larg;
  tela.height = alt + faixa;
  ctx = tela.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = COR.branco;
  ctx.fillRect(0, 0, larg, alt + faixa);
  ctx.drawImage(imagem, 0, 0, larg, alt);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, larg, alt);
  ctx.clip();
  const caixas = desenharNotas(ctx, larg, alt, f.notas, escolhida);
  ctx.restore();
  if (faixa) {
    ctx.fillStyle = COR.marinho;
    ctx.fillRect(0, alt, larg, Math.max(4 * u, 1));
    ctx.textBaseline = 'middle';
    let y = alt + 13 * u;
    if (aoLado) {
      ctx.font = fonte(23 * u);
      ctx.fillStyle = COR.suave;
      ctx.fillText(data, larg - m - lData, y + 39 * u / 2);
    }
    for (const [t, fo, cor, passo] of linhas) {
      ctx.font = fo;
      ctx.fillStyle = cor;
      ctx.fillText(t, m, y + passo / 2);
      y += passo;
    }
  }
  return {tela, caixas, alturaFoto: alt};
}

const dois = n => String(n).padStart(2, '0');
/** Data no fuso em que a foto foi feita. fuso: minutos a somar ao horário universal. */
function partes(quando, fuso) {
  const d = new Date(quando + fuso * 60000);
  return {a: d.getUTCFullYear(), m: dois(d.getUTCMonth() + 1), d: dois(d.getUTCDate()), h: dois(d.getUTCHours()), n: dois(d.getUTCMinutes()), s: dois(d.getUTCSeconds())};
}
function dataHora(quando, fuso) { const p = partes(quando, fuso); return `${p.d}/${p.m}/${p.a} ${p.h}h${p.n}`; }

// --- dados gravados na foto (EXIF): data, local, obra e observações ---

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

function montarExif(f) {
  const txt = (tag, s) => { const b = [...new TextEncoder().encode(s), 0]; return [tag, 2, b.length, b]; };
  const windows = (tag, s) => { const b = []; for (let i = 0; i <= s.length; i++) { const c = i < s.length ? s.charCodeAt(i) : 0; b.push(c & 255, c >> 8); } return [tag, 1, b.length, b]; };
  const l32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24], curto = (tag, n) => [tag, 3, 1, [n & 255, n >> 8]];
  const fracoes = (tag, lista) => [tag, 5, lista.length, lista.flatMap(([a, b]) => [...l32(a), ...l32(b)])];
  const p = partes(f.quando, f.fuso), data = `${p.a}:${p.m}:${p.d} ${p.h}:${p.n}:${p.s}`;
  const af = Math.abs(f.fuso), fuso = `${f.fuso < 0 ? '-' : '+'}${dois(Math.floor(af / 60))}:${dois(af % 60)}`;
  const titulo = f.carimbo && f.obra ? 'Obra: ' + f.obra : '';
  const recados = [f.endereco, f.obs, ...f.notas.map(n => n.texto)].filter(x => x && x.trim()).join('; ');
  const ficha = JSON.stringify({'camera-de-obra': 1, obra: f.carimbo ? f.obra : '', endereco: f.carimbo ? f.endereco : '', lat: f.lat, lon: f.lon,
    obraLat: f.obraLat, obraLon: f.obraLon, obs: f.obs, notas: f.notas, quando: Math.round(f.quando / 1000), carimbada: f.carimbo, largura: f.larg, altura: f.altura, alturaFoto: f.alturaFoto})
    .replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const comentario = [...new TextEncoder().encode('ASCII\0\0\0' + ficha)];
  const ifd0 = (pExif, pGps) => blocoIfd([curto(0x0112, 1), txt(0x0131, 'Camera de Obra'), txt(0x0132, data),
    ...(titulo ? [txt(0x010E, titulo + (recados ? '. ' + recados : '')), windows(0x9C9B, titulo)] : []), ...(recados ? [windows(0x9C9C, recados)] : []),
    [0x8769, 4, 1, l32(pExif)], ...(f.lat != null ? [[0x8825, 4, 1, l32(pGps)]] : [])], 8);
  const exif = base => blocoIfd([[0x9000, 7, 4, [48, 50, 51, 50]], txt(0x9003, data), txt(0x9004, data), txt(0x9010, fuso), txt(0x9011, fuso), txt(0x9012, fuso),
    [0x9286, 7, comentario.length, comentario]], base);
  const gms = v => { v = Math.abs(v); const g = Math.floor(v), mi = Math.floor((v - g) * 60), s = ((v - g) * 60 - mi) * 60; return [[g, 1], [mi, 1], [Math.round(s * 10000), 10000]]; };
  const gps = base => f.lat == null ? [] : blocoIfd([[0, 1, 4, [2, 3, 0, 0]], txt(1, f.lat < 0 ? 'S' : 'N'), fracoes(2, gms(f.lat)), txt(3, f.lon < 0 ? 'W' : 'E'), fracoes(4, gms(f.lon)),
    ...(f.precisao ? [fracoes(0x1F, [[Math.round(f.precisao * 100), 100]])] : [])], base);
  const pExif = 8 + ifd0(0, 0).length, pGps = pExif + exif(pExif).length;
  const tiff = [0x49, 0x49, 42, 0, 8, 0, 0, 0, ...ifd0(pExif, pGps), ...exif(pExif), ...gps(pGps)];
  const tam = tiff.length + 8;
  if (tam > 65000) return montarExif({...f, obs: f.obs.slice(0, 300), notas: f.notas.slice(0, 10).map(n => ({...n, texto: n.texto.slice(0, 200)}))});   // limite do JPEG
  return new Uint8Array([0xFF, 0xE1, tam >> 8, tam & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
}

/** Põe os dados logo no começo do JPEG. */
function comExif(jpeg, f) {
  const seg = montarExif(f), out = new Uint8Array(jpeg.length + seg.length);
  out.set(jpeg.subarray(0, 2));
  out.set(seg, 2);
  out.set(jpeg.subarray(2), 2 + seg.length);
  return out;
}

/** Data e hora originais de uma foto escolhida da fototeca, se ela trouxer. */
function lerDataDoExif(bytes) {
  const texto = new TextDecoder('latin1').decode(bytes.subarray(0, 131072));
  const achados = [...texto.matchAll(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/g)].filter(m => +m[1] > 1990);
  if (!achados.length) return null;
  const m = achados.sort((a, b) => a[0] < b[0] ? -1 : 1)[0];
  return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}
