'use strict';
// Ver e anotar uma foto: seta, círculo, medida, lápis, borrar, luz, cortar e girar. Tudo fica guardado sozinho ao sair.

let E = null;                      // {f, limpa, crua, base, sel, ferr, caixas, area, quina, sujo, pilha}
let arrasto = null, quadro = 0, querTexto = false;
const FERRAMENTAS = [['seta', 'Seta'], ['circulo', 'Círculo'], ['medida', 'Medida'], ['lapis', 'Lápis'], ['borrar', 'Borrar'], ['luz', 'Luz', 'sol'], ['cortar', 'Cortar'], ['girar', 'Girar']];
const DICAS = {seta: 'Toque no ponto e arraste até onde vai ficar o texto.', circulo: 'Arraste em volta do que quer destacar.', lapis: 'Desenhe com o dedo.', borrar: 'Arraste sobre o rosto ou a placa para esconder.',
  medida: 'Arraste de ponta a ponta.', '': 'Arraste para o lado para ver outra foto.'};

async function abrirEditor(id, ferr = '') {
  await fila;                                                    // a foto pode ainda estar sendo guardada
  const f = structuredClone(fotos.find(x => x.id === id));
  if (!f) return;
  const {limpa, pronta} = await imagens(id), video = f.tipo === 'video';
  if (E) soltarImagens();
  E = {f, limpa, crua: null, base: null, sel: null, ferr: video ? '' : ferr, caixas: [], area: null, quina: null, sujo: false, pilha: []};
  $('editor').hidden = false;
  $('camera').inert = true;
  $('eCanvas').hidden = video;
  $('eVideo').hidden = !video;
  if (video) $('eVideo').src = E.url = URL.createObjectURL(new Blob([pronta], {type: f.mime}));
  else { E.crua = reduzir(await jpeg(limpa), f.larg, f.alt, 0, 1800); refazerBase(); }
  pintarEditor();
}
function refazerBase() { if (E.base && E.base !== E.crua) E.base.width = 0; E.base = E.f.ajuste ? ajustarLuz(reduzir(E.crua, E.crua.width, E.crua.height), E.f.ajuste) : E.crua; redesenhar(); }
function soltarImagens() { for (const c of [E.crua, E.base]) if (c) c.width = 0; if (E.url) { $('eVideo').removeAttribute('src'); URL.revokeObjectURL(E.url); } }
/** Guarda o que mudou, sem perguntar. */
function guardarEditor() {
  if (!E?.sujo) return;
  const {f, limpa} = E;
  E.sujo = false;
  f.notas = f.notas.filter(n => n.t !== 'medida' || medidaDe(f, n));
  f.salva = 0;
  processar(() => finalizar(f, limpa));
}
function fecharEditor() {
  guardarEditor();
  soltarImagens();
  E = arrasto = null;
  $('editor').hidden = true;
  $('camera').inert = false;
}
function mudou(antes) { E.sujo = true; if (antes) { E.pilha.push(antes); if (E.pilha.length > 40) E.pilha.shift(); } pintarEditor(); }
const instante = () => ({f: JSON.stringify({notas: E.f.notas, ajuste: E.f.ajuste, plano: E.f.plano, larg: E.f.larg, alt: E.f.alt}), limpa: E.limpa});
async function desfazer() {
  const a = E.pilha.pop();
  if (!a) return;
  Object.assign(E.f, JSON.parse(a.f));
  E.sel = E.quina = null;
  if (a.limpa !== E.limpa) await trocarImagem(a.limpa); else refazerBase();
  E.sujo = true;
  pintarEditor();
}
async function trocarImagem(limpa) { E.limpa = limpa; const velha = E.crua; if (E.base !== velha) E.base.width = 0; E.base = null; E.crua = reduzir(await jpeg(limpa), E.f.larg, E.f.alt, 0, 1800); velha.width = 0; refazerBase(); }

// --- painéis do editor ---

function pintarEditor() {
  const {f} = E, video = f.tipo === 'video', lista = listaDoEditor(), n = lista.findIndex(x => x.id === f.id);
  $('eTitulo').textContent = dataHora(f.quando, f.fuso);
  $('ePos').textContent = [lista.length > 1 && `${n + 1} de ${lista.length}`, megapixels(f)].filter(Boolean).join(' · ');
  $('eDesfazer').hidden = !E.pilha.length;
  const dado = (rotulo, valor, abrir, falta) => el('button', {className: valor ? '' : falta ? 'falta' : 'vazio', onclick: abrir}, valor || '+ ' + rotulo);
  const mexe = fn => v => { fn(v); E.sujo = true; pintarEditor(); redesenhar(); };
  $('eDados').replaceChildren(
    dado('Obra', f.carimbo ? f.obra : 'Sem carimbo', () => abrirObras(mexe(o => { f.carimbo = !!o; porObra(f, o); }), true), true),
    dado('Cômodo', f.comodo, () => escolher('Cômodo', listaComodos(), f.comodo, 'Outro. Ex.: Banheiro da suíte', mexe(v => { f.comodo = v; }))),
    dado('Observação', f.obs, () => escrever('obs')),
    dado('Situação', f.situacao, () => escolher('Situação', Object.keys(SITUACOES), f.situacao, '', mexe(v => { f.situacao = v; }))),
    dado('Disciplina', f.disciplina, () => escolher('Disciplina', DISCIPLINAS, f.disciplina, 'Outra. Ex.: Automação', mexe(v => { f.disciplina = v; }))));
  $('eFerr').replaceChildren(...(video ? [] : FERRAMENTAS).map(([k, rotulo, ic]) => { const b = el('button', {onclick: () => usar(k)}, icone(ic || k), rotulo); marcar(b, E.ferr === k); b.dataset.ferr = k; return b; }));
  pintarAjuste();
  redesenhar();
}
function usar(k) {
  if (k === 'girar') return girar();
  E.sel = E.quina = null;
  E.ferr = E.ferr === k ? '' : k;
  if (E.ferr === 'cortar') E.quina = {modo: 'cortar', p: [[.06, .06], [.94, .06], [.94, .94], [.06, .94]]};
  pintarEditor();
}
function pintarAjuste() {
  const c = $('eAjuste'), {f, sel, ferr, quina} = E, n = sel != null ? f.notas[sel] : null, bt = (t, fn, sim) => el('button', {className: sim ? 'sim' : '', onclick: fn}, t);
  c.hidden = f.tipo === 'video';
  if (c.hidden) return;
  if (quina) {
    const plan = quina.modo === 'plano';
    c.replaceChildren(el('p', {}, plan ? 'Leve os 4 cantos até uma porta, azulejo ou folha de tamanho conhecido.' : 'Leve os 4 cantos até onde quer. A foto sai cortada e endireitada.'),
      el('div', {className: 'linha'}, bt('Cancelar', () => { E.quina = null; E.ferr = plan ? 'medida' : ''; pintarEditor(); }), bt(plan ? 'Informar o tamanho' : 'Cortar', plan ? pedirPlano : cortar, true)));
  } else if (n) {
    c.replaceChildren(el('div', {className: 'linha'}, ...(n.t === 'lapis' || n.t === 'borrar' ? [] : [bt(n.t === 'medida' ? 'Valor' : 'Texto', () => n.t === 'medida' ? pedirMedida() : escrever('nota'))]), bt('Apagar', apagarNota), bt('Pronto', () => { E.sel = null; pintarEditor(); }, true)));
  } else if (ferr === 'luz') {
    const a = f.ajuste || {claro: 0, contraste: 0}, regua = (rotulo, k) => {
      const o = el('output', {}, String(a[k])), r = el('input', {type: 'range', min: -100, max: 100, step: 5, value: a[k], 'aria-label': rotulo});
      let antes = null;
      r.oninput = () => { antes ??= instante(); f.ajuste = {...(f.ajuste || {claro: 0, contraste: 0}), [k]: +r.value}; o.textContent = r.value; cancelAnimationFrame(quadroLuz); quadroLuz = requestAnimationFrame(refazerBase); };
      r.onchange = () => { mudou(antes); antes = null; };
      return el('label', {}, rotulo, r, o);
    };
    c.replaceChildren(regua('Claridade', 'claro'), regua('Contraste', 'contraste'), el('div', {className: 'linha'}, bt('Automático', () => { const x = instante(); f.ajuste = luzAutomatica(E.crua); refazerBase(); mudou(x); }, true), bt('Original', () => { const x = instante(); f.ajuste = null; refazerBase(); mudou(x); })));
  } else if (ferr === 'medida') {
    c.replaceChildren(el('div', {className: 'linha'}, el('p', {}, f.plano ? `Referência: ${textoMedida({m: f.plano.l, certo: true})} × ${textoMedida({m: f.plano.a, certo: true})}` : f.notas.some(x => x.t === 'medida') ? 'Toque numa linha para mudar.' : DICAS.medida), bt(f.plano ? 'Refazer referência' : 'Foto de lado?', () => { E.quina = {modo: 'plano', p: f.plano?.p.map(p => [...p]) || [[.3, .3], [.7, .3], [.7, .7], [.3, .7]]}; pintarEditor(); })));
  } else c.replaceChildren(el('p', {}, DICAS[ferr] || (fotos.length > 1 ? DICAS[''] : 'Escolha uma ferramenta.')));
}
let quadroLuz = 0;

// --- desenho na tela ---

function redesenhar() { cancelAnimationFrame(quadro); quadro = requestAnimationFrame(desenharEditor); }
function desenharEditor() {
  if (!E?.base) return;
  const {f, quina} = E, cx = $('ePapel'), livreL = cx.clientWidth - 16, livreA = cx.clientHeight - 8, dpr = Math.min(devicePixelRatio || 1, 3), c = $('eCanvas');
  if (livreA < 40) return;
  const g = quina ? {...f, carimbo: false} : f;
  let r;
  for (const sobra of [.88, .8, .7, .58, .45]) {                 // reserva lugar para a faixa do carimbo
    const k = Math.min(livreL / f.larg, livreA * (g.carimbo ? sobra : 1) / f.alt);
    r = compor(E.base, Math.round(f.larg * k * dpr), Math.round(f.alt * k * dpr), g, E.sel, c);
    if (c.height / dpr <= livreA + 1) break;
  }
  c.style.width = c.width / dpr + 'px';
  c.style.height = c.height / dpr + 'px';
  E.caixas = r.caixas.map(q => q && q.map(v => v / dpr));
  E.area = [r.larg / dpr, r.alt / dpr];
  const x = c.getContext('2d'), bola = (px, py, cor) => { x.beginPath(); x.arc(px, py, 9 * dpr, 0, 7); x.fillStyle = cor; x.fill(); x.lineWidth = 3 * dpr; x.strokeStyle = '#fff'; x.stroke(); };
  if (quina) {
    const p = quina.p.map(([a, b]) => [a * r.larg, b * r.alt]);
    x.beginPath(); x.rect(0, 0, r.larg, r.alt); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath();
    x.fillStyle = '#0008'; x.fill('evenodd');
    x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.lineWidth = 2 * dpr; x.strokeStyle = '#ffd21f'; x.stroke();
    p.forEach(q => bola(...q, '#ffd21f'));
  } else if (E.sel != null) for (const [a, b] of pontas(f.notas[E.sel])) bola(a * r.larg, b * r.alt, COR.azul);
}
/** Pontos que a pessoa pode puxar em cada marcação. */
const pontas = n => n.t === 'lapis' ? [] : n.t === 'circulo' || n.t === 'borrar' || n.t === 'medida' ? [[n.x, n.y], [n.cx, n.cy]] : [[n.x, n.y]];

function mostrarLupa(px, py) {
  const l = $('lupa'), c = l.getContext('2d'), [larg, alt] = E.area, k = E.base.width / larg, r = 26;
  l.hidden = false;
  l.classList.toggle('outra', px < larg / 2 && py < alt / 2);
  c.fillStyle = '#000';
  c.fillRect(0, 0, 132, 132);
  c.drawImage(E.base, (px - r) * k, (py - r) * k, 2 * r * k, 2 * r * k, 0, 0, 132, 132);
  c.strokeStyle = '#ffd21f';
  c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(66, 36); c.lineTo(66, 96); c.moveTo(36, 66); c.lineTo(96, 66); c.stroke();
}

// --- dedo na foto ---

function noPapel(e) {
  const q = $('eCanvas').getBoundingClientRect(), [l, a] = E.area, x = e.clientX - q.left, y = e.clientY - q.top;
  return {px: x, py: y, x: limitar(x / l, 0, 1), y: limitar(y / a, 0, 1), dentro: x >= -4 && y >= -4 && x <= l + 4 && y <= a + 4};
}
/** Qual marcação está sob o dedo: {n, parte}. parte: número da ponta, 'caixa' ou 'corpo'. */
function achar(p) {
  const {f, caixas, sel} = E, [l, a] = E.area, ordem = f.notas.map((_, n) => n).sort((x, y) => (y === sel) - (x === sel) || y - x);
  const perto = (x, y) => Math.hypot(x * l - p.px, y * a - p.py);
  for (const n of ordem) { const i = pontas(f.notas[n]).findIndex(([x, y]) => perto(x, y) < (n === sel ? 26 : 16)); if (i >= 0) return {n, parte: i}; }
  for (const n of ordem) { const q = caixas[n]; if (q && p.px >= q[0] - 8 && p.px <= q[2] + 8 && p.py >= q[1] - 8 && p.py <= q[3] + 8) return {n, parte: 'caixa'}; }
  for (const n of ordem) {
    const k = f.notas[n], dx = (k.cx - k.x) * l, dy = (k.cy - k.y) * a, t = limitar(((p.px - k.x * l) * dx + (p.py - k.y * a) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const naLinha = Math.hypot(k.x * l + dx * t - p.px, k.y * a + dy * t - p.py) < 14, dentro = p.x > Math.min(k.x, k.cx) && p.x < Math.max(k.x, k.cx) && p.y > Math.min(k.y, k.cy) && p.y < Math.max(k.y, k.cy);
    if (k.t === 'lapis' ? k.p.some(([x, y]) => perto(x, y) < 14) : k.t === 'borrar' || k.t === 'circulo' ? dentro : naLinha) return {n, parte: 'corpo'};
  }
  return null;
}

$('eCanvas').addEventListener('pointerdown', e => {
  if (!E?.area || arrasto) return;
  const p = noPapel(e);
  $('eCanvas').setPointerCapture?.(e.pointerId);
  if (E.quina) {
    const d = E.quina.p.map(([x, y]) => Math.hypot(x * E.area[0] - p.px, y * E.area[1] - p.py)), n = d.indexOf(Math.min(...d));
    if (d[n] < 60) arrasto = {tipo: 'quina', n, p, dx: E.quina.p[n][0] - p.x, dy: E.quina.p[n][1] - p.y};
    return;
  }
  let a = E.ferr === 'lapis' ? null : achar(p);
  if (a && E.ferr && a.n !== E.sel && a.parte !== 'caixa') a = null;       // com uma ferramenta na mão, arrastar cria; só a marcação escolhida se move
  arrasto = {antes: instante(), p, id: e.pointerId};
  if (a) Object.assign(arrasto, {tipo: 'mover', ...a, copia: structuredClone(E.f.notas[a.n]), jaEstava: E.sel === a.n});
  else if (E.ferr && E.ferr !== 'luz' && p.dentro) arrasto.tipo = 'nova';
  else arrasto.tipo = 'passar';
  if (a) { E.sel = a.n; pintarAjuste(); redesenhar(); }
});
$('eCanvas').addEventListener('pointermove', e => {
  if (!arrasto || !E) return;
  const p = noPapel(e), a = arrasto;
  if (Math.hypot(p.px - a.p.px, p.py - a.p.py) > 8) a.mexeu = true;
  if (!a.mexeu) return;
  if (a.tipo === 'quina') { const q = E.quina.p[a.n] = [limitar(p.x + a.dx, 0, 1), limitar(p.y + a.dy, 0, 1)]; mostrarLupa(q[0] * E.area[0], q[1] * E.area[1]); redesenhar(); return; }
  if (a.tipo === 'passar') return;
  if (a.tipo === 'nova' && a.n == null) {
    E.f.notas.push(E.ferr === 'lapis' ? {t: 'lapis', x: a.p.x, y: a.p.y, cx: a.p.x, cy: a.p.y, p: [[a.p.x, a.p.y]]} : {t: E.ferr, x: a.p.x, y: a.p.y, cx: p.x, cy: p.y, texto: ''});
    a.n = E.f.notas.length - 1;
    if (E.ferr !== 'lapis') E.sel = a.n;
  }
  const n = E.f.notas[a.n];
  if (a.tipo === 'nova') {
    if (n.t === 'lapis') { const u = n.p.at(-1); if (Math.hypot(p.x - u[0], p.y - u[1]) > .004) n.p.push([+p.x.toFixed(4), +p.y.toFixed(4)]); } else { n.cx = p.x; n.cy = p.y; }
  } else {
    const dx = p.x - a.p.x, dy = p.y - a.p.y, c = a.copia;
    if (a.parte === 0) { n.x = limitar(c.x + dx, 0, 1); n.y = limitar(c.y + dy, 0, 1); }
    else if (a.parte === 1 || (a.parte === 'caixa' && n.t === 'seta')) { n.cx = limitar(c.cx + dx, 0, 1); n.cy = limitar(c.cy + dy, 0, 1); }
    else if (n.t === 'lapis') n.p = c.p.map(([x, y]) => [x + dx, y + dy]);
    else { n.x = c.x + dx; n.y = c.y + dy; n.cx = c.cx + dx; n.cy = c.cy + dy; }
  }
  if (n.t === 'medida' || (n.t === 'seta' && a.parte === 0)) { const [x, y] = a.parte === 0 ? [n.x, n.y] : [n.cx, n.cy]; mostrarLupa(x * E.area[0], y * E.area[1]); }
  redesenhar();
});
const soltar = e => {
  $('lupa').hidden = true;
  if (!arrasto || !E) return;
  const a = arrasto, p = noPapel(e);
  arrasto = null;
  if (a.tipo === 'quina') return;
  const toque = a.tipo === 'nova' && !a.mexeu && E.ferr !== 'lapis' ? achar(a.p) : null;
  if (toque) { E.sel = toque.n; pintarAjuste(); redesenhar(); return; }
  if (a.tipo === 'passar' || (a.tipo === 'nova' && !a.mexeu && E.ferr !== 'seta')) {
    if (E.sel != null) { E.sel = null; pintarAjuste(); redesenhar(); }
    else if (a.mexeu && Math.abs(p.px - a.p.px) > 60 && Math.abs(p.px - a.p.px) > 1.5 * Math.abs(p.py - a.p.py)) outraFoto(p.px < a.p.px ? 1 : -1);
    return;
  }
  if (a.tipo === 'nova' && !a.mexeu) {                           // só um toque com a seta: o texto vai para o canto mais livre
    if (E.sel != null) { E.sel = null; pintarAjuste(); redesenhar(); return; }
    E.f.notas.push({t: 'seta', x: a.p.x, y: a.p.y, ...lugarLivre(a.p, E.f.notas), texto: ''});
    a.n = E.sel = E.f.notas.length - 1;
  }
  const n = E.f.notas[a.n];
  for (const k of ['x', 'y', 'cx', 'cy']) n[k] = +n[k].toFixed(4);
  if (a.tipo === 'nova' || a.mexeu) mudou(a.antes); else { pintarAjuste(); redesenhar(); }
  const abre = a.tipo === 'nova' ? n.t === 'seta' || (n.t === 'medida' && !medidaDe(E.f, n)) : !a.mexeu && a.parte === 'caixa' && a.jaEstava;
  if (a.tipo === 'nova' && !abre && E.sel != null) { E.sel = null; pintarAjuste(); redesenhar(); }        // solta, para a próxima poder começar na mesma ponta
  if (abre) { if (e.pointerType === 'touch') querTexto = true; else abrirTexto(); }
};
$('eCanvas').addEventListener('pointerup', soltar);
$('eCanvas').addEventListener('pointercancel', () => { arrasto = null; $('lupa').hidden = true; });
// com o dedo, o texto abre no touchend: é quando o iPhone aceita abrir o teclado, e assim o toque não "vaza" para a folha que abriu
$('eCanvas').addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); if (querTexto) { querTexto = false; if (E?.sel != null) abrirTexto(); } }, {passive: false});
const abrirTexto = () => E.f.notas[E.sel].t === 'medida' ? pedirMedida() : escrever('nota');

/** Onde pôr o texto de uma seta feita com um toque só: perto do ponto, longe das outras marcações e das bordas. */
function lugarLivre(p, notas) {
  const ocupados = notas.flatMap(n => [[n.x, n.y], [n.cx, n.cy], [(n.x + n.cx) / 2, (n.y + n.cy) / 2]]);
  const nota = ([cx, cy]) => Math.min(.5, ...ocupados.map(([x, y]) => Math.hypot(x - cx, y - cy))) - (cx < .2 || cx > .8 ? .3 : 0) - (cy < .06 || cy > .94 ? .5 : 0);
  const [cx, cy] = [[.25, -.2], [-.25, -.2], [.25, .2], [-.25, .2], [0, -.24], [0, .24]].map(([dx, dy]) => [p.x + dx, p.y + dy]).sort((a, b) => nota(b) - nota(a))[0];
  return {cx: limitar(cx, .05, .95), cy: limitar(cy, .05, .95)};
}

// --- textos, medidas, corte ---

let escrevendo = '', textoAntes = null;
function escrever(oque) {
  escrevendo = oque;
  textoAntes = instante();
  calar();
  const nota = oque === 'nota';
  $('tRotulo').textContent = nota ? 'O que chama a atenção aqui?' : 'Observação da foto (sai na faixa, embaixo do endereço)';
  $('texto').value = nota ? E.f.notas[E.sel].texto : E.f.obs;
  $('tApagar').textContent = nota ? 'Apagar marcação' : 'Limpar';
  $('frases').replaceChildren(...cfg.frases.map(t => el('button', {onclick: () => { $('texto').value = t; mudouTexto(); }}, t)));
  $('veu').hidden = $('escrever').hidden = false;
  $('texto').focus();
}
function mudouTexto() {
  if (!E) return;
  if (escrevendo === 'nota') E.f.notas[E.sel].texto = $('texto').value; else E.f.obs = $('texto').value;
  redesenhar();
}
function acabouTexto() {
  const t = enxuto($('texto').value);
  $('texto').value = t;
  mudouTexto();
  if (t.length > 2 && t.length < 90) { cfg.frases = [t, ...cfg.frases.filter(x => x !== t)].slice(0, 12); gravarCfg(); }
  if (escrevendo === 'nota') E.sel = null;
  fecharFolha();
  mudou();
}
function apagarNota() { const a = instante(); E.f.notas.splice(E.sel, 1); E.sel = null; mudou(a); }
$('texto').addEventListener('input', mudouTexto);
$('tOk').onclick = acabouTexto;
$('tApagar').onclick = () => { fecharFolha(); if (escrevendo === 'nota') apagarNota(); else { E.f.obs = ''; mudou(); } };

/** Pede um tamanho. Aceita "2,10", "85 cm", "300 mm"; sem unidade, vale a escolhida. */
function campoMedida(rotulo, valor) {
  const c = el('input', {inputMode: 'decimal', autocomplete: 'off', enterKeyHint: 'done', 'aria-label': rotulo, placeholder: rotulo, value: valor ? virgula(valor / {m: 1, cm: .01, mm: .001}[cfg.unidade], cfg.unidade === 'm' ? 2 : 1).replace(/,0$/, '') : ''});
  return c;
}
function escolhaUnidade() {
  const d = el('div', {className: 'opcoes'});
  const pinta = () => d.replaceChildren(...[['m', 'metros'], ['cm', 'centímetros'], ['mm', 'milímetros']].map(([u, t]) => el('button', {className: cfg.unidade === u ? 'on' : '', onclick: () => { cfg.unidade = u; gravarCfg(); pinta(); }}, t)));
  pinta();
  return d;
}
function pedirMedida() {
  const n = E.f.notas[E.sel], calc = medidaDe({...E.f, notas: E.f.notas.filter(x => x !== n)}, {...n, valor: null}), c = campoMedida('Tamanho', n.valor);
  const ok = () => {
    const v = lerMedida(c.value, cfg.unidade);
    if (!v) { c.focus(); return; }
    fecharFolha();
    const a = instante();
    n.valor = +v.toFixed(4);
    E.sel = null;
    mudou(a);
  };
  c.onkeydown = e => e.key === 'Enter' && ok();
  perguntar('Quanto mede esta linha?', calc ? `Pela referência, o app calcula ${textoMedida(calc)}. Se você mediu com a trena, digite o valor real.` : 'Digite o que a trena marcou. As próximas linhas no mesmo plano o app calcula sozinho.',
    [...(calc ? [[`Usar ${textoMedida(calc)}`, () => { const a = instante(); n.valor = null; E.sel = null; mudou(a); }, 'outro']] : []), ['Apagar esta linha', apagarNota, 'outro perigo']],
    el('div', {className: 'junto'}, c, el('button', {className: 'grande', onclick: ok}, 'OK')), escolhaUnidade());
  c.focus();
}
function pedirPlano() {
  const l = campoMedida('Largura', E.f.plano?.l), a = campoMedida('Altura', E.f.plano?.a);
  const usarPlano = (x, y) => { const antes = instante(); fecharFolha(); E.f.plano = {p: E.quina.p.map(p => p.map(v => +v.toFixed(5))), l: x, a: y}; E.quina = null; mudou(antes); };
  perguntar('Qual o tamanho real?', 'Largura é o lado de cima do retângulo que você marcou.', [],
    el('div', {className: 'opcoes'}, ...[['Folha A4 em pé', .21, .297], ['Folha A4 deitada', .297, .21], ['Porta 70 × 210', .7, 2.1], ['Porta 80 × 210', .8, 2.1], ['Porta 90 × 210', .9, 2.1]].map(([t, x, y]) => el('button', {onclick: () => usarPlano(x, y)}, t))),
    el('div', {className: 'junto', style: 'grid-template-columns:1fr 1fr auto'}, l, a, el('button', {className: 'grande', onclick: () => { const x = lerMedida(l.value, cfg.unidade), y = lerMedida(a.value, cfg.unidade); if (x && y) usarPlano(x, y); else (x ? a : l).focus(); }}, 'OK')), escolhaUnidade());
}
async function girar() {
  const antes = instante(), {f} = E, tela = reduzir(await jpeg(E.limpa), f.larg, f.alt, 1);
  if (Date.now() - f.quando < 600e3 && !cfg.gira) { cfg.gira = true; gravarCfg(); ligarSensor(); }          // quem precisou girar uma vez passa a ter o giro automático
  [f.larg, f.alt] = [tela.width, tela.height];
  const vira = ([x, y]) => [+(1 - y).toFixed(5), x];
  f.notas = f.notas.map(n => { const [x, y] = vira([n.x, n.y]), [cx, cy] = vira([n.cx, n.cy]); return {...n, x, y, cx, cy, ...(n.p ? {p: n.p.map(vira)} : {})}; });
  if (f.plano) f.plano.p = f.plano.p.map(vira);
  E.quina = null;
  await trocarImagem(await emJpeg(tela, .93));
  mudou(antes);
}
async function cortar() {
  const antes = instante(), {f} = E, lado = Math.max(f.larg, f.alt), teto = cfg.max ? 4032 : 3000;
  if (lado > teto) { f.larg = Math.round(f.larg * teto / lado); f.alt = Math.round(f.alt * teto / lado); }                 // o corte trabalha no tamanho que o iPhone consegue desenhar
  const p = E.quina.p.map(([x, y]) => [x * f.larg, y * f.alt]), d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]), h = homografia(p, cantos(1, 1));
  let l = Math.max(d(0, 1), d(3, 2)), a = Math.max(d(1, 2), d(0, 3));
  const reto = p.every(([x, y], i) => Math.abs(x - p[[3, 2, 1, 0][i]][0]) < 3 && Math.abs(y - p[[1, 0, 3, 2][i]][1]) < 3);
  if (!reto && h) {                                              // vista de lado: acerta a proporção de verdade
    const pl = f.plano && homografia(f.plano.p.map(([x, y]) => [x * f.larg, y * f.alt]), cantos(f.plano.l, f.plano.a)), m = pl && p.map(q => projetar(pl, q));
    const r = m ? Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]) / Math.hypot(m[3][0] - m[0][0], m[3][1] - m[0][1]) : proporcao(p, f.larg, f.alt);
    if (r > .05 && r < 20) { if (l / a < r) l = a * r; else a = l / r; }
    const k = Math.min(1, 4032 / Math.max(l, a)); l *= k; a *= k;
  }
  [l, a] = [Math.round(l), Math.round(a)];
  if (l < 60 || a < 60 || !h) { recado('Área pequena demais.'); return; }
  recado('Cortando…');
  await espera(30);
  const inteira = reduzir(await jpeg(E.limpa), f.larg, f.alt), tela = endireitar(inteira, p, l, a);
  inteira.width = 0;
  const leva = ([x, y]) => projetar(h, [x * antes_.larg, y * antes_.alt]).map(v => +v.toFixed(5)), antes_ = {larg: f.larg, alt: f.alt};
  f.notas = f.notas.map(n => { const [x, y] = leva([n.x, n.y]), [cx, cy] = leva([n.cx, n.cy]); return {...n, x, y, cx, cy, ...(n.p ? {p: n.p.map(leva)} : {})}; }).filter(n => [n.x, n.y, n.cx, n.cy].every(v => v > -.05 && v < 1.05));
  if (f.plano) f.plano.p = f.plano.p.map(leva);
  [f.larg, f.alt] = [l, a];
  E.quina = null;
  E.ferr = '';
  await trocarImagem(await emJpeg(tela, .93));
  calar();
  mudou(antes);
}

// --- ir para outra foto, apagar, enviar ---

const listaDoEditor = () => fotos;
function outraFoto(d) { const l = listaDoEditor(), n = l.findIndex(x => x.id === E.f.id) + d; if (l[n]) { guardarEditor(); abrirEditor(l[n].id, ''); } }
$('eVoltar').onclick = () => { fecharEditor(); $('galeria').hidden = true; };
$('eTodas').onclick = () => { fecharEditor(); fila.then(() => abrirGaleria()); };
$('eDesfazer').onclick = desfazer;
$('eApagar').onclick = () => perguntar('Apagar esta foto do app?', E.f.salva ? 'A que está no app Fotos do iPhone continua lá.' : 'Ela ainda não foi salva no app Fotos.', [
  ['Apagar', async () => { const id = E.f.id, l = listaDoEditor(), n = l.findIndex(x => x.id === id), perto = l[n + 1] || l[n - 1]; E.sujo = false; await apagarFoto(id); fotos = fotos.filter(x => x.id !== id); mostrarMini(); if (perto) abrirEditor(perto.id); else fecharEditor(); }, 'outro perigo'], ['Não apagar', null, 'grande']]);
$('eEnviar').onclick = () => { const id = E.f.id; guardarEditor(); fila.then(() => prepararEnvio([id])); };
