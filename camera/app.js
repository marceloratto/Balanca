'use strict';
// Tela principal, obras, ajustes, declividade e início.

function pintar() {
  const m = modo(), o = obraAtual(), com = m.carimbo, grupo = cfg.modo === 'grupo' && !com;
  $('camera').dataset.modo = cfg.modo;
  $('oNome').textContent = grupo ? 'Foto de grupo' : o ? o.nome : 'Escolher a obra';
  $('bObra').classList.toggle('falta', !grupo && com && !o);
  $('bObra').setAttribute('aria-label', grupo ? 'Foto de grupo, sem carimbo' : o ? `Obra: ${o.nome}. Toque para trocar` : 'Escolher a obra');
  document.querySelectorAll('[data-modo]').forEach(b => b.tagName === 'BUTTON' && marcar(b, b.dataset.modo === cfg.modo));
  $('bTirar').setAttribute('aria-label', cfg.modo === 'video' ? 'Gravar vídeo' : 'Tirar foto');
  $('grade').hidden = !cfg.grade;
  const c = $('comodos'), atual = comodoAtual(), usados = new Set((o?.comodos || []).map(plano)), chave = JSON.stringify([listaComodos(), atual, grupo]);
  c.hidden = grupo;
  if (c.dataset.chave !== chave) {
    const x = c.scrollLeft;
    c.dataset.chave = chave;
    c.replaceChildren(el('button', {className: 'mais', 'aria-label': 'Outro cômodo', onclick: () => escolher('Cômodo', listaComodos(), atual, 'Outro. Ex.: Banheiro da suíte', v => { escolherComodo(v); pintar(); }).focus()}, icone('soma')),
      ...listaComodos().map(n => { const b = el('button', {className: usados.has(plano(n)) ? 'usado' : '', onclick: () => { escolherComodo(n === atual ? '' : n); pintar(); }}, n); marcar(b, n === atual); return b; }));
    c.scrollLeft = x;
    const s = c.querySelector('.on');
    if (s && (s.offsetLeft < c.scrollLeft || s.offsetLeft + s.offsetWidth > c.scrollLeft + c.clientWidth)) c.scrollLeft = s.offsetLeft - 60;
  }
  if (!$('painel').hidden) pintarPainel();
  pintarVoz();
}

function pintarPainel() {
  const m = modo(), item = (ic, rotulo, sim, fn, texto) => { const b = el('button', {onclick: fn}, el('i', {}, texto || icone(ic)), rotulo); marcar(b, sim); return b; };
  const troca = fn => () => { fn(); gravarCfg(); pintar(); }, some = fn => () => { mostrarPainel(false); fn(); };
  $('painel').replaceChildren(
    item('timer', m.timer ? `Timer ${m.timer} s` : 'Timer', m.timer, troca(() => { m.timer = {0: 3, 3: 10, 10: 0}[m.timer]; }), m.timer ? m.timer + ' s' : null),
    item('mic', cfg.voz ? 'Voz ligada' : 'Voz', cfg.voz, troca(() => { cfg.voz = !cfg.voz; if (cfg.modo === 'grupo') cfg.vozGrupo = cfg.voz; surdas = 0; cfg.voz ? ligarVoz() : desligarVoz(); })),
    ...(cfg.modo === 'video' ? [item('mic', m.som ? 'Com som' : 'Sem som', m.som, troca(() => { m.som = !m.som; }), 'Som')] : [item('seq', m.seq > 1 ? '3 seguidas' : 'Sequência', m.seq > 1, troca(() => { m.seq = m.seq > 1 ? 1 : 3; }), m.seq > 1 ? '3×' : null)]),
    item('carimbo', m.carimbo ? 'Com carimbo' : 'Sem carimbo', m.carimbo, troca(() => { m.carimbo = !m.carimbo; })),
    item('grade', 'Grade', cfg.grade, troca(() => { cfg.grade = !cfg.grade; })),
    item('nivel', 'Nível', cfg.nivel, troca(async () => { cfg.nivel = !cfg.nivel; if (cfg.nivel && !await ligarSensor()) { cfg.nivel = false; recado('O iPhone não liberou o sensor de movimento.'); } gravarCfg(); mostrarNivel(); pintar(); })),
    item('declive', 'Declividade', false, some(abrirDeclive)),
    item('camera', 'Câmera do iPhone', false, some(() => $('arqCamera').click())),
    item('fotos', 'Fotos já tiradas', false, some(() => $('arqFotos').click())),
    item('pdf', 'Relatório PDF', false, some(async () => { await abrirGaleria(); if (fotos.length) { marcadas = new Set(fotos.filter(f => f.tipo !== 'video' && f.obra && f.obra === obraAtual()?.nome).map(f => f.id)); pintarGaleria(); } })),
    item('ajustes', 'Ajustes', false, some(abrirAjustes)));
}
function mostrarPainel(sim) { $('painel').hidden = !sim; $('bMais').setAttribute('aria-expanded', sim); if (sim) pintarPainel(); }

function trocarModo(m) {
  if (gravador || contando) return;
  const outra = (cfg.modo === 'video') !== (m === 'video');      // vídeo e foto pedem formatos diferentes à câmera
  cfg.modo = m;
  if (m === 'grupo' && cfg.vozGrupo) cfg.voz = true;             // uma vez ligada, a voz segue ligada: no iOS 27, parar e voltar deixa a escuta surda
  gravarCfg();
  $('aviso').hidden = true;
  pintar();
  if (!enquadrando) pintarEnquadrar();
  if (cfg.voz) ligarVoz();
  if (outra) abrirCamera();
  mostrarNivel();
  acordado();
}

// --- obras ---

let aoEscolher = null, editando = null;

function abrirObras(retorno, daFoto) {
  aoEscolher = retorno;
  $('oSem').hidden = !daFoto;
  const atual = obraAtual(), lista = [...obras].sort((a, b) => (distancia(a) - distancia(b)) || a.nome.localeCompare(b.nome, 'pt'));
  $('oLista').replaceChildren(...lista.map(o => {
    const d = distancia(o), longe = d < Infinity && d > PERTO;
    return el('li', {}, el('button', {onclick: () => { $('obras').hidden = true; aoEscolher(o); }, ...(o === atual ? {'aria-current': 'true'} : {})}, el('b', {}, o.nome), el('span', {}, o.endereco || 'Sem endereço', el('br'),
      d === Infinity ? '' : longe ? `${d < 1000 ? Math.round(d) + ' m' : virgula(d / 1000, d < 1e4 ? 1 : 0) + ' km'} daqui` : el('em', {}, 'Você está aqui'))), el('button', {onclick: () => abrirFicha(o)}, 'Editar'));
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
$('oSem').onclick = () => { $('obras').hidden = true; aoEscolher(null); };
$('fSalvar').onclick = async () => {
  const nome = enxuto($('fNome').value), endereco = enxuto($('fEnd').value);
  if (!nome) { $('fNome').focus(); $('fNota').textContent = 'Falta o nome da obra.'; return; }
  const o = editando || {id: novoId(), criada: Date.now(), lat: pos?.lat ?? null, lon: pos?.lon ?? null, comodos: []};
  Object.assign(o, {nome, endereco});
  await guardar('obras', o);
  if (!editando) obras.push(o);
  document.activeElement?.blur();
  $('ficha').hidden = true;
  if (editando) { abrirObras(aoEscolher, !$('oSem').hidden); pintar(); } else { $('obras').hidden = true; aoEscolher(o); }
};
$('fApagar').onclick = () => perguntar(`Apagar “${editando.nome}”?`, 'As fotos já tiradas não mudam.', [
  ['Apagar', async () => { await apagar('obras', editando.id); obras = obras.filter(x => x.id !== editando.id); $('ficha').hidden = true; abrirObras(aoEscolher, !$('oSem').hidden); pintar(); }, 'outro perigo'], ['Não apagar', null, 'grande']]);

// --- ajustes ---

function abrirAjustes() {
  const chave = (rotulo, nota, valor, fn) => el('label', {className: 'linhaA', style: 'font-weight:400;margin:0'}, el('span', {}, rotulo, nota && el('small', {}, nota)), el('input', {type: 'checkbox', className: 'troca', checked: valor, onchange: e => { fn(e.target.checked); gravarCfg(); pintar(); }}));
  const botao = (rotulo, nota, texto, fn) => el('div', {className: 'linhaA'}, el('span', {}, rotulo, nota && el('small', {}, nota)), el('button', {onclick: fn}, texto));
  const s = cfg.carimbo, coord = el('select', {'aria-label': 'Coordenadas', onchange: e => { s.coord = e.target.value; gravarCfg(); }}, ...[['nao', 'Não'], ['graus', 'Graus'], ['utm', 'UTM']].map(([v, t]) => el('option', {value: v, selected: s.coord === v}, t)));
  $('aCorpo').replaceChildren(
    el('h3', {style: 'margin-top:12px'}, 'Carimbo'), chave('Endereço', '', s.endereco, v => { s.endereco = v; }), chave('Número da foto na obra', '', s.numero, v => { s.numero = v; }),
    el('div', {className: 'linhaA'}, el('span', {}, 'Coordenadas do GPS', el('small', {}, 'UTM em SIRGAS 2000')), coord),
    el('div', {className: 'campo'}, el('label', {htmlFor: 'aResp'}, 'Responsável'), el('input', {id: 'aResp', value: s.resp, maxLength: 90, placeholder: 'Nome e registro (opcional)', onchange: e => { s.resp = enxuto(e.target.value); gravarCfg(); }})),
    botao('Logotipo', LOGO ? 'Sai à direita na faixa e no PDF' : 'Escolha uma imagem da fototeca', LOGO ? 'Trocar' : 'Escolher', () => $('arqLogo').click()), LOGO && botao('Tirar o logotipo', '', 'Tirar', async () => { await apagar('imagens', 'logo'); LOGO = null; abrirAjustes(); }),
    el('h3', {}, 'Fotos e vídeo'), chave('Resolução máxima', '12 megapixels. Desligado: 7 megapixels, arquivos menores', cfg.max, v => { cfg.max = v; }), chave('Salvar também sem carimbo', 'Vão as duas para o app Fotos', cfg.limpas, v => { cfg.limpas = v; }), chave('Vídeo com som', '', cfg.video.som, v => { cfg.video.som = v; }),
    el('h3', {}, 'O que dizer com a voz ligada'), el('ul', {}, ...['“cozinha” ou “banheiro da suíte”: muda o cômodo', '“cômodo torre 2”: qualquer nome depois da palavra cômodo', '“foto”: tira a foto', '“aproximar”: em Grupo, dá o maior zoom que não corta ninguém; “afastar” volta', '“observação infiltração no teto”: escreve na última foto', '“não conforme”, “pendente”, “corrigido”: situação da última foto', '“disciplina elétrica”, “obra Casa do Lago”, “zoom dois”, “lanterna”, “gravar vídeo”'].map(t => el('li', {}, t))),
    el('h3', {}, 'Cópia das obras'), botao('Guardar uma cópia', 'Nomes, endereços e cômodos', 'Guardar', guardarCopia), botao('Trazer uma cópia', '', 'Trazer', () => $('arqCopia').click()),
    el('h3', {}, 'Se algo falhar'), botao('Teste da voz e da câmera', 'Mostra o que o iPhone ouviu e o tamanho das fotos', 'Abrir', abrirTeste),
    el('p', {className: 'dica', style: 'margin-top:26px'}, 'Versão 5. As fotos e as obras ficam só neste iPhone; nada vai para o GitHub, que guarda apenas o programa. O endereço é procurado no OpenStreetMap a partir do GPS.'));
  $('ajustes').hidden = false;
  navigator.storage?.estimate?.().then(e => $('aCorpo').lastChild.append(` Espaço usado: ${Math.round(e.usage / 1e6)} MB. O iPhone deixa este app usar até ${Math.round(e.quota / 1e9)} GB.`)).catch(() => {});
}

/** Registro do que o iPhone ouviu e das últimas fotos, para mandar um print quando algo falha. */
function abrirTeste() {
  perguntar('Teste da voz e da câmera', cfg.voz ? 'Fale “foto”, espere 3 segundos e fale “cozinha”. O que o iPhone ouvir aparece aqui; nesta tela os comandos não fazem nada.' : 'Ligue a Voz no botão ••• e volte aqui para testar.', [
    ['Enviar o registro', () => { const a = new File([navigator.userAgent + '\n' + diario.join('\n')], 'Registro da câmera de obra.txt', {type: 'text/plain'}); navigator.canShare?.({files: [a]}) ? navigator.share({files: [a]}).catch(() => {}) : recado('Mande um print desta tela.'); }, 'outro'], ['Fechar', null, 'grande']], el('pre', {id: 'registro'}));
  mostrarTeste();
}
function mostrarTeste() { const r = $('registro'); if (r?.offsetParent) r.textContent = diario.slice(-14).join('\n') || 'Nada ainda.'; }
async function carregarLogo() { const l = await imagens('logo').catch(() => null); LOGO = l ? await abrirImagem(new Blob([l.limpa], {type: 'image/png'})) : null; }
$('arqLogo').onchange = async e => {
  const a = e.target.files[0];
  e.target.value = '';
  if (!a) return;
  try {
    const img = await abrirImagem(a), t = reduzir(img, img.naturalWidth, img.naturalHeight, 0, 900), b = await new Promise(ok => t.toBlob(ok, 'image/png'));
    await guardar('imagens', {id: 'logo', limpa: await b.arrayBuffer()});
    await carregarLogo();
    abrirAjustes();
  } catch { recado('Não consegui abrir esta imagem.'); }
};
async function guardarCopia() {
  const arq = new File([JSON.stringify({'camera-de-obra': 'copia', obras})], 'Obras da Câmera de Obra.json', {type: 'application/json'});
  if (navigator.canShare?.({files: [arq]})) navigator.share({files: [arq]}).catch(() => {}); else el('a', {href: URL.createObjectURL(arq), download: arq.name}).click();
}
$('arqCopia').onchange = async e => {
  const a = e.target.files[0];
  e.target.value = '';
  try {
    const d = JSON.parse(await a.text());
    if (d['camera-de-obra'] !== 'copia') throw new Error();
    let n = 0;
    for (const o of d.obras) if (o.id && o.nome && !obras.some(x => x.id === o.id)) { obras.push(o); await guardar('obras', o); n++; }
    recado(n === 1 ? '1 obra trazida' : `${n} obras trazidas`);
    pintar();
  } catch { recado('Este arquivo não é uma cópia das obras.'); }
};

// --- declividade: o iPhone apoiado na superfície serve de nível ---

let dMedida = null, dVivo = false;
/** Ângulo do lado comprido do iPhone com a horizontal, em graus. Positivo: a parte de cima do aparelho está mais alta. */
const inclinacao = () => grav ? Math.asin(limitar(-grav[1] / Math.hypot(...grav), -1, 1)) * 180 / Math.PI : null;
const porCento = g => Math.tan(Math.abs(g) * Math.PI / 180) * 100;
async function abrirDeclive() {
  if (!await ligarSensor()) { recado('O iPhone não liberou o sensor de movimento.'); return; }
  dMedida = null;
  $('declive').hidden = false;
  $('camera').inert = true;
  pintarDeclive();
  if (!dVivo) { dVivo = true; atualizarDeclive(); }
}
function atualizarDeclive() {
  if ($('declive').hidden) { dVivo = false; return; }
  const g = inclinacao();
  if (!dMedida?.final && $('dValor')) { $('dValor').textContent = g == null ? '…' : virgula(porCento(g), 1) + ' %'; $('dGraus').textContent = g == null ? 'Lendo o sensor' : virgula(Math.abs(g), 1) + '°'; }
  setTimeout(atualizarDeclive, 120);
}
async function lerDeclive() {
  let s = 0, n = 0, a = Infinity, b = -Infinity;
  for (; n < 15; n++) { await espera(80); const g = inclinacao(); if (g == null) return null; s += g; a = Math.min(a, g); b = Math.max(b, g); }
  return b - a > .6 ? null : s / n;                              // mexeu demais
}
function pintarDeclive() {
  const m = dMedida, r = m?.final, grande = (t, fn) => el('button', {className: 'grande', onclick: fn}, t), outro = (t, fn) => el('button', {className: 'outro', onclick: fn}, t);
  const medir = async e => {
    e.target.disabled = true;
    e.target.textContent = 'Medindo, não mexa…';
    const v = await lerDeclive();
    if (v == null) recado('O iPhone mexeu. Apoie firme e tente de novo.'); else if (!m) dMedida = {um: v}; else dMedida = {...m, final: (m.um - v) / 2};
    pintarDeclive();
  };
  const escreve = async v => { const t = `Declividade medida: ${virgula(porCento(r), 1)}% (aproximada)`, f = v && fotos.at(-1); if (f) await mudarFoto(f, g => { g.obs = g.obs ? `${g.obs}. ${t}` : t; }); else obsPendente = t; fecharDeclive(); recado(f ? 'Escrita na última foto' : 'Vai sair na próxima foto'); };
  $('dCorpo').replaceChildren(el('div', {id: 'dValor'}, r != null ? virgula(porCento(r), 1) + ' %' : '…'), el('p', {id: 'dGraus'}, r != null ? `${virgula(Math.abs(r), 1)}°, cai ${virgula(porCento(r), 1)} cm por metro` : ''),
    ...(r != null ? [grande('Escrever na próxima foto', () => escreve(false)), ...(fotos.length ? [outro('Escrever na última foto', () => escreve(true))] : []), outro('Medir de novo', () => { dMedida = null; pintarDeclive(); }), el('p', {className: 'dica'}, 'Valor aproximado, pelo sensor do iPhone. Para aprovar um serviço, confirme com nível ou mangueira.')]
      : [el('p', {className: 'dica', style: 'font-size:17px;color:inherit;margin:0 0 16px'}, m ? 'Agora gire o iPhone meia-volta, ponta com ponta, no mesmo lugar, e meça de novo. Isso desconta o erro do aparelho.' : 'Tire a capa e apoie a lateral comprida do iPhone no tubo, no piso ou na régua.'), grande(m ? 'Medir a segunda vez' : 'Medir', medir), ...(m ? [outro('Ficar só com a primeira', () => { dMedida = {...m, final: m.um}; pintarDeclive(); })] : [])]));
}
function fecharDeclive() { $('declive').hidden = true; $('camera').inert = false; }
document.querySelector('[data-fecha=declive]').onclick = fecharDeclive;

// --- ligações ---

$('bTirar').onclick = () => { mostrarPainel(false); disparar(); };
$('bVirar').onclick = () => { if (gravador) return; frente = !frente; abrirCamera(); };
$('bFlash').onclick = () => trocarFlash();
$('bEnquadrar').onclick = aproximar;
$('bMais').onclick = () => mostrarPainel($('painel').hidden);
$('bObra').onclick = () => { mostrarPainel(false); abrirObras(o => { if (!modo().carimbo) { modo().carimbo = true; gravarCfg(); } escolherObra(o); pintar(); }); };
$('bFotos').onclick = async () => { mostrarPainel(false); await fila; if (fotos.length) abrirEditor(fotos.at(-1).id); else abrirGaleria(); };
$('bAnotar').onclick = async () => { $('aviso').hidden = true; if (ultima && !ultima.carimbo && !ultima.obra) { const ids = ultimas.map(f => f.id); await fila; prepararEnvio(ids); } else if (ultima && !ultima.obra && ultima.carimbo) { const f = ultima; abrirObras(o => { escolherObra(o); pintar(); mudarFoto(f, g => porObra(g, o)); recado('Obra escrita na foto'); }); } else if (ultima) abrirEditor(ultima.id, ultima.tipo === 'video' ? '' : 'seta'); };
$('bAngulo').onclick = largarAngulo;
$('scTentar').onclick = abrirCamera;
$('scIphone').onclick = () => $('arqCamera').click();
$('gEscolher').onclick = () => { marcadas = marcadas ? null : new Set(); pintarGaleria(); };
document.querySelector('[data-fecha=galeria]').onclick = fecharGaleria;
document.querySelectorAll('#modos button').forEach(b => b.onclick = () => trocarModo(b.dataset.modo));

// pinça para aproximar; toque fora fecha as opções
const dedos = new Map();
let pinca = null;
$('visor').addEventListener('pointerdown', e => { if (!$('painel').hidden) mostrarPainel(false); dedos.set(e.pointerId, e); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; pinca = {d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom}; } });
$('visor').addEventListener('pointermove', e => { if (!dedos.has(e.pointerId)) return; dedos.set(e.pointerId, e); if (pinca && dedos.size === 2) { const [a, b] = [...dedos.values()]; aplicarZoom(pinca.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinca.d); } });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('visor').addEventListener(t, e => { dedos.delete(e.pointerId); pinca = null; });

// o toque libera o som, a voz e o sensor (o iPhone só deixa começar depois de um toque)
document.addEventListener('click', () => { if (!som) bip(1, .01); if (cfg.voz) ligarVoz(); if (cfg.gira || cfg.nivel) ligarSensor().then(sim => sim && cfg.nivel && $('nivel').hidden && mostrarNivel()); }, {capture: true});
document.addEventListener('visibilitychange', () => {
  anotar(document.visibilityState === 'visible' ? 'app na tela' : 'app saiu da tela');
  if (document.visibilityState !== 'visible') { contando = false; pararVideo(); desligarVoz(); guardarEditor(); return; }
  setTimeout(() => cfg.voz && ligarVoz(), 900);
  if (faixa?.readyState === 'live') $('video').play().catch(() => {});
  retomarCamera();
  acordado();
});
addEventListener('resize', () => { encaixar(); if (E) redesenhar(); });

let trava = null;
async function acordado() { try { await trava?.release(); trava = cfg.modo !== 'obra' || cfg.voz ? await navigator.wakeLock?.request('screen') : null; } catch { trava = null; } }

(async function comecar() {
  pintar();
  mostrarNivel();
  try { [obras, fotos] = await Promise.all([todos('obras'), todos('fotos')]); fotos.sort((a, b) => a.quando - b.quando); await carregarLogo(); }
  catch { recado('Este iPhone não deixou o app guardar fotos. Saia da navegação privada e abra de novo.'); }
  for (const f of fotos) for (const [k, v] of Object.entries({comodo: '', disciplina: '', situacao: '', obs: '', notas: [], ajuste: null, plano: null})) f[k] ??= v;                // fotos da versão anterior
  for (const f of fotos) for (const n of f.notas) n.t ??= 'seta';
  const velhas = fotos.filter(f => f.salva && Date.now() - f.salva > 30 * 864e5);     // salvas há mais de um mês saem do app
  for (const f of velhas) await apagarFoto(f.id);
  fotos = fotos.filter(f => !velhas.includes(f));
  pintar();
  mostrarMini();
  await abrirCamera();
  acompanharLocal(pintar);
  acordado();
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches)
    perguntar('Coloque a câmera na Tela de Início', 'No Safari, toque no botão Menu da Página, na barra do endereço, e depois em Compartilhar (em alguns iPhones o Compartilhar já aparece direto: é o quadrado com seta para cima). Role a lista, toque em Adicionar à Tela de Início, deixe ligado Abrir como App da Web e toque em Adicionar. Daí em diante, abra sempre pelo ícone: as fotos ficam guardadas nele.', [['Entendi', null, 'grande']]);
  navigator.storage?.persist?.().catch(() => {});
  navigator.serviceWorker?.register('sw.js').catch(() => {});
})();
