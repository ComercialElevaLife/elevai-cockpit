/* okr-module.js — módulo OKR do SIGE-novasreceitas (04/12/2026, Léo)
   Painel operacional/gerencial dos OKRs (Novas Receitas, Produtos e demais áreas): status e % de cada mini goal, KRs, indicadores
   ligados ao SIGE (vendas, propostas, conversão, mix, ticket), alertas de gestão e fechamento por ciclo.
   Dados: lista própria /api/okr (OKR_Comercial). Quem edita: diretoria (Léo, Rafael, João) tudo; responsável (e-mail em donoEmails)
   só status, %, valor atual, evidência e observação da próprio mini goal — a trava real está na API.
   Carregado sob demanda pelo index.html (mesmo padrão do módulo Campanhas). */
(function () {
  'use strict';

  var STATUS = ['Concluído', 'Em andamento', 'Não iniciado', 'Bloqueado', 'A definir'];
  var COR = { 'Concluído': '#2E7D5B', 'Em andamento': '#C9822B', 'Não iniciado': '#B23A48', 'Bloqueado': '#5E2A30', 'A definir': '#8A7A78' };
  var BG = { 'Concluído': '#E3F1EA', 'Em andamento': '#F8EAD5', 'Não iniciado': '#F5DEE1', 'Bloqueado': '#EBD9DB', 'A definir': '#EEE9E6' };
  var DIRETORIA = ['leonardo@elevalife.com.br', 'rafael@elevalife.com.br', 'joao@elevalife.com.br'];
  var FONTES = [['', 'Digitado à mão'], ['vendas', 'SIGE: vendas fechadas no ano (R$)'], ['propostas', 'SIGE: propostas enviadas no ano (R$)'], ['conversao', 'SIGE: conversão proposta→venda (valor, %)'], ['mix', 'SIGE: % de upsell/cross-sell no vendido'], ['ticket', 'SIGE: ticket médio das vendas (R$)']];
  var DIAS_SEM_ATUALIZAR = 30;
  var S = { ord: null, itens: [], host: null, aba: 'dash', ciclo: '', area: '', resp: '', q: '', msg: '', edit: null, fecho: '', ocupado: false };

  /* ---------- utilidades ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function num(v) { if (v === null || v === undefined || v === '') return null; var n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hojeISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function brl(v) { v = Number(v) || 0; if (Math.abs(v) >= 1e6) return 'R$ ' + (v / 1e6).toFixed(2).replace('.', ',') + ' mi'; if (Math.abs(v) >= 1e3) return 'R$ ' + (v / 1e3).toFixed(1).replace('.', ',') + ' mil'; return 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }
  function pct(v) { return (Math.round(v * 10) / 10).toString().replace('.', ',') + '%'; }
  function eu() { return String(window.__meEmail || '').toLowerCase(); }
  function diretoria() { return DIRETORIA.indexOf(eu()) > -1; }
  function ehDono(it) { return String(it.donoEmails || '').toLowerCase().split(/[,;\s]+/).filter(Boolean).indexOf(eu()) > -1; }
  function podeEditar(it) { return diretoria() || ehDono(it); }
  function cicloRotulo(c) { var m = /^(\d{4})-([12])S$/.exec(c || ''); return m ? (m[2] + 'º semestre ' + m[1]) : (c || 'sem ciclo'); }
  function diasDesde(iso) { if (!iso) return null; var t = Date.parse(iso); return isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null; }

  async function api(url, opt) {
    var r = await fetch(url, Object.assign({ cache: 'no-store' }, opt || {}));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.ok === false) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
    return j;
  }
  function jpost(url, method, body) { return api(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }

  /* ---------- dados ---------- */
  async function carregar() {
    var j = await api('/api/okr');
    S.itens = (j.items || []).map(function (i) { i.pct = num(i.pct); i.meta = num(i.meta); i.atual = num(i.atual); i.ordem = num(i.ordem) || 0; return i; });
    var ciclos = ciclosDisponiveis();
    if (!S.ciclo || ciclos.indexOf(S.ciclo) < 0) S.ciclo = ciclos[0] || '2026-2S';
  }
  function ciclosDisponiveis() {
    var m = {}; S.itens.forEach(function (i) { if (i.ciclo) m[i.ciclo] = 1; });
    return Object.keys(m).sort().reverse();
  }
  function areasDisponiveis() {
    var m = {}; S.itens.forEach(function (i) { if (i.ciclo === S.ciclo && i.area && i.tipo !== 'FECHAMENTO') m[i.area] = 1; });
    return Object.keys(m).sort();
  }
  function doCiclo(tipo) {
    return S.itens.filter(function (i) { return i.tipo === tipo && i.ciclo === S.ciclo && (!S.area || i.area === S.area); })
      .sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }
  function iniciativas() {
    var q = norm(S.q);
    return doCiclo('INICIATIVA').filter(function (i) {
      if (S.resp && norm(i.responsavel).indexOf(norm(S.resp)) < 0) return false;
      if (q && norm([i.titulo, i.krTexto, i.responsavel, i.obs, i.evidencia].join(' ')).indexOf(q) < 0) return false;
      return true;
    });
  }

  /* ---------- números do SIGE (ao vivo, mesmas regras do Painel KPI) ---------- */
  function sigeNums(ano) {
    var st = (typeof STORE !== 'undefined') ? STORE : null;
    if (!st || !st.leads) return null;
    var vv = function (l) { return (l.valorFechamento != null && l.valorFechamento !== '' ? (+l.valorFechamento || 0) : (+l.valor || 0)); };
    var ini = ano + '-01-01', fim = ano + '-12-31';
    var vend = st.leads.filter(function (l) {
      if (l.status !== 'VENDIDA' || l.inativo === 'SIM') return false;
      var d = (typeof _saleDtReal === 'function') ? _saleDtReal(l) : ''; if (!d) return false;
      return d >= ini && d <= fim;
    });
    var props = st.leads.filter(function (l) {
      if (l.prop !== 'SIM' || l.inativo === 'SIM') return false;
      var d = (l.envio ? String(l.envio).slice(0, 10) : l.dt) || l.dt; if (!d) return false;
      return String(d).slice(0, 10) >= ini && String(d).slice(0, 10) <= fim;
    });
    var vVal = vend.reduce(function (s, l) { return s + vv(l); }, 0);
    var pVal = props.reduce(function (s, l) { return s + (+l.valor || 0); }, 0);
    var up = 0;
    vend.forEach(function (l) { var k = ''; try { k = (typeof _funilDe === 'function') ? _funilDe(l) : ''; } catch (e) { } if (k && k !== 'NOVAS') up += vv(l); });
    return { vendas: vVal, propostas: pVal, conversao: pVal ? (vVal / pVal) * 100 : 0, mix: vVal ? (up / vVal) * 100 : 0, ticket: vend.length ? vVal / vend.length : 0, nVendas: vend.length, nProps: props.length };
  }
  function valorIndicador(it) {
    if (it.fonteAuto) {
      var ano = Number(String(it.ciclo || '').slice(0, 4)) || new Date().getFullYear();
      var n = sigeNums(ano);
      if (n && n[it.fonteAuto] !== undefined) return { v: n[it.fonteAuto], auto: true };
      return { v: null, auto: true };
    }
    return { v: it.atual, auto: false };
  }
  function fmtInd(v, un) { if (v === null || v === undefined) return '—'; if (un === 'R$') return brl(v); if (un === '%') return pct(v); return String(Math.round(v * 10) / 10).replace('.', ','); }
  /* ritmo esperado: fração do ano decorrida (só vale para indicadores acumulados no ano: vendas e propostas) */
  function fracAno(ciclo) {
    var ano = Number(String(ciclo || '').slice(0, 4)); var hoje = new Date();
    if (!ano || hoje.getFullYear() > ano) return 1; if (hoje.getFullYear() < ano) return 0;
    var ini = new Date(ano, 0, 1), fim = new Date(ano + 1, 0, 1);
    return (hoje - ini) / (fim - ini);
  }
  function situacaoInd(it, v) {
    if (v === null || it.meta == null || !it.meta) return { cls: 'mut', txt: 'sem meta' };
    var acum = it.fonteAuto === 'vendas' || it.fonteAuto === 'propostas';
    var alvo = acum ? it.meta * fracAno(it.ciclo) : it.meta;
    var ok = it.fonteAuto === 'mix' ? true : v >= alvo * 0.95;
    if (it.fonteAuto === 'mix') ok = v >= it.meta * 0.9;
    return ok ? { cls: 'ok', txt: acum ? 'no ritmo' : 'na meta' } : { cls: 'bad', txt: acum ? 'abaixo do ritmo' : 'abaixo da meta' };
  }

  /* ---------- resumo e alertas ---------- */
  function resumo(lista) {
    var r = { n: lista.length, por: {}, soma: 0, comPct: 0 };
    STATUS.forEach(function (s) { r.por[s] = 0; });
    lista.forEach(function (i) {
      r.por[STATUS.indexOf(i.status) > -1 ? i.status : 'A definir']++;
      var p = i.pct; if (p == null && i.status === 'Concluído') p = 100;
      if (p != null) { r.soma += p; r.comPct++; }
    });
    r.media = r.comPct ? r.soma / r.comPct : 0;
    return r;
  }
  function alertas() {
    var out = [], hoje = hojeISO();
    doCiclo('INICIATIVA').forEach(function (i) {
      var aberto = i.status !== 'Concluído';
      if (aberto && !String(i.responsavel || '').trim()) out.push({ id: i.__id, n: 2, t: 'Sem responsável', d: i.titulo });
      if (i.status === 'Bloqueado') out.push({ id: i.__id, n: 3, t: 'Bloqueada', d: i.titulo + (i.pct != null ? ' (' + i.pct + '%)' : '') });
      if (i.status === 'Em andamento' && i.pct == null) out.push({ id: i.__id, n: 1, t: 'Em andamento sem %', d: i.titulo });
      if (i.status === 'Concluído' && !temEv(i)) out.push({ id: i.__id, n: 1, t: 'Concluída sem evidência', d: i.titulo });
      if (i.status === 'Concluído' && i.pct != null && i.pct < 100) out.push({ id: i.__id, n: 1, t: 'Concluída com % menor que 100', d: i.titulo + ' (' + i.pct + '%)' });
      if (i.status !== 'Concluído' && i.pct === 100) out.push({ id: i.__id, n: 1, t: '100% mas não marcada como concluída', d: i.titulo });
      if (aberto && i.prazo && String(i.prazo) < hoje && /^\d{4}-\d{2}-\d{2}$/.test(i.prazo)) out.push({ id: i.__id, n: 3, t: 'Prazo vencido (' + i.prazo.split('-').reverse().join('/') + ')', d: i.titulo });
      var dd = diasDesde(i.alteradoEm);
      if (aberto && i.status !== 'A definir' && dd !== null && dd > DIAS_SEM_ATUALIZAR) out.push({ id: i.__id, n: 2, t: 'Sem atualização há ' + dd + ' dias', d: i.titulo });
    });
    doCiclo('INDICADOR').forEach(function (i) {
      var v = valorIndicador(i).v, s = situacaoInd(i, v);
      if (s.cls === 'bad') out.push({ id: i.__id, n: 3, t: 'Indicador ' + s.txt, d: i.titulo + ': ' + fmtInd(v, i.unidade) + ' de ' + fmtInd(i.meta, i.unidade) });
    });
    return out.sort(function (a, b) { return b.n - a.n; });
  }

  /* ---------- telas ---------- */
  function barra(p, cor) { p = Math.max(0, Math.min(100, p || 0)); return '<div class="okr-bar"><i style="width:' + p + '%;background:' + (cor || '#8B3A42') + '"></i></div>'; }
  function chip(st) { return '<span class="okr-chip" style="background:' + BG[st] + ';color:' + COR[st] + '">' + esc(st) + '</span>'; }

  function vTopo() {
    var ciclos = ciclosDisponiveis(); if (ciclos.indexOf(S.ciclo) < 0) ciclos.unshift(S.ciclo);
    var areas = areasDisponiveis();
    var h = '<div class="okr-top"><h2>OKR · ' + esc(cicloRotulo(S.ciclo)) + '</h2>' +
      '<select data-f="ciclo">' + ciclos.map(function (c) { return '<option value="' + c + '"' + (c === S.ciclo ? ' selected' : '') + '>' + esc(cicloRotulo(c)) + '</option>'; }).join('') + '</select>' +
      '<select data-f="area"><option value="">Todas as áreas</option>' + areas.map(function (a) { return '<option' + (a === S.area ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select>' +
      '<button class="okr-btn ghost" data-act="atualizar">↻ Atualizar</button>';
    if (diretoria()) h += '<button class="okr-btn" data-act="nova-ini">+ Mini Goal</button><button class="okr-btn ghost" data-act="novo-kr">+ KR</button><button class="okr-btn ghost" data-act="novo-obj" title="Cria um novo objetivo (O) começando pelo primeiro KR dele">+ Objetivo</button><button class="okr-btn ghost" data-act="novo-ind">+ Indicador</button><button class="okr-btn ghost" data-act="fechar">Fechar ciclo</button><button class="okr-btn ghost" data-act="novo-ciclo">Novo ciclo</button>';
    h += '</div>';
    h += '<div class="okr-tabs">' + [['dash', 'Dashboard'], ['est', 'Estrutura OKR'], ['painel', 'Painel'], ['ini', 'Mini Goals'], ['fech', 'Fechamentos']].map(function (t) { return '<button class="' + (S.aba === t[0] ? 'on' : '') + '" data-aba="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (S.msg) h += '<div class="okr-msg">' + esc(S.msg) + '</div>';
    return h;
  }

  /* ---------- dashboard executivo ---------- */
  var COR_SEM = { ok: '#2E7D5B', warn: '#C9822B', bad: '#B23A48', mut: '#8A7A78' };
  function fracCiclo(c) {
    var m = /^(\d{4})-([12])S$/.exec(c || ''); if (!m) return 1;
    var a = +m[1], ini = m[2] === '1' ? new Date(a, 0, 1) : new Date(a, 6, 1), fim = m[2] === '1' ? new Date(a, 6, 1) : new Date(a + 1, 0, 1), h = new Date();
    if (h <= ini) return 0; if (h >= fim) return 1; return (h - ini) / (fim - ini);
  }
  /* semáforo do KR: compara o avanço médio dos mini goals com a fração do semestre já decorrida */
  function krSit(k) {
    var its = doCiclo('INICIATIVA').filter(function (i) { return i.krCod === k.krCod && i.area === k.area; }), rr = resumo(its), esp = fracCiclo(S.ciclo) * 100;
    var bloq = its.filter(function (i) { return i.status === 'Bloqueado'; }).length;
    var o = { k: k, its: its, rr: rr, media: rr.media, bloq: bloq, conc: rr.por['Concluído'] };
    if (!its.length) { o.cls = 'mut'; o.txt = 'sem mini goals'; o.ord = 1; return o; }
    if (rr.media >= 100) { o.cls = 'ok'; o.txt = 'concluído'; o.ord = 4; return o; }
    if (rr.media >= esp * 0.9) { o.cls = bloq ? 'warn' : 'ok'; o.txt = bloq ? 'no ritmo, com item bloqueado' : 'no ritmo'; o.ord = bloq ? 3 : 4; return o; }
    if (rr.media >= esp * 0.6) { o.cls = 'warn'; o.txt = 'atenção' + (bloq ? ' (item bloqueado)' : ''); o.ord = 2.5; return o; }
    o.cls = 'bad'; o.txt = 'abaixo do ritmo' + (bloq ? ' (item bloqueado)' : ''); o.ord = 0; return o;
  }
  function anel(p, cor, marca) {
    p = Math.max(0, Math.min(100, p)); var r = 62, c = 2 * Math.PI * r, d = c * p / 100;
    var mk = '';
    if (marca != null) { var ang = (marca / 100) * 2 * Math.PI - Math.PI / 2; mk = '<line x1="' + (80 + (r - 11) * Math.cos(ang)).toFixed(1) + '" y1="' + (80 + (r - 11) * Math.sin(ang)).toFixed(1) + '" x2="' + (80 + (r + 11) * Math.cos(ang)).toFixed(1) + '" y2="' + (80 + (r + 11) * Math.sin(ang)).toFixed(1) + '" stroke="#3A2A2E" stroke-width="3"/>'; }
    return '<svg viewBox="0 0 160 160" width="150" height="150"><circle cx="80" cy="80" r="' + r + '" fill="none" stroke="#EBD9DB" stroke-width="14"/><circle cx="80" cy="80" r="' + r + '" fill="none" stroke="' + cor + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + d.toFixed(1) + ' ' + (c - d).toFixed(1) + '" transform="rotate(-90 80 80)"/>' + mk + '<text x="80" y="88" text-anchor="middle" font-family="Montserrat Alternates,Montserrat,sans-serif" font-size="30" font-weight="700" fill="#5E2A30">' + Math.round(p) + '%</text></svg>';
  }
  function rosca(r) {
    var rad = 52, c = 2 * Math.PI * rad, off = 0, seg = '';
    STATUS.forEach(function (s) { var n = r.por[s]; if (!n || !r.n) return; var d = c * n / r.n; seg += '<circle cx="70" cy="70" r="' + rad + '" fill="none" stroke="' + COR[s] + '" stroke-width="22" stroke-dasharray="' + d.toFixed(1) + ' ' + (c - d).toFixed(1) + '" stroke-dashoffset="' + (-off).toFixed(1) + '" transform="rotate(-90 70 70)"><title>' + esc(s) + ': ' + n + '</title></circle>'; off += d; });
    return '<svg viewBox="0 0 140 140" width="130" height="130">' + seg + '<text x="70" y="68" text-anchor="middle" font-family="Montserrat Alternates,Montserrat,sans-serif" font-size="26" font-weight="700" fill="#5E2A30">' + r.n + '</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="#8A7A78">mini goals</text></svg>';
  }
  function bullet(p, esperado, cor) {
    p = Math.max(0, Math.min(100, p)); return '<div class="okr-bul"><i style="width:' + p + '%;background:' + cor + '"></i>' + (esperado != null ? '<u style="left:' + Math.max(0, Math.min(100, esperado)) + '%" title="esperado até hoje"></u>' : '') + '</div>';
  }
  /* ---------- estrutura OKR: Objetivo (O) → Resultado-chave (KR) → Mini Goal ---------- */
  function estrutura() {
    var krs = doCiclo('KR'), mgs = doCiclo('INICIATIVA'), mapa = {}, ordem = [];
    krs.forEach(function (k) {
      var ch = (k.area || '') + '||' + (k.objetivo || '');
      if (!mapa[ch]) { mapa[ch] = { area: k.area || '', objetivo: k.objetivo || '', krs: [], mgs: [] }; ordem.push(ch); }
      var s = krSit(k); mapa[ch].krs.push(s); mapa[ch].mgs = mapa[ch].mgs.concat(s.its);
    });
    var soltos = mgs.filter(function (i) { return !krs.some(function (k) { return k.krCod === i.krCod && k.area === i.area; }); });
    return { os: ordem.map(function (c) { return mapa[c]; }), soltos: soltos, krs: krs, mgs: mgs };
  }
  function curto(o, i) { var m = /^\s*(OKR\s*\d+)/i.exec(o.objetivo || ''); return m ? m[1].toUpperCase().replace(/\s+/, ' ') : 'O' + (i + 1); }
  function chips(lista) {
    var r = resumo(lista);
    return STATUS.map(function (s) { return r.por[s] ? '<span class="okr-chip" style="background:' + COR[s] + '">' + r.por[s] + ' ' + esc(s) + '</span>' : ''; }).join('');
  }
  function corAvanco(m, esp) { return m >= esp * 0.9 ? COR_SEM.ok : m >= esp * 0.6 ? COR_SEM.warn : COR_SEM.bad; }
  function vContagens(est) {
    return '<div class="okr-cnt">' +
      '<div class="okr-cn"><b>' + est.os.length + '</b><span>Objetivos (O)</span>' + est.os.map(function (o, i) { return '<em>' + esc(o.area) + ' · ' + esc(curto(o, i)) + '</em>'; }).join('') + '</div>' +
      '<div class="okr-cn"><b>' + est.krs.length + '</b><span>Resultados-chave (KR)</span><small>' + est.krs.map(function (k) { return esc(k.krCod); }).join(' · ') + '</small></div>' +
      '<div class="okr-cn"><b>' + est.mgs.length + '</b><span>Mini Goals</span><div class="okr-kc l">' + chips(est.mgs) + '</div></div></div>';
  }
  function vObjDash(est) {
    var esp = fracCiclo(S.ciclo) * 100;
    return '<h3 class="okr-h">Objetivos e resultados-chave <small>cada objetivo mostra seus KRs e os Mini Goals por status; clique no KR para abrir</small></h3>' + est.os.map(function (o, i) {
      var rr = resumo(o.mgs), cor = corAvanco(rr.media, esp);
      return '<div class="okr-obj"><div class="okr-oh"><div><small>' + esc(o.area) + ' · ' + esc(curto(o, i)) + '</small><b>' + esc(o.objetivo || 'Sem objetivo informado') + '</b><span>' + o.krs.length + ' KR(s) · ' + o.mgs.length + ' mini goal(s)</span></div><div class="okr-op"><b style="color:' + cor + '">' + Math.round(rr.media) + '%</b>' + bullet(rr.media, esp, cor) + '</div></div>' +
        o.krs.map(function (x) {
          return '<div class="okr-kr okr-lk" data-edit="' + esc(x.k.__id) + '"><span class="okr-sem" style="background:' + COR_SEM[x.cls] + '"></span><div><small>' + esc(x.k.krCod) + '</small>' + esc(x.k.titulo) + '</div><div class="okr-kc">' + (x.its.length ? chips(x.its) : '<small class="okr-mut">sem mini goals</small>') + '</div><b>' + Math.round(x.media) + '%</b></div>';
        }).join('') + '</div>';
    }).join('') + (est.soltos.length ? '<div class="okr-card okr-vazio">' + est.soltos.length + ' mini goal(s) sem KR cadastrado — veja na aba Mini Goals.</div>' : '');
  }
  function vEst() {
    var est = estrutura(), esp = fracCiclo(S.ciclo) * 100, dir = diretoria();
    var h = vContagens(est);
    h += '<p class="okr-mut">Leitura no método OKR: <b>O</b> (objetivo) → <b>KR</b> (resultado-chave: como medimos) → <b>Mini Goal</b> (entregas que movem o KR).' + (dir ? ' Use <b>+ KR</b> dentro do objetivo, <b>+ Mini Goal</b> dentro do KR e ✎ para editar.' : ' Você edita (✎) os mini goals em que é responsável.') + '</p>';
    if (!est.os.length) return h + '<div class="okr-card okr-vazio">Nenhum objetivo neste ciclo/filtro.' + (dir ? ' Use <b>+ Objetivo</b> para começar.' : '') + '</div>';
    est.os.forEach(function (o, i) {
      var rr = resumo(o.mgs), cor = corAvanco(rr.media, esp);
      h += '<div class="okr-obj"><div class="okr-oh"><div><small>' + esc(o.area) + ' · ' + esc(curto(o, i)) + '</small><b>' + esc(o.objetivo || 'Sem objetivo informado') + '</b><span>' + o.krs.length + ' KR(s) · ' + o.mgs.length + ' mini goal(s)</span></div><div class="okr-op"><b style="color:' + cor + '">' + Math.round(rr.media) + '%</b>' + bullet(rr.media, esp, cor) + '</div>' +
        (dir ? '<div class="okr-oa"><button class="okr-ic" title="Renomear objetivo" data-reno="1" data-area="' + esc(o.area) + '" data-obj="' + esc(o.objetivo) + '">✎</button><button class="okr-btn ghost sm" data-newkr="1" data-area="' + esc(o.area) + '" data-obj="' + esc(o.objetivo) + '">+ KR</button></div>' : '') + '</div>';
      o.krs.forEach(function (x) {
        h += '<div class="okr-kbox"><div class="okr-kr"><span class="okr-sem" style="background:' + COR_SEM[x.cls] + '"></span><div><small>' + esc(x.k.krCod) + ' · ' + esc(x.txt || x.cls) + '</small>' + esc(x.k.titulo) + '</div><div class="okr-kc">' + (x.its.length ? chips(x.its) : '<small class="okr-mut">sem mini goals</small>') + '</div><b>' + Math.round(x.media) + '%</b>' +
          (dir ? '<button class="okr-ic" title="Editar KR" data-edit="' + esc(x.k.__id) + '">✎</button><button class="okr-btn ghost sm" data-newmg="' + esc(x.k.__id) + '">+ Mini Goal</button>' : '') + '</div>';
        x.its.forEach(function (m) {
          var st = STATUS.indexOf(m.status) > -1 ? m.status : 'A definir', lk = linkSeguro(m.evidenciaLink), pe = podeEditar(m);
          h += '<div class="okr-mg' + (pe ? ' okr-lk' : '') + '"' + (pe ? ' data-edit="' + esc(m.__id) + '"' : '') + '><span class="okr-chip" style="background:' + COR[st] + '">' + esc(st) + '</span><div>' + esc(m.titulo) + '<small>' + (esc(m.responsavel) || 'sem responsável') + (m.prazo ? ' · prazo ' + esc(String(m.prazo).split('-').reverse().join('/')) : '') + '</small></div><span>' + (m.pct == null ? '—' : m.pct + '%') + '</span>' +
            (m.status === 'Concluído' && !temEv(m) ? '<span class="okr-bad" title="Concluído sem link, imagem ou arquivo">sem evidência</span> ' : '') + (lk ? '<a class="okr-lnk" href="' + esc(lk) + '" target="_blank" rel="noopener">Evidência ↗</a>' : '') + (pe ? '<span class="okr-ic" title="Editar">✎</span>' : '') + '</div>';
        });
        h += '</div>';
      });
      h += '</div>';
    });
    if (est.soltos.length) h += '<div class="okr-card okr-vazio">' + est.soltos.length + ' mini goal(s) sem KR cadastrado (ver aba Mini Goals): ' + est.soltos.slice(0, 5).map(function (m) { return esc(m.titulo); }).join('; ') + '</div>';
    return h;
  }
  function novoMG(krId) {
    var k = S.itens.filter(function (i) { return i.__id === krId; })[0]; if (!k) return;
    S.edit = { it: { tipo: 'INICIATIVA', ciclo: S.ciclo, area: k.area, objetivo: k.objetivo, krCod: k.krCod, krTexto: k.titulo, status: 'Não iniciado', titulo: '', ordem: 9000 + S.itens.length }, erro: '' }; render();
  }
  function novoKR(area, obj) {
    S.edit = { it: { tipo: 'KR', ciclo: S.ciclo, area: area, objetivo: obj, titulo: '', ordem: 9000 + S.itens.length }, erro: '' }; render();
  }
  async function renomearObj(area, obj) {
    if (!diretoria() || S.ocupado) return;
    var novo = prompt('Novo texto do objetivo (muda o objetivo em todos os KRs e mini goals dele):', obj); if (novo == null) return; novo = novo.trim();
    if (!novo || novo === obj) return;
    var alvo = S.itens.filter(function (i) { return i.ciclo === S.ciclo && i.area === area && (i.objetivo || '') === obj && (i.tipo === 'KR' || i.tipo === 'INICIATIVA'); });
    S.ocupado = true; S.msg = 'Atualizando objetivo...'; render();
    try {
      for (var n = 0; n < alvo.length; n++) await jpost('/api/okr', 'PATCH', { id: alvo[n].__id, fields: { objetivo: novo }, _base: alvo[n].alteradoEm || '' });
      S.msg = 'Objetivo atualizado em ' + alvo.length + ' item(ns).'; await carregar();
    } catch (er) { S.msg = 'Não foi possível renomear: ' + er.message; try { await carregar(); } catch (x) { } }
    S.ocupado = false; render();
  }
  function vDash() {
    var lista = doCiclo('INICIATIVA'), kr = doCiclo('KR');
    if (!S.itens.length || (!lista.length && !kr.length)) return vPainel();
    var r = resumo(lista), esp = fracCiclo(S.ciclo) * 100, h = '';
    var sit = kr.map(krSit).sort(function (a, b) { return a.ord - b.ord || a.media - b.media; });
    var nv = sit.filter(function (x) { return x.cls === 'ok'; }).length, na = sit.filter(function (x) { return x.cls === 'warn'; }).length, nr = sit.filter(function (x) { return x.cls === 'bad'; }).length;
    var inds = doCiclo('INDICADOR').map(function (i) { var vi = valorIndicador(i); return { i: i, v: vi.v, s: situacaoInd(i, vi.v) }; });
    var indOk = inds.filter(function (x) { return x.s.cls === 'ok'; }).length;
    var corG = r.media >= esp * 0.9 ? COR_SEM.ok : r.media >= esp * 0.6 ? COR_SEM.warn : COR_SEM.bad;

    var est = estrutura(); h += vContagens(est);
    /* 1) visão executiva */
    h += '<div class="okr-hero"><div class="okr-hc okr-ring">' + anel(r.media, corG, esp) + '<div><b>Avanço geral do semestre</b><span>média das ' + r.comPct + ' mini goals com %</span><span>Traço escuro no anel = ' + Math.round(esp) + '% do semestre já decorrido</span></div></div>' +
      '<div class="okr-hc okr-nums"><div><b style="color:' + COR['Concluído'] + '">' + r.por['Concluído'] + '<small> de ' + r.n + '</small></b><span>mini goals concluídos</span></div>' +
      '<div><b style="color:' + COR_SEM.ok + '">' + nv + '</b><span>KRs no ritmo</span></div><div><b style="color:' + COR_SEM.warn + '">' + na + '</b><span>KRs em atenção</span></div><div><b style="color:' + COR_SEM.bad + '">' + nr + '</b><span>KRs abaixo do ritmo</span></div>' +
      '<div><b style="color:' + COR['Bloqueado'] + '">' + r.por['Bloqueado'] + '</b><span>mini goals bloqueados</span></div>' + (inds.length ? '<div><b>' + indOk + '<small> de ' + inds.length + '</small></b><span>indicadores no ritmo/meta</span></div>' : '') + '</div>' +
      '<div class="okr-hc okr-don">' + rosca(r) + '<div class="okr-leg">' + STATUS.map(function (s) { return r.por[s] ? '<span><i style="background:' + COR[s] + '"></i>' + esc(s) + ' <b>' + r.por[s] + '</b></span>' : ''; }).join('') + '</div></div></div>';

    h += vObjDash(est);

    /* 2) indicadores contra a meta */
    if (inds.length) {
      h += '<h3 class="okr-h">Indicadores contra a meta <small>números ao vivo do SIGE; traço = esperado até hoje</small></h3><div class="okr-inds2">' + inds.map(function (x) {
        var i = x.i, acum = i.fonteAuto === 'vendas' || i.fonteAuto === 'propostas', p = (x.v !== null && i.meta) ? x.v / i.meta * 100 : 0, cor = COR_SEM[x.s.cls === 'bad' ? 'bad' : x.s.cls === 'ok' ? 'ok' : 'mut'];
        return '<div class="okr-ic2" data-edit="' + esc(i.__id) + '"><span class="okr-t2">' + esc(i.titulo) + '</span><b>' + fmtInd(x.v, i.unidade) + '</b><small>meta ' + fmtInd(i.meta, i.unidade) + (acum && i.meta ? ' · esperado hoje ' + fmtInd(i.meta * fracAno(i.ciclo), i.unidade) : '') + '</small>' + bullet(p, acum ? fracAno(i.ciclo) * 100 : null, cor) + '<em style="color:' + cor + '">' + esc(x.s.txt) + (i.meta && x.v !== null ? ' · ' + Math.round(p) + '% da meta' : '') + '</em></div>';
      }).join('') + '</div>';
    }

    /* 3) por área */
    var porArea = {}; lista.forEach(function (i) { (porArea[i.area] = porArea[i.area] || []).push(i); });
    var areas = Object.keys(porArea).sort();
    h += '<div class="okr-two"><div><h3 class="okr-h">Avanço por área</h3><div class="okr-card okr-pad">' + areas.map(function (a) {
      var rr = resumo(porArea[a]); var st = STATUS.map(function (s) { var w = rr.n ? rr.por[s] / rr.n * 100 : 0; return w ? '<i title="' + esc(s) + ': ' + rr.por[s] + '" style="width:' + w + '%;background:' + COR[s] + '"></i>' : ''; }).join('');
      return '<div class="okr-ar"><div><b>' + esc(a) + '</b><span>' + Math.round(rr.media) + '%</span></div>' + bullet(rr.media, esp, '#8B3A42') + '<div class="okr-stack sm">' + st + '</div><small>' + rr.n + ' mini goals · ' + rr.por['Concluído'] + ' concluídas · ' + rr.por['Bloqueado'] + ' bloqueadas</small></div>';
    }).join('') + '</div></div>';

    /* 4) o que exige decisão */
    var al = alertas().filter(function (a) { return a.n >= 2; });
    h += '<div><h3 class="okr-h">O que exige decisão <small>' + al.length + ' ponto(s) prioritário(s)</small></h3><div class="okr-card">' + (al.length ? '<table class="okr-t">' + al.slice(0, 7).map(function (a) { return '<tr class="okr-lk" data-edit="' + esc(a.id) + '"><td style="width:26px"><span class="okr-dot n' + a.n + '"></span></td><td><b>' + esc(a.t) + '</b><br><small>' + esc(a.d) + '</small></td></tr>'; }).join('') + '</table>' + (al.length > 7 ? '<small class="okr-mut" style="padding:4px 8px;display:block">e mais ' + (al.length - 7) + ' na aba Painel</small>' : '') : '<div class="okr-mut" style="padding:14px">Nenhum ponto prioritário.</div>') + '</div></div></div>';

    /* 5) semáforo dos KRs */
    h += '<h3 class="okr-h">Semáforo dos resultados-chave <small>avanço dos mini goals comparado ao ' + Math.round(esp) + '% do semestre já decorrido (verde: ≥90% do esperado; amarelo: ≥60%; vermelho: abaixo)</small></h3><div class="okr-card">' +
      '<table class="okr-t">' + sit.map(function (x) {
        return '<tr class="okr-lk" data-edit="' + esc(x.k.__id) + '"><td style="width:30px"><span class="okr-sem" style="background:' + COR_SEM[x.cls] + '"></span></td><td><small>' + esc(x.k.area) + ' · ' + esc(x.k.krCod) + '</small><br>' + esc(x.k.titulo) + '</td><td style="width:230px">' + (x.its.length ? bullet(x.media, esp, COR_SEM[x.cls]) + '<small>' + Math.round(x.media) + '% · ' + x.conc + ' de ' + x.its.length + ' concluídas</small>' : '<small class="okr-mut">sem mini goals</small>') + '</td><td style="width:170px"><b style="color:' + COR_SEM[x.cls] + ';font-size:12px">' + esc(x.txt) + '</b></td></tr>';
      }).join('') + '</table></div>';

    /* 6) evolução entre ciclos */
    var fs = S.itens.filter(function (i) { return i.tipo === 'FECHAMENTO'; }).sort(function (a, b) { return String(a.prazo || a.alteradoEm).localeCompare(String(b.prazo || b.alteradoEm)); });
    var pts = fs.map(function (f) { var s = snap(f), t = (s && s.total) || null; return t ? { nome: f.titulo, data: String(f.prazo || '').split('-').reverse().join('/'), media: t.media || 0, conc: (t.por && t.por['Concluído']) || 0, n: t.n || 0 } : null; }).filter(Boolean);
    pts.push({ nome: 'Hoje · ' + cicloRotulo(S.ciclo), data: hojeISO().split('-').reverse().join('/'), media: r.media, conc: r.por['Concluído'], n: r.n, hoje: true });
    h += '<h3 class="okr-h">Evolução entre ciclos <small>cada fechamento guarda uma foto; a última barra é o painel de hoje</small></h3><div class="okr-card okr-pad"><div class="okr-evo">' + pts.map(function (p) {
      return '<div class="okr-ev1' + (p.hoje ? ' hoje' : '') + '"><div class="okr-col"><i style="height:' + Math.max(2, Math.min(100, p.media)) + '%"></i></div><b>' + Math.round(p.media) + '%</b><span>' + esc(p.nome) + '</span><small>' + esc(p.data) + ' · ' + p.conc + ' de ' + p.n + ' concluídas</small></div>';
    }).join('') + '</div>' + (pts.length < 2 ? '<p class="okr-mut" style="margin:8px 4px 2px">Ainda não há fechamentos. Na reunião de fechamento, a diretoria usa <b>Fechar ciclo</b> e a foto passa a aparecer aqui para comparação com o próximo ciclo.</p>' : '') + '</div>';
    return h;
  }

  function vPainel() {
    var lista = doCiclo('INICIATIVA'), r = resumo(lista), h = '';
    if (!S.itens.length || (!lista.length && !doCiclo('KR').length)) {
      return '<div class="okr-card okr-vazio"><b>Nenhum item neste ciclo.</b><br>' + (diretoria() ? 'Use <b>Carga inicial</b> para importar o OKR GERAL 2º SEM 26 (Novas Receitas e Produtos) ou <b>+ Mini Goal</b> para começar do zero.<br><button class="okr-btn" data-act="semear" style="margin-top:10px">Carga inicial: OKR GERAL 2º SEM 26</button>' : 'Peça à diretoria para carregar os OKRs.') + '</div>';
    }
    var cards = [['Mini Goals', r.n, '#8B3A42'], ['Concluídas', r.por['Concluído'], COR['Concluído']], ['Em andamento', r.por['Em andamento'], COR['Em andamento']], ['Não iniciadas', r.por['Não iniciado'], COR['Não iniciado']], ['Bloqueadas', r.por['Bloqueado'], COR['Bloqueado']], ['A definir', r.por['A definir'], COR['A definir']]];
    h += '<div class="okr-kpis">' + cards.map(function (c) { return '<div class="okr-kpi"><b style="color:' + c[2] + '">' + c[1] + '</b><span>' + c[0] + '</span></div>'; }).join('') +
      '<div class="okr-kpi wide"><b>' + Math.round(r.media) + '%</b><span>Avanço médio (' + r.comPct + ' de ' + r.n + ' com %)</span>' + barra(r.media) + '</div></div>';
    h += '<div class="okr-stack">' + STATUS.map(function (s) { var w = r.n ? r.por[s] / r.n * 100 : 0; return w ? '<i title="' + esc(s) + ': ' + r.por[s] + '" style="width:' + w + '%;background:' + COR[s] + '"></i>' : ''; }).join('') + '</div>';

    var inds = doCiclo('INDICADOR');
    if (inds.length) {
      h += '<h3 class="okr-h">Indicadores ligados ao SIGE <small>ao vivo, mesmas regras do Painel KPI</small></h3><div class="okr-inds">' + inds.map(function (i) {
        var vi = valorIndicador(i), v = vi.v, s = situacaoInd(i, v), p = (v !== null && i.meta) ? v / i.meta * 100 : 0;
        return '<div class="okr-ind" data-edit="' + esc(i.__id) + '"><small>' + esc(i.area) + (vi.auto ? ' · automático' : ' · manual') + '</small><b>' + fmtInd(v, i.unidade) + '</b><span>' + esc(i.titulo) + '</span>' + barra(p, s.cls === 'bad' ? '#B23A48' : '#2E7D5B') +
          '<em class="' + s.cls + '">' + esc(s.txt) + (i.meta ? ' · meta ' + fmtInd(i.meta, i.unidade) : '') + '</em></div>';
      }).join('') + '</div>';
    }

    var al = alertas();
    h += '<h3 class="okr-h">Atenção <small>' + al.length + ' ponto(s) de gestão</small></h3>';
    h += al.length ? '<div class="okr-card"><table class="okr-t">' + al.slice(0, 40).map(function (a) { return '<tr class="okr-lk" data-edit="' + esc(a.id) + '"><td style="width:34px"><span class="okr-dot n' + a.n + '"></span></td><td style="width:260px"><b>' + esc(a.t) + '</b></td><td>' + esc(a.d) + '</td></tr>'; }).join('') + '</table>' + (al.length > 40 ? '<small class="okr-mut">e mais ' + (al.length - 40) + '…</small>' : '') + '</div>' : '<div class="okr-card okr-mut">Nenhum ponto de atenção.</div>';

    var kr = doCiclo('KR');
    if (kr.length) {
      h += '<h3 class="okr-h">Resultados-chave</h3><div class="okr-card"><table class="okr-t"><tr><th>KR</th><th style="width:90px">Mini Goals</th><th style="width:100px">Concluídas</th><th style="width:220px">Avanço</th></tr>' + kr.map(function (k) {
        var its = doCiclo('INICIATIVA').filter(function (i) { return i.krCod === k.krCod; }), rr = resumo(its);
        return '<tr class="okr-lk" data-edit="' + esc(k.__id) + '"><td><small>' + esc(k.area) + ' · ' + esc(k.krCod) + '</small><br>' + esc(k.titulo) + '</td><td>' + its.length + '</td><td>' + rr.por['Concluído'] + '</td><td>' + (its.length ? barra(rr.media) + '<small>' + Math.round(rr.media) + '%</small>' : '<small class="okr-mut">sem mini goals</small>') + '</td></tr>';
      }).join('') + '</table></div>';
    }

    var porResp = {};
    lista.forEach(function (i) { var k = String(i.responsavel || '').trim() || '(sem responsável)'; (porResp[k] = porResp[k] || []).push(i); });
    h += '<h3 class="okr-h">Por responsável</h3><div class="okr-card"><table class="okr-t"><tr><th>Responsável</th><th>Total</th>' + STATUS.map(function (s) { return '<th>' + s + '</th>'; }).join('') + '<th>Avanço</th></tr>' +
      Object.keys(porResp).sort().map(function (k) { var rr = resumo(porResp[k]); return '<tr><td>' + esc(k) + '</td><td>' + rr.n + '</td>' + STATUS.map(function (s) { return '<td>' + (rr.por[s] || '') + '</td>'; }).join('') + '<td>' + Math.round(rr.media) + '%</td></tr>'; }).join('') + '</table></div>';
    return h;
  }

  function vIni() {
    var lista = iniciativas(), h = '';
    var resps = {}; doCiclo('INICIATIVA').forEach(function (i) { String(i.responsavel || '').split(/,| e |\+|\(/).forEach(function (x) { x = x.trim().replace(/\)$/, ''); if (x && x.length < 30) resps[x] = 1; }); });
    h += '<div class="okr-fil"><input data-f="q" placeholder="Buscar mini goal, KR, responsável..." value="' + esc(S.q) + '"><select data-f="resp"><option value="">Todos os responsáveis</option>' + Object.keys(resps).sort().map(function (x) { return '<option' + (S.resp === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select><span class="okr-mut">' + lista.length + ' mini goal(s)</span></div>';
    STATUS.forEach(function (s) {
      var g = lista.filter(function (i) { return (STATUS.indexOf(i.status) > -1 ? i.status : 'A definir') === s; });
      if (!g.length) return;
      h += '<div class="okr-grp"><div class="okr-gh" style="background:' + COR[s] + '">' + esc(s) + ' <span>' + g.length + '</span></div><table class="okr-t"><tr>' + thOrd('kr', 'KR', 'width:20%') + thOrd('tit', 'Mini Goal', '') + thOrd('resp', 'Responsável', 'width:14%') + thOrd('pct', '%', 'width:70px') + thOrd('prazo', 'Prazo', 'width:90px') + thOrd('ev', 'Evidência / observação', 'width:20%') + thOrd('link', 'Link da evidência', 'width:110px') + '<th style="width:44px"></th></tr>' +
        ordenar(g).map(function (i) {
          var ev = [i.evidencia ? '<b>Evid.:</b> ' + linkar(i.evidencia) : '', i.obs ? esc(i.obs) : ''].filter(Boolean).join('<br>');
          return '<tr><td><small>' + esc(i.area) + ' · ' + esc(i.krCod) + '</small><br>' + esc(i.krTexto) + '</td><td>' + esc(i.titulo) + '</td><td>' + (esc(i.responsavel) || '<span class="okr-bad">sem responsável</span>') + '</td><td>' + (i.pct == null ? '<span class="okr-mut">—</span>' : i.pct + '%') + '</td><td>' + (i.prazo ? esc(String(i.prazo).split('-').reverse().join('/')) : '') + '</td><td class="okr-ev">' + (ev || '') + (s === 'Concluído' && !temEv(i) ? (ev ? '<br>' : '') + '<span class="okr-bad">sem evidência</span>' : '') + '</td><td class="okr-lkc">' + (linkSeguro(i.evidenciaLink) ? '<a class="okr-lnk" href="' + esc(linkSeguro(i.evidenciaLink)) + '" target="_blank" rel="noopener" title="' + esc(linkSeguro(i.evidenciaLink)) + '">Abrir ↗</a>' : '<span class="okr-mut">—</span>') + '</td><td>' + (podeEditar(i) ? '<button class="okr-ic" title="Atualizar" data-edit="' + esc(i.__id) + '">✎</button>' : '') + '</td></tr>';
        }).join('') + '</table></div>';
    });
    if (!lista.length) h += '<div class="okr-card okr-vazio">Nenhum mini goal para o filtro.</div>';
    return h;
  }
  /* só http(s) vira link clicável */
  function linkSeguro(u) { u = String(u == null ? '' : u).trim(); return /^(https?:\/\/[^\s<>"']+|\/api\/okr-anexo\?n=[A-Za-z0-9_.%-]{3,140})$/i.test(u) ? u : ''; }
  function temEv(i) { return !!(String(i.evidencia || '').trim() || linkSeguro(i.evidenciaLink)); }
  /* classificação das colunas da tabela de mini goals: 1º clique crescente (A-Z / menor), 2º decrescente (Z-A / maior), 3º volta à ordem original */
  var ORD = {
    kr: { t: 's', f: function (i) { return String(i.area || '') + ' ' + String(i.krCod || ''); } },
    tit: { t: 's', f: function (i) { return i.titulo; } },
    resp: { t: 's', f: function (i) { return i.responsavel; } },
    pct: { t: 'n', f: function (i) { return i.pct; } },
    prazo: { t: 's', f: function (i) { return /^\d{4}-\d{2}-\d{2}$/.test(i.prazo || '') ? i.prazo : ''; } },
    ev: { t: 's', f: function (i) { return [i.evidencia, i.obs].filter(Boolean).join(' '); } },
    link: { t: 'n', f: function (i) { return linkSeguro(i.evidenciaLink) ? 1 : 0; } }
  };
  function thOrd(k, rot, est) {
    var on = S.ord && S.ord.k === k, seta = on ? (S.ord.d > 0 ? ' ▲' : ' ▼') : '';
    var dica = ORD[k].t === 'n' ? 'Clique para ordenar: menor → maior, maior → menor' : 'Clique para ordenar: A → Z, Z → A';
    return '<th class="okr-th' + (on ? ' on' : '') + '" style="' + est + '" data-ord="' + k + '" title="' + dica + '">' + rot + '<span class="okr-ar2">' + seta + '</span></th>';
  }
  function ordenar(g) {
    if (!S.ord || !ORD[S.ord.k]) return g;
    var o = ORD[S.ord.k], d = S.ord.d;
    return g.slice().sort(function (a, b) {
      var x = o.f(a), y = o.f(b), vx = (x == null || x === ''), vy = (y == null || y === '');
      if (vx && vy) return 0; if (vx) return 1; if (vy) return -1;
      return (o.t === 'n' ? (x - y) : String(x).localeCompare(String(y), 'pt-BR', { sensitivity: 'base', numeric: true })) * d;
    });
  }
  function linkar(t) {
    return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">link</a>');
  }

  function vFech() {
    var fs = S.itens.filter(function (i) { return i.tipo === 'FECHAMENTO'; }).sort(function (a, b) { return String(b.prazo || b.alteradoEm).localeCompare(String(a.prazo || a.alteradoEm)); });
    var h = '<p class="okr-mut">Cada fechamento guarda uma foto do ciclo (contagens, avanço médio, indicadores e cada mini goal) para comparar com o que está hoje.</p>';
    if (!fs.length) return h + '<div class="okr-card okr-vazio">Nenhum fechamento ainda. A diretoria usa <b>Fechar ciclo</b> na reunião de fechamento.</div>';
    h += '<div class="okr-fcs">' + fs.map(function (f) {
      var s = snap(f), t = s && s.total || { n: 0, media: 0 };
      return '<div class="okr-card okr-fc' + (S.fecho === f.__id ? ' on' : '') + '" data-fecho="' + esc(f.__id) + '"><b>' + esc(f.titulo) + '</b><small>' + esc(cicloRotulo(f.ciclo)) + ' · ' + esc(String(f.prazo || '').split('-').reverse().join('/')) + '</small><span>' + t.n + ' mini goals · avanço ' + Math.round(t.media) + '%</span><span>' + STATUS.map(function (x) { return (t.por && t.por[x]) ? esc(x) + ' ' + t.por[x] : ''; }).filter(Boolean).join(' · ') + '</span></div>';
    }).join('') + '</div>';
    var sel = fs.filter(function (f) { return f.__id === S.fecho; })[0];
    if (sel) h += comparar(sel);
    else h += '<p class="okr-mut">Clique em um fechamento para comparar com o painel de hoje.</p>';
    return h;
  }
  function snap(f) { try { return JSON.parse(f.snapshotJson || 'null'); } catch (e) { return null; } }
  function comparar(f) {
    var s = snap(f); if (!s) return '';
    var atual = S.itens.filter(function (i) { return i.tipo === 'INICIATIVA' && i.ciclo === f.ciclo; });
    var map = {}; atual.forEach(function (i) { map[i.__id] = i; });
    var linhas = (s.itens || []).map(function (a) {
      var n = map[a.id]; if (!n) return { a: a, n: null };
      return { a: a, n: n };
    }).filter(function (x) { return !x.n || x.n.status !== x.a.status || (x.n.pct == null ? null : x.n.pct) !== (x.a.pct == null ? null : x.a.pct); });
    var h = '<h3 class="okr-h">Mudanças desde "' + esc(f.titulo) + '"</h3>';
    if (!linhas.length) return h + '<div class="okr-card okr-mut">Nenhum mini goal mudou de status ou % desde esse fechamento.</div>';
    return h + '<div class="okr-card"><table class="okr-t"><tr><th>Mini Goal</th><th>No fechamento</th><th>Hoje</th></tr>' + linhas.map(function (x) {
      var fm = function (st, p) { return esc(st) + (p != null ? ' · ' + p + '%' : ''); };
      return '<tr><td><small>' + esc(x.a.area) + '</small><br>' + esc(x.a.titulo) + '</td><td>' + fm(x.a.status, x.a.pct) + '</td><td>' + (x.n ? fm(x.n.status, x.n.pct) : '<span class="okr-bad">excluída</span>') + '</td></tr>';
    }).join('') + '</table></div>';
  }

  /* ---------- edição ---------- */
  function vModal() {
    var e = S.edit; if (!e) return '';
    var it = e.it, novo = !it.__id, tudo = diretoria(), tipo = it.tipo;
    var campo = function (rot, html) { return '<label class="okr-f"><span>' + rot + '</span>' + html + '</label>'; };
    var krs = S.itens.filter(function (i) { return i.tipo === 'KR' && i.ciclo === it.ciclo && i.area === it.area; });
    var h = '<div class="okr-ov"><div class="okr-md"><div class="okr-mh"><b>' + (novo ? 'Novo ' : '') + (tipo === 'KR' ? 'Resultado-chave' : tipo === 'INDICADOR' ? 'Indicador' : 'Mini Goal') + '</b><button class="okr-x" data-act="fechar-modal">×</button></div><div class="okr-mb">';
    if (tudo) {
      h += campo('Título', '<textarea data-e="titulo" rows="2">' + esc(it.titulo) + '</textarea>');
      if (novo) h += campo('Área', '<input data-e="area" list="okr-areas" value="' + esc(it.area) + '"><datalist id="okr-areas">' + areasDisponiveis().map(function (a) { return '<option value="' + esc(a) + '">'; }).join('') + '</datalist>');
      if (tipo === 'INICIATIVA') h += campo('Resultado-chave (KR)', '<select data-e="krCod"><option value="">—</option>' + krs.map(function (k) { return '<option value="' + esc(k.krCod) + '"' + (k.krCod === it.krCod ? ' selected' : '') + '>' + esc(k.krCod + ' · ' + String(k.titulo).slice(0, 70)) + '</option>'; }).join('') + '</select>');
      if (tipo === 'KR') h += campo('Código do KR', '<input data-e="krCod" value="' + esc(it.krCod) + '">') + campo('Objetivo (OKR)', '<textarea data-e="objetivo" rows="2">' + esc(it.objetivo) + '</textarea>');
      if (tipo === 'INDICADOR') h += campo('Fonte do número', '<select data-e="fonteAuto">' + FONTES.map(function (f) { return '<option value="' + f[0] + '"' + (f[0] === (it.fonteAuto || '') ? ' selected' : '') + '>' + f[1] + '</option>'; }).join('') + '</select>') + campo('Meta', '<input data-e="meta" inputmode="decimal" value="' + esc(it.meta == null ? '' : it.meta) + '">') + campo('Unidade', '<select data-e="unidade">' + ['R$', '%', 'un'].map(function (u) { return '<option' + (u === it.unidade ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select>');
      if (tipo !== 'KR') h += campo('Responsável (nome na tela)', '<input data-e="responsavel" value="' + esc(it.responsavel) + '">') + campo('E-mails de quem pode atualizar (separe por vírgula)', '<input data-e="donoEmails" value="' + esc(it.donoEmails) + '" placeholder="nome@elevalife.com.br">');
    } else {
      h += '<p><b>' + esc(it.titulo) + '</b></p>';
    }
    if (tipo === 'INICIATIVA') {
      h += campo('Status', '<select data-e="status">' + STATUS.map(function (s) { return '<option' + (s === it.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>');
      h += campo('% concluído (0 a 100)', '<input data-e="pct" inputmode="numeric" value="' + esc(it.pct == null ? '' : it.pct) + '">');
      if (tudo) h += campo('Prazo', '<input type="date" data-e="prazo" value="' + esc(/^\d{4}-\d{2}-\d{2}$/.test(it.prazo || '') ? it.prazo : '') + '">');
    }
    if (tipo === 'INDICADOR' && !(it.fonteAuto)) h += campo('Valor atual (digitado)', '<input data-e="atual" inputmode="decimal" value="' + esc(it.atual == null ? '' : it.atual) + '">');
    h += campo('Evidência (link ou descrição de onde está)', '<textarea data-e="evidencia" rows="2">' + esc(it.evidencia) + '</textarea>');
    if (tipo === 'INICIATIVA') h += campo('Link da evidência (começa com https://) ou anexe imagem, PDF ou Excel', '<input data-e="evidenciaLink" type="text" placeholder="https://... ou use Anexar arquivo" value="' + esc(it.evidenciaLink) + '"><input type="file" data-anexo="1" accept=".jpg,.jpeg,.png,.pdf,.xls,.xlsx,image/png,image/jpeg,application/pdf" style="margin-top:6px"><div id="okr-anx-st" class="okr-mut"></div>');
    h += campo('Observação', '<textarea data-e="obs" rows="3">' + esc(it.obs) + '</textarea>');
    if (!tudo && !novo) h += '<p class="okr-mut">Você pode atualizar status, %, evidência e observação. Troca de responsável e novos mini goals são com a diretoria.</p>';
    h += '</div><div class="okr-mf">' + (tudo && !novo ? '<button class="okr-btn ghost bad" data-act="excluir">Excluir</button>' : '') + '<span style="flex:1"></span><button class="okr-btn ghost" data-act="fechar-modal">Cancelar</button><button class="okr-btn" data-act="salvar"' + (S.ocupado ? ' disabled' : '') + '>Salvar</button></div>' + (e.erro ? '<div class="okr-msg" style="margin:0 16px 12px">' + esc(e.erro) + '</div>' : '') + '</div></div>';
    return h;
  }

  function render() {
    if (!S.host) return;
    var corpo = S.aba === 'dash' ? vDash() : S.aba === 'est' ? vEst() : S.aba === 'painel' ? vPainel() : S.aba === 'ini' ? vIni() : vFech();
    var foco = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-f') === 'q';
    S.host.innerHTML = '<div class="okr">' + vTopo() + corpo + '</div>' + vModal();
    if (foco) { var q = S.host.querySelector('[data-f="q"]'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  }

  /* ---------- ações ---------- */
  function abrirEdicao(id) {
    var it = S.itens.filter(function (i) { return i.__id === id; })[0]; if (!it) return;
    if (!podeEditar(it)) { S.msg = 'Você não é responsável por este item. Peça à diretoria para incluir seu e-mail.'; render(); return; }
    S.edit = { it: Object.assign({}, it), erro: '' }; render();
  }
  function novoItem(tipo) {
    var base = { tipo: tipo, ciclo: S.ciclo, area: S.area || 'Novas Receitas', status: tipo === 'INICIATIVA' ? 'Não iniciado' : '', titulo: '', ordem: 9000 + S.itens.length };
    if (tipo === 'INDICADOR') { base.unidade = 'R$'; }
    S.edit = { it: base, erro: '' }; render();
  }
  function lerModal() {
    var f = {}; S.host.querySelectorAll('[data-e]').forEach(function (el) { f[el.getAttribute('data-e')] = el.value; });
    return f;
  }
  /* anexo da evidência: imagem, PDF ou Excel (até 4 MB) -> /api/okr-anexo -> preenche o campo de link */
  function anexar(inp) {
    var f = inp.files && inp.files[0], st = S.host.querySelector('#okr-anx-st'); if (!f || !st) return;
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    if (['jpg', 'jpeg', 'png', 'pdf', 'xls', 'xlsx'].indexOf(ext) < 0) { st.textContent = 'Use imagem (JPG ou PNG), PDF ou Excel (XLS ou XLSX).'; inp.value = ''; return; }
    if (f.size > 4 * 1024 * 1024) { st.textContent = 'Arquivo acima de 4 MB. Reduza o arquivo ou cole o link do SharePoint.'; inp.value = ''; return; }
    st.textContent = 'Enviando...';
    var rd = new FileReader();
    rd.onerror = function () { st.textContent = 'Não foi possível ler o arquivo.'; };
    rd.onload = function () {
      var b64 = String(rd.result || '').split(',')[1] || '';
      jpost('/api/okr-anexo', 'POST', { ref: (S.edit && S.edit.it && S.edit.it.krCod) || 'okr', ext: ext, b64: b64 }).then(function (r) {
        var lk = S.host.querySelector('[data-e="evidenciaLink"]'); if (lk) lk.value = '/api/okr-anexo?n=' + encodeURIComponent(r.nome);
        st.textContent = 'Anexado: ' + f.name + '. Clique em Salvar para gravar no Mini Goal.';
      }).catch(function (er) { st.textContent = 'Não foi possível anexar: ' + er.message; });
    };
    rd.readAsDataURL(f);
  }
  async function salvar() {
    var e = S.edit; if (!e || S.ocupado) return;
    var f = lerModal(), it = e.it, novo = !it.__id, campos = {};
    var NUMS = { pct: 1, meta: 1, atual: 1 };
    Object.keys(f).forEach(function (k) {
      var v = f[k]; if (NUMS[k]) { v = num(v); }
      var antes = it[k]; if (NUMS[k]) antes = num(antes);
      if (novo || String(v == null ? '' : v) !== String(antes == null ? '' : antes)) campos[k] = v;
    });
    if (campos.evidenciaLink) { campos.evidenciaLink = String(campos.evidenciaLink).trim(); if (!linkSeguro(campos.evidenciaLink)) { e.erro = 'O link da evidência precisa começar com http:// ou https://, ou ser um arquivo anexado pelo botão acima.'; return render(); } }
    if (campos.pct != null && (campos.pct < 0 || campos.pct > 100)) { e.erro = 'O % precisa estar entre 0 e 100.'; return render(); }
    var st = campos.status || it.status;
    if (it.tipo === 'INICIATIVA' && st === 'Concluído' && (campos.pct === undefined ? it.pct : campos.pct) !== 100) campos.pct = 100;
    if (campos.krCod !== undefined && it.tipo === 'INICIATIVA') { var k = S.itens.filter(function (x) { return x.tipo === 'KR' && x.ciclo === it.ciclo && x.krCod === campos.krCod && x.area === (campos.area || it.area); })[0]; campos.krTexto = k ? k.titulo : ''; campos.objetivo = k ? (k.objetivo || '') : (it.objetivo || ''); campos.objetivo = k ? k.objetivo : (it.objetivo || ''); }
    if (novo && !String(campos.titulo || '').trim()) { e.erro = 'Escreva o título.'; return render(); }
    if (novo && it.tipo === 'KR' && !String(campos.krCod || '').trim()) { e.erro = 'Informe o código do KR (ex.: NR-KR7).'; return render(); }
    if (!novo && !Object.keys(campos).length) { S.edit = null; return render(); }
    S.ocupado = true; render();
    try {
      if (novo) await jpost('/api/okr', 'POST', Object.assign({ tipo: it.tipo, ciclo: it.ciclo, area: it.area, objetivo: it.objetivo, ordem: it.ordem }, campos));
      else await jpost('/api/okr', 'PATCH', { id: it.__id, fields: campos, _base: it.alteradoEm || '' });
      S.edit = null; S.msg = 'Salvo.'; await carregar();
    } catch (er) { e.erro = er.message; }
    S.ocupado = false; render();
  }
  async function excluir() {
    var e = S.edit; if (!e || !e.it.__id) return;
    var ok = window.sigeConfirm ? await window.sigeConfirm('Excluir "' + e.it.titulo + '"?\n\nVai para a Lixeira por 30 dias.') : confirm('Excluir "' + e.it.titulo + '"?');
    if (!ok) return;
    try { await jpost('/api/okr', 'DELETE', { id: e.it.__id }); S.edit = null; S.msg = 'Enviado para a Lixeira.'; await carregar(); } catch (er) { e.erro = er.message; }
    render();
  }
  async function fecharCiclo() {
    var lista = doCiclo('INICIATIVA'); if (!lista.length) { S.msg = 'Não há mini goals neste ciclo/filtro.'; return render(); }
    var nome = prompt('Nome do fechamento:', 'Fechamento ' + cicloRotulo(S.ciclo) + (S.area ? ' · ' + S.area : '')); if (!nome) return;
    var porArea = {}; lista.forEach(function (i) { (porArea[i.area] = porArea[i.area] || []).push(i); });
    var areas = {}; Object.keys(porArea).forEach(function (a) { areas[a] = resumo(porArea[a]); });
    var inds = doCiclo('INDICADOR').map(function (i) { var v = valorIndicador(i).v; return { titulo: i.titulo, area: i.area, valor: v, meta: i.meta, unidade: i.unidade }; });
    var sn = { data: hojeISO(), filtroArea: S.area, total: resumo(lista), areas: areas, indicadores: inds, itens: lista.map(function (i) { return { id: i.__id, area: i.area, krCod: i.krCod, titulo: i.titulo, responsavel: i.responsavel, status: i.status, pct: i.pct }; }) };
    try { await jpost('/api/okr', 'POST', { tipo: 'FECHAMENTO', ciclo: S.ciclo, area: S.area, titulo: nome, prazo: hojeISO(), snapshotJson: JSON.stringify(sn), ordem: 0 }); S.msg = 'Ciclo fechado e guardado em Fechamentos.'; S.aba = 'fech'; await carregar(); } catch (er) { S.msg = 'Não foi possível fechar: ' + er.message; }
    render();
  }
  async function novoCiclo() {
    var cod = prompt('Código do novo ciclo (AAAA-1S ou AAAA-2S, ex.: 2027-1S):', ''); if (!cod) return; cod = cod.trim().toUpperCase();
    if (!/^\d{4}-[12]S$/.test(cod)) { S.msg = 'Código inválido. Use AAAA-1S ou AAAA-2S.'; return render(); }
    if (S.itens.some(function (i) { return i.ciclo === cod && i.tipo !== 'FECHAMENTO'; })) { S.msg = 'Esse ciclo já tem itens.'; return render(); }
    var fonte = S.itens.filter(function (i) { return i.ciclo === S.ciclo && i.tipo !== 'FECHAMENTO' && i.status !== 'Concluído' && (!S.area || i.area === S.area); });
    var okSim = window.sigeConfirm ? await window.sigeConfirm('Criar o ciclo ' + cicloRotulo(cod) + ' copiando ' + fonte.length + ' item(ns) que NÃO estão concluídos em ' + cicloRotulo(S.ciclo) + ' (KRs, indicadores e mini goals abertos)?') : confirm('Copiar ' + fonte.length + ' itens abertos para ' + cod + '?');
    if (!okSim) return;
    S.msg = 'Criando ciclo...'; render();
    try {
      await lote(fonte.map(function (i) { var r = { tipo: i.tipo, ciclo: cod, area: i.area, objetivo: i.objetivo, krCod: i.krCod, krTexto: i.krTexto, titulo: i.titulo, responsavel: i.responsavel, donoEmails: i.donoEmails, status: i.status, pct: i.pct, meta: i.meta, unidade: i.unidade, fonteAuto: i.fonteAuto, atual: i.atual, ordem: i.ordem, obs: (i.obs ? i.obs + ' | ' : '') + 'Herdada de ' + S.ciclo }; Object.keys(r).forEach(function (k) { if (r[k] === null || r[k] === undefined || r[k] === '') delete r[k]; }); return r; }));
      S.ciclo = cod; S.msg = 'Ciclo ' + cicloRotulo(cod) + ' criado.'; await carregar();
    } catch (er) { S.msg = 'Não foi possível criar o ciclo: ' + er.message; }
    render();
  }
  async function lote(registros) {
    var i = 0, feitos = 0;
    async function w() { while (i < registros.length) { var r = registros[i++]; await jpost('/api/okr', 'POST', r); feitos++; if (feitos % 5 === 0) { S.msg = 'Gravando... ' + feitos + ' de ' + registros.length; render(); } } }
    await Promise.all([w(), w(), w()]);
  }
  async function semear() {
    var okSim = window.sigeConfirm ? await window.sigeConfirm('Importar os OKRs de Novas Receitas e Produtos (2º semestre 2026) para este painel? São ' + SEMENTE().length + ' registros.') : confirm('Importar os OKRs?');
    if (!okSim) return;
    S.ocupado = true; S.msg = 'Gravando...'; render();
    try { await lote(SEMENTE()); S.ciclo = '2026-2S'; S.msg = 'Carga inicial concluída.'; await carregar(); } catch (er) { S.msg = 'Falha na carga: ' + er.message + ' (o que já foi gravado fica; confira antes de repetir).'; }
    S.ocupado = false; render();
  }

  /* ---------- carga inicial: OKR GERAL 2026 - 2 SEM 26 (abas NOVAS RECEITAS e PRODUTOS), posição de 04/12/2026 ---------- */
  function SEMENTE() {
    var C = '2026-2S', out = [], ord = 0;
    function kr(area, obj, cod, txt) { out.push({ tipo: 'KR', ciclo: C, area: area, objetivo: obj, krCod: cod, krTexto: txt, titulo: txt, ordem: ++ord }); }
    function ind(area, titulo, fonte, meta, un) { out.push({ tipo: 'INDICADOR', ciclo: C, area: area, titulo: titulo, fonteAuto: fonte, meta: meta, unidade: un, ordem: ++ord }); }
    function ini(area, obj, cod, txt, titulo, resp, status, p, evid, obs) {
      var r = { tipo: 'INICIATIVA', ciclo: C, area: area, objetivo: obj, krCod: cod, krTexto: txt, titulo: titulo, responsavel: resp, status: status, ordem: ++ord };
      if (p != null) r.pct = p; if (evid) r.evidencia = evid; if (obs) r.obs = obs; out.push(r);
    }
    var NR = 'Novas Receitas', O1 = 'OKR 1: Gerar R$ 333 mil/mês em novos contratos estratégicos (66% novos clientes e 33% upsell/cross-sell)';
    var K1 = 'KR 1 - Captar 50 leads qualificados (perfil A e B) por mês', K2 = 'KR 2 - Gerar xx reuniões por mês para novos leads (meta ainda não definida)', K3 = 'KR 3 - Gerar 4 propostas por mês da base atual (reativação de pausadas e perdidas)', K4 = 'KR 4 - Ter 10 leads/mês atingindo 100 pontos no Lead Scoring', K5 = 'KR 5 - Validar as taxas atuais de conversão (64% de leads em propostas e 36% de propostas em fechamento)', K6 = 'KR 3 (clientes atuais) - Gerar 8 propostas por mês para clientes atuais (upsell e cross-sell), com volume mínimo de R$ 800 mil';
    kr(NR, O1, 'NR-KR1', K1); kr(NR, O1, 'NR-KR2', K2); kr(NR, O1, 'NR-KR3', K3); kr(NR, O1, 'NR-KR4', K4); kr(NR, O1, 'NR-KR5', K5); kr(NR, O1, 'NR-KR6', K6);
    ind(NR, 'Vendas fechadas no ano (meta de R$ 333 mil/mês)', 'vendas', 4000000, 'R$');
    ind(NR, 'Propostas enviadas no ano (R$ 1,75 mi/mês)', 'propostas', 21000000, 'R$');
    ind(NR, 'Conversão proposta → venda (valor); referência do KR 5', 'conversao', 36, '%');
    ind(NR, 'Upsell e cross-sell no valor vendido (meta do OKR 1)', 'mix', 33, '%');
    ind(NR, 'Ticket médio das vendas (referência da planilha: R$ 50 mil)', 'ticket', 50000, 'R$');
    ini(NR, O1, 'NR-KR1', K1, 'Produzir materiais ricos (cases, pesquisas, e-books), campanhas no LinkedIn Ads, Linked Helper, landing pages', 'MKT', 'Em andamento', 80, '', 'Material em andamento (Radar e Diagnóstico da Gestão dos Riscos Psicossociais)');
    ini(NR, O1, 'NR-KR1', K1, 'Time operar perfis de LinkedIn (e preparar Instagram) dos sócios para postagens', 'MKT', 'Concluído', 100, 'Rotina em operação; indicadores no módulo Campanhas do SIGE', 'Rotina');
    ini(NR, O1, 'NR-KR1', K1, 'Novas conexões e mensagens (200 qualificadas/mês) e respostas/interações (criar processos e dominar o Linked Helper para aumentar conversão)', 'MKT', 'Em andamento', 50, '', 'João (1º post e 1ª campanha). Rafael (indicadores intermediários: envios, respostas e reunião)');
    ini(NR, O1, 'NR-KR1', K1, 'Conquistar 5 mil seguidores na página da ElevaLife no LinkedIn', 'MKT', 'Em andamento', 52, '', '4.480 seguidores. Meta de envio de convites dos sócios: 50 por mês');
    ini(NR, O1, 'NR-KR2', K2, 'Fluxo de prospecção via Linked Helper (Rafael e João), e-mails (campanhas), WhatsApp e follow-up', 'MKT', 'Em andamento', 40, '', 'Acompanhar os indicadores intermediários');
    ini(NR, O1, 'NR-KR3', K3, 'Contatar e reclassificar 50 leads da base atual por mês (construir relacionamento, conceito ABM)', 'COM (apoio MKT)', 'Em andamento', 75);
    ini(NR, O1, 'NR-KR3', K3, 'Listar leads e empresas target', 'COM', 'Concluído', 100, 'Aba Empresas target do módulo Campanhas do SIGE (177 empresas)');
    ini(NR, O1, 'NR-KR3', K3, 'Qualificar, segmentar e atualizar a base de leads (SIGE e ActiveCampaign)', 'COM', 'Em andamento', 75);
    ini(NR, O1, 'NR-KR3', K3, 'Fluxo de automação de reativação e nutrição', 'MKT', 'Em andamento', 66);
    ini(NR, O1, 'NR-KR4', K4, 'Construir modelo de Lead Scoring, automatizar a pontuação em todos os canais e criar fluxos de nutrição', 'COM', 'Em andamento', 35, '', 'Scoring já ativo no módulo Campanhas (LinkedIn). Falta conectar com o ActiveCampaign.');
    ini(NR, O1, 'NR-KR5', K5, 'Validar módulos e KPIs do SIGE (Cockpit Comercial)', 'COM', 'Concluído', 100, 'Painel KPI e CRM Kanban do SIGE', 'Atualização da base do AC e novas capturas através do LinkedIn dos sócios e indicações');
    ini(NR, O1, 'NR-KR5', K5, 'Padronizar apresentações comerciais (com cases e resultados) e follow-up', 'COM (apoio MKT e PROD)', 'Concluído', 100, 'Módulo Propostas do SIGE');
    ini(NR, O1, 'NR-KR5', K5, 'Entender o conceito de Análise de Win and Loss', 'COM', 'Concluído', 100);
    ini(NR, O1, 'NR-KR6', K6, 'Estruturar a área de CS (integrar com o OKR dos diretores)', 'JB (estruturação) e COM (funil)', 'Concluído', 100, 'Painel CS (JB) e funil de upsell e cross-sell no Kanban do SIGE (COM)');
    ini(NR, O1, 'NR-KR6', K6, 'Planejar e executar campanhas segmentadas de upsell e cross-sell e acompanhar os resultados', '', 'Não iniciado', 0);
    var PR = 'Produtos', P1 = 'OKR 1: Construir um portfólio de produtos claro, estratégico e orientado às dores de leads A', P2 = 'OKR 2: Integrar Produtos e MedSafe (primeiros produtos: Psicossocial, Ginástica Laboral e Fisioterapia)', P3 = 'OKR 3: Criar e validar o produto "Formação ElevaLife" como solução escalável de ensino do método de Gestão de Ergonomia';
    var R1 = 'KR 1 - Mapear as soluções atuais e novas e organizá-las em um portfólio estruturado', R2 = 'KR 2 - Criar o produto de Saúde Corporativa', R3 = 'KR 3 - Definir e documentar Product Card padronizado para os produtos estratégicos', R4 = 'KR 1 - Mapear todos os pontos de coleta de dados possíveis por produto Eleva dentro do MedSafe', R5 = 'KR 1 - Definir o escopo oficial do Método ElevaLife de Gestão de Ergonomia';
    kr(PR, P1, 'PR-KR1', R1); kr(PR, P1, 'PR-KR2', R2); kr(PR, P1, 'PR-KR3', R3); kr(PR, P2, 'PR-KR4', R4); kr(PR, P3, 'PR-KR5', R5);
    var PCC = 'Produtos + Comercial + Coordenadores de área';
    ini(PR, P1, 'PR-KR1', R1, 'Levantar todas as soluções atuais (serviços, projetos e formatos existentes)', PCC, 'Em andamento', 85);
    ini(PR, P1, 'PR-KR2', R2, 'Definir conceito, escopo e problemas que o produto resolve', 'Produtos + Dra.', 'Concluído', 100);
    ini(PR, P1, 'PR-KR3', R3, 'Criar modelo único de Product Card de Ginástica Laboral', PCC, 'Em andamento', 80);
    ini(PR, P1, 'PR-KR3', R3, 'Criar modelo único de Product Card de Saúde Corporativa', PCC, 'Em andamento', 80);
    ini(PR, P1, 'PR-KR3', R3, 'Criar modelo único de Product Card de Ergonomia', PCC, 'Em andamento', 85);
    ini(PR, P1, 'PR-KR3', R3, 'Criar modelo único de Product Card de Serviços Pontuais', PCC, 'Bloqueado', null);
    ini(PR, P2, 'PR-KR4', R4, 'Análise e testes dos itens no sistema: Psicossocial', 'Produtos + Coordenadores de área', 'Concluído', 100);
    ini(PR, P2, 'PR-KR4', R4, 'Análise e testes dos itens no sistema: Ginástica Laboral', 'Produtos + Coordenadores de área', 'Bloqueado', 50);
    ini(PR, P3, 'PR-KR5', R5, 'Definir conteúdos, etapas e entregáveis do método', 'Produtos + João', 'A definir', null, '', 'Período a definir');
    return out;
  }

  /* ---------- eventos ---------- */
  function ligar(host) {
    host.addEventListener('click', function (ev) {
      var t = ev.target;
      var ab = t.closest && t.closest('[data-aba]'); if (ab) { S.aba = ab.getAttribute('data-aba'); S.msg = ''; return render(); }
      var od = t.closest && t.closest('[data-ord]'); if (od) { var ko = od.getAttribute('data-ord'); S.ord = !S.ord || S.ord.k !== ko ? { k: ko, d: 1 } : (S.ord.d > 0 ? { k: ko, d: -1 } : null); return render(); }
      if (t.closest && t.closest('a.okr-lnk')) return;
      var nm = t.closest && t.closest('[data-newmg]'); if (nm) return novoMG(nm.getAttribute('data-newmg'));
      var nk = t.closest && t.closest('[data-newkr]'); if (nk) return novoKR(nk.getAttribute('data-area'), nk.getAttribute('data-obj'));
      var rn = t.closest && t.closest('[data-reno]'); if (rn) return renomearObj(rn.getAttribute('data-area'), rn.getAttribute('data-obj'));
      var ed = t.closest && t.closest('[data-edit]'); if (ed) { return abrirEdicao(ed.getAttribute('data-edit')); }
      var fc = t.closest && t.closest('[data-fecho]'); if (fc) { S.fecho = fc.getAttribute('data-fecho'); return render(); }
      var a = t.closest && t.closest('[data-act]'); if (!a) return;
      var act = a.getAttribute('data-act');
      if (act === 'atualizar') { S.msg = ''; S.itens = []; render(); carregar().then(render).catch(function (e) { S.msg = 'Não foi possível carregar: ' + e.message; render(); }); }
      else if (act === 'nova-ini') novoItem('INICIATIVA');
      else if (act === 'novo-kr') novoItem('KR');
      else if (act === 'novo-obj') novoKR(S.area || 'Novas Receitas', '');
      else if (act === 'novo-ind') novoItem('INDICADOR');
      else if (act === 'fechar') fecharCiclo();
      else if (act === 'novo-ciclo') novoCiclo();
      else if (act === 'semear') semear();
      else if (act === 'fechar-modal') { S.edit = null; render(); }
      else if (act === 'salvar') salvar();
      else if (act === 'excluir') excluir();
    });
    host.addEventListener('change', function (ev) {
      if (ev.target.getAttribute && ev.target.getAttribute('data-anexo')) return anexar(ev.target);
      var f = ev.target.getAttribute && ev.target.getAttribute('data-f'); if (!f) return;
      S[f] = ev.target.value; if (f === 'ciclo') { S.area = ''; S.fecho = ''; } render();
    });
    host.addEventListener('input', function (ev) {
      if (ev.target.getAttribute && ev.target.getAttribute('data-f') === 'q') { S.q = ev.target.value; clearTimeout(S._qt); S._qt = setTimeout(render, 250); }
    });
  }

  var CSS = '.okr{font-family:Montserrat,-apple-system,"Segoe UI",sans-serif;color:#3A2A2E;padding:4px 2px 30px}.okr *{box-sizing:border-box}' +
    '.okr-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}.okr-top h2{margin:0 8px 0 0;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:20px;color:#5E2A30}' +
    '.okr select,.okr input,.okr textarea{font:inherit;font-size:12.5px;padding:6px 9px;border:1px solid #C99AA0;border-radius:6px;background:#fff;color:#3A2A2E}.okr textarea{width:100%;resize:vertical}' +
    '.okr-btn{background:#8B3A42;color:#fff;border:1px solid #8B3A42;font:inherit;font-weight:700;font-size:12px;padding:7px 12px;border-radius:6px;cursor:pointer}.okr-btn.ghost{background:#fff;color:#8B3A42}.okr-btn.bad{color:#B23A48;border-color:#B23A48}.okr-btn:disabled{opacity:.5;cursor:wait}' +
    '.okr-tabs{display:flex;gap:4px;border-bottom:2px solid #EADDE0;margin-bottom:14px}.okr-tabs button{background:none;border:0;font:inherit;font-weight:700;font-size:13px;padding:8px 16px;color:#8A7A78;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px}.okr-tabs button.on{color:#8B3A42;border-color:#8B3A42}' +
    '.okr-msg{background:#F8EAD5;border:1px solid #E6C79A;color:#6B4A12;padding:8px 12px;border-radius:8px;font-size:12.5px;margin-bottom:12px}.okr-mut{color:#8A7A78;font-size:12px}.okr-bad{color:#B23A48;font-size:12px;font-weight:600}' +
    '.okr-kpis{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}.okr-kpi{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:10px 16px;min-width:112px}.okr-kpi b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:26px}.okr-kpi span{font-size:11.5px;color:#8A7A78}.okr-kpi.wide{min-width:240px;flex:1}' +
    '.okr-bar{height:8px;background:#EBD9DB;border-radius:5px;overflow:hidden;margin:6px 0 2px}.okr-bar i{display:block;height:100%;border-radius:5px}' +
    '.okr-stack{display:flex;height:14px;border-radius:7px;overflow:hidden;margin-bottom:18px;background:#EEE9E6}.okr-stack i{display:block;height:100%}' +
    '.okr-h{font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:15px;color:#5E2A30;margin:20px 0 8px}.okr-h small{font-family:Montserrat,sans-serif;font-weight:400;font-size:11.5px;color:#8A7A78;margin-left:8px}' +
    '.okr-inds{display:flex;flex-wrap:wrap;gap:10px}.okr-ind{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:12px 14px;width:236px;cursor:pointer}.okr-ind:hover{box-shadow:0 2px 8px rgba(94,42,48,.18)}.okr-ind small{display:block;color:#8A7A78;font-size:10.5px;text-transform:uppercase;letter-spacing:.4px}.okr-ind b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:22px;color:#8B3A42;margin:2px 0}.okr-ind span{font-size:12px;line-height:1.3;display:block;min-height:32px}.okr-ind em{font-style:normal;font-size:11px;font-weight:700}.okr-ind em.ok{color:#2E7D5B}.okr-ind em.bad{color:#B23A48}.okr-ind em.mut{color:#8A7A78}' +
    '.okr-card{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:6px 10px;margin-bottom:10px;overflow-x:auto}.okr-vazio{padding:22px;text-align:center;color:#5E2A30}' +
    '.okr-t{width:100%;border-collapse:collapse;font-size:12.5px}.okr-cnt{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px}.okr-cn{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:14px 16px}.okr-cn b{display:block;font-family:Montserrat Alternates,Montserrat,sans-serif;font-size:34px;color:#8B3A42;line-height:1}.okr-cn>span{display:block;font-weight:700;font-size:12px;color:#5E2A30;margin:4px 0 6px}.okr-cn small{display:block;font-size:11px;color:#8A7A78;line-height:1.5}.okr-cn em{display:block;font-style:normal;font-size:11px;color:#3A2A2E;line-height:1.5}.okr-obj{background:#fff;border:1px solid #EADDE0;border-radius:12px;margin-bottom:14px;overflow:hidden}.okr-oh{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:12px 16px;background:#EBD9DB;flex-wrap:wrap}.okr-oh>div:first-child{flex:1;min-width:240px}.okr-oh small{display:block;font-size:11px;color:#8B3A42;font-weight:700}.okr-oh b{display:block;font-size:14px;color:#5E2A30;margin:2px 0}.okr-oh span{font-size:11px;color:#8A7A78}.okr-op{width:170px;font-size:12px}.okr-op b{font-family:Montserrat Alternates,Montserrat,sans-serif;font-size:22px;margin:0}.okr-oa{display:flex;gap:6px;align-items:center}.okr-kbox{border-top:1px solid #EADDE0}.okr-kr{display:flex;gap:10px;align-items:center;padding:10px 16px;font-size:13px;color:#3A2A2E;border-top:1px solid #EADDE0}.okr-kbox .okr-kr{border-top:0}.okr-kr>div:nth-child(2){flex:1}.okr-kr small{display:block;font-size:11px;color:#8A7A78;font-weight:700}.okr-kc{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:46%}.okr-kc.l{justify-content:flex-start;max-width:none}.okr-chip{color:#fff;border-radius:999px;padding:1px 8px;font-size:10px;font-weight:700;white-space:nowrap}.okr-mg{display:flex;gap:10px;align-items:center;padding:7px 16px 7px 34px;font-size:12px;border-top:1px dashed #EADDE0}.okr-mg>div{flex:1}.okr-mg small{display:block;color:#8A7A78;font-size:11px}.okr-kr.okr-lk:hover,.okr-mg.okr-lk:hover{background:#F5EFEA;cursor:pointer}.okr-btn.sm{padding:3px 9px;font-size:11px}.okr-th{cursor:pointer;user-select:none}.okr-th:hover,.okr-th.on{color:#8B3A42}.okr-ar2{font-size:9px}.okr-lkc{white-space:nowrap}.okr-lnk{color:#8B3A42;font-weight:700;text-decoration:none;border:1px solid #C99AA0;border-radius:6px;padding:2px 8px;font-size:12px}.okr-lnk:hover{background:#EBD9DB}.okr-t th{text-align:left;font-size:11px;color:#8A7A78;padding:6px 8px;border-bottom:1px solid #EADDE0;white-space:nowrap}.okr-t td{padding:7px 8px;border-top:1px solid #F0E6E7;vertical-align:top}.okr-t small{color:#8A7A78;font-size:11px}.okr-lk{cursor:pointer}.okr-lk:hover td{background:#FBF6F2}' +
    '.okr-dot{display:inline-block;width:11px;height:11px;border-radius:50%;background:#C9822B}.okr-dot.n1{background:#C9822B}.okr-dot.n2{background:#D9704A}.okr-dot.n3{background:#B23A48}' +
    '.okr-fil{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.okr-fil input{min-width:260px}' +
    '.okr-grp{background:#fff;border:1px solid #EADDE0;border-radius:12px;margin-bottom:14px;overflow:hidden}.okr-gh{color:#fff;font-weight:700;font-size:13px;padding:8px 14px}.okr-gh span{background:#fff;color:#3A2A2E;border-radius:10px;padding:1px 9px;margin-left:6px;font-size:12px}.okr-grp .okr-t{table-layout:fixed}.okr-ev{font-size:11.5px;word-break:break-word}' +
    '.okr-chip{display:inline-block;padding:2px 9px;border-radius:10px;font-size:11px;font-weight:700}.okr-ic{border:1px solid #EADDE0;background:#fff;color:#8B3A42;border-radius:7px;width:28px;height:28px;cursor:pointer;font-size:14px}.okr-ic:hover{border-color:#8B3A42}' +
    '.okr-fcs{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0}.okr-fc{width:280px;cursor:pointer;padding:12px 14px}.okr-fc.on{outline:2px solid #8B3A42}.okr-fc b{display:block;color:#5E2A30}.okr-fc small,.okr-fc span{display:block;font-size:12px;color:#8A7A78;margin-top:3px}' +
    '.okr-ov{position:fixed;inset:0;background:rgba(58,42,46,.5);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px}.okr-md{background:#fff;border-radius:14px;width:560px;max-width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;font-family:Montserrat,sans-serif;color:#3A2A2E}.okr-mh{background:#5E2A30;color:#fff;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;font-family:"Montserrat Alternates",Montserrat,sans-serif}.okr-x{background:none;border:0;color:#fff;font-size:22px;cursor:pointer}.okr-mb{padding:14px 16px;overflow-y:auto;font-size:13px}.okr-md select,.okr-md input,.okr-md textarea{font:inherit;font-size:13px;padding:6px 9px;border:1px solid #C99AA0;border-radius:6px;width:100%;background:#fff}.okr-f{display:block;margin-bottom:10px}.okr-f span{display:block;font-size:11px;font-weight:700;color:#8A7A78;margin-bottom:3px;text-transform:uppercase;letter-spacing:.3px}.okr-mf{display:flex;gap:8px;padding:12px 16px;border-top:1px solid #EADDE0}' +
    '.okr-hero{display:grid;grid-template-columns:minmax(300px,1.1fr) minmax(300px,1.4fr) minmax(250px,1fr);gap:10px;margin-bottom:6px}.okr-hc{background:#fff;border:1px solid #EADDE0;border-radius:14px;padding:14px 16px}.okr-ring{display:flex;gap:14px;align-items:center}.okr-ring b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;color:#5E2A30;font-size:15px;margin-bottom:4px}.okr-ring span{display:block;font-size:11.5px;color:#8A7A78;margin-top:3px}' +
    '.okr-nums{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 8px;align-content:center}.okr-nums b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:28px;line-height:1.1}.okr-nums b small{font-size:13px;color:#8A7A78;font-weight:400}.okr-nums span{font-size:11.5px;color:#8A7A78}' +
    '.okr-don{display:flex;gap:10px;align-items:center}.okr-leg span{display:block;font-size:12px;margin:3px 0}.okr-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}' +
    '.okr-inds2{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}.okr-ic2{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:12px 14px;cursor:pointer}.okr-ic2:hover{box-shadow:0 2px 8px rgba(94,42,48,.18)}.okr-t2{display:block;font-size:11.5px;color:#8A7A78;line-height:1.3;min-height:30px}.okr-ic2 b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:24px;color:#5E2A30;margin:2px 0}.okr-ic2 small{display:block;font-size:11px;color:#8A7A78}.okr-ic2 em{font-style:normal;font-size:11.5px;font-weight:700}' +
    '.okr-bul{position:relative;height:10px;background:#EBD9DB;border-radius:6px;margin:7px 0 4px}.okr-bul i{display:block;height:100%;border-radius:6px}.okr-bul u{position:absolute;top:-3px;bottom:-3px;width:3px;background:#3A2A2E;border-radius:2px;text-decoration:none}' +
    '.okr-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.okr-pad{padding:12px 14px}.okr-ar{margin-bottom:12px}.okr-ar>div:first-child{display:flex;justify-content:space-between;font-size:13px}.okr-ar>div:first-child span{font-weight:700;color:#8B3A42}.okr-ar small{color:#8A7A78;font-size:11px}.okr-stack.sm{height:8px;margin:4px 0 3px}' +
    '.okr-sem{display:inline-block;width:16px;height:16px;border-radius:50%}' +
    '.okr-evo{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap}.okr-ev1{width:150px;text-align:center}.okr-col{height:130px;background:#F5EFEA;border-radius:8px;display:flex;align-items:flex-end;overflow:hidden}.okr-col i{display:block;width:100%;background:#C99AA0}.okr-ev1.hoje .okr-col i{background:#8B3A42}.okr-ev1 b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:20px;color:#5E2A30;margin-top:4px}.okr-ev1 span{display:block;font-size:12px;font-weight:600}.okr-ev1 small{display:block;font-size:10.5px;color:#8A7A78}' +
    '@media(max-width:900px){.okr-hero,.okr-two{grid-template-columns:1fr}}' +
    '@media(max-width:700px){.okr-ind{width:100%}.okr-fil input{min-width:0;width:100%}}';

  function css() { if (document.getElementById('okr-css')) return; var s = document.createElement('style'); s.id = 'okr-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- API pública ---------- */
  window.OkrModule = {
    mount: async function (host) {
      css(); S.host = host; ligar(host);
      host.innerHTML = '<div class="okr"><p class="okr-mut">Carregando OKR...</p></div>';
      try { await carregar(); S.msg = ''; } catch (e) { S.msg = 'Não foi possível carregar: ' + e.message; }
      render();
    },
    refresh: async function () { if (!S.host || S.edit) return; try { await carregar(); } catch (e) { } render(); }
  };
})();
