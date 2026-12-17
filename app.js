// BI preditivo de SST – simulação. CodeDog.
// Os dados reais nunca ficam neste código: a página abre com dados fictícios (demo.json)
// e lê a planilha do usuário só no navegador (leitor-planilha.js).

// Chaves do localStorage: tudo fica só no navegador de quem usa a página.
const KEY = 'bi-sst-cadastros-v1';     // ocorrências e HHT cadastrados à mão
const KEY_PLAN = 'bi-sst-planilha-v1'; // planilha carregada (lida no próprio navegador)
const KEY_CFG = 'bi-sst-config-v1';    // metas e TFCA de referência
let CFG = { tfsa: 7, tfca: 2, tg: 30, tfcaRef: 2 };
try { Object.assign(CFG, JSON.parse(localStorage.getItem(KEY_CFG)) || {}); } catch (e) {}
const META = CFG;
let EMPRESA = 'Empresa';
const MESES = ['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'];
const TIPOS = ['SAF - Lesão Sem Afastamento','CAF - Lesão Com Afastamento','ATJ - Acidente de Trajeto','AE - Acidente Equiparado','AF - Acidente Fatal','SAA - Atendimento Ambulatorial','QA - Incidentes (Quase Acidente)','AP - Acidentes com Dano Patrimonial','ATR - Acidente de Trânsito','DO - Doença Ocupacional','NRT - Não Relacionado ao Trabalho','O - Outros'];
const CLASS_TAB = ['DANOS MATERIAIS','SAA','FAC','INCIDENTE','LTI','MTC','N/A','RWC','VA','VA2','VNA','TRAJETO','TRANSITO','FATAL'];
const TEMPOS = ['< 1 mês','1 a 3 meses','3 a 6 meses','6 a 12 meses','12 a 36 meses','36 a 72 meses','72 a 120 meses','> 120 meses'];
const PARTES = ['Costa','Perna/Joelho','Pulso/Braço/Cotovelo','Olho','Dedo/Mão','Cabeça/Face','Torax','Pé/Tornozelo','Sem Lesão','Partes Múltiplas'];
const CLASSIF = { SAF:'Acidente do Trabalho', CAF:'Acidente do Trabalho', ATJ:'Acidente de Trajeto', AE:'Acidente sem CAT', DO:'Doença Ocupacional', AF:'Acidente Fatal', SAA:'Acidente sem CAT', QA:'Acidente sem CAT', AP:'Acidente sem CAT', ATR:'Acidente sem CAT', NRT:'Descaracterizado' };

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const nf = (v, d = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = v => nf(v * 100, 0) + '%';
const sum = (a, k) => a.reduce((s, x) => s + (x[k] || 0), 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const miLabel = mi => MESES[mi % 12] + '/' + String(Math.floor(mi / 12)).slice(2);
const sigla = tipo => (tipo || '').split(' ')[0];

let base = { ocorrencias: [], hht: [], listas: {} };
let extra = { ocorrencias: [], hht: [] };
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && Array.isArray(x.ocorrencias)) extra = { ocorrencias: x.ocorrencias, hht: x.hht || [] }; } catch (e) {}
const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(extra)); } catch (e) {} };

function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.opacity = 0, 2600); }

// Em telas estreitas, a tabela com class="stack" vira cartões: cada célula ganha o nome da coluna.
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c; while (p = p.previousElementSibling) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });

/* ---------- dados ---------- */
const ocorrencias = () => base.ocorrencias.concat(extra.ocorrencias);
function hhtRows() {
  const m = new Map();
  for (const h of base.hht.concat(extra.hht)) m.set(h.obra + '|' + h.ano + '|' + h.mes, h);
  return [...m.values()];
}
let unitOf = k => k;
function montarUnidades() {
  const occ = new Set(ocorrencias().map(r => r.obra));
  unitOf = k => { const raiz = String(k).split('.')[0]; return (k !== raiz && occ.has(raiz) && !occ.has(k)) ? raiz : k; };
}
const ehGrave = r => /^(CAF|AF)\b/.test(r.tipo) || r.classEmpresa === 'FATAL';
function noEscopo(r, esc) {
  // Mesma regra do Dashboard da planilha: no total, só a empresa principal; por obra, todos menos terceiros.
  if (esc === 'TOTAL') return r.empregador === EMPRESA;
  return r.empregador !== 'Terceiro' && unitOf(r.obra) === esc;
}
function serie(esc) {
  const meses = new Map();
  const get = mi => { if (!meses.has(mi)) meses.set(mi, { mi, hht:0, thht:0, ef:0, eft:0, temHHT:false, total:0, tran:0, mtcrwc:0, fac:0, caf:0, grave:0, rwc:0, dm:0, dias:0, pg4:0 }); return meses.get(mi); };
  for (const h of hhtRows()) if (esc === 'TOTAL' || unitOf(h.obra) === esc) {
    const m = get(h.ano * 12 + h.mes - 1); m.hht += +h.hht || 0; m.thht += +h.thht || 0; m.ef += +h.efetivo || 0; m.eft += +h.efetivoTerc || 0; m.temHHT = true;
  }
  for (const r of ocorrencias()) if (noEscopo(r, esc)) {
    const m = get(+r.data.slice(0, 4) * 12 + +r.data.slice(5, 7) - 1);
    const s = sigla(r.tipo);
    m.total++;
    if (s === 'ATR') m.tran++;
    if (r.classEmpresa === 'MTC' || r.classEmpresa === 'RWC') m.mtcrwc++;
    if (r.classEmpresa === 'FAC') m.fac++;
    if (s === 'CAF') m.caf++;
    if (ehGrave(r)) m.grave++;
    if (r.rwc === 'SIM') m.rwc++;
    if (s === 'AP') m.dm++;
    if (s !== 'ATJ') m.dias += (+r.diasAfast || 0) + (+r.diasDeb || 0);
    if (r.pg === 'PG4') m.pg4++;
  }
  return [...meses.values()].sort((a, b) => a.mi - b.mi);
}

/* ---------- modelo preditivo ---------- */
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gamma(a, r) { // Marsaglia-Tsang, a >= 1
  if (a < 1) return gamma(a + 1, r) * r() ** (1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { x = Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r()); v = 1 + c * x; } while (v <= 0);
    v = v ** 3; const u = r();
    if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
function posterior(meses, a0, b0, meiaVida, ultimo) {
  let a = a0, b = b0;
  for (const m of meses) { const w = 0.5 ** ((ultimo - m.mi) / meiaVida); a += w * m.grave; b += w * m.hht; }
  return { a, b };
}
function fatorPG4(meses, usar) {
  if (!usar || meses.length < 4) return 1;
  const rec = meses.slice(-3);
  const taxaRec = (sum(rec, 'pg4') + 1) / sum(rec, 'hht');
  const taxaAno = (sum(meses, 'pg4') + 1) / sum(meses, 'hht');
  return clamp(taxaRec / taxaAno, 0.67, 1.5);
}
const probMin1 = (p, k, H) => 1 - (p.b / (p.b + k * H)) ** p.a;

function modelo(opt) {
  const meses = serie('TOTAL').filter(m => m.temHHT && m.hht > 0);
  const b0 = 1e6, a0 = CFG.tfcaRef * b0 / 1e6;
  const back = meses.map((m, i) => {
    const ant = meses.slice(0, i);
    const p = posterior(ant, a0, b0, opt.meiaVida, ant.length ? ant[ant.length - 1].mi : m.mi);
    const k = fatorPG4(ant, opt.pg4);
    return { ...m, esperado: k * p.a / p.b * m.hht, prob: probMin1(p, k, m.hht) };
  });
  const ult = meses.length ? meses[meses.length - 1] : null;
  const p = posterior(meses, a0, b0, opt.meiaVida, ult ? ult.mi : 0);
  const k = fatorPG4(meses, opt.pg4);
  const H = opt.H > 0 ? opt.H : (ult ? ult.hht : 0);
  const r = rng(20261216), lam = [];
  for (let i = 0; i < 4000; i++) lam.push(gamma(p.a, r) / p.b);
  lam.sort((x, y) => x - y);
  const q = f => lam[Math.floor(f * (lam.length - 1))];
  return {
    meses, back, a: p.a, b: p.b, k, H, ult,
    proxMi: ult ? ult.mi + 1 : 0,
    prob: probMin1(p, k, H),
    lo: 1 - Math.exp(-k * q(0.1) * H), hi: 1 - Math.exp(-k * q(0.9) * H),
    esperado: k * p.a / p.b * H, eLo: k * q(0.1) * H, eHi: k * q(0.9) * H,
    taxa: p.a / p.b * 1e6
  };
}

function rankingObras(opt, tot) {
  const taxaEmp = tot.a / tot.b;
  const mesesTot = tot.meses;
  const taxaPG4 = (sum(mesesTot, 'pg4') + 1) / sum(mesesTot, 'hht');
  const ultMi = tot.ult ? tot.ult.mi : 0;
  const K = 5e5;
  const unidades = [...new Set(hhtRows().map(h => unitOf(h.obra)))];
  const lista = [];
  for (const u of unidades) {
    const ms = serie(u).filter(m => m.temHHT && m.hht > 0 && m.mi <= ultMi);
    const atual = ms.find(m => m.mi === ultMi);
    if (!atual) continue;
    const p = posterior(ms, taxaEmp * K, K, opt.meiaVida, ultMi);
    const rec = ms.filter(m => m.mi > ultMi - 3);
    const k = opt.pg4 ? clamp((sum(rec, 'pg4') + 1) / (taxaPG4 * sum(rec, 'hht') + 1), 0.67, 1.5) : 1;
    lista.push({ u, prob: probMin1(p, k, atual.hht), caf: sum(ms, 'grave'), pg4: sum(rec, 'pg4'), hht: atual.hht, k });
  }
  lista.sort((a, b) => b.prob - a.prob);
  const comHHT = new Set(unidades);
  const sem = [...new Set(ocorrencias().map(r => r.obra))].filter(o => !comHHT.has(unitOf(o)));
  return { lista, sem };
}

/* ---------- tela: previsão ---------- */
let M = null;
function opcoes() { return { meiaVida: +$('pMem').value, pg4: $('pPG4').checked, H: +$('pHHT').value }; }
function renderPrevisao() {
  const opt = opcoes();
  M = modelo(opt);
  if (!M.ult) { $('hProb').textContent = '–'; return; }
  $('hMes').textContent = 'Previsão para ' + miLabel(M.proxMi);
  $('hProb').textContent = pct(M.prob);
  $('hRng').textContent = 'Faixa provável (80%): ' + pct(M.lo) + ' a ' + pct(M.hi) + ' · ' + nf(M.esperado, 1) + ' CAF esperados.';
  $('gSub').textContent = 'Cada mês foi previsto só com os meses anteriores a ele; o último ponto é a previsão para ' + miLabel(M.proxMi) + '.';
  desenhar();
  tabelaGrafico();
  const ex = M.k > 1.001 ? 'acima' : M.k < 0.999 ? 'abaixo' : 'na';
  $('fx').innerHTML =
    'Taxa estimada = ' + nf(M.taxa, 2) + ' CAF por milhão de HHT<br>' +
    'Fator PG4 = ' + nf(M.k, 2) + (opt.pg4 ? ' (frequência recente ' + ex + ' média)' : ' (desligado)') + '<br>' +
    'HHT previsto = ' + nf(M.H) + '<br>' +
    'P(≥1 CAF) = 1 − (β ÷ (β + fator × HHT))<sup>α</sup> = <b>' + pct(M.prob) + '</b><br>' +
    '<span class="mut">α = ' + nf(M.a, 2) + ' · β = ' + nf(M.b) + ' HHT</span>';
  const esp = sum(M.back, 'esperado'), oc = sum(M.back, 'grave');
  const erro = back => back.reduce((s, b) => s - Math.log(Math.max(1e-3, b.grave > 0 ? b.prob : 1 - b.prob)), 0) / back.length;
  const eAtual = erro(M.back), eAlt = erro(modelo({ ...opt, pg4: !opt.pg4 }).back);
  const melhorCom = opt.pg4 ? eAtual < eAlt : eAlt < eAtual;
  $('calib').textContent = 'Conferência em ' + M.back.length + ' meses: o modelo esperava ' + nf(esp, 1) + ' CAF e ocorreram ' + oc + '. ' +
    'Nesta base, o ajuste por PG4 ' + (melhorCom ? 'melhorou' : 'piorou') + ' a previsão (erro médio ' + nf(opt.pg4 ? eAtual : eAlt, 2) + ' com ajuste e ' + nf(opt.pg4 ? eAlt : eAtual, 2) + ' sem; menor é melhor). ' +
    'Com poucos eventos por mês a faixa de incerteza é larga: o número serve para comparar meses e obras, não para cravar quando o acidente acontece.';
  const R = rankingObras(opt, M);
  const mx = Math.max(...R.lista.map(x => x.prob), 0.01);
  const linhaRk = x =>
    '<div class="rk"><span>' + esc(x.u) + '</span><div class="bar" role="presentation"><span style="width:' + (x.prob / mx * 100).toFixed(1) + '%"></span></div><b>' + pct(x.prob) + '</b>' +
    '<small>' + x.caf + ' CAF no período · ' + x.pg4 + ' PG4 nos últimos 3 meses · ' + nf(x.hht) + ' HHT em ' + MESES[M.ult.mi % 12] + '</small></div>';
  $('rank').innerHTML = R.lista.slice(0, 8).map(linhaRk).join('') +
    (R.lista.length > 8 ? '<details><summary>Ver as outras ' + (R.lista.length - 8) + ' obras</summary><div class="rank">' + R.lista.slice(8).map(linhaRk).join('') + '</div></details>' : '');
  $('semHHT').textContent = R.sem.length ? 'Sem HHT lançado, fora do ranking: obra ' + R.sem.join(', ') + '.' : '';
}

function desenhar() {
  const svg = $('graf');
  const W = svg.clientWidth || 700, H = 300;
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('height', H);
  const pts = M.back.map(b => ({ mi: b.mi, oc: b.grave, esp: b.esperado, prob: b.prob }));
  pts.push({ mi: M.proxMi, oc: null, esp: M.esperado, lo: M.eLo, hi: M.eHi, prob: M.prob, prev: true });
  const pad = { l: 36, r: 10, t: 14, b: 30 }, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const top = Math.max(3, Math.ceil(Math.max(...pts.map(p => Math.max(p.oc || 0, p.hi || p.esp))) + 0.5));
  const bw = iw / pts.length;
  const X = i => pad.l + bw * i + bw / 2, Y = v => pad.t + ih - v / top * ih;
  const passo = top > 8 ? 2 : 1;
  let s = '';
  for (let v = 0; v <= top; v += passo) s += '<line x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="var(--line)" stroke-width="1"/><text x="' + (pad.l - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>';
  const larg = Math.min(26, bw * 0.5);
  pts.forEach((p, i) => {
    if (p.oc > 0) {
      const x0 = X(i) - larg / 2, y0 = Y(p.oc), yb = Y(0), r = Math.min(4, (yb - y0) / 2);
      s += '<path d="M' + x0 + ',' + yb + 'V' + (y0 + r) + 'Q' + x0 + ',' + y0 + ' ' + (x0 + r) + ',' + y0 + 'H' + (x0 + larg - r) + 'Q' + (x0 + larg) + ',' + y0 + ' ' + (x0 + larg) + ',' + (y0 + r) + 'V' + yb + 'Z" fill="var(--s1)"/>';
    }
    const rot = p.prev ? 'Previsão' : miLabel(p.mi).slice(0, 3);
    const mostra = p.prev || pts.length <= 13 || i % 2 === 0;
    if (mostra) s += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle"' + (p.prev ? ' style="font-weight:600;fill:var(--ink)"' : '') + '>' + rot + '</text>';
  });
  const n = pts.length - 1;
  const linha = pts.slice(0, n).map((p, i) => (i ? 'L' : 'M') + X(i) + ',' + Y(p.esp)).join('');
  s += '<path d="' + linha + '" fill="none" stroke="var(--s2)" stroke-width="2"/>';
  if (n > 0) s += '<path d="M' + X(n - 1) + ',' + Y(pts[n - 1].esp) + 'L' + X(n) + ',' + Y(pts[n].esp) + '" fill="none" stroke="var(--s2)" stroke-width="2" stroke-dasharray="5 4"/>';
  const f = pts[n];
  s += '<line x1="' + X(n) + '" x2="' + X(n) + '" y1="' + Y(f.lo) + '" y2="' + Y(f.hi) + '" stroke="var(--s2)" stroke-width="2"/>' +
       '<line x1="' + (X(n) - 7) + '" x2="' + (X(n) + 7) + '" y1="' + Y(f.lo) + '" y2="' + Y(f.lo) + '" stroke="var(--s2)" stroke-width="2"/>' +
       '<line x1="' + (X(n) - 7) + '" x2="' + (X(n) + 7) + '" y1="' + Y(f.hi) + '" y2="' + Y(f.hi) + '" stroke="var(--s2)" stroke-width="2"/>';
  pts.forEach((p, i) => { s += '<circle cx="' + X(i) + '" cy="' + Y(p.esp) + '" r="' + (p.prev ? 6 : 4) + '" fill="var(--s2)" stroke="var(--card)" stroke-width="2"/>'; });
  pts.forEach((p, i) => { s += '<rect data-i="' + i + '" x="' + (X(i) - bw / 2) + '" y="' + pad.t + '" width="' + bw + '" height="' + ih + '" fill="transparent"/>'; });
  svg.innerHTML = s;
  svg.onpointermove = e => {
    const i = e.target.dataset ? e.target.dataset.i : undefined;
    const tip = $('tip');
    if (i === undefined) { tip.style.opacity = 0; return; }
    const p = pts[+i];
    tip.innerHTML = '<b>' + (p.prev ? 'Previsão · ' : '') + esc(miLabel(p.mi)) + '</b><br>' +
      (p.prev ? 'Faixa provável: ' + nf(p.lo, 1) + ' a ' + nf(p.hi, 1) + ' CAF<br>' : 'CAF ocorridos: ' + p.oc + '<br>') +
      'CAF esperados: ' + nf(p.esp, 1) + '<br>Chance de ≥1 CAF: ' + pct(p.prob);
    const box = svg.getBoundingClientRect();
    let x = e.clientX - box.left + 14; if (x > box.width - 230) x -= 260;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = Math.max(0, e.clientY - box.top - 30) + 'px'; tip.style.opacity = 1;
  };
  svg.onpointerleave = () => $('tip').style.opacity = 0;
}
function tabelaGrafico() {
  $('tGraf').innerHTML = '<tr><th>Mês</th><th>HHT</th><th>CAF ocorridos</th><th>CAF esperados</th><th>Chance de ≥1 CAF</th></tr>' +
    M.back.map(b => '<tr><td>' + miLabel(b.mi) + '</td><td>' + nf(b.hht) + '</td><td>' + b.grave + '</td><td>' + nf(b.esperado, 2) + '</td><td>' + pct(b.prob) + '</td></tr>').join('') +
    '<tr class="tot"><td>' + miLabel(M.proxMi) + ' (previsão)</td><td>' + nf(M.H) + '</td><td>–</td><td>' + nf(M.esperado, 2) + '</td><td>' + pct(M.prob) + '</td></tr>';
}

function alertas() {
  const itens = [];
  const semHHT = serie('TOTAL').filter(m => !m.temHHT && m.total > 0);
  for (const m of semHHT) itens.push(miLabel(m.mi) + ': ' + m.total + ' registros ainda sem HHT lançado. Eles aparecem nas contagens, mas ficam fora das taxas e da previsão até o HHT do mês ser lançado na aba HHT.');
  for (const t of (base.avisos || [])) itens.push(t);
  const semCod = base.ocorrencias.filter(r => !r.cod).length;
  if (semCod) itens.push(semCod + ' registros sem Cod. do Acidente.');
  const semPG = base.ocorrencias.filter(r => !r.pg).length;
  if (semPG) itens.push(semPG + ' registros sem Potencial de Gravidade. Eles não entram no fator PG4, o que pode subestimar o risco.');
  for (const h of hhtRows()) if (h.efetivo > 0 && h.hht / h.efetivo > 300)
    itens.push('HHT da obra ' + h.obra + ' em ' + MESES[h.mes - 1] + '/' + String(h.ano).slice(2) + ': ' + nf(h.hht) + ' h para ' + h.efetivo + ' pessoas (' + nf(h.hht / h.efetivo) + ' h por pessoa, acima de 300 h). Vale conferir.');
  itens.push('Dias de afastamento de acidentes de trajeto (ATJ) ficam fora da TG, como a NBR 14280 orienta. Confirme se essa é a regra da empresa.');
  $('alertas').innerHTML = itens.map(t => '<li>' + esc(t) + '</li>').join('');
}

/* ---------- tela: indicadores ---------- */
function renderIndicadores() {
  const escopo = $('iEsc').value || 'TOTAL';
  const ms = serie(escopo);
  const comH = ms.filter(m => m.temHHT && m.hht > 0);
  const H = sum(comH, 'hht');
  const saf = sum(comH, 'mtcrwc') + sum(comH, 'fac'), caf = sum(comH, 'caf'), dias = sum(comH, 'dias');
  const tx = v => H ? v * 1e6 / H : 0;
  const kpi = (nome, v, meta, nota) => {
    const acima = meta != null && v > meta;
    return '<div class="card kpi"><div class="mut small">' + nome + '</div><div class="v">' + (meta == null ? nf(v) : nf(v, 2)) + '</div><div class="n">' +
      (meta == null ? nota : '<span class="' + (acima ? 'over' : '') + '">' + (acima ? 'Acima' : 'Dentro') + ' da meta (' + meta + ')</span>') + '</div></div>';
  };
  $('kpis').innerHTML = kpi('Ocorrências registradas', sum(ms, 'total'), null, 'Todos os tipos, no escopo escolhido') +
    kpi('TFSA – sem afastamento', tx(saf), META.tfsa) + kpi('TFCA – com afastamento', tx(caf), META.tfca) + kpi('TG – gravidade', tx(dias), META.tg);
  const cab = ['Mês','TFSA geral','TFSA MTC+RWC','TFSA FAC','TFCA','TG','Trânsito','SAF','CAF','RWC','DM','Total c/ CAT','Dias','HHT (' + EMPRESA + ')','Efetivo'];
  const lin = m => {
    const t = v => m.temHHT && m.hht > 0 ? nf(v * 1e6 / m.hht, 2) : '–';
    const s = m.mtcrwc + m.fac;
    const cl = (v, meta) => m.temHHT && m.hht > 0 && v * 1e6 / m.hht > meta ? ' class="over"' : '';
    return '<td' + cl(s, META.tfsa) + '>' + t(s) + '</td><td>' + t(m.mtcrwc) + '</td><td>' + t(m.fac) + '</td><td' + cl(m.caf, META.tfca) + '>' + t(m.caf) + '</td><td' + cl(m.dias, META.tg) + '>' + t(m.dias) + '</td>' +
      '<td>' + m.tran + '</td><td>' + s + '</td><td>' + m.caf + '</td><td>' + m.rwc + '</td><td>' + m.dm + '</td><td>' + (s + m.caf) + '</td><td>' + m.dias + '</td><td>' + (m.temHHT ? nf(m.hht) : 'sem HHT') + '</td><td>' + (m.temHHT ? nf(m.ef) : '–') + '</td>';
  };
  const tot = { temHHT: true, hht: H, mtcrwc: sum(comH, 'mtcrwc'), fac: sum(comH, 'fac'), caf, dias, tran: sum(comH, 'tran'), rwc: sum(comH, 'rwc'), dm: sum(comH, 'dm'), ef: 0 };
  $('tMes').innerHTML = '<tr>' + cab.map(c => '<th>' + c + '</th>').join('') + '</tr>' +
    ms.map(m => '<tr><td>' + miLabel(m.mi) + '</td>' + lin(m) + '</tr>').join('') +
    '<tr class="tot"><td>Total (meses com HHT)</td>' + lin(tot).replace(/<td>0<\/td>$/, '<td>–</td>') + '</tr>';
}

/* ---------- tela: ocorrências ---------- */
let pagina = 0;
function filtradas() {
  const q = $('oBusca').value.trim().toLowerCase(), mes = $('oMes').value, ob = $('oObra').value, tp = $('oTipo').value;
  return ocorrencias().filter(r =>
    (!mes || r.data.slice(0, 7) === mes) && (!ob || r.obra === ob) && (!tp || sigla(r.tipo) === tp) &&
    (!q || [r.funcao, r.atividade, r.causa, r.natureza, r.cidade, r.etapa, r.gerencia, r.cod].join(' ').toLowerCase().includes(q))
  ).sort((a, b) => b.data.localeCompare(a.data));
}
function renderOcorrencias() {
  const lista = filtradas(), por = 40, pags = Math.max(1, Math.ceil(lista.length / por));
  pagina = Math.min(pagina, pags - 1);
  const ver = lista.slice(pagina * por, pagina * por + por);
  $('oInfo').textContent = lista.length + ' de ' + ocorrencias().length + ' ocorrências. Nomes de colaboradores e encarregados foram retirados dos dados da planilha.';
  $('tOc').innerHTML = '<thead><tr><th>Data</th><th class="t">Obra</th><th class="t">Tipo</th><th class="t">Classif. ' + esc(EMPRESA) + '</th><th class="t">PG</th><th class="t">Função</th><th class="t">Atividade</th><th>Dias</th><th class="t">Origem</th><th></th></tr></thead><tbody>' +
    ver.map(r => '<tr><td>' + r.data.split('-').reverse().join('/') + '</td><td class="t">' + esc(r.obra) + '</td><td class="t">' + esc(r.tipo) + '</td><td class="t">' + esc(r.classEmpresa) + '</td><td class="t">' + esc(r.pg) + '</td><td class="t">' + esc(r.funcao) + '</td><td class="t">' + esc(r.atividade) + '</td><td>' + nf(r.diasAfast) + '</td><td class="t">' +
      (r.id ? '<span class="tag novo">cadastro</span>' : '<span class="tag">planilha</span>') + '</td><td>' + (r.id ? '<button class="btn del" type="button" data-del="' + esc(r.id) + '">Excluir</button>' : '') + '</td></tr>').join('') + '</tbody>';
  $('oPag').innerHTML = '<button class="btn sec" type="button" data-p="-1"' + (pagina ? '' : ' disabled') + '>Anterior</button><span class="small mut">Página ' + (pagina + 1) + ' de ' + pags + '</span><button class="btn sec" type="button" data-p="1"' + (pagina < pags - 1 ? '' : ' disabled') + '>Próxima</button>';
}

const COLS = [['Data','data'],['Obra','obra'],['Cod. do Acidente','cod'],['Colaborador','colaborador'],['Sexo','sexo'],['Comunicado ao Cliente','comunicado'],['Idade','idade'],['Empregador','empregador'],['Gerência','gerencia'],['Encarregado','encarregado'],['RWC','rwc'],['Classificação Cliente','classCliente'],['Classificação *','classEmpresa'],['Tipo de Ocorrência','tipo'],['Potêncial de Gravidade','pg'],['Dano','dano'],['Função','funcao'],['Horas de trabalho','horas'],['Tempo na função','tempoFuncao'],['Dias de afastamento','diasAfast'],['Dias Debitados','diasDeb'],['Cidade / Canteiro','cidade'],['Etapa','etapa'],['Atividade','atividade'],['Causa','causa'],['Natureza do Evento','natureza'],['Tipo da lesão','tipoLesao'],['Parte do corpo','parteCorpo'],['Status da análise','status'],['Custo','custo']];
function csv() {
  const q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [COLS.map(c => c[0].replace('*', EMPRESA)).join(';')].concat(filtradas().map(r => COLS.map(c => q(r[c[1]])).join(';'))).join('\n');
}

/* ---------- tela: cadastro ---------- */
const opts = (arr, vazio = true) => (vazio ? '<option value=""></option>' : '') + arr.map(v => '<option>' + esc(v) + '</option>').join('');
const dl = (id, arr) => $(id).innerHTML = arr.map(v => '<option value="' + esc(v) + '">').join('');
const uniq = k => [...new Set(ocorrencias().map(r => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const obrasConhecidas = () => [...new Set(ocorrencias().map(r => r.obra).concat(hhtRows().map(h => h.obra)))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
function faixa(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number), v = h + (m || 0) / 60;
  const lim = [[2,'0 a 2'],[4,'2 a 4'],[6,'4 a 6'],[8,'6 a 8'],[10,'8 a 10'],[12,'10 a 12']];
  for (const [l, t] of lim) if (v < l) return t;
  return '>12';
}
function calcular() {
  const d = $('f_data').value;
  if (d) {
    const [y, m, dd] = d.split('-').map(Number);
    $('c_ano').value = y; $('c_mes').value = MESES[m - 1];
    $('c_dia').value = new Date(y, m - 1, dd).toLocaleDateString('pt-BR', { weekday: 'long' });
  } else { $('c_ano').value = $('c_mes').value = $('c_dia').value = ''; }
  const s = sigla($('f_tipo').value);
  $('c_cli').value = s; $('c_cls').value = CLASSIF[s] || '';
  $('c_fx').value = faixa($('f_horas').value);
}
function proximoCod() {
  const n = ocorrencias().map(r => parseInt(r.cod, 10)).filter(v => v > 0 && v < 1e6);
  return String(n.length ? Math.max(...n) + 1 : 1);
}
function prepararForm() {
  $('f_obra').innerHTML = opts(obrasConhecidas());
  $('f_empregador').innerHTML = opts([...new Set([EMPRESA].concat(uniq('empregador'), ['Terceiro']))], false);
  $('f_tipo').innerHTML = opts(TIPOS);
  $('f_classEmpresa').innerHTML = opts(CLASS_TAB);
  $('f_tempoFuncao').innerHTML = opts(TEMPOS);
  $('f_parteCorpo').innerHTML = opts(PARTES);
  $('f_tipoLesao').innerHTML = opts(base.listas.tipoLesao || []);
  dl('l_gerencia', [...new Set((base.listas.gerencia || []).concat(uniq('gerencia')))].sort());
  for (const k of ['funcao','cidade','etapa','atividade','causa','natureza']) dl('l_' + k, uniq(k));
  if (!$('f_cod').value) $('f_cod').value = proximoCod();
  calcular();
}

/* ---------- tela: HHT ---------- */
function renderHHT() {
  const rows = hhtRows();
  const anos = [...new Set(rows.map(r => r.ano))].sort();
  const ano = anos[anos.length - 1] || new Date().getFullYear();
  const obras = [...new Set(rows.filter(r => r.ano === ano).map(r => r.obra))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const val = (o, m) => rows.find(r => r.ano === ano && r.mes === m && r.obra === o);
  const extraSet = new Set(extra.hht.map(h => h.obra + '|' + h.ano + '|' + h.mes));
  $('hInfo').textContent = 'Ano ' + ano + '. Valores lançados por você aparecem em negrito.';
  let s = '<tr><th>Obra / CC</th>' + MESES.map(m => '<th>' + m + '</th>').join('') + '</tr>';
  for (const o of obras) s += '<tr><td>' + esc(o) + '</td>' + MESES.map((_, i) => { const v = val(o, i + 1); const b = extraSet.has(o + '|' + ano + '|' + (i + 1)); return '<td>' + (v ? (b ? '<b>' + nf(v.hht) + '</b>' : nf(v.hht)) : '–') + '</td>'; }).join('') + '</tr>';
  s += '<tr class="tot"><td>Total ' + esc(EMPRESA) + '</td>' + MESES.map((_, i) => { const t = rows.filter(r => r.ano === ano && r.mes === i + 1); return '<td>' + (t.length ? nf(sum(t, 'hht')) : '–') + '</td>'; }).join('') + '</tr>';
  $('tH').innerHTML = s;
  $('h_obra').innerHTML = opts([...new Set(obrasConhecidas().concat(obras))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })));
}

/* ---------- navegação e eventos ---------- */
const VIEWS = ['previsao','indicadores','ocorrencias','cadastro','hht'];
function rota() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'previsao';
  document.querySelectorAll('section[data-view]').forEach(s => s.classList.toggle('on', s.dataset.view === v));
  document.querySelectorAll('nav a').forEach(a => {
    if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (v === 'previsao' && M) desenhar();
}
function tudo() {
  montarUnidades();
  const unidades = [...new Set(hhtRows().map(h => unitOf(h.obra)))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const atual = $('iEsc').value;
  $('iEsc').innerHTML = '<option value="TOTAL">Total ' + esc(EMPRESA) + '</option>' + unidades.map(u => '<option value="' + esc(u) + '">Obra ' + esc(u) + '</option>').join('');
  if (atual) $('iEsc').value = atual;
  const occ = ocorrencias();
  const meses = [...new Set(occ.map(r => r.data.slice(0, 7)))].sort();
  const keep = (id, html) => { const v = $(id).value; $(id).innerHTML = html; $(id).value = v; };
  keep('oMes', '<option value="">Todos</option>' + meses.map(m => '<option value="' + m + '">' + MESES[+m.slice(5) - 1] + '/' + m.slice(2, 4) + '</option>').join(''));
  keep('oObra', '<option value="">Todas</option>' + uniq('obra').map(o => '<option>' + esc(o) + '</option>').join(''));
  keep('oTipo', '<option value="">Todos</option>' + [...new Set(occ.map(r => sigla(r.tipo)).filter(Boolean))].sort().map(t => '<option>' + esc(t) + '</option>').join(''));
  renderPrevisao(); renderIndicadores(); renderOcorrencias(); renderHHT(); alertas();
}

$('pMem').addEventListener('change', renderPrevisao);
$('pPG4').addEventListener('change', renderPrevisao);
$('pHHT').addEventListener('input', () => { clearTimeout(rota.t); rota.t = setTimeout(renderPrevisao, 250); });
$('iEsc').addEventListener('change', renderIndicadores);
for (const id of ['oBusca','oMes','oObra','oTipo']) $(id).addEventListener('input', () => { pagina = 0; renderOcorrencias(); });
$('oPag').addEventListener('click', e => { const p = e.target.dataset.p; if (p) { pagina += +p; renderOcorrencias(); } });
$('tOc').addEventListener('click', e => {
  const id = e.target.dataset.del; if (!id) return;
  extra.ocorrencias = extra.ocorrencias.filter(r => r.id !== id); salvar(); tudo(); toast('Ocorrência excluída.');
});
$('oCsv').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(csv()); toast('CSV copiado. Cole no Excel.'); } catch (e) { toast('Não foi possível copiar neste navegador.'); }
});
for (const id of ['f_data','f_tipo','f_horas']) $(id).addEventListener('input', calcular);
$('f_tipo').addEventListener('change', () => {
  const s = sigla($('f_tipo').value), mapa = { CAF:'LTI', ATJ:'TRAJETO', ATR:'TRANSITO', AP:'DANOS MATERIAIS', QA:'INCIDENTE', SAA:'SAA', AF:'FATAL' };
  if (mapa[s] && !$('f_classEmpresa').value) $('f_classEmpresa').value = mapa[s];
});
$('fOc').addEventListener('submit', e => {
  e.preventDefault();
  const falta = ['f_data','f_obra','f_tipo','f_classEmpresa','f_pg','f_empregador'].filter(id => !$(id).value);
  if (falta.length) { $('fMsg').textContent = 'Preencha os campos obrigatórios (*).'; $(falta[0]).focus(); return; }
  const v = id => $(id).value.trim();
  const r = { id: 'u' + Date.now(), data: v('f_data'), obra: v('f_obra'), cod: v('f_cod'), colaborador: v('f_colaborador'), sexo: v('f_sexo'), comunicado: v('f_comunicado'), idade: v('f_idade'),
    empregador: v('f_empregador'), gerencia: v('f_gerencia'), encarregado: v('f_encarregado'), rwc: v('f_rwc'), classCliente: $('c_cli').value, classEmpresa: v('f_classEmpresa'), tipo: v('f_tipo'),
    pg: v('f_pg'), dano: v('f_dano'), funcao: v('f_funcao'), horas: v('f_horas'), tempoFuncao: v('f_tempoFuncao'), diasAfast: +v('f_diasAfast') || 0, diasDeb: +v('f_diasDeb') || 0,
    cidade: v('f_cidade'), etapa: v('f_etapa'), atividade: v('f_atividade'), causa: v('f_causa'), natureza: v('f_natureza'), tipoLesao: v('f_tipoLesao'), parteCorpo: v('f_parteCorpo'), status: v('f_status'), custo: +v('f_custo') || 0 };
  extra.ocorrencias.push(r); salvar();
  $('fOc').reset(); $('f_cod').value = proximoCod(); calcular();
  $('fMsg').textContent = '';
  tudo();
  const semH = !hhtRows().some(h => h.ano * 12 + h.mes - 1 === +r.data.slice(0, 4) * 12 + +r.data.slice(5, 7) - 1);
  toast('Ocorrência salva.' + (semH ? ' O mês ainda não tem HHT: ela entra na previsão quando o HHT for lançado.' : ' Previsão recalculada.'));
});
$('fOc').addEventListener('reset', () => setTimeout(() => { $('f_cod').value = proximoCod(); calcular(); $('fMsg').textContent = ''; }));
$('fH').addEventListener('submit', e => {
  e.preventDefault();
  if (!$('h_obra').value || !$('h_mes').value || $('h_hht').value === '') { $('hMsg').textContent = 'Preencha obra, mês e HHT.'; return; }
  const [ano, mes] = $('h_mes').value.split('-').map(Number);
  const h = { obra: $('h_obra').value, ano, mes, efetivo: +$('h_ef').value || 0, efetivoTerc: +$('h_eft').value || 0, hht: +$('h_hht').value || 0, thht: +$('h_thht').value || 0 };
  extra.hht = extra.hht.filter(x => !(x.obra === h.obra && x.ano === ano && x.mes === mes)).concat(h); salvar();
  $('fH').reset(); $('hMsg').textContent = '';
  tudo(); toast('HHT de ' + h.obra + ' em ' + MESES[mes - 1] + '/' + ano + ' salvo. Previsão recalculada.');
});
$('reset').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Clique de novo para confirmar'; setTimeout(() => { delete b.dataset.ok; b.textContent = 'Apagar meus cadastros'; }, 4000); return; }
  extra = { ocorrencias: [], hht: [] }; salvar(); delete b.dataset.ok; b.textContent = 'Apagar meus cadastros'; tudo(); toast('Cadastros apagados.');
});
addEventListener('hashchange', rota);
const ro = new ResizeObserver(() => { if (M && $('graf').clientWidth) desenhar(); }); ro.observe($('graf'));

/* ---------- origem dos dados: demonstração ou planilha local ---------- */
function usarDados(d, origem) {
  base = d;
  EMPRESA = d.empresa || 'Empresa';
  document.querySelectorAll('.emp').forEach(e => e.textContent = EMPRESA);
  const mesesH = d.hht.map(h => h.ano * 12 + h.mes - 1);
  const periodo = mesesH.length ? miLabel(Math.min(...mesesH)) + ' a ' + miLabel(Math.max(...mesesH)) : 'sem HHT';
  $('fonte').textContent = (origem === 'demo'
    ? 'Dados fictícios de demonstração (' + d.ocorrencias.length + ' ocorrências, HHT de ' + periodo + '). Para usar seus dados, carregue a planilha: ela é lida aqui no navegador e não é enviada a lugar nenhum.'
    : 'Planilha “' + (d.arquivo || 'carregada') + '” lida neste navegador: ' + d.ocorrencias.length + ' ocorrências, HHT de ' + periodo + '. Nada foi enviado para fora do seu computador.');
  $('btnDemo').hidden = origem === 'demo';
  if (mesesH.length) {
    const ult = Math.max(...mesesH);
    $('pHHT').value = Math.round(sum(d.hht.filter(h => h.ano * 12 + h.mes - 1 === ult), 'hht'));
  }
  $('pRef').value = CFG.tfcaRef;
  prepararForm(); tudo();
}
function carregarDemo() {
  return fetch('demo.json').then(r => r.json()).then(d => usarDados(d, 'demo'))
    .catch(() => { $('fonte').textContent = 'Não foi possível carregar os dados de demonstração. Recarregue a página.'; });
}
let sheetjs = null;
function carregarSheetJS() {
  if (window.XLSX) return Promise.resolve();
  return sheetjs ??= new Promise((ok, falha) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    sc.onload = ok; sc.onerror = () => { sheetjs = null; falha(new Error('Sem acesso à biblioteca de leitura de planilhas.')); };
    document.head.appendChild(sc);
  });
}
$('arquivo').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  $('fonte').textContent = 'Lendo “' + f.name + '” no navegador…';
  try {
    await carregarSheetJS();
    const d = lerPlanilha(await f.arrayBuffer());
    d.arquivo = f.name;
    try { localStorage.setItem(KEY_PLAN, JSON.stringify(d)); } catch (err) {}
    usarDados(d, 'planilha');
    toast('Planilha lida: ' + d.ocorrencias.length + ' ocorrências.');
  } catch (err) {
    $('fonte').textContent = 'Não consegui ler essa planilha: ' + err.message;
  }
  e.target.value = '';
});
$('btnDemo').addEventListener('click', () => {
  try { localStorage.removeItem(KEY_PLAN); } catch (e) {}
  carregarDemo(); toast('Planilha removida deste navegador. Mostrando dados fictícios.');
});
$('pRef').addEventListener('input', () => {
  const v = parseFloat(String($('pRef').value).replace(',', '.'));
  if (v > 0) { CFG.tfcaRef = v; try { localStorage.setItem(KEY_CFG, JSON.stringify(CFG)); } catch (e) {} renderPrevisao(); }
});
for (const k of ['tfsa','tfca','tg']) $('m_' + k).addEventListener('input', () => {
  const v = parseFloat(String($('m_' + k).value).replace(',', '.'));
  if (v > 0) { CFG[k] = v; try { localStorage.setItem(KEY_CFG, JSON.stringify(CFG)); } catch (e) {} renderIndicadores(); }
});
['tfsa','tfca','tg'].forEach(k => $('m_' + k).value = CFG[k]);

rota();
let salva = null;
try { salva = JSON.parse(localStorage.getItem(KEY_PLAN)); } catch (e) {}
if (salva && Array.isArray(salva.ocorrencias)) usarDados(salva, 'planilha'); else carregarDemo();
