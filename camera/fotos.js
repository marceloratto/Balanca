'use strict';
// Fotos guardadas no app: lista, seleção, saída para o app Fotos, antes e depois.

let arquivos = [], lote = 30, vez = 0, marcadas = null;           // arquivos: prontos na memória, porque o iPhone só abre o menu logo depois do toque

function mostrarMini() {
  const u = fotos.at(-1), faltam = fotos.filter(f => !f.salva).length;
  $('bFotos').style.backgroundImage = u ? `url(${u.mini})` : '';
  $('nFotos').hidden = !faltam;
  $('nFotos').textContent = faltam;
  $('bFotos').setAttribute('aria-label', faltam ? `Ver as fotos, ${faltam} para salvar` : 'Ver as fotos');
}
const nomeLimpo = t => t.replace(/[<>:"/\\|?*]/g, '-');
function nomeArquivo(f, sufixo = '') {
  const p = partes(f.quando, f.fuso);
  return nomeLimpo([f.obra || 'Foto', f.comodo, `${p.a}-${p.m}-${p.d} ${p.h}h${p.n}m${p.s}${sufixo}`].filter(Boolean).join(' - ')) + (f.tipo === 'video' ? (f.mime === 'video/mp4' ? '.mp4' : '.webm') : '.jpg');
}
async function arquivosDe(f) {
  const i = await imagens(f.id), faz = (d, n) => new File([d], n, {type: f.mime || 'image/jpeg', lastModified: f.quando});
  const sai = [faz(i.pronta || i.limpa, nomeArquivo(f))];
  if (cfg.limpas && f.carimbo && i.limpa) sai.push(faz(comExif(i.limpa, {...f, carimbo: false, notas: [], saiLarg: f.larg, saiAlt: f.alt, saiFoto: f.alt}), nomeArquivo(f, ' (sem carimbo)')));
  return sai;
}

async function abrirGaleria() {
  await fila;
  marcadas = null;
  $('galeria').hidden = false;
  $('camera').inert = true;
  pintarGaleria();
}
async function pintarGaleria() {
  calar();
  const minha = ++vez, faltam = fotos.filter(f => !f.salva), vao = faltam.slice(0, lote).filter((f, i, l) => !i || l.slice(0, i + 1).reduce((s, x) => s + (x.tam || 4e6), 0) < 150e6), sel = marcadas && fotos.filter(f => marcadas.has(f.id));
  $('gTitulo').textContent = sel ? (sel.length ? `${sel.length} selecionada${sel.length > 1 ? 's' : ''}` : 'Toque nas fotos') : 'Fotos';
  $('gEscolher').textContent = sel ? 'Cancelar' : 'Selecionar';
  $('gEscolher').hidden = !fotos.length;
  $('gNota').textContent = sel ? '' : faltam.length ? 'As novas estão guardadas só neste app, dentro do iPhone. Salve no app Fotos para elas irem para o PC.' : fotos.length ? 'Tudo salvo no app Fotos.' : 'Nenhuma foto ainda.';
  const grupos = new Map();
  for (const f of [...fotos].reverse()) { const k = `${f.obra || (f.carimbo ? 'Sem obra' : 'Grupo e outras')}|${soData(f.quando, f.fuso)}`; grupos.has(k) ? grupos.get(k).push(f) : grupos.set(k, [f]); }
  $('gGrade').replaceChildren(...[...grupos].flatMap(([k, lista]) => [
    el('h3', {onclick: () => { if (!marcadas) return; const todas = lista.every(f => marcadas.has(f.id)); lista.forEach(f => todas ? marcadas.delete(f.id) : marcadas.add(f.id)); pintarGaleria(); }}, k.split('|')[0], el('span', {}, `${k.split('|')[1]} · ${lista.length}`)),
    el('div', {}, ...lista.map(f => el('button', {className: marcadas ? 'marca' + (marcadas.has(f.id) ? ' on' : '') : '', 'aria-label': [f.obra, f.comodo, dataHora(f.quando, f.fuso)].filter(Boolean).join(', '),
      onclick: () => { if (marcadas) { marcadas.has(f.id) ? marcadas.delete(f.id) : marcadas.add(f.id); pintarGaleria(); } else { $('galeria').hidden = true; abrirEditor(f.id); } }},
    el('img', {src: f.mini, alt: ''}), f.situacao && el('span', {className: 'sit', style: `background:${SITUACOES[f.situacao]}`}), f.comodo && el('span', {className: 'com'}, f.comodo), el('span', {className: 'ok', style: f.salva ? '' : 'background:#ffd21f;color:#111'}, f.salva ? 'salva' : 'nova'),
    f.dur != null && el('span', {className: 'dur'}, `${Math.floor(f.dur / 60)}:${dois(f.dur % 60)}`))))]));
  const acao = (ic, t, fn, classe = '') => el('button', {onclick: fn, className: classe}, icone(ic), t), ids = sel?.map(f => f.id), imagensSel = sel?.filter(f => f.tipo !== 'video') || [];
  $('gAcoes').replaceChildren(...(sel ? (sel.length ? [
    acao('enviar', 'Enviar', () => prepararEnvio(ids)), acao('pdf', 'Relatório', () => pedirRelatorio(imagensSel)),
    acao('porta', 'Cômodo', () => escolher('Cômodo das selecionadas', listaComodos(), '', 'Outro. Ex.: Banheiro da suíte', async v => { if (!v) return; for (const f of sel) mudarFoto(f, g => { g.comodo = v; }); await fila; marcadas = null; pintarGaleria(); })),
    ...(imagensSel.length === 2 ? [acao('par', 'Antes e depois', () => montar(imagensSel))] : []), ...(sel.length === 1 && imagensSel.length ? [acao('par', 'Repetir ângulo', () => { fecharGaleria(); repetirAngulo(sel[0]); })] : []),
    acao('lixo', 'Apagar', () => perguntar(`Apagar ${ids.length === 1 ? 'esta foto' : `estas ${ids.length} fotos`} do app?`, sel.some(f => !f.salva) ? 'Há fotos que ainda não foram para o app Fotos.' : 'As que estão no app Fotos continuam lá.', [['Apagar', () => tirarDoApp(ids), 'outro perigo'], ['Não apagar', null, 'grande']]), 'perigo')] : [])
    : [acao('fotos', 'Adicionar', () => $('arqFotos').click()), ...(fotos.length ? [acao('pdf', 'Relatório', () => pedirRelatorio(fotos.filter(f => f.tipo !== 'video')))] : []),
      ...(fotos.some(f => f.salva) ? [acao('lixo', 'Tirar as salvas', () => perguntar('Tirar do app as fotos já salvas?', 'As que estão no app Fotos do iPhone continuam lá.', [['Tirar daqui', () => tirarDoApp(fotos.filter(f => f.salva).map(f => f.id)), 'outro perigo'], ['Não tirar', null, 'grande']]))] : [])]));
  const b = $('gSalvar');
  b.hidden = !!sel || !faltam.length;
  if (b.hidden) return;
  b.disabled = true;
  b.textContent = faltam.length === 1 ? 'Salvar no app Fotos' : vao.length < faltam.length ? `Salvar ${vao.length} das ${faltam.length} no app Fotos` : `Salvar as ${vao.length} no app Fotos`;
  const prontos = [];
  for (const f of vao) { prontos.push(...await arquivosDe(f)); if (minha !== vez) return; }                 // a lista mudou enquanto carregava
  arquivos = prontos;
  b.disabled = false;
  b.onclick = () => enviar(vao.map(f => f.id), arquivos);
}
function fecharGaleria() { $('galeria').hidden = true; $('camera').inert = false; marcadas = null; vez++; arquivos = []; }
async function tirarDoApp(ids) { for (const id of ids) await apagarFoto(id); fotos = fotos.filter(f => !ids.includes(f.id)); marcadas = null; mostrarMini(); pintarGaleria(); }

async function prepararEnvio(ids) {
  const lista = [];
  for (const id of ids) lista.push(...await arquivosDe(fotos.find(f => f.id === id)));
  enviar(ids, lista);
}
async function enviar(ids, lista) {
  if (navigator.canShare?.({files: lista})) {
    try { await navigator.share({files: lista}); }
    catch (e) {
      if (e.name === 'AbortError') return;
      if (e.name === 'NotAllowedError') return perguntar('Arquivos prontos', '', [['Abrir o menu do iPhone', () => enviar(ids, lista), 'grande'], ['Cancelar', null, 'outro']]);
      lote = Math.max(1, Math.ceil(Math.min(lote, ids.length) / 2));
      if (!$('galeria').hidden) pintarGaleria();
      recado(ids.length > 1 ? 'O iPhone recusou tantas de uma vez. Agora vai em partes.' : 'O iPhone não abriu o menu. Toque de novo.');
      return;
    }
  } else for (const a of lista) { const l = el('a', {href: URL.createObjectURL(a), download: a.name}); l.click(); await espera(300); }
  const novas = ids.map(id => fotos.find(f => f.id === id)).filter(f => f && !f.salva), n = novas.length;
  if (!n) return;
  perguntar(n === 1 ? 'Foi para o app Fotos?' : `As ${n} foram para o app Fotos?`, `É a opção “Salvar ${n === 1 ? 'Imagem' : n + ' Imagens'}” do menu. Só o que está no app Fotos vai para o PC.`, [
    ['Sim, já estão lá', async () => { for (const f of novas) { f.salva = Date.now(); await guardar('fotos', f); } mostrarMini(); if (!$('galeria').hidden) { marcadas = null; pintarGaleria(); } }, 'grande'], ['Ainda não', null, 'outro']]);
}

/** Fotos escolhidas da fototeca ou tiradas pela câmera do próprio iPhone: recebem o carimbo como as outras. */
async function trazer(lista, daCamera) {
  let uma = null;
  for (const arq of lista) {
    try {
      const img = await abrirImagem(arq), quando = daCamera ? Date.now() : lerDataDoExif(new Uint8Array(await arq.arrayBuffer())) || arq.lastModified || Date.now(), velha = Date.now() - quando > 15 * 60e3;
      const inteira = arq.type === 'image/jpeg', tela = inteira ? null : reduzir(img, img.naturalWidth, img.naturalHeight), f = uma = novaFoto(quando, {larg: tela?.width || img.naturalWidth, alt: tela?.height || img.naturalHeight, ...(velha ? {lat: null, lon: null, precisao: null, altitude: null} : {})});
      if (cfg.modo !== 'grupo') f.carimbo = true;
      await processar(async () => finalizar(f, inteira ? comExif(await arq.arrayBuffer(), f) : await emJpeg(tela, .95)));
    } catch { recado('Não consegui abrir ' + arq.name); }
  }
  if (!uma) return;
  if (daCamera) { ultima = uma; avisar(uma); } else if (lista.length === 1) { fecharGaleria(); abrirEditor(uma.id); } else abrirGaleria();
}
$('arqCamera').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) trazer(l, true); };
$('arqFotos').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) trazer(l); };

/** Antes e depois: as duas fotos lado a lado (em pé) ou uma sobre a outra (deitadas), com a data de cada uma. */
async function montar(par) {
  recado('Montando…');
  const [a, b] = [...par].sort((x, y) => x.quando - y.quando), telas = [];
  for (const f of [a, b]) telas.push(compor(ajustarLuz(reduzir(await jpeg((await imagens(f.id)).limpa), f.larg, f.alt, 0, 2000), f.ajuste), ...(k => [Math.round(f.larg * k), Math.round(f.alt * k)])(Math.min(1, 2000 / Math.max(f.larg, f.alt))), {...f, carimbo: false}, null).tela);
  const deitadas = telas[0].width > telas[0].height, base = deitadas ? 2000 : 1500, medidas = telas.map(t => deitadas ? [base, Math.round(t.height * base / t.width)] : [Math.round(t.width * 2000 / t.height), 2000]), vao = 20;
  const l = deitadas ? base : medidas[0][0] + medidas[1][0] + vao, h = deitadas ? medidas[0][1] + medidas[1][1] + vao : 2000, tela = el('canvas', {width: l, height: h}), c = tela.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, l, h);
  let x = 0, y = 0;
  telas.forEach((t, i) => {
    const [w, z] = medidas[i], f = [a, b][i];
    c.drawImage(t, x, y, w, z);
    t.width = 0;
    const t0 = Math.max(l, h) * .028, rotulo = `${i ? 'Depois' : 'Antes'}  ${soData(f.quando, f.fuso)}`;
    c.font = fonte(t0, true);
    c.fillStyle = i ? '#1a7f37' : COR.marinho;
    c.fillRect(x, y, c.measureText(rotulo).width + t0, t0 * 1.6);
    c.fillStyle = '#fff';
    c.textBaseline = 'middle';
    c.fillText(rotulo, x + t0 / 2, y + t0 * .83);
    if (deitadas) y += z + vao; else x += w + vao;
  });
  const n = novaFoto(Date.now(), {larg: l, alt: h, carimbo: true, obraId: b.obraId, obra: b.obra, endereco: b.endereco, obraLat: b.obraLat, obraLon: b.obraLon, comodo: b.comodo, disciplina: b.disciplina, lat: b.lat, lon: b.lon, obs: `Antes (${soData(a.quando, a.fuso)}) e depois (${soData(b.quando, b.fuso)})`});
  await processar(async () => finalizar(n, await emJpeg(tela, .93)));
  calar();
  fecharGaleria();
  abrirEditor(n.id);
}
