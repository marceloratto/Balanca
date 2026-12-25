'use strict';
// Câmera: abrir, zoom, flash, timer, sequência, vídeo com carimbo, nível e giro automático.

let fluxo = null, faixa = null, frente = false, zoom = 1, abrindo = null, contando = false, tirando = false, som = null;
let maiorFoto = null;               // maior foto que a câmera anuncia: {imageWidth, imageHeight}
let angulo = null;                  // foto que está sendo repetida (antes e depois)

/** Abre a câmera, ou devolve a abertura que já está em curso. */
function abrirCamera() {
  return abrindo ||= (async () => { for (let pedido = ''; pedido !== (pedido = `${cfg.modo === 'video'} ${frente}`);) await abrirDeFato(); })().finally(() => { abrindo = null; });       // repete se o modo ou o lado mudou no meio
}
async function abrirDeFato() {
  fluxo?.getTracks().forEach(t => t.stop());
  // o iPhone tira a foto no formato em que a câmera foi aberta: com prévia pequena, a foto também sai pequena
  const video = cfg.modo === 'video', tamanho = {width: {ideal: video ? 1920 : 4032}, height: {ideal: video ? 1440 : 3024}, aspectRatio: {ideal: 4 / 3}};
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), {name: 'SemSuporte'});
    fluxo = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: frente ? 'user' : 'environment'}, ...tamanho}});
    faixa = fluxo.getVideoTracks()[0];
    anotar(`câmera aberta (${faixa.getSettings?.().width || '?'}×${faixa.getSettings?.().height || '?'})`);
    for (const [t, nome] of [['ended', 'encerrada'], ['mute', 'em pausa'], ['unmute', 'voltou']]) faixa.addEventListener(t, () => { anotar('câmera ' + nome); if (t !== 'unmute') retomarCamera(); });
    $('video').srcObject = fluxo;
    $('video').classList.toggle('espelho', frente);
    await $('video').play().catch(() => {});
    $('semCamera').hidden = true;
    zoom = 1; maiorFoto = null;
    if ('ImageCapture' in window) new ImageCapture(faixa).getPhotoCapabilities().then(c => {
      const l = c.imageWidth?.max, a = c.imageHeight?.max;
      if (l && a) maiorFoto = {imageWidth: Math.max(l, a), imageHeight: Math.min(l, a)};
    }).catch(() => {});
    mostrarLentes();
    if (cfg.flash === 'luz') acender(true);
    encaixar();
  } catch (e) {
    fluxo = faixa = null;
    anotar(`câmera não abriu: ${e.name}`);
    $('semCamera').hidden = false;
    const negou = e.name === 'NotAllowedError';
    $('scTitulo').textContent = negou ? 'O iPhone não liberou a câmera' : 'Não consegui abrir a câmera';
    $('scTexto').textContent = negou ? 'Toque em Tentar de novo e em Permitir. Se a pergunta não aparecer, abra Ajustes > Apps > Safari > Câmera e escolha Perguntar ou Permitir.' : 'Feche outros apps que estejam usando a câmera e tente de novo.';
  }
}

/** Cada nova abertura pode fazer o iPhone perguntar outra vez se libera a câmera: espera ele devolver a imagem sozinho e só depois reabre. */
function retomarCamera() {
  const desta = faixa, parada = () => !desta || desta.readyState !== 'live' || desta.muted;
  if (!parada()) return;
  setTimeout(() => { if (document.visibilityState === 'visible' && faixa === desta && parada() && !abrindo) abrirCamera(); }, desta?.readyState === 'live' ? 4000 : 0);
}

const temLuz = () => !!faixa?.getCapabilities?.().torch;
const acender = sim => faixa?.applyConstraints({advanced: [{torch: sim}]}).catch(() => {});
function mostrarLentes() {
  const z = faixa?.getCapabilities?.().zoom;
  $('zooms').replaceChildren(...(z && z.max > z.min && !frente ? [.5, 1, 2, 3, 5].filter(v => v >= z.min - .01 && v <= z.max + .01) : [])
    .map(v => { const b = el('button', {onclick: () => aplicarZoom(v)}, el('span')); b.dataset.zoom = v; return b; }));
  pintarZoom();
  pintarFlash();
  pintarEnquadrar();
}
function pintarZoom() {
  const bs = [...$('zooms').children], perto = bs.reduce((m, b) => +b.dataset.zoom <= zoom + .05 && (!m || +b.dataset.zoom > +m.dataset.zoom) ? b : m, null) || bs[0];
  for (const b of bs) { marcar(b, b === perto); b.firstChild.textContent = b === perto ? virgula(zoom, zoom % 1 > .04 && zoom % 1 < .96 ? 1 : 0) + '×' : b.dataset.zoom.replace('0.', ',').replace('.', ','); b.setAttribute('aria-label', `Zoom ${b.dataset.zoom.replace('.', ',')}`); }
}
async function aplicarZoom(v) {
  const z = faixa?.getCapabilities?.().zoom;
  if (!z) return;
  zoom = limitar(v, z.min, z.max);
  $('pessoas').replaceChildren();
  pintarZoom();
  await faixa.applyConstraints({advanced: [{zoom}]}).catch(() => {});
}
/** Flash: apagado, só na hora da foto, ou aceso o tempo todo (lanterna). */
function pintarFlash() {
  const b = $('bFlash'), f = temLuz() ? cfg.flash : 'nao';
  b.style.visibility = temLuz() ? '' : 'hidden';
  b.replaceChildren(icone(f === 'nao' ? 'flashNao' : f === 'luz' ? 'luz' : 'flash'));
  b.classList.toggle('on', f === 'foto');
  b.classList.toggle('aceso', f === 'luz');
  b.setAttribute('aria-label', {nao: 'Flash desligado', foto: 'Flash ligado', luz: 'Lanterna acesa'}[f]);
}
function trocarFlash(f = {nao: 'foto', foto: 'luz', luz: 'nao'}[cfg.flash]) {
  cfg.flash = f;
  gravarCfg();
  acender(f === 'luz');
  pintarFlash();
  recado({nao: 'Flash desligado', foto: 'Flash na hora da foto', luz: 'Lanterna acesa'}[f]);
}

/** Onde a imagem aparece dentro do visor, para a grade ficar em cima dela. */
function encaixar() {
  const v = $('video'), c = $('visor');
  if (!v.videoWidth) return;
  const k = Math.min(c.clientWidth / v.videoWidth, c.clientHeight / v.videoHeight), l = v.videoWidth * k, a = v.videoHeight * k;
  Object.assign($('grade').style, {left: (c.clientWidth - l) / 2 + 'px', top: (c.clientHeight - a) / 2 + 'px', width: l + 'px', height: a + 'px'});
}
$('video').addEventListener('resize', encaixar);
new ResizeObserver(encaixar).observe($('visor'));

// --- sensor: nível, giro automático com a rotação da tela travada e declividade ---

let deitado = 0, sinal = /iP(hone|ad|od)/.test(navigator.userAgent) ? 1 : -1, sentindo = false, grav = null;
function sentir(e) {
  const g = e.accelerationIncludingGravity;
  if (g?.x == null) return;
  if (Math.abs(g.y) > 7 && Math.abs(g.y) > 2 * Math.abs(g.x)) sinal = g.y < 0 ? 1 : -1;       // em pé: descobre o sinal do sensor deste aparelho
  const a = [g.x * sinal, g.y * sinal, g.z * sinal];
  grav = grav ? grav.map((v, i) => v * .85 + a[i] * .15) : a;                              // para onde é "baixo", em relação ao iPhone
  const x = Math.abs(a[0]), y = Math.abs(a[1]);
  if (y > 7 && y > 2 * x) deitado = 0;
  else if (x > 5 && x > 1.4 * y) deitado = a[0] < 0 ? 3 : 1;
}
async function ligarSensor() {
  if (sentindo || typeof DeviceMotionEvent === 'undefined') return sentindo;
  sentindo = true;
  try {
    if (DeviceMotionEvent.requestPermission && await DeviceMotionEvent.requestPermission() !== 'granted') throw new Error();
    addEventListener('devicemotion', sentir);
  } catch { sentindo = false; }
  return sentindo;
}
const quartosDoAparelho = () => (screen.orientation?.angle ?? window.orientation ?? 0) === 0 && innerHeight > innerWidth ? deitado : 0;
function mostrarNivel() {
  if (!cfg.nivel || cfg.modo === 'grupo') { $('nivel').hidden = true; return; }
  requestAnimationFrame(mostrarNivel);
  if (!grav || $('camera').inert) return;
  const de_pe = Math.hypot(grav[0], grav[1]) > 5, t = Math.atan2(grav[0], -grav[1]) * 180 / Math.PI, giro = Math.round(t / 90) * 90, torto = t - giro;
  $('nivel').hidden = !de_pe;
  $('nivel').style.transform = `rotate(${-giro}deg)`;
  $('nivel').children[1].style.transform = `rotate(${-torto}deg)`;
  $('nivel').classList.toggle('certo', Math.abs(torto) < .6);
  $('nivel').lastChild.textContent = Math.abs(torto) < .6 ? '' : virgula(Math.abs(torto), 1) + '°';
}

// --- foto ---

/** Tira a foto. Devolve {img, larg, alt, quartos, dados}: dados é o arquivo da câmera, intacto; null se só veio o quadro do vídeo. */
async function capturar() {
  const v = $('video'), menor = maiorFoto && maiorFoto.imageWidth > 4032 && !semCarimbo() ? {imageWidth: 4032, imageHeight: 3024} : maiorFoto;       // foto carimbada: o iPhone não desenha mais que 16 MP
  let img = null, dados = null, w = 0, h = 0, erro = '';
  for (const ajuste of 'ImageCapture' in window && faixa?.readyState === 'live' ? (menor ? [menor, undefined] : [undefined]) : []) {
    try {
      const blob = await Promise.race([new ImageCapture(faixa).takePhoto(ajuste), espera(6000).then(() => { throw new Error('demorou'); })]);
      img = await abrirImagem(blob);
      w = img.naturalWidth; h = img.naturalHeight;
      if (blob.type === 'image/jpeg') dados = await blob.arrayBuffer();
      break;
    } catch (e) { img = null; erro = e.message || e.name; }
  }
  if (img && w * h < v.videoWidth * v.videoHeight * .9) { img = dados = null; erro = `foto menor que o vídeo (${w}×${h})`; }                 // o quadro do vídeo tem mais definição
  if (!img) { img = v; w = v.videoWidth; h = v.videoHeight; }
  if (!w) throw new Error('a câmera não respondeu');
  const deitou = v.videoWidth && (v.videoWidth > v.videoHeight) !== (w > h) && w !== h, quartos = ((deitou ? 1 : 0) + quartosDoAparelho()) % 4;
  anotar(`foto ${w}×${h}, ${dados ? 'arquivo da câmera' : 'quadro do vídeo'}${erro ? ' (' + erro + ')' : ''}; prévia ${v.videoWidth}×${v.videoHeight}; anunciada ${maiorFoto ? maiorFoto.imageWidth + '×' + maiorFoto.imageHeight : '?'}`);
  return {img, larg: w, alt: h, quartos, dados};
}
const semCarimbo = () => cfg.modo === 'grupo' && !modo().carimbo;

function bip(freq, dur = .09, vol = .25) {
  try {
    som ??= new (window.AudioContext || window.webkitAudioContext)();
    som.resume();
    const o = som.createOscillator(), g = som.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, som.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, som.currentTime + dur);
    o.connect(g).connect(som.destination);
    o.start();
    o.stop(som.currentTime + dur);
  } catch { /* sem som, a contagem continua na tela */ }
}

async function disparar(segundos = modo().timer) {
  if (cfg.modo === 'video') return gravador ? pararVideo() : contagem(segundos, gravarVideo);
  return contagem(segundos, tirar);
}
async function contagem(segundos, depois) {
  if (contando) { contando = false; return; }                  // tocar de novo cancela
  if (tirando) return;
  if (abrindo) await abrindo;                                    // a câmera pode estar trocando de formato
  if (enquadrando) await enquadrando;                            // “aproximar” e “foto” ditos em seguida
  if (!faixa) { abrirCamera(); return; }
  while (!$('video').videoWidth) { await espera(50); if (!faixa) return; }
  if (segundos) {
    contando = true;
    $('bTirar').classList.add('conta');
    $('numero').hidden = false;
    for (let s = segundos; s > 0 && contando; s--) {
      $('numero').textContent = s;
      bip(s === 1 ? 1250 : 880);
      if (temLuz() && cfg.flash !== 'luz') { acender(true); setTimeout(() => acender(false), 120); }       // pisca para o grupo saber
      for (let i = 0; i < 10 && contando; i++) await espera(100);
    }
    $('numero').hidden = true;
    $('bTirar').classList.remove('conta');
    if (!contando) { recado('Contagem cancelada'); return; }
    contando = false;
  }
  await depois();
}

// a foto é tratada em fila, para a câmera ficar livre na hora
let fila = Promise.resolve(), naFila = 0;
function processar(fn) {
  naFila++;
  const p = fila.then(fn);
  fila = p.catch(e => recado('Não consegui guardar: ' + e.message)).finally(() => naFila--);
  return p;
}

async function tirar() {
  tirando = true;
  $('bTirar').disabled = true;
  try {
    for (let n = 0; n < modo().seq; n++) {
      if (n) await espera(450);
      while (naFila > 1) await fila;                           // não deixa a memória acumular
      const flash = temLuz() && cfg.flash === 'foto';
      if (flash) { acender(true); await espera(380); }
      const quando = Date.now(), c = await capturar(), vira = c.quartos % 2, [w, h] = vira ? [c.alt, c.larg] : [c.larg, c.alt];
      // o arquivo da câmera é guardado como veio, sem comprimir de novo; se estiver deitado, a volta vai anotada nele
      const k = c.dados ? 1 : Math.min(1, (cfg.max ? 4032 : 3000) / Math.max(w, h)), tela = c.dados ? null : reduzir(c.img, c.larg, c.alt, c.quartos);
      if (flash) acender(false);
      $('clarao').classList.add('vai');
      setTimeout(() => $('clarao').classList.remove('vai'), 50);
      bip(520, .05, .12);
      const f = novaFoto(quando, {larg: Math.round(w * k), alt: Math.round(h * k), ...(angulo ? {antes: angulo.id} : {})});
      processar(async () => finalizar(f, c.dados ? comExif(c.dados, f, c.quartos) : await emJpeg(tela, .95)));
      ultima = f;
      n ? ultimas.push(f) : ultimas = [f];
      avisar(f);
    }
    if (angulo) largarAngulo();
  } catch (e) { recado('Não consegui tirar a foto: ' + e.message); }
  tirando = false;
  $('bTirar').disabled = false;
}

let ultima = null, ultimas = [], obsPendente = '';
const dadosDaObra = o => ({obraId: o?.id ?? null, obra: o?.nome ?? '', endereco: o?.endereco ?? '', obraLat: o?.lat ?? null, obraLon: o?.lon ?? null});
/** Próximo número de foto da obra. */
function numerar(o) {
  if (!o) return 0;
  o.ultimo = 1 + Math.max(0, ...fotos.filter(x => x.obraId === o.id).map(x => x.num || 0), o.ultimo || 0);
  guardar('obras', o);
  return o.ultimo;
}
/** Põe a foto numa obra (ou em nenhuma). */
function porObra(f, o) {
  if (o && f.obraId !== o.id) f.num = numerar(o);
  Object.assign(f, dadosDaObra(o));
}
/** Ficha de uma foto nova, com a obra, o cômodo e o local de agora. */
function novaFoto(quando, extra = {}) {
  const grupo = cfg.modo === 'grupo' && !modo().carimbo, o = grupo ? null : obraAtual(), p = pos && Date.now() - pos.hora < 10 * 60e3 ? pos : null;
  const f = {id: novoId(), quando, fuso: -new Date(quando).getTimezoneOffset(), lat: p?.lat ?? null, lon: p?.lon ?? null, precisao: p?.precisao ?? null, altitude: p?.altitude ?? null,
    carimbo: modo().carimbo, ...dadosDaObra(o), comodo: grupo ? '' : comodoAtual(), disciplina: grupo ? '' : cfg.disciplina, situacao: '', obs: grupo ? '' : obsPendente, notas: [], ajuste: null, plano: null, salva: 0, ...extra};
  if (!grupo) obsPendente = '';
  f.num = numerar(o);
  return f;
}

/** Gera a foto final, com carimbo, marcações e dados gravados, e guarda no app. */
async function finalizar(f, limpa) {
  if (f.tipo === 'video') {                                      // o vídeo não é refeito: só os dados no fim do arquivo
    if (f.mime === 'video/mp4') await guardar('imagens', {id: f.id, limpa: null, pronta: comFicha((await imagens(f.id)).pronta.slice(0, f.bruto), f)});
    await guardar('fotos', f);
    return registrarFoto(f);
  }
  const img = await jpeg(limpa);
  if (!f.carimbo && !f.notas.length && !f.ajuste) {              // sem nada para desenhar: sai o próprio arquivo da câmera, em definição total
    Object.assign(f, {saiLarg: f.larg, saiAlt: f.alt, saiFoto: f.alt, mini: miniatura(img, f.larg, f.alt)});
    const inteira = comExif(limpa, f);
    f.tam = inteira.byteLength;
    await guardar('imagens', {id: f.id, limpa: inteira, pronta: null});
    await guardar('fotos', f);
    return registrarFoto(f);
  }
  const lado = cfg.max ? 4032 : 3000, k = Math.min(1, lado / Math.max(f.larg, f.alt)), base = f.ajuste ? ajustarLuz(reduzir(img, f.larg, f.alt), f.ajuste) : img;
  const {tela, larg, alt} = compor(base, Math.round(f.larg * k), Math.round(f.alt * k), f, null);
  if (base !== img) base.width = 0;
  Object.assign(f, {saiLarg: tela.width, saiAlt: tela.height, saiFoto: alt});
  f.mini = miniatura(tela, larg, alt);
  const pronta = comExif(await emJpeg(tela, .92), f, 0, limpa);
  f.tam = pronta.byteLength;
  await guardar('imagens', {id: f.id, limpa, pronta});
  await guardar('fotos', f);
  registrarFoto(f);
}
function miniatura(img, larg, alt) {
  const k = 300 / Math.min(larg, alt), mini = el('canvas', {width: Math.round(larg * k), height: Math.round(alt * k)});
  mini.getContext('2d').drawImage(img, 0, 0, larg, alt, 0, 0, mini.width, mini.height);
  return mini.toDataURL('image/jpeg', .7);
}
const megapixels = f => { const m = f.larg * f.alt / 1e6; return `${m < 10 ? virgula(m, 1) : Math.round(m)} MP`; };
function registrarFoto(f) {
  const i = fotos.findIndex(x => x.id === f.id);
  i < 0 ? fotos.push(f) : fotos[i] = f;
  fotos.sort((a, b) => a.quando - b.quando);
  mostrarMini();
}

let tAviso = 0;
function avisar(f) {
  const grupo = !f.carimbo && !f.obra;
  $('aviso').firstChild.textContent = grupo ? `${ultimas.length > 1 ? ultimas.length + ' fotos' : 'Foto'} de ${megapixels(f)}` : f.obra ? [f.comodo || 'Sem cômodo', 'foto ' + f.num].join(' · ') : 'Falta a obra';
  $('bAnotar').textContent = grupo ? 'Salvar no Fotos' : f.obra ? 'Anotar' : 'Escolher';
  $('aviso').hidden = false;
  clearTimeout(tAviso);
  tAviso = setTimeout(() => $('aviso').hidden = true, 6000);
}

// --- vídeo com a faixa da obra gravada na imagem ---

let gravador = null;
async function gravarVideo() {
  const v = $('video'), w = Math.min(1080, v.videoWidth) & ~1, h = Math.round(v.videoHeight * w / v.videoWidth) & ~1, f = novaFoto(Date.now(), {tipo: 'video', larg: w, alt: h});
  const tela = el('canvas', {width: w, height: h}), c = tela.getContext('2d');
  let banda = null;
  if (f.carimbo) {
    const x = medirFaixa(c, f, w, Math.max(w, h) / 1000);
    x.altura = (x.altura + 1) & ~1;
    banda = el('canvas', {width: w, height: x.altura});
    pintarFaixa(banda.getContext('2d'), x, w, 0);
    tela.height = h + x.altura;
  }
  if (!tela.captureStream || !window.MediaRecorder) { recado('Este iPhone não grava vídeo pelo app. Use a câmera dele.'); return; }
  let mic = null;
  desligarVoz();
  if (modo().som) mic = await navigator.mediaDevices.getUserMedia({audio: true}).catch(() => null);
  if (modo().som && !mic) recado('Sem permissão do microfone: gravando sem som.');
  const pinta = () => { c.drawImage(v, 0, 0, w, h); if (banda) c.drawImage(banda, 0, h); };
  pinta();
  const sai = tela.captureStream(30);
  mic?.getAudioTracks().forEach(t => sai.addTrack(t));
  const tipo = [mic ? 'video/mp4;codecs=avc1.640028,mp4a.40.2' : 'video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const g = gravador = {rec: new MediaRecorder(sai, {mimeType: tipo, videoBitsPerSecond: 9e6}), inicio: Date.now(), f, pedacos: []};
  const quadro = () => { if (gravador !== g) return; pinta(); const s = Math.floor((Date.now() - g.inicio) / 1000); $('gravando').textContent = `${dois(Math.floor(s / 60))}:${dois(s % 60)}`; if (s >= 180) pararVideo(); };
  const laco = v.requestVideoFrameCallback ? () => { quadro(); if (gravador === g) v.requestVideoFrameCallback(laco); } : () => { quadro(); if (gravador === g) requestAnimationFrame(laco); };
  g.rec.ondataavailable = e => e.data.size && g.pedacos.push(e.data);
  g.rec.onstop = () => processar(async () => {
    mic?.getTracks().forEach(t => t.stop());
    f.dur = Math.round((g.fim - g.inicio) / 1000);
    f.mime = (tipo || g.rec.mimeType).split(';')[0];
    const bruto = await new Blob(g.pedacos).arrayBuffer();
    if (bruto.byteLength < 5000) throw new Error('o vídeo saiu vazio. Use a câmera do iPhone para este');
    const k = 300 / Math.min(w, h), mini = el('canvas', {width: Math.round(w * k), height: Math.round(h * k)});
    mini.getContext('2d').drawImage(tela, 0, 0, w, h, 0, 0, mini.width, mini.height);
    f.mini = mini.toDataURL('image/jpeg', .7);
    f.bruto = bruto.byteLength;
    await guardar('imagens', {id: f.id, limpa: null, pronta: f.mime === 'video/mp4' ? comFicha(bruto, f) : bruto});
    await guardar('fotos', f);
    registrarFoto(f);
    avisar(f);
    if (cfg.voz) ligarVoz();
  });
  g.rec.start(1000);
  $('bTirar').classList.add('grava');
  $('gravando').hidden = false;
  $('gravando').textContent = '00:00';
  laco();
}
function pararVideo() {
  const g = gravador;
  if (!g) return;
  g.fim = Date.now();
  gravador = null;
  g.rec.stop();
  $('bTirar').classList.remove('grava');
  $('gravando').hidden = true;
}

// --- repetir o ângulo de uma foto antiga ---

async function repetirAngulo(f) {
  const {limpa} = await imagens(f.id);
  angulo = f;
  $('fantasma').src = URL.createObjectURL(new Blob([limpa], {type: 'image/jpeg'}));
  $('fantasma').hidden = $('bAngulo').hidden = false;
  $('bAngulo').textContent = `Repetindo a foto de ${soData(f.quando, f.fuso)}  ✕`;
  if (cfg.modo !== 'obra') trocarModo('obra');
  if (f.comodo) escolherComodo(f.comodo);
  pintar();
}
function largarAngulo() { angulo = null; URL.revokeObjectURL($('fantasma').src); $('fantasma').removeAttribute('src'); $('fantasma').hidden = $('bAngulo').hidden = true; }
