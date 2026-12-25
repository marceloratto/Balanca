'use strict';
// Aproximar: acha as pessoas na imagem e dá o maior zoom que não corta ninguém. Tudo dentro do iPhone.

const FOLGA = .05;                   // espaço livre em cada borda, em fração do quadro
let rede = null, enquadrando = null;

/** Detector de pessoas (5,5 MB). Vem da internet na primeira vez e depois fica guardado no app. */
function carregarRede() {
  return rede ||= (async () => {
    const tf = await import('./pessoas/tf.js');
    if (!await tf.setBackend('webgl').catch(() => false)) await tf.setBackend('cpu');
    await tf.ready();
    const m = await tf.loadGraphModel('pessoas/modelo.json');
    const achar = async tela => {
      const t = tf.tidy(() => m.execute(tf.cast(tf.expandDims(tf.browser.fromPixels(tela), 0), 'float32'), 'tower_0/detections')), d = await t.data();
      t.dispose();
      return d;
    };
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    c.getContext('2d').fillRect(0, 0, 512, 512);
    await achar(c);                                              // a primeira vez é lenta: prepara a placa de vídeo
    return achar;
  })().catch(e => { rede = null; throw e; });
}

/** Pessoas no quadro atual, com a foto de pé: [{x0, y0, x1, y1, nota}], de 0 a 1. */
async function acharPessoas() {
  const achar = await carregarRede(), v = $('video'), c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true}), q = quartosDoAparelho();
  c.width = c.height = 512;
  g.translate(256, 256);
  g.rotate(q * Math.PI / 2);
  g.drawImage(v, -256, -256, 512, 512);
  const d = await achar(c), ps = [];
  for (let i = 0; i < d.length; i += 6) if (d[i + 5] === 0 && d[i + 4] >= .28) ps.push({x0: limitar(d[i] / 512, 0, 1), y0: limitar(d[i + 1] / 512, 0, 1), x1: limitar(d[i + 2] / 512, 0, 1), y1: limitar(d[i + 3] / 512, 0, 1), nota: d[i + 4]});
  const area = p => (p.x1 - p.x0) * (p.y1 - p.y0), comum = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)), ficam = [];
  for (const p of ps.sort((a, b) => b.nota - a.nota)) if (area(p) > .0004 && !ficam.some(f => comum(p, f) / (area(p) + area(f) - comum(p, f)) > .5)) ficam.push(p);
  return ficam;
}
const naBorda = ps => ps.some(p => p.x0 < .012 || p.x1 > .988 || p.y0 < .012);                  // embaixo não conta: em foto de perto as pernas já ficam de fora
/** Quantas vezes dá para aproximar sem cortar ninguém. O zoom fecha sempre em torno do centro. */
function cabe(ps) {
  let m = .01;
  for (const p of ps) m = Math.max(m, .5 - p.x0, p.x1 - .5, .5 - p.y0, (p.y1 > .985 ? p.y0 + (p.y1 - p.y0) * .8 : p.y1) - .5);
  return (.5 - FOLGA) / m;
}

function aproximar() { return enquadrando ||= enquadrar().finally(() => { enquadrando = null; pintarEnquadrar(); }); }
async function enquadrar() {
  const lim = faixa?.getCapabilities?.().zoom, desta = faixa, antes = zoom;
  if (contando || tirando || gravador) return;
  if (!lim || !(lim.max > lim.min)) return recado('Esta câmera não tem zoom');
  const longa = setTimeout(() => recado('Preparando. Na primeira vez demora um pouco.'), 1500);
  pintarEnquadrar('Procurando…');
  try {
    await carregarRede();
    clearTimeout(longa);
    let z = limitar(1, lim.min, lim.max), teto = lim.max, ps = [], solto = false;
    const ir = async v => { z = v; await aplicarZoom(v); await espera(650); };                   // a imagem leva um instante para trocar de lente
    if (Math.abs(zoom - z) > .02) await ir(z);
    for (let volta = 0; ; volta++) {                             // olha, ajusta e olha de novo: só para depois de conferir o último zoom
      if (faixa !== desta || contando) return;
      ps = await acharPessoas();
      solto = ps.length > 0 && !naBorda(ps);
      if (!ps.length || volta === 6) break;
      const vezes = cabe(ps);
      if (!solto) {                                              // alguém na borda: abre o quadro e não passa mais daqui
        if (z <= lim.min + .01) break;
        teto = z * .96;
        await ir(Math.max(lim.min, z * (volta ? .88 : .6)));
      } else if (vezes < .95 || vezes > (volta ? 1.15 : 1.05) && volta < 3) {
        const alvo = limitar(z * vezes, lim.min, teto);
        if (Math.abs(alvo / z - 1) < .03) break;
        if (vezes < 1) teto = alvo;
        await ir(alvo);
      } else break;
    }
    anotar(`aproximar: ${ps.length} pessoa(s), zoom ${zoom.toFixed(2)}${solto ? '' : ', alguém na borda'}`);
    if (!ps.length) { await aplicarZoom(antes); return recado('Não achei pessoas. Use os botões de zoom.'); }
    marcarPessoas(ps);
    bip(solto ? 990 : 440, .12, .2);
    const n = ps.length === 1 ? '1 pessoa' : `${ps.length} pessoas`, x = (Math.min(...ps.map(p => p.x0)) + Math.max(...ps.map(p => p.x1))) / 2;
    recado(!solto ? 'Tem gente na borda. Afaste-se um pouco.' : !frente && Math.abs(x - .5) > .1 ? `${n}. Aponte mais para a ${x > .5 ? 'direita' : 'esquerda'} para chegar mais perto.` : `${n} no quadro`);
  } catch (e) {
    anotar('aproximar falhou: ' + e.message);
    await aplicarZoom(antes);
    recado(navigator.onLine === false ? 'O Aproximar precisa de internet na primeira vez.' : 'Não consegui aproximar. Use os botões de zoom.');
  } finally { clearTimeout(longa); }
}

/** Um quadrado em volta de cada pessoa achada, por dois segundos e meio, para conferir se faltou alguém. */
function marcarPessoas(ps) {
  const v = $('video'), c = $('visor'), k = Math.min(c.clientWidth / v.videoWidth, c.clientHeight / v.videoHeight), l = v.videoWidth * k, a = v.videoHeight * k, q = quartosDoAparelho();
  const volta = (x, y) => [[x, y], [y, 1 - x], [1 - x, 1 - y], [1 - y, x]][q];                   // da foto de pé para a tela
  $('pessoas').replaceChildren(...ps.map(p => {
    const [[ax, ay], [bx, by]] = [volta(p.x0, p.y0), volta(p.x1, p.y1)], x = Math.min(ax, bx), l1 = Math.abs(ax - bx), i = el('i');
    Object.assign(i.style, {left: (c.clientWidth - l) / 2 + (frente ? 1 - x - l1 : x) * l + 'px', top: (c.clientHeight - a) / 2 + Math.min(ay, by) * a + 'px', width: l1 * l + 'px', height: Math.abs(ay - by) * a + 'px'});
    return i;
  }));
  clearTimeout(marcarPessoas.t);
  marcarPessoas.t = setTimeout(() => $('pessoas').replaceChildren(), 2500);
}

function pintarEnquadrar(texto) {
  const b = $('bEnquadrar');
  b.hidden = cfg.modo !== 'grupo' || !$('zooms').children.length;
  b.textContent = texto || 'Aproximar';
  b.disabled = !!texto;
  if (!b.hidden && !rede) setTimeout(() => cfg.modo === 'grupo' && carregarRede().catch(() => {}), 1200);       // deixa pronto para o primeiro toque
}
