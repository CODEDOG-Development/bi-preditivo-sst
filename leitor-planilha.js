// Leitor do Relatório Estatístico Mensal (.xlsx), executado só no navegador.
// Recebe o conteúdo do arquivo (ArrayBuffer) e devolve o mesmo formato do demo.json:
// { empresa, ocorrencias: [...], hht: [...], listas: {...}, avisos: [...] }
// Usa a biblioteca SheetJS (window.XLSX), carregada pelo app.js só quando o usuário escolhe um arquivo.

function lerPlanilha(buffer) {
  const wb = XLSX.read(buffer, { type: 'array' });

  // Acha uma aba pelo nome, sem ligar para acento, maiúscula ou espaço.
  const norm = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_]+/g, ' ').trim();
  const aba = nome => {
    const n = wb.SheetNames.find(x => norm(x) === norm(nome));
    if (!n) throw new Error('a aba “' + nome + '” não foi encontrada.');
    const ws = wb.Sheets[n];
    // Lê a partir da célula A1, para que a coluna A seja sempre o índice 0 (como no Excel).
    const fim = XLSX.utils.decode_range(ws['!ref'] || 'A1').e;
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: fim }) });
  };

  const txt = v => v == null ? '' : String(v).trim().replace(/\s+/g, ' ');
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const dois = n => String(n).padStart(2, '0');
  const data = v => {
    if (typeof v === 'number') { const d = XLSX.SSF.parse_date_code(v); return d ? d.y + '-' + dois(d.m) + '-' + dois(d.d) : ''; }
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(txt(v));
    return m ? m[3] + '-' + dois(m[2]) + '-' + dois(m[1]) : '';
  };
  const hora = v => {
    if (typeof v === 'number') { const min = Math.round((v % 1) * 1440); return dois(Math.floor(min / 60)) + ':' + dois(min % 60); }
    return txt(v);
  };
  const obra = v => { const t = txt(v); return /^\d+(\.\d+)?$/.test(t) ? t : t.toUpperCase(); };
  const TEMPOS = ['< 1 mês','1 a 3 meses','3 a 6 meses','6 a 12 meses','12 a 36 meses','36 a 72 meses','72 a 120 meses','> 120 meses'];
  let tempoAjustado = 0;
  const tempo = v => {
    const t = txt(v); if (!t || t === 'NA') return t;
    const op = TEMPOS.find(o => o.startsWith(t));
    if (op && op !== t) tempoAjustado++;
    return op || t;
  };

  // ----- Base_de_Dados: acha a linha de cabeçalho (a que tem "Data" e "Obra") -----
  const base = aba('Base_de_Dados');
  const iCab = base.findIndex(l => l.some(c => txt(c) === 'Data') && l.some(c => txt(c) === 'Obra'));
  if (iCab < 0) throw new Error('não achei o cabeçalho da aba Base_de_Dados.');
  const cab = base[iCab].map(txt);
  const col = nome => cab.indexOf(nome);
  const colClasse = cab.findIndex(h => /^Classificação /.test(h) && h !== 'Classificação Cliente');
  const exige = ['Data', 'Obra', 'Tipo de Ocorrência', 'Empregador'];
  for (const h of exige) if (col(h) < 0) throw new Error('falta a coluna “' + h + '” na Base_de_Dados.');

  const diasTexto = [];
  const ocorrencias = [];
  for (const l of base.slice(iCab + 1)) {
    const d = data(l[col('Data')]);
    if (!d) continue;
    const pega = nome => col(nome) >= 0 ? l[col(nome)] : null;
    const da = pega('Dias de afastamento');
    if (typeof da === 'string' && num(da) > 0) diasTexto.push(d.split('-').reverse().join('/') + ' (obra ' + obra(pega('Obra')) + ')');
    ocorrencias.push({
      data: d, obra: obra(pega('Obra')), cod: txt(pega('Cod. do Acidente')),
      colaborador: '', encarregado: '', // nomes de pessoas não são guardados
      sexo: txt(pega('Sexo')), comunicado: txt(pega('Comunicado ao Cliente')), idade: txt(pega('Idade')),
      empregador: txt(pega('Empregador')), gerencia: txt(pega('Gerência')), rwc: txt(pega('RWC')),
      classCliente: txt(pega('Classificação Cliente')), classEmpresa: colClasse >= 0 ? txt(l[colClasse]) : '',
      tipo: txt(pega('Tipo de Ocorrência')), pg: txt(pega('Potêncial de Gravidade') ?? pega('Potencial de Gravidade')),
      dano: txt(pega('Dano')), funcao: txt(pega('Função')), horas: hora(pega('Horas de trabalho')),
      tempoFuncao: tempo(pega('Tempo na função')), diasAfast: num(da), diasDeb: num(pega('Dias Debitados')),
      cidade: txt(pega('Cidade / Canteiro')), etapa: txt(pega('Etapa')), atividade: txt(pega('Atividade')),
      causa: txt(pega('Causa')), natureza: txt(pega('Natureza do Evento')), tipoLesao: txt(pega('Tipo da lesão')),
      parteCorpo: txt(pega('Parte do corpo')), status: txt(pega('Status da análise')), custo: num(pega('Custo'))
    });
  }
  if (!ocorrencias.length) throw new Error('nenhuma ocorrência com data na Base_de_Dados.');

  // Ano do relatório: o mais comum nas datas das ocorrências.
  const anos = {};
  for (const r of ocorrencias) anos[r.data.slice(0, 4)] = (anos[r.data.slice(0, 4)] || 0) + 1;
  const ano = +Object.keys(anos).sort((a, b) => anos[b] - anos[a])[0];

  // ----- Relatórios HHT: coluna D = obra; a partir da E, 4 colunas por mês -----
  // (Efetivo da empresa, Efetivo terceiros, HHT da empresa, THHT)
  const rh = aba('Relatórios HHT');
  let empresa = '';
  const hht = [];
  for (const l of rh.slice(5)) {
    const o = txt(l[3]);
    if (!o) continue;
    if (/^total /i.test(o)) { empresa = o.replace(/^total /i, ''); break; } // a linha de total fecha a tabela
    for (let m = 0; m < 12; m++) {
      const [ef, ter, h, th] = l.slice(4 + m * 4, 8 + m * 4);
      if (h == null || h === '') continue;
      const linha = { obra: obra(o), ano, mes: m + 1, efetivo: Math.round(num(ef)), efetivoTerc: Math.round(num(ter)), hht: num(h), thht: num(th) };
      if (linha.hht === 0 && linha.efetivo === 0) continue;
      hht.push(linha);
    }
  }
  if (!empresa) {
    const cont = {};
    for (const r of ocorrencias) if (r.empregador) cont[r.empregador] = (cont[r.empregador] || 0) + 1;
    empresa = Object.keys(cont).sort((a, b) => cont[b] - cont[a])[0] || 'Empresa';
  }

  // ----- Listas (se existir): tipos de lesão (coluna F) e gerências (coluna L) -----
  const listas = { tipoLesao: [], gerencia: [] };
  try {
    const li = aba('Listas');
    for (const l of li.slice(3, 34)) { const t = txt(l[5]); if (t) listas.tipoLesao.push(t); }
    for (const l of li.slice(3, 21)) { const t = txt(l[11]); if (t) listas.gerencia.push(t); }
  } catch (e) { /* sem aba Listas: os campos ficam com as opções dos próprios dados */ }

  const avisos = [];
  if (diasTexto.length) avisos.push(diasTexto.length + ' registro(s) com dias de afastamento digitados como texto, que o Excel não soma: ' + diasTexto.join(', ') + '. Aqui eles foram convertidos em número.');
  if (tempoAjustado) avisos.push(tempoAjustado + ' valores de “Tempo na função” vinham sem a palavra “meses” e foram unificados com a lista oficial.');

  return { empresa, ocorrencias, hht, listas, avisos };
}
