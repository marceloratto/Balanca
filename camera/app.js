'use strict';
const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
const LADO = 3000;                 // lado maior da foto guardada, em pixels
const PERTO = 250;                 // metros: a obra a até essa distância é escolhida sozinha
const LONGE = 1000;                // metros: longe assim da obra escolhida, a escolha deixa de valer

// ---------------------------------------------------------------------------------------------
// Guardar: ajustes no aparelho (localStorage), obras e fotos no banco do app (IndexedDB)
// ---------------------------------------------------------------------------------------------

const cfg = Object.assign({modo: 'obra', frases: [], escolha: null,
  obra: {timer: 0, voz: false, carimbo: true}, grupo: {timer: 3, voz: true, carimbo: false}}, ler('cfg'));
function ler(k) { try { return JSON.parse(localStorage.getItem('camera-de-obra:' + k)) || {}; } catch { return {}; } }
function gravarCfg() { try { localStorage.setItem('camera-de-obra:cfg', JSON.stringify(cfg)); } catch { /* sem espaço: segue sem lembrar */ } }
const modo = () => cfg[cfg.modo];

const banco = new Promise((ok, erro) => {
  const p = indexedDB.open('camera-de-obra', 1);
  p.onupgradeneeded = () => { for (const l of ['obras', 'fotos', 'imagens']) p.result.createObjectStore(l, {keyPath: 'id'}); };
  p.onsuccess = () => ok(p.result);
  p.onerror = () => erro(p.error);
});
async function bd(loja, tipo, acao) {
  const t = (await banco).transaction(loja, tipo), r = acao(t.objectStore(loja));
  return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error || new Error('banco')); });
}
const guardar = (loja, v) => bd(loja, 'readwrite', s => s.put(v));
const apagar = (loja, id) => bd(loja, 'readwrite', s => s.delete(id));
const todos = loja => bd(loja, 'readonly', s => s.getAll());
const imagens = id => bd('imagens', 'readonly', s => s.get(id));        // {id, limpa, pronta}
const apagarFoto = async id => { await apagar('fotos', id); await apagar('imagens', id); };
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let obras = [], fotos = [];

// ---------------------------------------------------------------------------------------------
// Onde estou e qual é a obra
// ---------------------------------------------------------------------------------------------

let pos = null;                    // {lat, lon, precisao, hora}
let erroLocal = '';

function metros(a, b) {
  const p = Math.PI / 180, x = (b.lon - a.lon) * p * Math.cos((a.lat + b.lat) / 2 * p), y = (b.lat - a.lat) * p;
  return 6371000 * Math.hypot(x, y);
}
const distancia = o => pos && o.lat != null ? metros(pos, o) : Infinity;

function acompanharLocal() {
  if (!navigator.geolocation) { erroLocal = 'sem'; return; }
  navigator.geolocation.watchPosition(p => {
    pos = {lat: p.coords.latitude, lon: p.coords.longitude, precisao: p.coords.accuracy, hora: Date.now()};
    erroLocal = '';
    mostrarObra();
  }, e => { erroLocal = e.code === 1 ? 'negado' : 'falhou'; mostrarObra(); }, {enableHighAccuracy: true, maximumAge: 15000, timeout: 30000});
}

/** A obra do carimbo: a que a pessoa escolheu, enquanto estiver por perto; senão, a mais próxima. */
function obraAtual() {
  const e = cfg.escolha && obras.find(o => o.id === cfg.escolha.id);
  if (e) {
    const saiu = pos && cfg.escolha.lat != null && metros(pos, cfg.escolha) > LONGE && distancia(e) > LONGE;
    if (!saiu && Date.now() - cfg.escolha.hora < 12 * 3600e3) return e;
  }
  const perto = obras.filter(o => distancia(o) <= PERTO).sort((a, b) => distancia(a) - distancia(b));
  return perto[0] || null;
}
function escolherObra(o) {
  cfg.escolha = {id: o.id, hora: Date.now(), lat: pos?.lat ?? null, lon: pos?.lon ?? null};
  gravarCfg();
  mostrarObra();
}

function mostrarObra() {
  const b = $('bObra'), o = obraAtual(), com = modo().carimbo;
  b.classList.toggle('falta', com && !o);
  $('oRotulo').textContent = !com ? (cfg.modo === 'grupo' ? 'Foto de grupo' : 'Sem carimbo') : o ? 'Obra no carimbo' : 'Falta escolher';
  $('oNome').textContent = !com ? 'Sem carimbo' : o ? o.nome : 'Qual é a obra?';
  $('oEnd').textContent = !com ? 'A foto sai limpa, só com data e local gravados' : o ? o.endereco || 'Sem endereço' : 'Toque para escolher ou cadastrar';
  b.querySelector('i').textContent = !com ? '' : o ? 'Trocar' : 'Escolher';
}

/** Endereço do ponto, pelo OpenStreetMap. */
async function buscarEndereco(p) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=pt-BR&lat=${p.lat.toFixed(6)}&lon=${p.lon.toFixed(6)}`;
  const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
  try {
    const a = (await (await fetch(url, {signal: c.signal})).json()).address || {};
    const rua = [a.road || a.pedestrian || a.path || a.residential, a.house_number].filter(Boolean).join(', ');
    return [...new Set([rua, a.suburb || a.neighbourhood || a.quarter || a.village || a.city_district, a.city || a.town || a.municipality])].filter(Boolean).join(', ');
  } finally { clearTimeout(t); }
}

// ---------------------------------------------------------------------------------------------
// Câmera
// ---------------------------------------------------------------------------------------------

let fluxo = null, faixa = null, frente = false, zoom = 1, luz = false, abrindo = false;
let tamanhoFoto = null;             // {imageWidth, imageHeight} pedido ao iPhone; 48 megapixels não cabem na memória do app

async function abrirCamera() {
  if (abrindo) return;
  abrindo = true;
  fluxo?.getTracks().forEach(t => t.stop());
  const cheia = 'ImageCapture' in window;                     // a foto sai em resolução total; a prévia pode ser menor
  const tamanho = {width: {ideal: cheia ? 1920 : 4032}, height: {ideal: cheia ? 1440 : 3024}, aspectRatio: {ideal: 4 / 3}};
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), {name: 'SemSuporte'});
    fluxo = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: frente ? 'user' : 'environment'}, ...tamanho}});
    faixa = fluxo.getVideoTracks()[0];
    const desta = faixa, voltar = () => setTimeout(() => { if (document.visibilityState === 'visible' && faixa === desta && (desta.readyState !== 'live' || desta.muted)) abrirCamera(); }, 1500);
    faixa.addEventListener('ended', voltar);
    faixa.addEventListener('mute', voltar);
    $('video').srcObject = fluxo;
    $('video').classList.toggle('espelho', frente);
    await $('video').play().catch(() => {});
    $('semCamera').hidden = true;
    zoom = 1; luz = false; tamanhoFoto = null;
    mostrarLentes();
    if (cheia) new ImageCapture(faixa).getPhotoCapabilities().then(c => {
      const l = c.imageWidth?.max, a = c.imageHeight?.max;
      if (l && a) { const k = Math.min(1, 4032 / Math.max(l, a)); tamanhoFoto = {imageWidth: Math.round(l * k), imageHeight: Math.round(a * k)}; }
    }).catch(() => {});
  } catch (e) {
    fluxo = faixa = null;
    $('semCamera').hidden = false;
    const negou = e.name === 'NotAllowedError';
    $('scTitulo').textContent = negou ? 'O iPhone não liberou a câmera' : 'Não consegui abrir a câmera';
    $('scTexto').textContent = negou ? 'Toque em Tentar de novo e em Permitir. Se a pergunta não aparecer, abra Ajustes > Apps > Safari > Câmera e escolha Perguntar ou Permitir.'
      : 'Feche outros apps que estejam usando a câmera e tente de novo. Enquanto isso, dá para usar a câmera do iPhone em Fotos > Adicionar.';
  }
  abrindo = false;
}

function mostrarLentes() {
  const c = faixa?.getCapabilities?.() || {}, z = c.zoom;
  $('zooms').innerHTML = '';
  if (z && z.max > z.min && !frente) {
    for (const v of [.5, 1, 2, 3, 5].filter(v => v >= z.min - .01 && v <= z.max + .01)) {
      const b = document.createElement('button');
      b.textContent = String(v).replace('.', ',') + '×';
      b.dataset.zoom = v;
      b.onclick = () => aplicarZoom(v);
      $('zooms').append(b);
    }
  }
  pintarZoom();
  $('bLuz').hidden = !c.torch;
  $('bLuz').classList.remove('on');
}
function pintarZoom() { for (const b of $('zooms').children) b.classList.toggle('on', Math.abs(b.dataset.zoom - zoom) < .05); }
async function aplicarZoom(v) {
  const z = faixa?.getCapabilities?.().zoom;
  if (!z) return;
  zoom = Math.min(Math.max(v, z.min), z.max);
  pintarZoom();
  await faixa.applyConstraints({advanced: [{zoom}]}).catch(() => {});
}
const acender = sim => faixa?.applyConstraints({advanced: [{torch: sim}]}).catch(() => {});

async function abrirImagem(blob) {
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try { await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(img.src), 30000); }
}
/** Canvas em JPEG. Devolve a memória do canvas na hora: o iPhone tem limite e trava se acumular. */
async function emJpeg(tela, q) {
  const b = await new Promise(ok => tela.toBlob(ok, 'image/jpeg', q));
  tela.width = tela.height = 0;
  if (!b) throw new Error('faltou memória para a imagem');
  return b.arrayBuffer();
}
const jpeg = dados => abrirImagem(new Blob([dados], {type: 'image/jpeg'}));

/** Tira a foto em resolução total e devolve uma tela (canvas) já na posição certa. */
async function capturar() {
  const v = $('video');
  let origem = null, w = 0, h = 0;
  const modos = 'ImageCapture' in window && faixa?.readyState === 'live' ? (tamanhoFoto ? [tamanhoFoto, undefined] : [undefined]) : [];
  for (const ajuste of modos) {
    try {
      const blob = await Promise.race([new ImageCapture(faixa).takePhoto(ajuste), espera(4000).then(() => { throw new Error('demorou'); })]);
      origem = await abrirImagem(blob);
      w = origem.naturalWidth; h = origem.naturalHeight;
      break;
    } catch { origem = null; tamanhoFoto = null; }
  }
  if (!origem) { origem = v; w = v.videoWidth; h = v.videoHeight; }              // plano B: o próprio quadro do vídeo
  if (!w) throw new Error('a câmera não respondeu');
  const deitou = v.videoWidth && (v.videoWidth > v.videoHeight) !== (w > h) && w !== h;      // veio de lado em relação à prévia
  return reduzir(origem, w, h, (deitou ? 1 : 0) + quartosDoAparelho());
}

/** Desenha a imagem no tamanho de trabalho, girada em quartos de volta para a direita. */
function reduzir(origem, w, h, quartos = 0, lado = LADO) {
  const k = Math.min(1, lado / Math.max(w, h)), l = Math.round(w * k), a = Math.round(h * k), tela = document.createElement('canvas'), impar = quartos % 2;
  tela.width = impar ? a : l;
  tela.height = impar ? l : a;
  const c = tela.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.translate(tela.width / 2, tela.height / 2);
  c.rotate(quartos * Math.PI / 2);
  c.drawImage(origem, -l / 2, -a / 2, l, a);
  return tela;
}

// --- iPhone deitado com a rotação da tela travada: o sensor diz para que lado girar a foto ---

let deitado = 0, sinal = /iP(hone|ad|od)/.test(navigator.userAgent) ? 1 : -1, sentindo = false;   // deitado: quartos de volta para endireitar
function sentir(e) {
  const g = e.accelerationIncludingGravity;
  if (g?.x == null) return;
  const x = Math.abs(g.x), y = Math.abs(g.y);
  if (y > 7 && y > 2 * x) { sinal = g.y < 0 ? 1 : -1; deitado = 0; }         // em pé: aproveita para saber o sinal do sensor deste aparelho
  else if (x > 5 && x > 1.4 * y) deitado = g.x * sinal < 0 ? 3 : 1;
}
async function ligarSensor() {
  if (sentindo || typeof DeviceMotionEvent === 'undefined') return;
  sentindo = true;
  try { if (!DeviceMotionEvent.requestPermission || await DeviceMotionEvent.requestPermission() === 'granted') addEventListener('devicemotion', sentir); }
  catch { sentindo = false; }
}
const quartosDoAparelho = () => (screen.orientation?.angle ?? window.orientation ?? 0) === 0 && innerHeight > innerWidth ? deitado : 0;

// ---------------------------------------------------------------------------------------------
// Disparo: botão, timer e voz
// ---------------------------------------------------------------------------------------------

let contando = false, tirando = false, som = null;

function bip(freq, dur = .09) {
  try {
    som ??= new (window.AudioContext || window.webkitAudioContext)();
    som.resume();
    const o = som.createOscillator(), g = som.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(.25, som.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, som.currentTime + dur);
    o.connect(g).connect(som.destination);
    o.start();
    o.stop(som.currentTime + dur);
  } catch { /* sem som, a contagem continua na tela */ }
}

async function disparar(segundos) {
  if (contando) { contando = false; return; }                  // tocar de novo cancela a contagem
  if (tirando) return;
  if (!faixa) { abrirCamera(); return; }
  if (segundos) {
    contando = true;
    $('bTirar').classList.add('conta');
    $('numero').hidden = false;
    for (let s = segundos; s > 0 && contando; s--) {
      $('numero').textContent = s;
      bip(s === 1 ? 1250 : 880);
      if ($('bLuz').hidden === false) { acender(true); setTimeout(() => acender(luz), 120); }
      for (let i = 0; i < 10 && contando; i++) await espera(100);
    }
    $('numero').hidden = true;
    $('bTirar').classList.remove('conta');
    if (!contando) { recado('Contagem cancelada'); return; }
    contando = false;
  }
  await tirar();
}

async function tirar() {
  tirando = true;
  $('bTirar').disabled = true;
  try {
    const quando = Date.now(), tela = await capturar();
    $('clarao').classList.add('vai');
    setTimeout(() => $('clarao').classList.remove('vai'), 60);
    bip(520, .05);
    const [f, limpa] = await novaFoto(tela, quando);
    if (cfg.modo === 'obra') await abrirRevisao(f, limpa, true);
    else { await finalizar(f, limpa); mostrarFotos(); recado('Foto guardada'); }
  } catch (e) {
    recado('Não consegui tirar a foto: ' + e.message);
  }
  tirando = false;
  $('bTirar').disabled = false;
}

async function novaFoto(tela, quando, extra = {}) {
  const o = modo().carimbo ? obraAtual() : null, agora = pos && Date.now() - pos.hora < 10 * 60e3 ? pos : null;
  const f = {id: novoId(), quando, fuso: -new Date(quando).getTimezoneOffset(), lat: agora?.lat ?? null, lon: agora?.lon ?? null, precisao: agora?.precisao ?? null,
    carimbo: modo().carimbo, ...dadosDaObra(o), obs: '', notas: [], larg: tela.width, alt: tela.height, salva: 0, ...extra};
  return [f, await emJpeg(tela, .92)];
}
const dadosDaObra = o => ({obraId: o?.id ?? null, obra: o?.nome ?? '', endereco: o?.endereco ?? '', obraLat: o?.lat ?? null, obraLon: o?.lon ?? null});

/** Gera a foto final, com carimbo, setas e dados gravados, e guarda no app. */
async function finalizar(f, limpa) {
  const {tela, alturaFoto} = compor(await jpeg(limpa), f.larg, f.alt, f, null);
  f.alturaFoto = alturaFoto;
  f.altura = tela.height;
  const k = 300 / Math.max(f.larg, f.alt), mini = document.createElement('canvas');
  mini.width = Math.round(f.larg * k);
  mini.height = Math.round(f.alt * k);
  mini.getContext('2d').drawImage(tela, 0, 0, f.larg, f.alt, 0, 0, mini.width, mini.height);
  f.mini = mini.toDataURL('image/jpeg', .7);
  const pronta = comExif(new Uint8Array(await emJpeg(tela, .88)), f).buffer;
  await guardar('imagens', {id: f.id, limpa, pronta});
  await guardar('fotos', f);
  const i = fotos.findIndex(x => x.id === f.id);
  i < 0 ? fotos.push(f) : fotos[i] = f;
}

// --- voz: dizer "foto" começa a contagem ---

const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
const PALAVRA = /\b(fotos?|valendo|xis)\b/;
let ouvido = null, ouvindo = false, surdoAte = 0;

function ligarVoz() {
  if (ouvido || !modo().voz) return;
  if (!Voz) { modo().voz = false; pintarAjustes(); recado('Este iPhone não oferece comando de voz para o app. O timer continua funcionando.'); return; }
  const r = ouvido = new Voz();
  r.lang = 'pt-BR';
  r.continuous = true;
  r.interimResults = true;
  r.onstart = () => { ouvindo = true; pintarVoz(); };
  r.onresult = e => {
    if (Date.now() < surdoAte || contando || tirando || !$('revisao').hidden) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const dito = e.results[i][0].transcript.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (PALAVRA.test(dito)) {
        const s = modo().timer || 3;
        surdoAte = Date.now() + s * 1000 + 2500;                // não ouve o próprio eco da conversa
        try { r.abort(); } catch { /* já parou */ }
        disparar(s);
        return;
      }
    }
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      modo().voz = false;
      gravarCfg();
      desligarVoz();
      pintarAjustes();
      perguntar('O iPhone não liberou a voz', 'Confira se a Siri e o Ditado estão ligados em Ajustes e, quando o app perguntar, permita o Microfone e o Reconhecimento de Fala. O timer funciona sem isso.', [['Entendi', null, 'grande']]);
    }
  };
  r.onend = () => { ouvindo = false; pintarVoz(); if (ouvido === r) setTimeout(() => { if (ouvido === r) try { r.start(); } catch { /* já está ouvindo */ } }, 300); };
  try { r.start(); } catch { /* tenta de novo no próximo toque */ }
  pintarVoz();
}
function desligarVoz() { const r = ouvido; ouvido = null; ouvindo = false; try { r?.abort(); } catch { /* já parou */ } pintarVoz(); }
function pintarVoz() {
  const b = $('faixaVoz');
  b.hidden = !modo().voz;
  b.classList.toggle('ouvindo', ouvindo);
  b.textContent = `Diga “foto”. Dispara em ${modo().timer || 3} segundos.`;
}

// ---------------------------------------------------------------------------------------------
// Ajustes da tela principal
// ---------------------------------------------------------------------------------------------

function pintarAjustes() {
  const m = modo();
  document.querySelectorAll('[data-timer]').forEach(b => marcar(b, +b.dataset.timer === m.timer));
  document.querySelectorAll('[data-modo]').forEach(b => marcar(b, b.dataset.modo === cfg.modo));
  marcar($('bVoz'), m.voz);
  marcar($('bCarimbo'), m.carimbo);
  pintarVoz();
  mostrarObra();
}
function marcar(b, sim) { b.classList.toggle('on', sim); b.setAttribute('aria-pressed', sim); }

function mostrarFotos() {
  const faltam = fotos.filter(f => !f.salva).length, ultima = fotos.at(-1), cx = $('bFotos').firstElementChild;
  if (ultima) { const i = document.createElement('img'); i.src = ultima.mini; i.alt = ''; cx.replaceWith(i); }
  else if (cx.tagName === 'IMG') cx.replaceWith(document.createElement('em'));
  $('nFotos').textContent = faltam ? `${faltam} ${faltam === 1 ? 'foto' : 'fotos'}` : 'Fotos';
  $('nTexto').textContent = faltam ? 'para salvar' : '';
}

let tRecado = 0;
function recado(t) { $('recado').textContent = t; $('recado').hidden = false; clearTimeout(tRecado); tRecado = setTimeout(calar, 2600); }
function calar() { $('recado').hidden = true; }

function perguntar(titulo, texto, botoes) {
  calar();
  $('pTitulo').textContent = titulo;
  $('pTexto').textContent = texto;
  $('pBotoes').replaceChildren(...botoes.map(([rotulo, acao, classe]) => {
    const b = document.createElement('button');
    b.className = classe || 'outro';
    b.textContent = rotulo;
    b.onclick = () => { fecharFolha(); acao?.(); };
    return b;
  }));
  $('veu').hidden = $('pergunta').hidden = false;
}
function fecharFolha() { $('veu').hidden = $('pergunta').hidden = $('escrever').hidden = true; }

// ---------------------------------------------------------------------------------------------
// Revisão: setas e observação
// ---------------------------------------------------------------------------------------------

let R = null;                      // {f, limpa, base, nova, escolhida, caixas, area}
let arrasto = null, quadro = 0, querTexto = false;

async function abrirRevisao(f, limpa, nova) {
  const base = reduzir(await jpeg(limpa), f.larg, f.alt, 0, 1800);
  if (R) R.base.width = 0;
  R = {f, limpa, base, nova, escolhida: null, caixas: [], area: null};
  $('revisao').hidden = false;
  $('rTitulo').textContent = dataHora(f.quando, f.fuso);
  redesenhar();
}

function redesenhar() { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(desenharRevisao); }
function desenharRevisao() {
  if (!R) return;
  const {f} = R, cx = $('rPapel'), livreL = cx.clientWidth - 16, livreA = cx.clientHeight, dpr = Math.min(devicePixelRatio || 1, 3);
  const falta = f.carimbo && !f.obra;
  $('rObra').classList.toggle('falta', falta);
  $('rObra').textContent = falta ? 'Qual é a obra? Toque para escolher' : f.carimbo ? 'Obra: ' + f.obra : 'Sem carimbo. Toque para carimbar com uma obra';
  $('rDica').textContent = R.escolhida == null ? 'Toque no ponto que quer destacar e arraste até onde vai ficar o texto.' : 'Arraste a ponta ou o texto para ajustar.';
  $('rApagar').disabled = $('rTexto').disabled = R.escolhida == null;
  const c = $('rCanvas');
  let r;
  for (const sobra of [.86, .78, .68, .55]) {                  // reserva lugar para a faixa do carimbo
    const k = Math.min(livreL / f.larg, livreA * (f.carimbo ? sobra : 1) / f.alt);
    r = compor(R.base, Math.round(f.larg * k * dpr), Math.round(f.alt * k * dpr), f, R.escolhida, c);
    if (c.height / dpr <= livreA) break;
  }
  c.style.width = c.width / dpr + 'px';
  c.style.height = c.height / dpr + 'px';
  R.caixas = r.caixas.map(q => q.map(v => v / dpr));
  R.area = [c.width / dpr, r.alturaFoto / dpr];
}

function noPapel(e) {
  const q = $('rCanvas').getBoundingClientRect(), [l, a] = R.area, x = e.clientX - q.left, y = e.clientY - q.top;
  return {px: x, py: y, x: Math.min(Math.max(x / l, 0), 1), y: Math.min(Math.max(y / a, 0), 1), dentro: x >= 0 && y >= 0 && x <= l && y <= a};
}
$('rCanvas').addEventListener('pointerdown', e => {
  if (!R?.area) return;
  const p = noPapel(e), [l, a] = R.area, notas = R.f.notas;
  $('rCanvas').setPointerCapture?.(e.pointerId);
  // primeiro a ponta da seta escolhida, depois caixas, depois outras pontas; senão, seta nova
  const ordem = notas.map((_, n) => n).sort((x, y) => (y === R.escolhida) - (x === R.escolhida) || y - x);
  const ponta = ordem.find(n => Math.hypot(notas[n].x * l - p.px, notas[n].y * a - p.py) < 24);
  const caixa = ordem.find(n => { const q = R.caixas[n]; return q && p.px >= q[0] - 8 && p.px <= q[2] + 8 && p.py >= q[1] - 8 && p.py <= q[3] + 8; });
  if (ponta != null && (caixa == null || ponta === R.escolhida)) arrasto = {tipo: 'ponta', n: ponta, p};
  else if (caixa != null) arrasto = {tipo: 'caixa', n: caixa, p, dx: notas[caixa].cx - p.x, dy: notas[caixa].cy - p.y};
  else if (p.dentro) arrasto = {tipo: 'nova', p, n: null};
  else return;
  if (arrasto.n != null) { arrasto.jaEstava = R.escolhida === arrasto.n; R.escolhida = arrasto.n; redesenhar(); }
});
$('rCanvas').addEventListener('pointermove', e => {
  if (!arrasto || !R) return;
  const p = noPapel(e), andou = Math.hypot(p.px - arrasto.p.px, p.py - arrasto.p.py);
  if (andou > 8) arrasto.mexeu = true;
  if (!arrasto.mexeu) return;
  if (arrasto.tipo === 'nova' && arrasto.n == null) {
    R.f.notas.push({x: arrasto.p.x, y: arrasto.p.y, cx: p.x, cy: p.y, texto: ''});
    arrasto.n = R.escolhida = R.f.notas.length - 1;
  }
  const n = R.f.notas[arrasto.n];
  if (arrasto.tipo === 'ponta') { n.x = p.x; n.y = p.y; }
  else { n.cx = Math.min(Math.max(p.x + (arrasto.dx || 0), 0), 1); n.cy = Math.min(Math.max(p.y + (arrasto.dy || 0), 0), 1); }
  redesenhar();
});
const soltar = e => {
  if (!arrasto || !R) return;
  const a = arrasto;
  arrasto = null;
  if (a.tipo === 'nova' && !a.mexeu) {                         // foi só um toque
    if (R.escolhida != null) { R.escolhida = null; redesenhar(); return; }
    R.f.notas.push({x: a.p.x, y: a.p.y, ...lugarLivre(a.p, R.f.notas), texto: ''});
    a.n = R.escolhida = R.f.notas.length - 1;
  }
  const n = R.f.notas[a.n];
  for (const k of ['x', 'y', 'cx', 'cy']) n[k] = +n[k].toFixed(4);
  redesenhar();
  if (a.tipo === 'nova' || (a.tipo === 'caixa' && !a.mexeu && (a.jaEstava || !n.texto))) {
    if (e.pointerType === 'touch') querTexto = true; else escrever('seta');
  }
};
$('rCanvas').addEventListener('pointerup', soltar);
$('rCanvas').addEventListener('pointercancel', () => arrasto = null);
// com o dedo, o texto abre no touchend: é quando o iPhone aceita abrir o teclado, e assim o toque não "vaza" para a folha que abriu
$('rCanvas').addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); if (querTexto) { querTexto = false; if (R?.escolhida != null) escrever('seta'); } }, {passive: false});

/** Onde pôr o texto de uma seta feita com um toque só: perto do ponto, longe das outras setas e das bordas. */
function lugarLivre(p, notas) {
  const ocupados = notas.flatMap(n => [[n.x, n.y], [n.cx, n.cy], [(n.x + n.cx) / 2, (n.y + n.cy) / 2]]);
  const nota = ([cx, cy]) => Math.min(.5, ...ocupados.map(([x, y]) => Math.hypot(x - cx, y - cy))) - (cx < .2 || cx > .8 ? .3 : 0) - (cy < .06 || cy > .94 ? .5 : 0);
  const [cx, cy] = [[.25, -.2], [-.25, -.2], [.25, .2], [-.25, .2], [0, -.24], [0, .24]].map(([dx, dy]) => [p.x + dx, p.y + dy]).sort((a, b) => nota(b) - nota(a))[0];
  return {cx: Math.min(Math.max(cx, .05), .95), cy: Math.min(Math.max(cy, .05), .95)};
}

let escrevendo = '';
function escrever(oque) {
  calar();
  escrevendo = oque;
  const seta = oque === 'seta';
  $('tRotulo').textContent = seta ? 'O que chama a atenção aqui?' : 'Observação da foto (sai embaixo do endereço)';
  $('texto').value = seta ? R.f.notas[R.escolhida].texto : R.f.obs;
  $('tApagar').textContent = seta ? 'Apagar seta' : 'Limpar';
  $('frases').replaceChildren(...cfg.frases.map(t => {
    const b = document.createElement('button');
    b.textContent = t;
    b.onclick = () => { $('texto').value = t; mudouTexto(); };
    return b;
  }));
  $('veu').hidden = $('escrever').hidden = false;
  $('texto').focus();
}
function mudouTexto() {
  if (!R) return;
  if (escrevendo === 'seta') R.f.notas[R.escolhida].texto = $('texto').value;
  else R.f.obs = $('texto').value;
  redesenhar();
}
function acabouTexto() {
  const t = $('texto').value.trim().replace(/\s+/g, ' ');
  $('texto').value = t;
  mudouTexto();
  if (t.length > 2 && t.length < 90) { cfg.frases = [t, ...cfg.frases.filter(x => x !== t)].slice(0, 12); gravarCfg(); }
  $('texto').blur();
  if (escrevendo === 'seta') R.escolhida = null;
  fecharFolha();
  redesenhar();
}
function apagarSeta() { if (R?.escolhida != null) { R.f.notas.splice(R.escolhida, 1); R.escolhida = null; redesenhar(); } }

$('texto').addEventListener('input', mudouTexto);
$('tOk').onclick = acabouTexto;
$('tApagar').onclick = () => {
  if (escrevendo === 'seta') apagarSeta(); else { $('texto').value = ''; mudouTexto(); }
  $('texto').blur();
  fecharFolha();
};
$('rObs').onclick = () => { R.escolhida = null; escrever('obs'); };
$('rTexto').onclick = () => escrever('seta');
$('rApagar').onclick = apagarSeta;
$('rGirar').onclick = async () => {
  if (R.nova) { cfg.gira = true; gravarCfg(); ligarSensor(); }            // quem precisou girar uma vez passa a ter o giro automático
  const {f, nova} = R, tela = reduzir(await jpeg(R.limpa), f.larg, f.alt, 1);
  [f.larg, f.alt] = [tela.width, tela.height];
  const limpa = await emJpeg(tela, .92);
  f.notas = f.notas.map(n => ({...n, x: 1 - n.y, y: n.x, cx: 1 - n.cy, cy: n.cx}));
  await abrirRevisao(f, limpa, nova);
};
$('rObra').onclick = () => abrirObras(o => { R.f.carimbo = !!o; Object.assign(R.f, dadosDaObra(o)); redesenhar(); });
$('oSem').onclick = () => { $('obras').hidden = true; aoEscolher(null); };
$('rDescartar').onclick = () => perguntar(R.nova ? 'Descartar esta foto?' : 'Apagar esta foto do app?', R.nova ? 'Ela ainda não foi guardada.' : 'Se ela já está no app Fotos do iPhone, continua lá.', [
  [R.nova ? 'Descartar' : 'Apagar', async () => {
    const {f, nova} = R;
    fecharRevisao();
    if (nova) return;
    await apagarFoto(f.id);
    fotos = fotos.filter(x => x.id !== f.id);
    mostrarFotos();
    abrirGaleria();
  }, 'outro perigo'],
  [R.nova ? 'Continuar com ela' : 'Não apagar', null, 'grande']]);
$('rPronto').onclick = async () => {
  if (R.f.carimbo && !R.f.obra) { $('rObra').click(); recado('Escolha a obra para o carimbo'); return; }
  const {f, limpa} = R;
  $('rPronto').disabled = true;
  try {
    if (!R.nova) f.salva = 0;                                   // mudou depois de salva: precisa salvar de novo
    await finalizar(f, limpa);
    fecharRevisao();
    mostrarFotos();
    if (!$('galeria').hidden) abrirGaleria(); else recado('Guardada no app');
  } catch (e) { recado('Não consegui guardar: ' + e.message); }
  $('rPronto').disabled = false;
};
function fecharRevisao() { $('revisao').hidden = true; if (R) R.base.width = 0; R = null; arrasto = null; }

// ---------------------------------------------------------------------------------------------
// Obras
// ---------------------------------------------------------------------------------------------

let aoEscolher = null, editando = null;

function abrirObras(retorno) {
  aoEscolher = retorno;
  $('oSem').hidden = !R;
  const atual = obraAtual(), lista = [...obras].sort((a, b) => (distancia(a) - distancia(b)) || a.nome.localeCompare(b.nome, 'pt'));
  $('oLista').replaceChildren(...lista.map(o => {
    const li = document.createElement('li'), a = document.createElement('button'), b = document.createElement('button'), d = distancia(o);
    const nome = document.createElement('b'), end = document.createElement('span'), perto = document.createElement('em');
    nome.textContent = o.nome;
    end.textContent = o.endereco || 'Sem endereço';
    perto.textContent = d <= PERTO ? ' Você está aqui' : d < Infinity ? ` ${d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(d < 10000 ? 1 : 0).replace('.', ',') + ' km'}` : '';
    if (d > PERTO) perto.style.color = 'inherit';
    end.append(document.createElement('br'), perto);
    a.append(nome, end);
    a.onclick = () => { $('obras').hidden = true; aoEscolher(o); };
    if (o === atual) a.setAttribute('aria-current', 'true');
    b.textContent = 'Editar';
    b.onclick = () => abrirFicha(o);
    li.append(a, b);
    return li;
  }));
  $('obras').hidden = false;
}

function abrirFicha(o) {
  editando = o;
  $('fTitulo').textContent = o ? 'Editar obra' : 'Nova obra';
  $('fNome').value = o?.nome || '';
  $('fEnd').value = o?.endereco || '';
  $('fApagar').hidden = !o;
  $('fNota').textContent = '';
  $('ficha').hidden = false;
  if (!o) { $('fNome').focus(); preencherEndereco(); }
}
async function preencherEndereco() {
  if (!pos) {
    $('fNota').textContent = erroLocal === 'negado' ? 'O iPhone não liberou a localização. Escreva o endereço, ou libere em Ajustes > Privacidade e Segurança > Serviços de Localização.' : 'Ainda procurando onde você está. Pode escrever o endereço.';
    return;
  }
  $('fNota').textContent = 'Procurando o endereço…';
  try {
    const e = await buscarEndereco(pos);
    if (e) $('fEnd').value = e;
    $('fNota').textContent = e ? 'Endereço pelo GPS. Confira o número e corrija se precisar.' : 'Não achei o endereço deste ponto. Escreva como quer que apareça.';
  } catch { $('fNota').textContent = 'Sem internet para achar o endereço. Escreva como quer que apareça.'; }
}
$('fBuscar').onclick = preencherEndereco;
$('oNova').onclick = () => abrirFicha(null);
$('fSalvar').onclick = async () => {
  const nome = $('fNome').value.trim().replace(/\s+/g, ' '), endereco = $('fEnd').value.trim().replace(/\s+/g, ' ');
  if (!nome) { $('fNome').focus(); $('fNota').textContent = 'Falta o nome da obra.'; return; }
  const o = editando || {id: novoId(), criada: Date.now(), lat: pos?.lat ?? null, lon: pos?.lon ?? null};
  Object.assign(o, {nome, endereco});
  await guardar('obras', o);
  if (!editando) obras.push(o);
  document.activeElement?.blur();
  $('ficha').hidden = true;
  if (editando) { abrirObras(aoEscolher); mostrarObra(); }
  else { $('obras').hidden = true; aoEscolher(o); }
};
$('fApagar').onclick = () => perguntar(`Apagar “${editando.nome}”?`, 'As fotos já tiradas não mudam.', [
  ['Apagar', async () => { await apagar('obras', editando.id); obras = obras.filter(x => x.id !== editando.id); $('ficha').hidden = true; abrirObras(aoEscolher); mostrarObra(); }, 'outro perigo'], ['Não apagar', null, 'grande']]);

// ---------------------------------------------------------------------------------------------
// Fotos guardadas no app e saída para o app Fotos
// ---------------------------------------------------------------------------------------------

let arquivos = [], lote = 30, vez = 0; // prontos na memória: o iPhone só abre o menu de salvar logo depois do toque

function nomeArquivo(f) {
  const p = partes(f.quando, f.fuso), nome = (f.carimbo && f.obra ? f.obra : 'Foto').replace(/[<>:"/\\|?*]/g, '-');
  return `${nome} - ${p.a}-${p.m}-${p.d} ${p.h}h${p.n}m${p.s}.jpg`;
}
async function abrirGaleria() {
  calar();
  const minha = ++vez;
  const faltam = fotos.filter(f => !f.salva), foram = fotos.length - faltam.length, vao = Math.min(lote, faltam.length);
  $('nota').textContent = faltam.length ? 'Estas fotos estão só neste app. Salve no app Fotos do iPhone para elas irem para o PC. Toque numa foto para mudar algo.'
    : fotos.length ? 'Tudo salvo.' : 'Nenhuma foto ainda. Em Adicionar você também pode carimbar fotos que já tirou.';
  $('gGrade').replaceChildren(...[...fotos].reverse().map(f => {
    const b = document.createElement('button'), i = document.createElement('img'), s = document.createElement('span');
    i.src = f.mini;
    i.alt = (f.obra || 'Foto') + ', ' + dataHora(f.quando, f.fuso);
    s.textContent = f.salva ? 'salva' : f.notas.length ? 'com seta' : 'nova';
    b.className = f.salva ? 'foi' : '';
    b.append(i, s);
    b.onclick = async () => abrirRevisao(structuredClone(f), (await imagens(f.id)).limpa, false);
    return b;
  }));
  $('gSalvar').hidden = !faltam.length;
  $('gSalvar').disabled = true;
  $('gSalvar').textContent = faltam.length === 1 ? 'Salvar ou enviar a foto' : vao < faltam.length ? `Salvar ou enviar ${vao} das ${faltam.length} fotos` : `Salvar ou enviar as ${vao} fotos`;
  $('gLimpar').hidden = !foram;
  $('galeria').hidden = false;
  const prontos = [];
  for (const f of faltam.slice(0, vao)) {
    prontos.push(new File([(await imagens(f.id)).pronta], nomeArquivo(f), {type: 'image/jpeg', lastModified: f.quando}));
    if (minha !== vez) return;                                   // a lista mudou enquanto carregava
  }
  arquivos = prontos;
  $('gSalvar').disabled = false;
}
$('gSalvar').onclick = async () => {
  const lista = fotos.filter(f => !f.salva).slice(0, arquivos.length);
  if (navigator.canShare?.({files: arquivos})) {
    try { await navigator.share({files: arquivos}); }
    catch (e) {
      if (e.name === 'AbortError') return;
      lote = Math.max(1, Math.ceil(arquivos.length / 2));
      abrirGaleria();
      recado(lista.length > 1 ? 'O iPhone recusou tantas de uma vez. Agora vai em partes.' : 'O iPhone não abriu o menu. Toque de novo.');
      return;
    }
  } else {
    for (const a of arquivos) { const l = document.createElement('a'); l.href = URL.createObjectURL(a); l.download = a.name; l.click(); await espera(300); }
  }
  const n = lista.length;
  perguntar(n === 1 ? 'A foto foi para o app Fotos?' : `As ${n} fotos foram para o app Fotos?`,
    `É a opção “Salvar ${n === 1 ? 'Imagem' : n + ' Imagens'}” do menu. Só o que está no app Fotos vai para o PC.`, [
      ['Sim, já estão lá', async () => { for (const f of lista) { f.salva = Date.now(); await guardar('fotos', f); } mostrarFotos(); abrirGaleria(); }, 'grande'],
      ['Ainda não', null, 'outro']]);
};
$('gLimpar').onclick = () => perguntar('Apagar do app as fotos já salvas?', 'As que estão no app Fotos do iPhone continuam lá.', [
  ['Apagar daqui', async () => { for (const f of fotos.filter(f => f.salva)) await apagarFoto(f.id); fotos = fotos.filter(f => !f.salva); mostrarFotos(); abrirGaleria(); }, 'outro perigo'], ['Não apagar', null, 'grande']]);
$('gMais').onclick = () => perguntar('Adicionar fotos', 'Elas recebem o carimbo da obra e você pode pôr setas.', [
  ['Usar a câmera do iPhone', () => $('arqCamera').click(), 'grande'], ['Escolher fotos que já tirei', () => $('arqFotos').click(), 'outro'], ['Cancelar', null, 'outro']]);

async function trazer(lista) {
  let uma = null;
  for (const arq of lista) {
    try {
      const img = await abrirImagem(arq), bytes = new Uint8Array(await arq.arrayBuffer());
      const quando = lerDataDoExif(bytes) || arq.lastModified || Date.now(), velha = Date.now() - quando > 15 * 60e3;
      const [f, limpa] = await novaFoto(reduzir(img, img.naturalWidth, img.naturalHeight), quando, velha ? {lat: null, lon: null, precisao: null} : {});
      f.carimbo = true;
      Object.assign(f, dadosDaObra(obraAtual()));
      if (lista.length === 1) uma = [f, limpa];
      else await finalizar(f, limpa);
    } catch { recado('Não consegui abrir ' + arq.name); }
  }
  mostrarFotos();
  if (uma) abrirRevisao(...uma, true); else abrirGaleria();
}
for (const id of ['arqCamera', 'arqFotos']) $(id).onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) trazer(l); };

// ---------------------------------------------------------------------------------------------
// Ligações e início
// ---------------------------------------------------------------------------------------------

$('bTirar').onclick = () => disparar(contando ? 0 : modo().timer);
$('bVirar').onclick = () => { frente = !frente; abrirCamera(); };
$('bFotos').onclick = abrirGaleria;
$('bObra').onclick = () => abrirObras(o => { modo().carimbo = true; gravarCfg(); escolherObra(o); pintarAjustes(); });
$('bLuz').onclick = () => { luz = !luz; acender(luz); marcar($('bLuz'), luz); };
$('bCarimbo').onclick = () => { modo().carimbo = !modo().carimbo; gravarCfg(); pintarAjustes(); };
$('bVoz').onclick = () => { modo().voz = !modo().voz; gravarCfg(); modo().voz ? ligarVoz() : desligarVoz(); pintarAjustes(); };
$('scTentar').onclick = abrirCamera;
document.querySelectorAll('[data-timer]').forEach(b => b.onclick = () => { modo().timer = +b.dataset.timer; gravarCfg(); pintarAjustes(); });
document.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { cfg.modo = b.dataset.modo; gravarCfg(); pintarAjustes(); modo().voz ? ligarVoz() : desligarVoz(); acordado(); });
document.querySelectorAll('[data-fecha]').forEach(b => b.onclick = () => { document.activeElement?.blur(); $(b.dataset.fecha).hidden = true; });
$('veu').onclick = () => { if (!$('escrever').hidden) acabouTexto(); };

// pinça para aproximar
const dedos = new Map();
let pinca = null;
$('visor').addEventListener('pointerdown', e => { dedos.set(e.pointerId, e); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; pinca = {d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom}; } });
$('visor').addEventListener('pointermove', e => { if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, e); if (pinca && dedos.size === 2) { const [a, b] = [...dedos.values()]; aplicarZoom(pinca.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinca.d); } });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('visor').addEventListener(t, e => { dedos.delete(e.pointerId); pinca = null; });

// o toque libera o som e, no modo Grupo, retoma a voz (o iPhone só deixa começar depois de um toque)
document.addEventListener('click', () => { if (!som) bip(1, .01); if (modo().voz && !ouvido) ligarVoz(); if (cfg.gira) ligarSensor(); }, {capture: true});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { contando = false; desligarVoz(); return; }
  setTimeout(() => { if (document.visibilityState === 'visible' && (!faixa || faixa.readyState !== 'live' || faixa.muted)) abrirCamera(); }, faixa?.readyState === 'live' ? 900 : 0);
  acordado();
});
addEventListener('resize', redesenhar);

let trava = null;
async function acordado() { try { trava = cfg.modo === 'grupo' ? await navigator.wakeLock?.request('screen') : (await trava?.release(), null); } catch { /* sem isso a tela só escurece no tempo normal */ } }

(async function comecar() {
  pintarAjustes();
  try { [obras, fotos] = await Promise.all([todos('obras'), todos('fotos')]); fotos.sort((a, b) => a.quando - b.quando); }
  catch { recado('Este iPhone não deixou o app guardar fotos. Tire a navegação privada e abra de novo.'); }
  const velhas = fotos.filter(f => f.salva && Date.now() - f.salva > 7 * 864e5);      // salvas há mais de uma semana saem do app
  for (const f of velhas) await apagarFoto(f.id);
  fotos = fotos.filter(f => !velhas.includes(f));
  mostrarObra();
  mostrarFotos();
  await abrirCamera();
  acompanharLocal();
  acordado();
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches)
    perguntar('Coloque a câmera na Tela de Início', 'No Safari, toque no botão Menu da Página, na barra do endereço, e depois em Compartilhar (em alguns iPhones o Compartilhar já aparece direto: é o quadrado com seta para cima). Role a lista, toque em Adicionar à Tela de Início, deixe ligado Abrir como App da Web e toque em Adicionar. Daí em diante, abra sempre pelo ícone: as fotos ficam guardadas nele.', [['Entendi', null, 'grande']]);
  const faltam = fotos.filter(f => !f.salva).length;
  if (faltam) recado(`${faltam} ${faltam === 1 ? 'foto ainda não foi salva' : 'fotos ainda não foram salvas'} no app Fotos`);
  navigator.storage?.persist?.().catch(() => {});
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
