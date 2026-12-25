'use strict';
// Peças comuns da tela: ícones, recados, perguntas, escolha em lista.

const ICONES = {
  flash: '<path d="M13 2 5 13.5h6L10 22l8.5-12H12z"/>', flashNao: '<path d="M13 2 5 13.5h6L10 22l8.5-12H12z"/><path d="M3.5 3.5l17 17"/>',
  luz: '<path d="M8 3h8v3.5L14 10v10h-4V10L8 6.5zM12 12.5v2"/>', mais: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.6 2M9.5 2.8h5M12 2.8v3"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"/>',
  seq: '<rect x="3" y="9" width="11" height="11" rx="2"/><path d="M6.5 6H15a2 2 0 0 1 2 2v8.500M10 3h8a2.5 2.5 0 0 1 2.5 2.500V13"/>', carimbo: '<rect x="3" y="3.5" width="18" height="17" rx="2"/><path d="M3 15h18M6 17.800h7"/>',
  grade: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.500v17M14.8 3.500v17M3.5 9.200h17M3.5 14.800h17"/>', nivel: '<rect x="2.5" y="8.5" width="19" height="7" rx="2"/><path d="M9.5 8.500v7M14.5 8.500v7"/><circle cx="12" cy="12" r="1.2"/>',
  declive: '<path d="M3 18.500h18L3 8.500z"/><path d="M14.5 18.500a7 7 0 0 0-1.1-4"/>', camera: '<path d="M4 8h3l1.6-2.500h6.800L17 8h3a1.5 1.5 0 0 1 1.5 1.500v8A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.500v-8A1.5 1.5 0 0 1 4 8z"/><circle cx="12" cy="13" r="3.6"/>',
  fotos: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m4 17 5-4 3.5 2.600L16 12l5 4.5"/>', pdf: '<path d="M6 2.800h8l4.5 4.500V21H6z"/><path d="M14 2.800v4.500h4.500M9 12h6.500M9 15.500h6.5"/>',
  ajustes: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', virar: '<path d="M20 11a8 8 0 0 0-14.3-4M4.5 3.500V7.500h4M4 13a8 8 0 0 0 14.3 4M19.5 20.500v-4h-4"/>',
  seta: '<path d="M5 19 18.5 5.500M9 5.500h9.500V15"/>', circulo: '<ellipse cx="12" cy="12" rx="9" ry="7"/>', medida: '<path d="M3 12h18M3 7.500v9M21 7.500v9M7 9.5 4.5 12 7 14.500M17 9.500l2.5 2.5-2.5 2.5"/>',
  lapis: '<path d="m4 20 1-4.500L16 4.5 19.5 8 8.5 19z"/><path d="M13.5 7 17 10.5"/>', borrar: '<path d="M4 4h5.300v5.300H4zM14.7 4H20v5.300h-5.300zM9.3 9.300h5.400v5.400H9.300zM4 14.700h5.300V20H4zM14.7 14.700H20V20h-5.300z" fill="currentColor" stroke="none"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.8 12H21M5.6 5.600l1.6 1.600M16.8 16.800l1.6 1.600M18.4 5.600l-1.6 1.600M7.2 16.800l-1.6 1.6"/>', cortar: '<path d="M7 2.500V17h14.500M2.5 7H17v14.5"/>',
  girar: '<path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.700M19.5 3v4.500H15"/>', enviar: '<path d="M12 15V3.500M8 7l4-3.800L16 7M7 10.500H5v10h14v-10h-2"/>', lixo: '<path d="M4.5 6.500h15M9.5 6.500V4h5v2.500M6.5 6.500l1 14h9l1-14M10.3 10v7M13.7 10v7"/>',
  par: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18M6 9.500h3M15 14.500h3"/>', desfazer: '<path d="M8 4.5 4 8.500l4 4M4 8.500h10a5.5 5.5 0 0 1 0 11h-3"/>', soma: '<path d="M12 5v14M5 12h14"/>', porta: '<path d="M6 21V3.500h12V21M3.5 21h17"/><circle cx="14.5" cy="12.5" r=".9"/>',
};
const icone = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONES[n]; return s; };
document.querySelectorAll('[data-i]').forEach(b => b.append(icone(b.dataset.i)));
const marcar = (b, sim) => { b.classList.toggle('on', !!sim); b.setAttribute('aria-pressed', !!sim); };

let tRecado = 0;
function recado(t) { $('recado').textContent = t; $('recado').hidden = false; clearTimeout(tRecado); tRecado = setTimeout(calar, 2800); }
function calar() { $('recado').hidden = true; }

/** Folha de baixo. botoes: [rótulo, ação, classe]. corpo: elementos no meio. */
function perguntar(titulo, texto, botoes, ...corpo) {
  calar();
  $('pTitulo').textContent = titulo;
  $('pTexto').textContent = texto;
  $('pCorpo').replaceChildren(...corpo);
  $('pBotoes').replaceChildren(...botoes.map(([rotulo, acao, classe]) => el('button', {className: classe || 'outro', onclick: () => { fecharFolha(); acao?.(); }}, rotulo)));
  $('veu').hidden = $('pergunta').hidden = false;
}
function fecharFolha() { document.activeElement?.blur(); $('veu').hidden = $('pergunta').hidden = $('escrever').hidden = true; }

/** Escolha rápida em lista, com texto livre se livre for um exemplo. Devolve '' em Nenhum. */
function escolher(titulo, opcoes, atual, livre, depois) {
  const pronto = v => { fecharFolha(); depois(enxuto(v)); };
  const lista = el('div', {className: 'opcoes'}, ...opcoes.map(o => el('button', {className: plano(o) === plano(atual || '') ? 'on' : '', onclick: () => pronto(o)}, o)));
  const campo = el('input', {placeholder: livre || '', maxLength: 60, autocapitalize: 'sentences', enterKeyHint: 'done', 'aria-label': titulo, onkeydown: e => { if (e.key === 'Enter' && campo.value.trim()) pronto(campo.value); }});
  const linha = el('div', {className: 'junto'}, campo, el('button', {className: 'grande', onclick: () => campo.value.trim() ? pronto(campo.value) : campo.focus()}, 'OK'));
  perguntar(titulo, '', atual ? [['Nenhum', () => depois(''), 'outro']] : [], ...(livre ? [linha] : []), lista);
  return campo;
}
$('veu').onclick = () => { if (!$('escrever').hidden) acabouTexto(); else fecharFolha(); };
document.querySelectorAll('[data-fecha]').forEach(b => b.onclick = () => { document.activeElement?.blur(); $(b.dataset.fecha).hidden = true; });
