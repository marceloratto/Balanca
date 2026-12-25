'use strict';
// Apoio geral, ajustes e banco de dados do aparelho. Nada sai do iPhone.

const $ = id => document.getElementById(id);
const espera = ms => new Promise(r => setTimeout(r, ms));
const limitar = (v, a, b) => Math.min(Math.max(v, a), b);
const dois = n => String(n).padStart(2, '0');
const plano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const enxuto = t => t.trim().replace(/\s+/g, ' ');
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** Cria um elemento: el('button', {className: 'x', onclick}, 'texto') */
function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...filhos.filter(f => f != null));
  return e;
}

const COMODOS = ['Fachada', 'Sala', 'Cozinha', 'Banheiro', 'Lavabo', 'Suíte', 'Quarto', 'Área de serviço', 'Varanda', 'Corredor', 'Escada', 'Garagem', 'Cobertura', 'Telhado',
  'Casa de máquinas', "Caixa d'água", 'Piscina', 'Jardim', 'Shaft', 'Subsolo'];
const DISCIPLINAS = ['Elétrica', 'Hidráulica', 'Esgoto', 'Águas pluviais', 'Gás', 'Aquecimento', 'Piscina', 'Ar-condicionado', 'Incêndio', 'Estrutura', 'Alvenaria', 'Impermeabilização', 'Revestimento', 'Esquadrias', 'Pintura'];
const SITUACOES = {'Conforme': '#1a7f37', 'Não conforme': '#c4161f', 'Pendente': '#a34a00', 'Corrigido': '#0b57d0'};

const PADRAO = {modo: 'obra', flash: 'nao', grade: false, nivel: false, gira: false, frases: [], escolha: null, comodo: null, disciplina: '', unidade: 'm', max: true, limpas: false, avisou: false,
  obra: {timer: 0, voz: false, carimbo: true, seq: 1}, grupo: {timer: 3, voz: true, carimbo: false, seq: 1}, video: {timer: 0, voz: false, carimbo: true, seq: 1, som: true},
  carimbo: {endereco: true, coord: 'nao', numero: false, resp: ''}, pdf: {porPagina: 2, titulo: 'Relatório fotográfico'}};
const cfg = (() => {
  let g = {};
  try { g = JSON.parse(localStorage.getItem('camera-de-obra')) || {}; } catch { /* primeira vez, ou sem memória local */ }
  const c = {...PADRAO, ...g};
  for (const k of ['obra', 'grupo', 'video', 'carimbo', 'pdf']) c[k] = {...PADRAO[k], ...g[k]};
  return c;
})();
function gravarCfg() { try { localStorage.setItem('camera-de-obra', JSON.stringify(cfg)); } catch { /* segue sem lembrar */ } }
const modo = () => cfg[cfg.modo];

const banco = new Promise((ok, erro) => {
  const p = indexedDB.open('camera-de-obra', 1);
  p.onupgradeneeded = () => { for (const l of ['obras', 'fotos', 'imagens']) p.result.createObjectStore(l, {keyPath: 'id'}); };
  p.onsuccess = () => ok(p.result);
  p.onerror = () => erro(p.error);
});
async function bd(loja, tipo, acao) {
  const t = (await banco).transaction(loja, tipo), r = acao(t.objectStore(loja));
  return new Promise((ok, erro) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => erro(t.error || new Error('memória do iPhone cheia')); });
}
const guardar = (loja, v) => bd(loja, 'readwrite', s => s.put(v));
const apagar = (loja, id) => bd(loja, 'readwrite', s => s.delete(id));
const todos = loja => bd(loja, 'readonly', s => s.getAll());
const imagens = id => bd('imagens', 'readonly', s => s.get(id));        // {id, limpa, pronta}: as fotos inteiras só saem do banco quando precisa
const apagarFoto = async id => { await apagar('fotos', id); await apagar('imagens', id); };

let obras = [], fotos = [], LOGO = null;

// --- onde estou e qual é a obra ---

const PERTO = 250;                 // metros: a obra a até essa distância é escolhida sozinha
const LONGE = 1000;                // metros: longe assim da obra escolhida, a escolha deixa de valer
let pos = null, erroLocal = '';    // pos: {lat, lon, precisao, altitude, hora}

function metros(a, b) {
  const p = Math.PI / 180, x = (b.lon - a.lon) * p * Math.cos((a.lat + b.lat) / 2 * p), y = (b.lat - a.lat) * p;
  return 6371000 * Math.hypot(x, y);
}
const distancia = o => pos && o.lat != null ? metros(pos, o) : Infinity;

function acompanharLocal(mudou) {
  if (!navigator.geolocation) { erroLocal = 'sem'; return; }
  navigator.geolocation.watchPosition(p => {
    pos = {lat: p.coords.latitude, lon: p.coords.longitude, precisao: p.coords.accuracy, altitude: p.coords.altitude ?? null, hora: Date.now()};
    erroLocal = '';
    mudou();
  }, e => { erroLocal = e.code === 1 ? 'negado' : 'falhou'; mudou(); }, {enableHighAccuracy: true, maximumAge: 15000, timeout: 30000});
}

/** A obra do carimbo: a que a pessoa escolheu, enquanto estiver por perto; senão, a mais próxima. */
function obraAtual() {
  const e = cfg.escolha && obras.find(o => o.id === cfg.escolha.id);
  if (e) {
    const saiu = pos && cfg.escolha.lat != null && metros(pos, cfg.escolha) > LONGE && distancia(e) > LONGE;
    if (!saiu && Date.now() - cfg.escolha.hora < 12 * 3600e3) return e;
  }
  return obras.filter(o => distancia(o) <= PERTO).sort((a, b) => distancia(a) - distancia(b))[0] || null;
}
function escolherObra(o) {
  cfg.escolha = {id: o.id, hora: Date.now(), lat: pos?.lat ?? null, lon: pos?.lon ?? null};
  gravarCfg();
}

/** O cômodo vale para a obra em que foi escolhido e por 12 horas. */
function comodoAtual() {
  const c = cfg.comodo;
  return c && c.obra === (obraAtual()?.id ?? '') && Date.now() - c.hora < 12 * 3600e3 ? c.nome : '';
}
function escolherComodo(nome) {
  const o = obraAtual();
  cfg.comodo = nome ? {obra: o?.id ?? '', nome, hora: Date.now()} : null;
  gravarCfg();
  if (o && nome && !(o.comodos ||= []).some(c => plano(c) === plano(nome))) { o.comodos.push(nome); guardar('obras', o); }
}
/** Cômodos já usados na obra primeiro, na ordem em que apareceram; depois as sugestões. */
function listaComodos() {
  const da = obraAtual()?.comodos || [], atual = comodoAtual(), tem = new Set(da.map(plano));
  return [...da, ...(atual && !tem.has(plano(atual)) ? [atual] : []), ...COMODOS.filter(c => !tem.has(plano(c)) && plano(c) !== plano(atual))];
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

// --- datas ---

/** Data no fuso em que a foto foi feita. fuso: minutos a somar ao horário universal. */
function partes(quando, fuso) {
  const d = new Date(quando + fuso * 60000);
  return {a: d.getUTCFullYear(), m: dois(d.getUTCMonth() + 1), d: dois(d.getUTCDate()), h: dois(d.getUTCHours()), n: dois(d.getUTCMinutes()), s: dois(d.getUTCSeconds())};
}
const soData = (q, f) => { const p = partes(q, f); return `${p.d}/${p.m}/${p.a}`; };
const soHora = (q, f) => { const p = partes(q, f); return `${p.h}h${p.n}`; };
const dataHora = (q, f) => `${soData(q, f)} ${soHora(q, f)}`;

// --- imagens ---

async function abrirImagem(blob) {
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try { await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(img.src), 30000); }
}
const jpeg = dados => abrirImagem(new Blob([dados], {type: 'image/jpeg'}));
/** Canvas em JPEG. Devolve a memória do canvas na hora: o iPhone tem limite e trava se acumular. */
async function emJpeg(tela, q) {
  const b = await new Promise(ok => tela.toBlob(ok, 'image/jpeg', q));
  tela.width = tela.height = 0;
  if (!b) throw new Error('faltou memória para a imagem');
  return b.arrayBuffer();
}
/** Desenha a imagem no tamanho de trabalho, girada em quartos de volta para a direita. */
function reduzir(origem, w, h, quartos = 0, lado = cfg.max ? 4032 : 3000) {
  const k = Math.min(1, lado / Math.max(w, h)), l = Math.round(w * k), a = Math.round(h * k), impar = quartos % 2;
  const tela = el('canvas', {width: impar ? a : l, height: impar ? l : a}), c = tela.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.translate(tela.width / 2, tela.height / 2);
  c.rotate(quartos * Math.PI / 2);
  c.drawImage(origem, -l / 2, -a / 2, l, a);
  return tela;
}
