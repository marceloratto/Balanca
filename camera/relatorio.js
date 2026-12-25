'use strict';
// Relatório fotográfico em PDF, montado no próprio iPhone.

const CP1252 = {'€': 128, '‚': 130, 'ƒ': 131, '„': 132, '…': 133, '†': 134, 'ˆ': 136, '‰': 137, 'Š': 138, 'Œ': 140, 'Ž': 142, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153, 'š': 154, 'œ': 156, 'ž': 158, 'Ÿ': 159};
/** Texto para dentro do PDF, na codificação das fontes padrão. */
const textoPdf = t => '(' + [...t.normalize('NFC').replace(/≈/g, '~').replace(/\s+/g, ' ')].map(c => { const n = CP1252[c] ?? c.codePointAt(0); return n > 255 ? '?' : n < 32 || n > 126 || '()\\'.includes(c) ? '\\' + n.toString(8).padStart(3, '0') : c; }).join('') + ')';
const corPdf = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');

class Pdf {
  constructor() { this.objs = []; this.paginas = []; this.fotos = []; this.m = el('canvas').getContext('2d'); }
  add(o) { this.objs.push(o); return this.objs.length; }
  pagina() { this.p = {t: [], x: new Set()}; this.paginas.push(this.p); }
  largura(t, tam, forte) { this.m.font = `${forte ? 700 : 400} ${tam}px Helvetica, Arial, "Liberation Sans"`; return this.m.measureText(t).width; }
  /** Escreve uma linha. y conta de cima para baixo, em pontos. */
  texto(t, x, y, tam, forte, cor = COR.escuro) { this.p.t.push(`BT /${forte ? 'B' : 'N'} ${tam} Tf ${corPdf(cor)} rg ${x.toFixed(2)} ${(841.89 - y).toFixed(2)} Td ${textoPdf(t)} Tj ET`); }
  linhas(t, larg, tam, forte) { this.largura('', tam, forte); return quebrar(this.m, t, larg); }
  caixa(x, y, l, a, cor) { this.p.t.push(`${corPdf(cor)} rg ${x.toFixed(2)} ${(841.89 - y - a).toFixed(2)} ${l.toFixed(2)} ${a.toFixed(2)} re f`); }
  jpeg(dados, l, a) { const n = this.fotos.push(this.add({cab: `/Type /XObject /Subtype /Image /Width ${l} /Height ${a} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, dados: new Uint8Array(dados)})); return {n, l, a}; }
  imagem(i, x, y, l, a) { this.p.x.add(i.n); this.p.t.push(`q ${l.toFixed(2)} 0 0 ${a.toFixed(2)} ${x.toFixed(2)} ${(841.89 - y - a).toFixed(2)} cm /I${i.n} Do Q`); }
  fechar(titulo, autor) {
    const cod = new TextEncoder(), base = this.objs.length, N = base + 1, B = base + 2, pai = base + 3, prim = base + 4, kids = this.paginas.map((_, i) => `${prim + i * 2} 0 R`);
    this.add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`);
    this.add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`);
    this.add(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`);
    this.paginas.forEach((p, i) => {
      this.add(`<< /Type /Page /Parent ${pai} 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /N ${N} 0 R /B ${B} 0 R >> /XObject << ${[...p.x].map(n => `/I${n} ${this.fotos[n - 1]} 0 R`).join(' ')} >> >> /Contents ${prim + i * 2 + 1} 0 R >>`);
      this.add({cab: '', dados: cod.encode(p.t.join('\n'))});
    });
    const raiz = this.add(`<< /Type /Catalog /Pages ${pai} 0 R /Lang (pt-BR) >>`), info = this.add(`<< /Title ${textoPdf(titulo)} /Author ${textoPdf(autor)} /Creator (Camera de Obra) >>`);
    const saida = [], onde = [];
    let tam = 0;
    const por = b => { const d = typeof b === 'string' ? cod.encode(b) : b; saida.push(d); tam += d.length; };
    por('%PDF-1.4\n%');
    por(new Uint8Array([0xE2, 0xE3, 0xCF, 0xD3, 10]));
    this.objs.forEach((o, i) => { onde.push(tam); por(`${i + 1} 0 obj\n`); if (typeof o === 'string') por(o); else { por(`<< ${o.cab} /Length ${o.dados.length} >>\nstream\n`); por(o.dados); por('\nendstream'); } por('\nendobj\n'); });
    const x = tam;
    por(`xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n${onde.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${this.objs.length + 1} /Root ${raiz} 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF\n`);
    return new Blob(saida, {type: 'application/pdf'});
  }
}

/** Monta o relatório. As fotos saem por obra e, dentro dela, por cômodo, na ordem em que os cômodos aparecem. */
async function gerarPdf(lista, op, andou = () => {}) {
  const pdf = new Pdf(), M = 42, L = 595.28 - 2 * M, [col, lin, lado] = {2: [1, 2, 1500], 4: [2, 2, 1100], 6: [2, 3, 900]}[op.porPagina], obrasDaLista = [...new Set(lista.map(f => f.obra || ''))];
  const ordem = new Map();
  for (const f of [...lista].sort((a, b) => a.quando - b.quando)) { const k = `${f.obra}|${f.comodo}`; if (!ordem.has(k)) ordem.set(k, ordem.size); }
  const logo = LOGO && op.logo !== false ? pdf.jpeg(await emJpeg((() => { const k = Math.min(1, 700 / Math.max(LOGO.naturalWidth, LOGO.naturalHeight)), t = el('canvas', {width: Math.round(LOGO.naturalWidth * k), height: Math.round(LOGO.naturalHeight * k)}), c = t.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, t.width, t.height); c.drawImage(LOGO, 0, 0, t.width, t.height); pdf.logo = [t.width, t.height]; return t; })(), .92), 0, 0) : null;
  if (logo) { [logo.l, logo.a] = pdf.logo; pdf.objs[pdf.fotos[logo.n - 1] - 1].cab = pdf.objs[pdf.fotos[logo.n - 1] - 1].cab.replace('/Width 0 /Height 0', `/Width ${logo.l} /Height ${logo.a}`); }
  let numero = 0;
  for (const obra of obrasDaLista) {
    const da = lista.filter(f => (f.obra || '') === obra).sort((a, b) => ordem.get(`${a.obra}|${a.comodo}`) - ordem.get(`${b.obra}|${b.comodo}`) || a.quando - b.quando);
    const datas = da.map(f => f.quando), d1 = soData(Math.min(...datas), da[0].fuso), d2 = soData(Math.max(...datas), da[0].fuso);
    for (let i = 0; i < da.length; i += col * lin) {
      pdf.pagina();
      let y = M;
      if (!i) {                                                  // cabeçalho cheio na primeira página da obra
        let lt = L;
        if (logo) { const k = Math.min(120 / logo.l, 52 / logo.a); pdf.imagem(logo, M + L - logo.l * k, y, logo.l * k, logo.a * k); lt -= logo.l * k + 16; }
        for (const t of pdf.linhas(op.titulo, lt, 19, true)) { pdf.texto(t, M, y + 16, 19, true, COR.marinho); y += 24; }
        if (obra) for (const t of pdf.linhas('Obra: ' + obra, lt, 13, true)) { pdf.texto(t, M, y + 12, 13, true); y += 17; }
        for (const x of [da[0].endereco, d1 === d2 ? `Data: ${d1}` : `Período: ${d1} a ${d2}`, op.resp && 'Responsável: ' + op.resp].filter(Boolean)) for (const t of pdf.linhas(x, lt, 10)) { pdf.texto(t, M, y + 10, 10, false, COR.suave); y += 14; }
        y = Math.max(y, logo ? M + 56 : 0) + 6;
      } else { pdf.texto(`${op.titulo}${obra ? '  |  ' + obra : ''}`, M, y + 8, 9, false, COR.suave); y += 14; }
      pdf.caixa(M, y, L, 1.2, COR.marinho);
      y += 12;
      const la = (L - (col - 1) * 16) / col, aa = (841.89 - 44 - y - (lin - 1) * 12) / lin;
      for (let j = 0; j < col * lin && da[i + j]; j++) {
        const f = da[i + j], x = M + (j % col) * (la + 16), y0 = y + Math.floor(j / col) * (aa + 12), tam = col > 1 ? 9 : 10.5, passo = tam * 1.32;
        andou(++numero, lista.length);
        const titulo = `${numero}. ${[f.comodo, f.disciplina].filter(Boolean).join(' - ') || 'Foto'}`, notas = f.notas.map(n => n.t === 'medida' ? '' : (n.texto || '').trim()).filter(Boolean);
        const cab = pdf.linhas(titulo, la - (f.situacao ? pdf.largura(f.situacao, tam, true) + 10 : 0), tam, true).slice(0, 2);
        let corpo = [f.obs, ...notas].filter(Boolean).flatMap(t => pdf.linhas(t, la, tam)), cabem = col > 1 ? 4 : 6;
        if (corpo.length > cabem) { corpo = corpo.slice(0, cabem); corpo[cabem - 1] = corpo[cabem - 1].replace(/.{0,3}$/, '…'); }
        const legenda = (cab.length + corpo.length + 1) * passo + 6, espacoFoto = aa - legenda, base = ajustarLuz(reduzir(await jpeg((await imagens(f.id)).limpa), f.larg, f.alt, 0, lado), f.ajuste);
        const t = compor(base, base.width, base.height, {...f, carimbo: false}, null).tela, [w, h] = [t.width, t.height], k = Math.min(la / w, espacoFoto / h), im = pdf.jpeg(await emJpeg(t, .82), w, h);
        base.width = 0;
        pdf.imagem(im, x + (la - w * k) / 2, y0, w * k, h * k);
        let yt = y0 + h * k + passo + 1;
        cab.forEach((linha, n) => { pdf.texto(linha, x, yt, tam, true); if (!n && f.situacao) pdf.texto(f.situacao, x + la - pdf.largura(f.situacao, tam, true), yt, tam, true, SITUACOES[f.situacao]); yt += passo; });
        for (const linha of corpo) { pdf.texto(linha, x, yt, tam); yt += passo; }
        pdf.texto([dataHora(f.quando, f.fuso), textoCoord(f)].filter(Boolean).join('  |  '), x, yt, tam - 1.5, false, COR.suave);
      }
    }
  }
  pdf.paginas.forEach((p, i) => { pdf.p = p; const t = `Página ${i + 1} de ${pdf.paginas.length}`; pdf.texto(t, M + L - pdf.largura(t, 8.5), 841.89 - 24, 8.5, false, COR.suave); });
  return {blob: pdf.fechar(op.titulo, op.resp || ''), paginas: pdf.paginas.length};
}

function pedirRelatorio(lista) {
  if (!lista.length) { recado('Nenhuma foto para o relatório.'); return; }
  const titulo = el('input', {value: cfg.pdf.titulo, maxLength: 90, 'aria-label': 'Título'}), resp = el('input', {value: cfg.carimbo.resp, maxLength: 90, placeholder: 'Nome e registro (opcional)', 'aria-label': 'Responsável'}), quantas = el('div', {className: 'opcoes'});
  const pinta = () => quantas.replaceChildren(...[2, 4, 6].map(n => el('button', {className: cfg.pdf.porPagina === n ? 'on' : '', onclick: () => { cfg.pdf.porPagina = n; gravarCfg(); pinta(); }}, `${n} por página`)));
  pinta();
  perguntar(lista.length === 1 ? 'Relatório com 1 foto' : `Relatório com ${lista.length} fotos`, 'Sai em PDF, por cômodo, com as observações e a situação de cada foto.', [['Gerar o PDF', async () => {
    cfg.pdf.titulo = enxuto(titulo.value) || PADRAO.pdf.titulo;
    cfg.carimbo.resp = enxuto(resp.value);
    gravarCfg();
    recado('Montando o PDF…');
    clearTimeout(tRecado);
    try {
      const {blob, paginas} = await gerarPdf(lista, {...cfg.pdf, resp: cfg.carimbo.resp}, (n, t) => { $('recado').textContent = `Montando o PDF: foto ${n} de ${t}`; });
      calar();
      const p = partes(Date.now(), -new Date().getTimezoneOffset()), arq = new File([blob], nomeLimpo(`${cfg.pdf.titulo}${lista[0].obra ? ' - ' + lista[0].obra : ''} - ${p.a}-${p.m}-${p.d}.pdf`), {type: 'application/pdf'});
      perguntar('Relatório pronto', `${paginas === 1 ? '1 página' : paginas + ' páginas'}, ${virgula(Math.max(arq.size / 1e6, .1), 1)} MB.`, [['Enviar ou guardar', () => navigator.canShare?.({files: [arq]}) ? navigator.share({files: [arq]}).catch(() => {}) : el('a', {href: URL.createObjectURL(arq), download: arq.name}).click(), 'grande'], ['Fechar', null, 'outro']]);
    } catch (e) { recado('Não consegui montar o PDF: ' + e.message); }
  }, 'grande'], ['Cancelar', null, 'outro']], el('div', {className: 'campo'}, el('label', {}, 'Título'), titulo), el('div', {className: 'campo'}, el('label', {}, 'Responsável'), resp), quantas);
}
