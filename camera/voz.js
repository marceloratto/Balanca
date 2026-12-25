'use strict';
// Comandos de voz: "cozinha", "foto", "observação infiltração no teto", "não conforme", "obra Casa do Lago"…

const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
const DISPARO = ['foto', 'fotos', 'valendo', 'xis'], OBS = ['observacao', 'observacoes', 'obs', 'anotar', 'anota', 'anotacao'], LUGAR = ['comodo', 'comodos', 'ambiente'], CHEGAR = ['aproximar', 'aproxima', 'aproxime', 'enquadrar', 'enquadra'], SAIR = ['afastar', 'afasta', 'afaste'];
const CABECAS = new Set([...COMODOS.map(c => plano(c).split(' ')[0]), 'dormitorio', 'escritorio', 'despensa', 'hall', 'entrada', 'terraco', 'sacada', 'area', 'deposito', 'recepcao', 'copa', 'closet', 'churrasqueira',
  'lavanderia', 'pavimento', 'andar', 'terreo', 'fundos', 'quintal', 'muro', 'portaria', 'elevador', 'barrilete', 'reservatorio', 'sauna', 'adega', 'biblioteca', 'atelie', 'mezanino', 'porao', 'patio', 'vestiario', 'circulacao', 'antecamara', 'forro']);
const ENCHE = new Set(['agora', 'aqui', 'na', 'no', 'nas', 'nos', 'a', 'o', 'as', 'os', 'em', 'e', 'estou', 'to', 'tou', 'entrando', 'indo', 'vou', 'para', 'pra', 'pro', 'tirar', 'tira', 'uma', 'um', 'mais', 'outra', 'da', 'do', 'de', 'ok', 'isso']);
const NUMEROS = {meio: .5, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5};
const frase = t => { t = enxuto(t.replace(/[.,;:!?]+$/, '')); return t && t[0].toUpperCase() + t.slice(1); };

/** Transforma o que foi dito em ações, na ordem em que foram ditas. */
function entender(dito, lista = {comodos: [], obras: []}) {
  const w = dito.split(/\s+/).filter(Boolean).map(o => ({o, n: plano(o)})).filter(x => x.n), acoes = [], disparo = x => x && DISPARO.includes(x.n);
  const comando = i => { const x = w[i]; return !x || disparo(x) || OBS.includes(x.n) || LUGAR.includes(x.n) || ['disciplina', 'situacao', 'obra', 'zoom', 'video', 'flash', 'lanterna', ...CHEGAR, ...SAIR].includes(x.n); };
  const ate = i => { let f = i; while (f < w.length && !comando(f)) f++; return f; };
  const texto = (i, f) => { while (i < f && ENCHE.has(w[i].n)) i++; return frase(w.slice(i, f).map(x => x.o).join(' ')); };
  const parecido = (nome, opcoes) => opcoes.find(o => plano(o) === plano(nome)) || opcoes.find(o => plano(nome).length > 3 && (plano(o).includes(plano(nome)) || plano(nome).includes(plano(o))));
  let inicio = true;                                             // só aceita nome de cômodo solto no começo da frase ou depois de um comando
  for (let i = 0; i < w.length;) {
    const n = w[i].n;
    if (disparo(w[i])) { acoes.push({a: 'foto'}); i++; inicio = true; continue; }
    if (OBS.includes(n)) {                                       // a observação vai até o fim; "foto" no fim continua sendo comando
      const fim = w.length - (w.length - i > 2 && disparo(w.at(-1)) ? 1 : 0), t = frase(w.slice(i + 1, fim).map(x => x.o).join(' '));
      if (t) acoes.push({a: 'obs', v: t});
      i = fim;
      continue;
    }
    if (LUGAR.includes(n)) { const f = ate(i + 1), t = texto(i + 1, f); if (t) acoes.push({a: 'comodo', v: parecido(t, lista.comodos.filter(c => plano(c) === plano(t))) || t}); i = f; inicio = true; continue; }
    if (n === 'obra' && lista.obras.length) { const f = ate(i + 1), o = parecido(texto(i + 1, f), lista.obras); if (o) { acoes.push({a: 'obra', v: o}); i = f; inicio = true; continue; } }
    if (n === 'disciplina' || n === 'situacao') { const f = ate(i + 1), t = texto(i + 1, f), v = n === 'situacao' ? Object.keys(SITUACOES).find(s => plano(s) === plano(t)) : parecido(t, DISCIPLINAS) || t; if (v) acoes.push({a: n, v}); i = f; inicio = true; continue; }
    if (CHEGAR.includes(n) || SAIR.includes(n)) { acoes.push({a: CHEGAR.includes(n) ? 'perto' : 'longe'}); i++; inicio = true; continue; }
    if (n === 'zoom') { const v = NUMEROS[w[i + 1]?.n] ?? parseFloat((w[i + 1]?.o || '').replace(',', '.')); if (v) acoes.push({a: 'zoom', v}); i += 2; continue; }
    if (n === 'video' && w.length <= 3 || n === 'gravar' && w[i + 1]?.n === 'video') { acoes.push({a: 'video'}); i = w.length; continue; }
    if (n === 'parar' && w.length <= 3) { acoes.push({a: 'parar'}); i = w.length; continue; }
    if (n === 'flash' || n === 'lanterna') { acoes.push({a: n}); i++; continue; }
    if (inicio && ate(i) - i <= 5) {
      const s = Object.keys(SITUACOES).find(s => plano(w.slice(i, i + s.split(' ').length).map(x => x.o).join(' ')) === plano(s));
      if (s) { acoes.push({a: 'situacao', v: s}); i += s.split(' ').length; continue; }
      if (CABECAS.has(n) || lista.comodos.some(c => plano(c).split(' ')[0] === n && plano(w.slice(i).map(x => x.o).join(' ')).startsWith(plano(c)))) {
        const f = Math.min(ate(i), i + 5), t = frase(w.slice(i, f).map(x => x.o).join(' '));
        acoes.push({a: 'comodo', v: lista.comodos.find(c => plano(c) === plano(t)) || t});
        i = f;
        continue;
      }
    }
    if (!ENCHE.has(n)) inicio = false;
    i++;
  }
  return acoes;
}

// No iOS 27 a escuta tem dois defeitos conhecidos (WebKit 321436 e o recomeço do texto depois de uma pausa):
// 1. depois da primeira sessão, as seguintes podem ficar surdas. Contorno: manter uma sessão só, e antes de cada nova o app fala uma frase curta.
// 2. depois de uma pausa, o texto recomeça do zero no mesmo resultado, sem avisar. Por isso ouvir() percebe o recomeço.
let sessao = null, ligando = false, ouvindo = false, vistas = {}, tPausa = 0, tEntendi = 0, surdas = 0, ultimoDisparo = 0;
let diario = [];                     // últimos acontecimentos, para a tela de teste; continua valendo depois de fechar o app
try { diario = JSON.parse(localStorage.getItem('camera-de-obra-registro')) || []; } catch { /* sem registro anterior */ }
function anotar(t) { diario.push(`${soHora(Date.now(), -new Date().getTimezoneOffset())}:${dois(new Date().getSeconds())} ${t}`); diario = diario.slice(-120); try { localStorage.setItem('camera-de-obra-registro', JSON.stringify(diario)); } catch { /* segue sem guardar */ } mostrarTeste(); }

/** O iPhone fala uma frase. Termina quando ela acaba, ou em 4 s se ele não avisar. */
function falar(texto) {
  return new Promise(ok => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return ok();
    const u = new SpeechSynthesisUtterance(texto), fim = () => { clearTimeout(t); ok(); }, t = setTimeout(() => { speechSynthesis.cancel(); ok(); }, 4000);
    u.lang = 'pt-BR';
    u.onend = u.onerror = fim;
    speechSynthesis.speak(u);
  });
}
async function ligarVoz() {
  if (sessao || ligando || !cfg.voz || gravador || document.visibilityState !== 'visible') return;
  if (!Voz) { cfg.voz = false; pintar(); recado('Este iPhone não oferece comando de voz para o app. O timer continua funcionando.'); return; }
  ligando = true;
  pintarVoz();
  await falar(surdas ? 'Ouvindo' : 'Estou ouvindo, pode falar');
  await espera(400);
  ligando = false;
  if (cfg.voz && !gravador && document.visibilityState === 'visible') abrirSessao(); else pintarVoz();
}
function abrirSessao() {
  const r = new Voz(), s = sessao = {r, inicio: Date.now(), ouviu: false};
  r.lang = 'pt-BR';
  r.continuous = true;
  r.interimResults = true;
  r.onstart = () => { ouvindo = true; vistas = {}; anotar('começou a ouvir'); pintarVoz(); };
  r.onspeechstart = () => anotar('ouviu alguém falando');
  r.onresult = e => {
    s.ouviu = true;
    surdas = 0;
    for (let k = e.resultIndex; k < e.results.length; k++) { const t = e.results[k][0].transcript; anotar(`[${k}${e.results[k].isFinal ? ' fim' : ''}] ${t || '(vazio)'}`); ouvir(k, t, e.results[k].isFinal); }
  };
  r.onerror = e => {
    anotar(`erro: ${e.error} ${e.message || ''}`);
    if (e.error !== 'not-allowed' && e.error !== 'service-not-allowed') return setTimeout(() => acabou(s), 600);
    cfg.voz = false;
    gravarCfg();
    desligarVoz();
    pintar();
    perguntar('O iPhone não liberou a voz', 'Confira se a Siri e o Ditado estão ligados em Ajustes e, quando o app perguntar, permita o Microfone e o Reconhecimento de Fala. O timer funciona sem isso.', [['Entendi', null, 'grande']]);
  };
  r.onend = () => acabou(s);
  try { r.start(); } catch (e) { anotar('não começou: ' + e.message); acabou(s); }
  pintarVoz();
}
/** A sessão terminou sozinha. Longa e sem fala é só silêncio: volta logo. Curta e sem fala, duas vezes seguidas, é defeito do iPhone: descansa 45 s ou até um toque. */
function acabou(s) {
  if (sessao !== s) return;
  sessao = null;
  ouvindo = false;
  if (!s.ouviu) surdas = Date.now() - s.inicio > 20000 ? 0 : surdas + 1;
  anotar(`parou de ouvir depois de ${Math.round((Date.now() - s.inicio) / 1000)} s${s.ouviu ? '' : ', sem ouvir nada'}`);
  pintarVoz();
  setTimeout(ligarVoz, surdas > 1 ? 45000 : 500);
}
function desligarVoz() { const s = sessao; sessao = null; ouvindo = false; clearTimeout(tPausa); if (s) { anotar('desligada'); try { s.r.abort(); } catch { /* já parou */ } } pintarVoz(); }

/** Cada palavra é usada uma vez só. "Foto" vale na hora; o resto espera a pessoa terminar a frase. */
function ouvir(k, dito, final) {
  const agora = Date.now(), palavras = dito.split(/\s+/).filter(Boolean), n = palavras.map(plano), v = vistas[k] ??= {n: [], palavras: [], usadas: 0, hora: agora}, pausa = agora - v.hora;
  const menor = Math.min(n.length, v.n.length), comum = n.filter((x, i) => i < menor && x === v.n[i]).length, igual = menor === n.length && comum === menor;      // igual ou só o começo do que já tinha vindo
  if (v.n.length && !final && (igual ? pausa > 1500 : pausa > 700 && comum < menor * .6)) {          // o iPhone recomeçou o texto: é outra frase
    clearTimeout(tPausa);
    const sobra = v.palavras.slice(v.usadas).join(' ');
    v.usadas = 0;
    if (sobra) cumprir(sobra);
  }
  Object.assign(v, {n, palavras, hora: agora});
  const novas = palavras.slice(v.usadas);
  if (!novas.length) return;
  clearTimeout(tPausa);
  const emObs = novas.findIndex(p => OBS.includes(plano(p)));
  let ate = -1;
  novas.forEach((p, i) => { if (DISPARO.includes(plano(p)) && (emObs < 0 || i < emObs)) ate = i; });
  if (final) ate = novas.length - 1;
  if (ate >= 0) {
    v.usadas += ate + 1;
    cumprir(novas.slice(0, ate + 1).join(' '));
  }
  if (!final && ate < novas.length - 1) {
    pintarVoz(novas.slice(ate + 1).join(' '));
    tPausa = setTimeout(() => {                                  // pausa na fala: vale como fim da frase
      const resto = v.palavras.slice(v.usadas).join(' ');
      v.usadas = v.palavras.length;
      if (resto) cumprir(resto);
    }, 1200);
  }
}

const recente = () => ultima && Date.now() - ultima.quando < 150e3 ? ultima : null;
/** Muda uma foto já guardada e refaz o carimbo dela. */
const mudarFoto = (f, muda) => processar(async () => { const g = fotos.find(x => x.id === f.id); if (!g) return; muda(g); g.salva = 0; await finalizar(g, (await imagens(g.id)).limpa); });

function cumprir(dito) {
  if (!$('editor').hidden || !$('galeria').hidden || !$('pergunta').hidden) return;
  for (const {a, v} of entender(dito, {comodos: listaComodos(), obras: obras.map(o => o.nome)})) {
    if (a === 'foto') { if (cfg.modo === 'video') continue; if (Date.now() - ultimoDisparo < 1500) continue; ultimoDisparo = Date.now(); pintarVoz('Foto', true); if (!contando && !tirando) disparar(cfg.modo === 'grupo' ? modo().timer || 3 : modo().timer); }
    else if (a === 'perto') { pintarVoz('Aproximar', true); if (cfg.modo === 'grupo') aproximar(); else aplicarZoom(zoom * 1.5); }
    else if (a === 'longe') { pintarVoz('Afastar', true); aplicarZoom(cfg.modo === 'grupo' ? 1 : zoom / 1.5); }
    else if (cfg.modo === 'grupo') continue;                     // em grupo, conversa solta não muda nada
    else if (a === 'comodo') { escolherComodo(v); pintar(); pintarVoz('Cômodo: ' + v, true); bip(660, .06, .12); }
    else if (a === 'obra') { escolherObra(obras.find(o => o.nome === v)); pintar(); pintarVoz('Obra: ' + v, true); bip(660, .06, .12); }
    else if (a === 'disciplina') { cfg.disciplina = v; gravarCfg(); pintar(); pintarVoz('Disciplina: ' + v, true); bip(660, .06, .12); }
    else if (a === 'obs') {
      const f = recente();
      if (f) mudarFoto(f, g => { g.obs = g.obs ? `${g.obs}. ${v}` : v; });
      else obsPendente = v;
      pintarVoz((f ? 'Observação na última foto: ' : 'Observação para a próxima: ') + v, true);
      bip(660, .06, .12);
    } else if (a === 'situacao') { const f = recente(); if (f) { mudarFoto(f, g => { g.situacao = v; }); pintarVoz('Última foto: ' + v.toLowerCase(), true); bip(660, .06, .12); } }
    else if (a === 'zoom') aplicarZoom(v);
    else if (a === 'flash') trocarFlash(cfg.flash === 'foto' ? 'nao' : 'foto');
    else if (a === 'lanterna') trocarFlash(cfg.flash === 'luz' ? 'nao' : 'luz');
    else if (a === 'video') { trocarModo('video'); disparar(); }
    else if (a === 'parar') pararVideo();
  }
}

function pintarVoz(texto, entendi) {
  const b = $('faixaVoz');
  b.hidden = !cfg.voz || !!gravador;
  if (b.hidden) return;
  if (!texto && b.classList.contains('entendi') && Date.now() < tEntendi) return;                 // deixa ler o que foi entendido
  b.classList.toggle('entendi', !!entendi);
  b.classList.toggle('parada', !ouvindo);
  if (entendi) { tEntendi = Date.now() + 2200; setTimeout(() => { if (Date.now() >= tEntendi) { b.classList.remove('entendi'); pintarVoz(); } }, 2300); }
  b.replaceChildren(icone('mic'), el('span', {}, texto || (ligando ? 'Preparando a escuta…' : !ouvindo ? (surdas > 3 ? 'O iPhone parou de ouvir. Use o timer, ou feche o app e abra de novo.' : 'Toque na tela para voltar a ouvir') : cfg.modo === 'grupo' ? `Diga “aproximar” ou “foto” (${modo().timer || 3} s)` : 'Diga o cômodo, “foto” ou “observação…”')));
}
