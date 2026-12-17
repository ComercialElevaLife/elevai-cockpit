/* campanhas-module.js — tela de Campanhas do SIGE-novasreceitas (10/11/2026, Léo)
   "Sala de espera" da prospecção (LinkedIn etc.): gere contatos, calcula o lead scoring (nota 0–100) e,
   por botão, promove o contato qualificado ao Kanban como LEAD (Fonte LinkedIn). Regras: manual.html, seção 7.
   Dados: lista própria /api/campanhas (Campanhas_Comercial). Só LÊ empresas/contatos/leads; escreve em leads e
   contatos apenas ao promover. Carregado sob demanda pelo index.html (mesmo padrão do módulo Propostas). */
(function () {
  'use strict';

  var ESTADOS = ['Na fila', 'Convite enviado', 'Conectado', 'Em conversa', 'Qualificado', 'Sem fit', 'Não contatar'];
  var PASSOS = ['', 'Agradecimento', 'Follow-up', 'Encerramento'];
  /* tipos de interação registrados no histórico do contato (coluna historicoJson) */
  var TIPOS = ['Convite enviado', 'Aceite', 'Agradecimento', 'Retomada', 'Follow-up', 'Encerramento', 'Material enviado', 'Resposta recebida', 'Interação', 'Observação'];
  var SAIDAS = ['Convite enviado', 'Agradecimento', 'Retomada', 'Follow-up', 'Encerramento', 'Material enviado']; /* mensagens/ações enviadas por nós */
  /* ordem dos materiais ricos por público (decisão do Léo, 10/11/2026); intervalo mínimo de 15 dias corridos entre materiais */
  var MATERIAIS = { med: ['Radar de Saúde', 'E-book NR-1', 'Carrossel AEP/AET'], sst: ['Carrossel AEP/AET', 'E-book NR-1', 'Radar de Saúde'], rh: ['E-book NR-1', 'Carrossel AEP/AET', 'Radar de Saúde'] };
  /* 10/11/2026 (Léo): o tipo da resposta decide o peso. Só "dor/necessidade declarada" pontua cheio e promove ao Kanban;
     pedido de orçamento ou de material pesa pouco e resposta subjetiva/cortesia não pontua (nenhum dos três promove sozinho). */
  var TR_DOR = 'Dor/necessidade declarada';
  var TRESP = [TR_DOR, 'Pedido de orçamento', 'Pedido de material', 'Resposta subjetiva (sem dor)'];
  var TRESP_PTS = {}; TRESP_PTS[TR_DOR] = 30; TRESP_PTS['Pedido de orçamento'] = 8; TRESP_PTS['Pedido de material'] = 5; TRESP_PTS['Resposta subjetiva (sem dor)'] = 0;
  var NOTA_MIN = 60;
/* 04/12/2026 (Léo): duas contas de LinkedIn em operação (Léo e Rafael). Cada contato pertence a uma conta (coluna contaLinkedin);
   vazia = Léo, ou Rafael quando a campanha antiga traz "(Rafael)" no nome. O limite de convites vale POR CONTA. */
var CONTAS = ['Léo', 'Rafael'];
function contaDe(it) { var c = String((it && it.contaLinkedin) || '').trim(); if (c) return c; return /\(rafael\)/i.test((it && it.campanha) || '') ? 'Rafael' : 'Léo'; }
var EU = ''; /* conta do usuário logado (pelo e-mail do login): leonardo = Léo, rafael = Rafael; outro = vazio */
try { fetch('/.auth/me').then(function (r) { return r.json(); }).then(function (j) { var e = String(((j && j.clientPrincipal) || {}).userDetails || '').toLowerCase(); EU = e.indexOf('rafael') === 0 ? 'Rafael' : e.indexOf('leonardo') === 0 ? 'Léo' : ''; if (S.host) render(); }).catch(function () { }); } catch (e) { }
function envioHoje(linhas) { var cs = S.f.conta ? [S.f.conta] : CONTAS.concat(linhas.map(function (x) { return contaDe(x.it); })).filter(function (v, i, a) { return a.indexOf(v) === i; }); var env = 0, fila = 0, det = []; cs.forEach(function (c) { var n = linhas.filter(function (x) { return contaDe(x.it) === c && (x.it.estado || 'Na fila') === 'Na fila' && qualOk(x.c.qual); }).length; fila += n; env += Math.min(n, LIMITE_DIA); det.push(c + ' ' + Math.min(n, LIMITE_DIA) + ' de ' + n); }); return { env: env, fila: fila, det: det.join(' · ') }; }
  var LIMITE_DIA = 20; /* convites por dia útil (decisão do Léo, 10/11/2026; sem sáb, dom e feriados nacionais) */
  /* feriados nacionais (AAAA-MM-DD) usados no cálculo de dias úteis */
  var FERIADOS = ['2026-11-15', '2026-11-20', '2026-12-25', '2027-01-01', '2027-03-26', '2027-04-21', '2027-05-01', '2027-09-07', '2027-10-12', '2027-11-02', '2027-11-15', '2027-11-20', '2027-12-25'];
  var S = { itens: [], empresas: [], contatos: [], leads: [], host: null, aba: 'op', f: { conta: '', q: '', campanha: '', estado: '', acao: '', qual: '', ord: '', cs: '', cd: 'asc', col: {} }, msg: '' };

  var QUALS = [['TARGET', 'TARGET'], ['ICP A', 'ICP A'], ['FORA', 'Fora do critério'], ['SEM EMPRESA', 'Sem empresa']];
  var QORD = ['TARGET', 'ICP A', 'FORA', 'SEM EMPRESA'];
  var ORDS = [['prox', 'Próxima ação (mais urgente)'], ['qual', 'Qualificação da empresa'], ['empresa', 'Empresa (A–Z)'], ['nome', 'Nome (A–Z)'], ['estado', 'Estado do funil'], ['conv', 'Convite mais recente']];

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); } /* data LOCAL (não UTC) */
  function hoje() { return ymd(new Date()); }
  function dt(s) { return new Date(String(s).slice(0, 10) + 'T12:00:00'); }
  function addDias(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function addDU(s, n) { var d = dt(s), k = 0; while (k < n) { d.setDate(d.getDate() + 1); var w = d.getDay(); if (w !== 0 && w !== 6 && FERIADOS.indexOf(ymd(d)) < 0) k++; } return ymd(d); } /* dias úteis (sem sáb, dom e feriados nacionais) */
  function difDias(a, b) { return Math.round((dt(a) - dt(b)) / 86400000); } /* a - b em dias */
  function br(s) { return s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) : ''; }

  async function api(url, opt) {
    var r = await fetch(url, Object.assign({ cache: 'no-store' }, opt || {}));
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  function jpost(url, method, body) { return api(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }

  /* ---------- regras (lead scoring e bloqueios) ---------- */
  function empresaDe(it) {
    var id = String(it.empresaId || '');
    var e = id ? S.empresas.find(function (x) { return String(x.__id) === id; }) : null;
    if (e) return e;
    var n = norm(it.empresaNome); if (!n) return null;
    return S.empresas.find(function (x) { return [x.cliente, x.razaoSocial, x.nomeFantasia].some(function (v) { return norm(v) === n; }); }) || null;
  }
  function leadsDaEmpresa(it, emp) {
    var id = emp ? String(emp.__id) : String(it.empresaId || '');
    var nomes = emp ? [emp.cliente, emp.razaoSocial, emp.nomeFantasia].map(norm).filter(Boolean) : [norm(it.empresaNome)];
    return S.leads.filter(function (l) {
      if (l.lixeiraEm) return false;
      return (id && String(l.empresaId || '') === id) || (nomes.indexOf(norm(l.cliente)) > -1);
    });
  }
  /* REGRA DE OURO (10/11/2026, Léo): só entra na campanha contato de empresa TARGET ou ICP A.
     TARGET = empresas.target 'TARGET' no SIGE, ou empresaTag gravada a partir da lista TARGET_RP; ICP A = icpA SIM, empresaTag 'ICP A' ou lead com icp A na empresa. */
  function qualif(it) {
    var emp = empresaDe(it), tg = emp ? '' : String(it.empresaTag || '').toUpperCase(); /* regra 17/11/2026: com empresa cadastrada, a etiqueta do contato nao vale; so a classificacao da empresa */ /* classe da empresa (coluna 'classe' do cadastro) manda; o contato nao guarda copia */ var cl = emp ? String(emp.classe || '').toUpperCase().replace(/\s+/g, ' ').trim() : ''; if (cl === 'TARGET' || cl === 'ICP A') return cl; if (cl === 'FORA' || /^ICP [BCD]$/.test(cl)) return 'FORA';
    if (tg === 'TARGET' || tg === 'ICP A' || tg === 'FORA') return tg; /* classificação gravada (headcount, multisites e SESMT) vale mais que os campos antigos */
    if (emp && String(emp.target || '').toUpperCase() === 'TARGET') return 'TARGET';
    if (tg === 'TARGET') return 'TARGET';
    if ((!emp && it.icpA === 'SIM') || tg === 'ICP A') return 'ICP A';
    if (!emp && !it.empresaNome) return 'SEM EMPRESA';
    if (leadsDaEmpresa(it, emp).some(function (l) { return String(l.icp || '').toUpperCase() === 'A'; })) return 'ICP A';
    return 'FORA';
  }
  function qualOk(q) { return q === 'TARGET' || q === 'ICP A'; }
  function pontosCargo(cargo) {
    var t = norm(cargo); if (!t) return 0;
    if (!/(medic|sst|seguranca|ehs|saude|\brh\b|recursos humanos|pessoas|gente|ergonom|fisioterap|enfermag|qualidade de vida|beneficio)/.test(t)) return 0;
    return /(analista|tecnic|assistente|auxiliar|estagi)/.test(t) ? 10 : 20;
  }
  function calc(it) {
    var emp = empresaDe(it);
    var qual = qualif(it);
    var fitEmp = qualOk(qual) ? 25 : 0;
    var fitCargo = pontosCargo(it.cargo);
    var fitSetor = qualOk(qual) ? 15 : 0;
    var aceitou = !!(it.dataAceite || ['Conectado', 'Em conversa', 'Qualificado'].indexOf(it.estado) > -1) ? 10 : 0;
    var tr = it.tipoResposta || '';
    var resp = (it.respondeu === 'SIM' || tr) ? (TRESP_PTS[tr] || 0) : 0;
    var inter = 0; /* "pediu conversa/material" deixou de pontuar à parte: entra pelo tipo da resposta */
    var fit = fitEmp + fitCargo + fitSetor, eng = aceitou + resp + inter;
    var bloqueio = '', aviso = '';
    var ls = leadsDaEmpresa(it, emp).filter(function (l) { return l.inativo !== 'SIM'; });
    if (it.estado === 'Não contatar') bloqueio = 'Marcado como não contatar.';
    else if (ls.some(function (l) { return l.status === 'EM NEGOCIAÇÃO'; })) bloqueio = 'Empresa em negociação: sem abordagem fria; alinhar com o consultor responsável.';
    else if (ls.some(function (l) { return l.status === 'VENDIDA' && String(l.dataVenda || l.dt || '').slice(0, 4) === '2026'; })) bloqueio = 'Cliente com venda em 2026: sem abordagem fria; alinhar com o consultor responsável.';
    if (!bloqueio) {
      var hist = ls.filter(function (l) { return ['PAUSADA', 'PERDIDA', 'REATIVAR'].indexOf(l.status) > -1; });
      var ativ = ls.filter(function (l) { return ['LEAD', 'OPORTUNIDADE'].indexOf(l.status) > -1; });
      if (hist.length) aviso = 'Histórico no SIGE: ' + hist.map(function (l) { return l.status + (l.serv && l.serv !== 'NA' ? ' (' + l.serv + ')' : ''); }).join(', ') + '.';
      if (ativ.length) aviso = (aviso ? aviso + ' ' : '') + 'Já existe ' + ativ.length + ' lead/oportunidade ativa nesta empresa.';
    }
    var total = fit + eng, motivo = '';
    var partes = [];
    if (fitEmp) partes.push('empresa TARGET/ICP A'); if (fitCargo) partes.push('cargo ' + (fitCargo === 20 ? 'decisor' : 'técnico'));
    if (fitSetor) partes.push('setor/porte'); if (aceitou) partes.push('aceitou'); if (resp) partes.push(tr.toLowerCase());
    motivo = partes.join(' + ');
    var razao = '';
    if (it.estado === 'Qualificado') razao = 'Já promovido.';
    else if (bloqueio) razao = bloqueio;
    else if (!qualOk(qual)) razao = 'Fora do critério (Regra de Ouro): só empresas TARGET ou ICP A entram na campanha.';
    else if (it.respondeu !== 'SIM') razao = 'Falta resposta registrada.';
    else if (!tr) razao = 'Classifique o tipo da resposta (dor/necessidade, orçamento, material ou subjetiva).';
    else if (tr !== TR_DOR) razao = 'Resposta sem dor/necessidade declarada (' + tr.toLowerCase() + '): peso menor e não promove; levantar a dor antes.';
    else if (total < NOTA_MIN) razao = 'Nota abaixo de ' + NOTA_MIN + '.';
    return { emp: emp, qual: qual, fit: fit, eng: eng, total: total, bloqueio: bloqueio, aviso: aviso, motivo: motivo, razao: razao, ok: !razao };
  }

  /* ---------- histórico de interações e próxima ação (regras do playbook) ---------- */
  /* historicoJson = lista de {ts, tipo, texto, por}. Contatos antigos, sem histórico, ganham eventos derivados de dataConvite/dataAceite. */
  function eventos(it) {
    var ev = [];
    try { var a = JSON.parse(it.historicoJson || '[]'); if (Array.isArray(a)) ev = a.filter(function (e) { return e && e.ts && e.tipo; }); } catch (e) { }
    var tem = function (t) { return ev.some(function (e) { return e.tipo === t; }); };
    if (it.dataConvite && !tem('Convite enviado')) ev.push({ ts: it.dataConvite, tipo: 'Convite enviado', texto: '', por: '', derivado: 1 });
    if (it.dataAceite && !tem('Aceite')) ev.push({ ts: it.dataAceite, tipo: 'Aceite', texto: '', por: '', derivado: 1 });
    return ev.sort(function (a, b) { return String(a.ts).localeCompare(String(b.ts)); });
  }
  function publico(it) {
    var t = norm((it.listaOrigem || '') + ' ' + (it.campanha || ''));
    if (/medic|\bmed\b/.test(t) && !/nao med/.test(t)) return 'med';
    if (/sst|seguranca|ehs|nao med/.test(t)) return 'sst';
    var c = norm(it.cargo || '');
    if (/medic/.test(c)) return 'med';
    if (/seguranca|ehs|sst|\bshe\b|enfermag/.test(c)) return 'sst';
    return 'rh';
  }
  function ultima(it) { var ev = eventos(it); return ev.length ? ev[ev.length - 1] : null; }
  /* Próxima ação: { txt, data, nivel } — nivel: bad (vencida), warn (hoje), ok (futura), '' (sem prazo) */
  function proxima(it) {
    var est = it.estado || 'Na fila', h = hoje(), ev = eventos(it), r = null;
    var ult = function (ts) { for (var i = ev.length - 1; i >= 0; i--) if (ts.indexOf(ev[i].tipo) > -1) return ev[i]; return null; };
    if (est === 'Qualificado') return { txt: 'No Kanban', data: '', nivel: '' };
    if (est === 'Sem fit' || est === 'Não contatar') return { txt: 'Encerrado', data: '', nivel: '' };
    if (['Na fila', 'Convite enviado', 'Conectado'].indexOf(est) > -1 && it.respondeu !== 'SIM' && !qualOk(qualif(it))) return { txt: 'Fora do critério (Regra de Ouro): sem abordagem' + (est === 'Convite enviado' ? '; avaliar retirar o convite' : ''), data: '', nivel: '' };
    if (est === 'Em conversa' || it.respondeu === 'SIM') r = { txt: it.respondeu === 'SIM' && !it.tipoResposta ? 'Ler a resposta, classificar o tipo (dor, orçamento, material ou subjetiva) e avisar o Léo' : (it.respondeu === 'SIM' && it.tipoResposta !== TR_DOR ? 'Resposta sem dor declarada: avisar o Léo e levantar a dor/necessidade' : 'Ler a resposta e avisar o Léo'), data: h };
    else if (est === 'Na fila') r = { txt: 'Enviar convite sem nota', data: h };
    else if (est === 'Convite enviado') {
      var c = ult(['Convite enviado']); var base = c ? String(c.ts).slice(0, 10) : (it.dataConvite || '');
      r = base ? { txt: 'Aguardar aceite (retirar o convite se passar de 30 dias)', data: addDias(base, 30) } : { txt: 'Aguardar aceite', data: '' };
    } else if (est === 'Conectado') {
      /* 17/12/2026 (Léo): parte da rotina grava o agradecimento como "Mensagem enviada"; sem isto a tela sugeria agradecer de novo */
      var msg = ult(['Agradecimento', 'Retomada']) || ult(['Mensagem enviada', 'Mensagem']);
      if (!msg) { var ac = ult(['Aceite']); var d0 = ac ? String(ac.ts).slice(0, 10) : (it.dataAceite || ''); if (!d0) r = { txt: 'Enviar agradecimento', data: h }; else { var ini = addDU(d0, 1), fim = addDU(d0, 2); r = h > fim ? { txt: 'Janela do agradecimento vencida (24h a 48h terminou em ' + br(fim) + '): enviar hoje', data: fim } : { txt: 'Enviar agradecimento (janela de ' + br(ini) + ' a ' + br(fim) + ', 24h a 48h após o aceite)', data: ini }; } }
      else {
        var base0 = String(msg.ts).slice(0, 10), fu = ult(['Follow-up']), enc = ult(['Encerramento']), mat = ev.filter(function (e) { return e.tipo === 'Material enviado'; });
        if (mat.length) {
          var seq = MATERIAIS[publico(it)], prox = seq[mat.length];
          r = prox ? { txt: 'Nutrição: enviar ' + prox, data: addDias(String(mat[mat.length - 1].ts).slice(0, 10), 15) } : { txt: 'Sequência de materiais concluída', data: '' };
        } else if (enc) { r = { txt: 'Nutrição: enviar ' + MATERIAIS[publico(it)][0], data: addDias(String(enc.ts).slice(0, 10), 15) }; }
        else if (!fu) r = { txt: 'Follow-up (uma pergunta curta, sem oferta)', data: addDU(base0, 7) };
        else r = { txt: 'Encerramento (mensagem breve, sem cobrança)', data: addDU(base0, 10) };
      }
    }
    if (!r) return { txt: '—', data: '', nivel: '' };
    r.nivel = !r.data ? '' : (r.data < h ? 'bad' : (r.data === h ? 'warn' : 'ok'));
    return r;
  }
  function acaoPrazo(p) { return p.data && p.data <= hoje(); }

  /* registra uma interação: grava no histórico e atualiza os campos que ela implica (estado, datas, passo, resposta) */
  function aplicaEvento(it, tipo, data, texto) {
    var ev = eventos(it).filter(function (e) { return !e.derivado; });
    ev.push({ ts: data, tipo: tipo, texto: texto || '', por: (window.__heu || window.__meEmail || '') });
    var c = { historicoJson: JSON.stringify(ev), alteradoEm: new Date().toISOString() };
    if (tipo === 'Convite enviado') { if (!it.dataConvite) c.dataConvite = data; if ((it.estado || 'Na fila') === 'Na fila') c.estado = 'Convite enviado'; }
    if (tipo === 'Aceite') { if (!it.dataAceite) c.dataAceite = data; if (['Na fila', 'Convite enviado'].indexOf(it.estado || 'Na fila') > -1) c.estado = 'Conectado'; }
    if (tipo === 'Agradecimento' || tipo === 'Follow-up' || tipo === 'Encerramento') c.passo = tipo;
    if (tipo === 'Retomada') c.passo = 'Retomada';
    if (tipo === 'Material enviado') c.passo = 'Material: ' + (texto || '');
    if (tipo === 'Resposta recebida') { c.respondeu = 'SIM'; if (texto) c.resumoResposta = texto; if (['Conectado', 'Convite enviado', 'Na fila'].indexOf(it.estado || 'Na fila') > -1) c.estado = 'Em conversa'; }
    return c;
  }

  /* ---------- carga ---------- */
  async function carregar() {
    var rs = await Promise.all(['/api/campanhas', '/api/empresas', '/api/contatos', '/api/leads'].map(function (u) { return api(u).then(function (j) { return j.items || []; }).catch(function (e) { if (u === '/api/campanhas') throw e; return []; }); }));
    S.itens = rs[0]; S.empresas = rs[1]; S.contatos = rs[2]; S.leads = rs[3];
  }

  /* ---------- filtros do menu lateral (17/12/2026, Léo) ----------
     Empresa, ICP, Período e Consultor valem direto para o contato (consultor = dono da conta: Léo = LS, Rafael = RP).
     Unidade, Serviço, Tipo, Categoria e Proposta valem pelos cards do CRM da empresa do contato. */
  function FM() { try { return (window.sigeFiltros && window.sigeFiltros()) || {}; } catch (e) { return {}; } }
  function fmN(s) { return norm(s).replace(/[.,]/g, ''); }
  function fmData(d) { var f = FM(); if (!f.de && !f.ate) return true; d = String(d || '').slice(0, 10); if (!/^\d{4}-/.test(d)) return false; return (!f.de || d >= f.de) && (!f.ate || d <= f.ate); }
  function fmPeriodo(it) { var f = FM(); if (!f.de && !f.ate) return true; var ev = eventos(it).filter(function (e) { return /^\d{4}-/.test(String(e.ts)); }); if (ev.length) return ev.some(function (e) { return fmData(e.ts); }); return !it.alteradoEm || fmData(it.alteradoEm); }
  function fmEmpresa(e) { var f = FM(); if (f.cliente && fmN(e.cliente) !== fmN(f.cliente)) return false; if (f.icp && classeEf(e) !== 'ICP ' + f.icp && !leadsDaEmpresa({ empresaId: e.__id, empresaNome: e.cliente }, e).some(function (l) { return l.icp === f.icp; })) return false; return true; }
  function fmDims(it) {
    var f = FM(), emp = empresaDe(it);
    if (f.cliente && fmN((emp && emp.cliente) || '') !== fmN(f.cliente) && fmN(it.empresaNome) !== fmN(f.cliente)) return false;
    if (f.cons && f.cons.length && f.cons.indexOf(contaDe(it) === 'Rafael' ? 'RP' : 'LS') < 0) return false;
    var porCard = f.unidade || (f.serv && f.serv.length) || f.tipo || f.tc || f.prop;
    if (porCard || f.icp) {
      var cards = leadsDaEmpresa(it, emp).filter(function (l) { return l.inativo !== 'SIM'; });
      if (porCard && !cards.some(function (l) { return (!f.unidade || l.unidade === f.unidade) && (!(f.serv && f.serv.length) || f.serv.indexOf(l.serv) > -1) && (!f.tipo || l.tipo === f.tipo) && (!f.tc || l.tc === f.tc) && (!f.prop || l.prop === f.prop); })) return false;
      if (f.icp && !(emp && classeEf(emp) === 'ICP ' + f.icp) && !cards.some(function (l) { return l.icp === f.icp; })) return false;
    }
    return true;
  }
  function fmOk(it) { return fmDims(it) && fmPeriodo(it); }
  function fmTexto() {
    var f = FM(), t = [], d = function (s) { return String(s).split('-').reverse().join('/'); };
    if ((f.mes || f.semana || f.preset === '90' || f.preset === 'custom') && (f.de || f.ate)) t.push('período ' + d(f.de) + ' a ' + d(f.ate));
    else if (f.ano && f.ano !== 'todos' && f.preset !== 'all') t.push('ano ' + f.ano);
    if (f.cliente) t.push('empresa ' + f.cliente); if (f.unidade) t.push('unidade ' + f.unidade);
    if (f.serv && f.serv.length) t.push('serviço ' + f.serv.join(', ')); if (f.icp) t.push('ICP ' + f.icp);
    if (f.tc) t.push('categoria ' + f.tc); if (f.prop) t.push('proposta ' + f.prop); if (f.tipo) t.push(f.tipo === 'P' ? 'pontual' : 'recorrente');
    if (f.cons && f.cons.length) t.push('consultor ' + f.cons.join(', '));
    return t.join(' · ');
  }

  /* ---------- indicadores (aba KPI) ---------- */
  function pct(a, b) { return b ? Math.round(a * 100 / b) + '%' : '—'; }
  function grupo(linhas, chaveFn) {
    var g = {};
    linhas.forEach(function (x) { var k = chaveFn(x.it) || '(sem informação)'; (g[k] = g[k] || []).push(x); });
    return Object.keys(g).sort().map(function (k) {
      var l = g[k], n = l.length;
      var abord = l.filter(function (x) { return (x.it.estado || 'Na fila') !== 'Na fila'; }).length;
      var conec = l.filter(function (x) { return ['Conectado', 'Em conversa', 'Qualificado'].indexOf(x.it.estado) > -1; }).length;
      var resp = l.filter(function (x) { return x.it.respondeu === 'SIM'; }).length;
      var qual = l.filter(function (x) { return x.it.estado === 'Qualificado'; }).length;
      var nota = Math.round(l.reduce(function (s, x) { return s + x.c.total; }, 0) / n);
      return '<tr><td><b>' + esc(k) + '</b></td><td>' + n + '</td><td>' + abord + '</td><td>' + conec + '</td><td>' + resp + '</td><td>' + qual + '</td><td>' + nota + '</td></tr>';
    }).join('');
  }
  /* 17/12/2026 (Léo): Dashboard de apresentação. Os totais de atividade (convites, mensagens, curtidas, comentários) consideram TODOS os contatos,
     inclusive lixeira e inativos (a ação aconteceu); funil, taxa de aceite e pendências consideram só os contatos ativos. */
  var MSG_TIPOS = ['Agradecimento', 'Mensagem enviada', 'Mensagem', 'Retomada', 'Follow-up', 'Encerramento', 'Material enviado'];
  function diasMsg(ev) { var d = {}; ev.forEach(function (e) { if (MSG_TIPOS.indexOf(e.tipo) > -1) d[String(e.ts).slice(0, 10)] = e; }); return d; } /* 1 mensagem por contato por dia */
  function statsConta(conta) {
    var r = { base: 0, convites: 0, aceitos: 0, pendentes: 0, retirados: 0, semDesfecho: 0, msgs: 0, resp: 0, curtidas: 0, comentarios: 0 };
    S.itens.forEach(function (it) {
      if (conta && contaDe(it) !== conta) return;
      if (!fmDims(it)) return;
      var ev = eventos(it), ativo = !kbInat(it);
      var tem = function (t) { return ev.some(function (e) { return e.tipo === t; }); };
      if (ativo && fmPeriodo(it)) { r.base++; if (it.respondeu === 'SIM') r.resp++; }
      var env = ev.find(function (e) { return e.tipo === 'Convite enviado'; }) || ev.find(function (e) { return e.tipo === 'Convite' && !/^convite retirado/i.test(e.texto || ''); }) || ev.find(function (e) { return e.tipo === 'Convite'; });
      var dtConv = String(it.dataConvite || (env && env.ts) || '');
      if ((it.dataConvite || it.estado === 'Convite enviado' || tem('Convite enviado') || tem('Convite')) && (!/^\d{4}-/.test(dtConv) || fmData(dtConv))) {
        r.convites++;
        if (it.estado === 'Convite enviado') r.pendentes++;
        else if (it.dataAceite || tem('Aceite') || ['Conectado', 'Em conversa', 'Qualificado'].indexOf(it.estado) > -1) r.aceitos++;
        else if (tem('Convite retirado') || ev.some(function (e) { return e.tipo === 'Convite' && /^convite retirado/i.test(e.texto || ''); })) r.retirados++;
        else r.semDesfecho++;
      }
      var noPeriodo = ev.filter(function (e) { return fmData(e.ts); });
      r.msgs += Object.keys(diasMsg(noPeriodo)).length;
      noPeriodo.forEach(function (e) {
        if (e.tipo !== 'Interação') return;
        var t = e.texto || '';
        if (/^coment/i.test(t)) r.comentarios++;
        else if (/rea[cç][aã]o|curti|gostei/i.test(t)) { var m = t.match(/(\d+) posts/i); r.curtidas += m ? Number(m[1]) : 1; } /* "Curtiu 2 posts" conta 2 */
      });
    });
    return r;
  }
  function alvos(linhas) {
    var alvo = {}, total = 0, alc = {}, aConf = 0;
    S.empresas.forEach(function (e) { if (classeEf(e) === 'TARGET' && fmEmpresa(e)) { alvo[String(e.__id)] = 1; total++; if (classeConf(e) !== 'confirmada') aConf++; } });
    linhas.forEach(function (x) { var e = x.c.emp; if (e && alvo[String(e.__id)]) alc[String(e.__id)] = 1; });
    return { total: total, alc: Object.keys(alc).length, aConf: aConf };
  }
  function htmlKpi(linhas) {
    var h = hoje(), n = linhas.length;
    var abord = linhas.filter(function (x) { return (x.it.estado || 'Na fila') !== 'Na fila'; }).length;
    var conec = linhas.filter(function (x) { return ['Conectado', 'Em conversa', 'Qualificado'].indexOf(x.it.estado) > -1; }).length;
    var resp = linhas.filter(function (x) { return x.it.respondeu === 'SIM'; }).length;
    var inte = linhas.filter(function (x) { return x.it.interesse === 'SIM'; }).length;
    var qual = linhas.filter(function (x) { return x.it.estado === 'Qualificado'; }).length;
    /* convites e aceites (só quem passou pelo convite): taxa e tempo até o aceite */
    var evs = []; linhas.forEach(function (x) { eventos(x.it).forEach(function (e) { if (fmData(e.ts)) evs.push({ t: e.tipo, d: String(e.ts).slice(0, 10), it: x.it }); }); });
    var msgs = []; linhas.forEach(function (x) { var d = diasMsg(eventos(x.it).filter(function (e) { return fmData(e.ts); })); Object.keys(d).forEach(function (k) { msgs.push({ d: k, texto: d[k].texto || '' }); }); });
    var conv = linhas.filter(function (x) { return !!x.it.dataConvite && (!/^\d{4}-/.test(String(x.it.dataConvite)) || fmData(x.it.dataConvite)); });
    var acei = conv.filter(function (x) { return !!x.it.dataAceite; });
    var dias = acei.map(function (x) { return difDias(x.it.dataAceite, x.it.dataConvite); }).filter(function (d) { return d >= 0; });
    var media = dias.length ? (dias.reduce(function (a, b) { return a + b; }, 0) / dias.length).toFixed(1).replace('.', ',') + ' dias' : '—';
    var convHoje = evs.filter(function (e) { return e.t === 'Convite enviado' && e.d === h; }).length;
    var conv7 = evs.filter(function (e) { return e.t === 'Convite enviado' && difDias(h, e.d) >= 0 && difDias(h, e.d) < 7; }).length;
    var msg7 = msgs.filter(function (m) { return difDias(h, m.d) >= 0 && difDias(h, m.d) < 7; }).length;
    var atr = linhas.filter(function (x) { return x.p.nivel === 'bad'; }).length, hj = linhas.filter(function (x) { return x.p.nivel === 'warn'; }).length;
    var parados = linhas.filter(function (x) { var u = ultima(x.it); return ['Conectado', 'Convite enviado'].indexOf(x.it.estado) > -1 && u && difDias(h, String(u.ts).slice(0, 10)) > 15; }).length;
    var interHoje = evs.filter(function (e) { return e.t === 'Interação' && e.d === h; }).length;
    var inter7 = evs.filter(function (e) { return e.t === 'Interação' && difDias(h, e.d) >= 0 && difDias(h, e.d) < 7; }).length;
    var ab = { A: 0, B: 0 };
    msgs.forEach(function (m) { if (/(vers[aã]o|modelo) B\b/i.test(m.texto)) ab.B++; else if (/(vers[aã]o|modelo) A\b/i.test(m.texto)) ab.A++; });

    var tot = statsConta(S.f.conta), al = alvos(linhas);
    var escopo = S.f.conta ? 'Conta ' + esc(S.f.conta) : 'Contas ' + CONTAS.join(' e ');
    var topo = '<div class="dsh-topo"><div><small>ElevaLife · Novas Receitas</small><h3>Prospecção no LinkedIn</h3><span>' + escopo + ' · posição em ' + br(h) + '/' + h.slice(0, 4) + (fmTexto() ? ' · filtros: ' + esc(fmTexto()) : '') + '</span></div>' +
      '<button class="dsh-btn" data-pres="1">' + (S.pres ? '✕ Sair da apresentação' : '⛶ Apresentar em tela cheia') + '</button></div>';
    function heroi(titulo, valor, perc, rotulo, sub) {
      var w = parseInt(perc, 10) || 0;
      return '<div class="dsh-hero"><span>' + titulo + '</span><div class="dsh-num"><b>' + valor + '</b><u>' + perc + '<em>' + rotulo + '</em></u></div><div class="dsh-bar"><i style="width:' + Math.min(100, w) + '%"></i></div><small>' + sub + '</small></div>';
    }
    /* 17/12/2026 (Léo): percentuais e leitura analítica no topo. Aceite = aceitos ÷ convites enviados (mesma base do quadro por conta). */
    var conecL = linhas.filter(function (x) { return ['Conectado', 'Em conversa', 'Qualificado'].indexOf(x.it.estado) > -1; });
    var comMsg = conecL.filter(function (x) { return Object.keys(diasMsg(eventos(x.it).filter(function (e) { return fmData(e.ts); }))).length > 0; }).length;
    var semMsg = conec - comMsg;
    var herois = '<div class="dsh-heros">' +
      heroi('Empresas-alvo alcançadas', al.alc + ' <i>de ' + al.total + '</i>', pct(al.alc, al.total), 'com contato', al.aConf ? '<mark class="warn">lista em validação</mark>' : (al.total - al.alc) + ' ainda sem contato') +
      heroi('Convites enviados', tot.convites, pct(tot.aceitos, tot.convites), 'aceitos', '<mark class="ok">' + tot.aceitos + ' aceitos · ' + pct(tot.aceitos, tot.convites) + '</mark> <mark class="warn">' + tot.pendentes + ' pendentes · ' + pct(tot.pendentes, tot.convites) + '</mark> <mark>' + tot.retirados + ' retirados · ' + pct(tot.retirados, tot.convites) + '</mark>' + (tot.semDesfecho ? ' <mark>' + tot.semDesfecho + ' sem desfecho · ' + pct(tot.semDesfecho, tot.convites) + '</mark>' : '')) +
      heroi('Mensagens enviadas', tot.msgs, pct(comMsg, conec), 'dos conectados', comMsg + ' de ' + conec + ' conectados já receberam mensagem · ' + msg7 + ' nos últimos 7 dias') +
      heroi('Pessoas que responderam', resp, pct(resp, conec), 'dos conectados', resp + ' de ' + conec + ' conectados') + '</div>';

    var frases = [];
    if (tot.convites) frases.push(['Conexão', '<b>' + pct(tot.aceitos, tot.convites) + '</b> dos convites viraram conexão (' + tot.aceitos + ' de ' + tot.convites + '). ' + tot.retirados + ' (' + pct(tot.retirados, tot.convites) + ') foram retirados sem aceite.']);
    if (conec) frases.push(['Conversa', '<b>' + semMsg + '</b> conectados (' + pct(semMsg, conec) + ') ainda não têm mensagem registrada. Responderam ' + resp + ' (' + pct(resp, conec) + ').']);
    var fTopo = FM();
    if (!fTopo.mes && !fTopo.semana && fTopo.preset !== '90' && fTopo.preset !== 'custom') {
      var jan = function (lista, ini, fim) { return lista.filter(function (e) { var d = difDias(h, e.d); return d >= ini && d <= fim; }).length; };
      var comp = function (lista) { var a = jan(lista, 0, 6), b = jan(lista, 7, 13); return '<b>' + a + '</b>' + (b ? ' (' + (a >= b ? '+' : '−') + Math.abs(Math.round((a - b) * 100 / b)) + '%)' : ''); };
      frases.push(['Últimos 7 dias', 'Convites ' + comp(evs.filter(function (e) { return e.t === 'Convite enviado'; })) + ', mensagens ' + comp(msgs) + ', curtidas e comentários ' + comp(evs.filter(function (e) { return e.t === 'Interação'; })) + ', contra os 7 dias anteriores.']);
    }
    var fups = evs.filter(function (e) { return e.t === 'Follow-up'; }).length;
    frases.push(['Onde agir', '<b>' + atr + '</b> ações com prazo vencido e ' + (fups ? fups + ' follow-ups registrados.' : 'nenhum follow-up registrado.')]);
    if (!S.f.conta) frases.push(['Por conta', 'Aceite: ' + CONTAS.map(function (c) { var s = statsConta(c); return esc(c) + ' <b>' + pct(s.aceitos, s.convites) + '</b>' + (s.pendentes ? ' (' + s.pendentes + ' pendentes)' : ''); }).join(' · ') + '.']);
    var analise = '<div class="dsh-box dsh-analise"><h4>Leitura analítica</h4>' + frases.map(function (f) { return '<p><span>' + f[0] + '</span><q>' + f[1] + '</q></p>'; }).join('') + '</div>';

    var faixa = '<div class="dsh-faixa">' +
      [[pct(tot.aceitos, tot.convites), 'Taxa de aceite', tot.aceitos + ' de ' + tot.convites + ' convites'], [media, 'Tempo até o aceite', 'média'], [tot.curtidas, 'Curtidas e reações', 'em publicações'], [tot.comentarios, 'Comentários', 'publicados']]
        .map(function (c) { return '<div><b>' + c[0] + '</b><span>' + c[1] + '</span><small>' + c[2] + '</small></div>'; }).join('') + '</div>';

    var etapas = [['Na base', n, 'contatos mapeados'], ['Abordados', abord, 'saíram da fila'], ['Conectados', conec, 'na rede'], ['Responderam', resp, 'abriram conversa'], ['Pediram conversa/material', inte, 'interesse declarado'], ['Promovidos ao Kanban', qual, 'viraram lead pelo botão']];
    var funil = etapas.map(function (e, i) {
      var w = n && e[1] ? Math.max(2, Math.round(e[1] * 100 / n)) : 0;
      return '<div class="dsh-fn"><span>' + e[0] + '<small>' + e[2] + '</small></span><div><i style="width:' + w + '%"></i></div><b>' + e[1] + '</b><small>' + (i && etapas[i - 1][1] ? pct(e[1], etapas[i - 1][1]) + ' da etapa anterior' : '') + '</small></div>';
    }).join('');

    var cols = S.f.conta ? [S.f.conta] : CONTAS;
    var st = cols.map(function (c) { return statsConta(c); }); if (!S.f.conta) st.push(tot);
    var metricas = [['Contatos na base', 'base'], ['Convites enviados', 'convites'], ['aceitos', 'aceitos', 1], ['pendentes', 'pendentes', 1], ['retirados (30 dias sem aceite)', 'retirados', 1], ['sem desfecho identificado', 'semDesfecho', 1], ['Mensagens enviadas', 'msgs'], ['Respostas', 'resp'], ['Curtidas e reações', 'curtidas'], ['Comentários', 'comentarios']];
    var porConta = '<table class="dsh-t"><tr><th>Atividade por conta</th>' + cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + (S.f.conta ? '' : '<th>Total</th>') + '</tr>' +
      metricas.map(function (m) { return '<tr' + (m[2] ? ' class="sub"' : '') + '><td>' + m[0] + '</td>' + st.map(function (s) { return '<td>' + s[m[1]] + (m[2] && s.convites ? ' <small class="dsh-pc">' + pct(s[m[1]], s.convites) + '</small>' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';

    var ritmo = [
      [convHoje + ' de ' + (S.f.conta ? LIMITE_DIA : LIMITE_DIA * CONTAS.length), 'convites hoje (limite ' + LIMITE_DIA + ' por dia útil, por conta)'], [conv7, 'convites nos últimos 7 dias (referência ~100/semana)'],
      [interHoje, 'curtidas e comentários hoje'], [inter7, 'curtidas e comentários em 7 dias'], [ab.A + ' A / ' + ab.B + ' B', 'agradecimentos por versão do teste A/B'],
      [atr, 'ações com prazo vencido', atr ? 'bad' : ''], [hj, 'ações para hoje', hj ? 'warn' : ''], [parados, 'sem interação há mais de 15 dias', parados ? 'warn' : '']
    ].map(function (c) { return '<div class="cmp-kpi' + (c[2] ? ' dsh-' + c[2] : '') + '"><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('');
    /* atividade por semana (janelas de 7 dias terminando hoje) */
    var janelas = [[0, 6, 'Últimos 7 dias'], [7, 13, '8 a 14 dias'], [14, 20, '15 a 21 dias'], [21, 27, '22 a 28 dias']];
    var linhasSem = [['Convites enviados', 'Convite enviado'], ['Aceites', 'Aceite'], ['Mensagens enviadas', null], ['Curtidas e comentários', 'Interação'], ['Respostas recebidas', 'Resposta recebida']];
    var ativ = linhasSem.map(function (t) {
      var base = t[1] ? evs.filter(function (e) { return e.t === t[1]; }) : msgs;
      return '<tr><td>' + t[0] + '</td>' + janelas.map(function (j) { return '<td>' + base.filter(function (e) { var d = difDias(h, e.d); return d >= j[0] && d <= j[1]; }).length + '</td>'; }).join('') + '</tr>';
    }).join('');
    var cab = '<tr><th>Grupo</th><th>Contatos</th><th>Abordados</th><th>Conectados</th><th>Responderam</th><th>Promovidos</th><th>Nota média</th></tr>';
    var detalhe = '<details class="dsh-det"' + (S.det ? ' open' : '') + '><summary data-det="1">Detalhe por campanha e lista de origem</summary>' +
      (S.f.conta ? '' : '<div class="cmp-card"><table>' + cab.replace('Grupo', 'Conta do LinkedIn') + grupo(linhas, function (i) { return contaDe(i); }) + '</table></div>') +
      '<div class="cmp-card"><table>' + cab.replace('Grupo', 'Campanha') + grupo(linhas, function (i) { return i.campanha; }) + '</table></div>' +
      '<div class="cmp-card"><table>' + cab.replace('Grupo', 'Lista de origem') + grupo(linhas, function (i) { return i.listaOrigem; }) + '</table></div></details>';

    return '<div class="dsh">' + topo + herois + analise + faixa +
      '<div class="dsh-duas"><div class="dsh-box"><h4>Funil da prospecção</h4>' + funil + '</div><div class="dsh-box dsh-semp">' + porConta + '</div></div>' +
      '<div class="dsh-box"><h4>Evolução por semana</h4><div style="overflow:auto"><table class="dsh-t"><tr><th>Atividade registrada</th>' + janelas.map(function (j) { return '<th>' + j[2] + '</th>'; }).join('') + '</tr>' + ativ + '</table></div></div>' +
      '<div class="dsh-box"><h4>Ritmo e pendências</h4><div class="cmp-kpis" style="margin:0">' + ritmo + '</div></div>' +
      '<p class="dsh-nota"><b>Como ler:</b> convites, mensagens, curtidas e comentários somam tudo o que foi registrado no S.I.G.E., inclusive de contatos que depois foram para a lixeira. Taxa de aceite é aceitos dividido por convites enviados. Funil e pendências consideram só os contatos ativos. "Conectados" inclui quem já era conexão antes da campanha.</p>' +
      detalhe + '</div>';
  }

  /* ---------- tela ---------- */
  var CSS = '.cmp-tabs{display:flex;align-items:flex-end}.cmp-vis{margin-left:auto;display:flex;gap:6px;align-items:center;padding-bottom:6px}.kb{display:flex;gap:10px;align-items:flex-start;overflow-x:auto;padding-bottom:10px}.kb-col{flex:0 0 250px;background:#F5EFEA;border:1px solid #EADDE0;border-radius:10px;display:flex;flex-direction:column;max-height:70vh}.kb-col.over{outline:2px dashed #8B3A42;background:#EBD9DB}.kb-h{display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:#8B3A42;color:#fff;border-radius:9px 9px 0 0;font-size:12px}.kb-h span{background:#fff;color:#8B3A42;border-radius:10px;padding:1px 8px;font-weight:700}.kb-b{overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:8px;min-height:60px}.kb-card{background:#fff;border:1px solid #EADDE0;border-radius:8px;padding:8px 10px;cursor:grab;font-size:12px;display:flex;flex-direction:column;gap:3px}.kb-card.drag{opacity:.45}.kb-card small{color:#8A7A78;display:block}.kb-f{display:flex;justify-content:space-between;align-items:center;margin-top:4px;color:#5E2A30;font-weight:600}.kb-v{color:#8A7A78;font-size:12px;text-align:center;padding:10px}.kb-card{border-left:5px solid #EADDE0;cursor:pointer}.kb-card:hover{box-shadow:0 2px 8px rgba(94,42,48,.18)}.kb-card.kb-t{border-color:#2E7D5B}.kb-card.kb-a{border-color:#4A7FB0}.kb-card.kb-y{border-color:#D9A22B}.kb-card b{font-size:13px;color:#3A2A2E}.kb-emp{font-weight:700;font-size:12.5px;color:#5E2A30;line-height:1.25}.kb-chips{display:flex;gap:4px;flex-wrap:wrap}.kb-q{font-size:10px;font-weight:700;padding:1px 6px;border-radius:8px;background:#EBD9DB;color:#5E2A30}.kb-q.kb-t{background:#E3F1EA;color:#2E7D5B}.kb-q.kb-a{background:#E1ECF6;color:#2F5F8F}.kb-q.kb-y{background:#F6E7C8;color:#8A5A10}.kb-reg{font-size:10px;font-weight:600;padding:1px 6px;border-radius:8px}.kb-reg.ok{background:#E3F1EA;color:#2E7D5B}.kb-reg.nova{background:#F6E7C8;color:#8A5A10}.kb-d{font-weight:400;color:#8A7A78;font-size:11px}.kb-s{padding:6px 8px 0}.kb-s select{width:100%;font:inherit;font-size:11px;padding:3px 4px;border:1px solid #EADDE0;border-radius:6px;background:#fff;color:#3A2A2E}.kb-col.mini .kb-s{display:none}.cmp-lk{cursor:pointer}.sc{border:1px solid #EADDE0;border-radius:10px;margin-bottom:12px;overflow:hidden;background:#fff}.sc table{width:100%;border-collapse:collapse}.sc th{background:#F5EFEA;font-size:11px;text-align:left;padding:6px 10px;color:#8A7A78}.sc td{padding:7px 10px;border-top:1px solid #EADDE0;font-size:13px;vertical-align:middle}.sc td small{display:block;color:#8A7A78;font-size:11px;margin-top:1px}.sc .sc-n{text-align:center;width:80px}.sc-p{display:inline-block;min-width:38px;text-align:center;padding:3px 10px;border-radius:12px;font-weight:700;font-size:13px}.sc-p.ok{background:#E3F1EA;color:#2E7D5B}.sc-p.warn{background:#F8EAD5;color:#C9822B}.sc-p.bad{background:#F5DEE1;color:#B23A48}.sc-p.mut{background:#EEE9E6;color:#8A7A78}.sc-t td{background:#FBF8F5;font-weight:700}.sc-r{padding:8px 10px;border-top:1px solid #EADDE0;font-size:12px;color:#3A2A2E;background:#FBF8F5}.cmp-lk:hover{color:#8B3A42}.cmp-act2{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.cmp-btn.sm{padding:4px 8px;font-size:11px}.cmp-ic{border:1px solid #EADDE0;background:#fff;color:#8A7A78;border-radius:7px;width:26px;height:26px;cursor:pointer;font-size:13px;line-height:1;padding:0}.cmp-ic:hover{color:#B23A48;border-color:#B23A48}.kb-h{gap:6px}.kb-h b{flex:1}.kb-tg{border:0;background:rgba(255,255,255,.22);color:#fff;border-radius:6px;width:22px;height:22px;cursor:pointer;font-size:14px;line-height:1}.kb-col.mini{flex:0 0 46px}.kb-col.mini .kb-b{display:none}.kb-col.mini .kb-h{flex-direction:column;padding:8px 4px;border-radius:9px;gap:8px}.kb-col.mini .kb-h b{flex:none;writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap}' + '.cmp-sort{cursor:pointer;user-select:none}.cmp-seta{color:#C99AA0;font-size:11px}.cmp-seta.on{color:#8B3A42}.cmp-fil th{padding:4px 6px;background:#fff}.cmp-fil input,.cmp-fil select{width:100%;min-width:80px}' +
    '.cmp{font-family:Montserrat,system-ui,sans-serif;color:#3A2A2E}.cmp *{box-sizing:border-box}' +
    '.cmp-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px}.cmp-top h2{margin:0;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:20px;color:#5E2A30}' +
    '.cmp-kpis{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}.cmp-kpi{background:#fff;border:1px solid #EADDE0;border-radius:12px;padding:10px 14px;min-width:118px}' +
    '.cmp-kpi b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:22px;color:#8B3A42}.cmp-kpi span{font-size:11.5px;color:#8A7A78}' +
    '.cmp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.cmp input,.cmp select,.cmp textarea{font:inherit;font-size:13px;padding:7px 9px;border:1px solid #EADDE0;border-radius:8px;background:#fff;color:#3A2A2E}' +
    '.cmp-btn{font:inherit;font-size:13px;font-weight:600;padding:8px 13px;border-radius:9px;border:1px solid #8B3A42;background:#fff;color:#8B3A42;cursor:pointer}.cmp-btn.p{background:#8B3A42;color:#fff}.cmp-btn:disabled{opacity:.45;cursor:not-allowed}' +
    '.cmp-card{background:#fff;border:1px solid #EADDE0;border-radius:12px;overflow:auto}.cmp table{border-collapse:collapse;width:100%;font-size:12.5px}.cmp th{background:#F5EFEA;text-align:left;padding:8px 10px;color:#5E2A30;white-space:nowrap}' +
    '.cmp td{padding:8px 10px;border-top:1px solid #EADDE0;vertical-align:top}.cmp small{color:#8A7A78;display:block}.cmp-tag{display:inline-block;border-radius:6px;padding:1px 7px;font-size:11px;font-weight:600;margin:2px 3px 0 0}' +
    '.cmp-tag.ok{background:#E3F1EA;color:#2E7D5B}.cmp-tag.warn{background:#FBEFDC;color:#C9822B}.cmp-tag.bad{background:#F6E1E4;color:#B23A48}.cmp-tag.t{background:#EBD9DB;color:#5E2A30}' +
    '.cmp-nota{font-family:"Montserrat Alternates",Montserrat,sans-serif;font-weight:700;font-size:16px;color:#8B3A42}.cmp-msg{font-size:12.5px;color:#8A7A78;margin:6px 0}' +
    '.cmp-ov{position:fixed;inset:0;background:rgba(58,42,46,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}.cmp-md{background:#fff;border-radius:14px;max-width:640px;width:100%;max-height:90vh;overflow:auto;padding:18px}' +
    '.cmp-md h3{margin:0 0 10px;font-family:"Montserrat Alternates",Montserrat,sans-serif;color:#5E2A30}.cmp-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cmp-g label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#8A7A78}' +
    '.cmp-g .w{grid-column:1/-1}.cmp-act{display:flex;gap:6px;flex-wrap:wrap}.cmp a{color:#8B3A42}.cmp td small{white-space:normal}@media(max-width:700px){.cmp-g{grid-template-columns:1fr}}' +
    '.cmp-tabs{display:flex;gap:6px;margin-bottom:14px;border-bottom:1px solid #EADDE0}.cmp-tab{font:inherit;font-size:13px;font-weight:600;padding:8px 16px;border:1px solid transparent;border-bottom:none;border-radius:9px 9px 0 0;background:none;color:#8A7A78;cursor:pointer}.cmp-tab.on{background:#8B3A42;color:#fff}' +
    '.cmp-fn{display:grid;grid-template-columns:190px 1fr 44px 170px;gap:8px;align-items:center;margin:5px 0;font-size:12.5px}.cmp-fb{background:#F5EFEA;border-radius:6px;height:14px;overflow:hidden}.cmp-fb i{display:block;height:100%;background:#A34E56;border-radius:6px}.cmp-fn b{font-family:"Montserrat Alternates",Montserrat,sans-serif;color:#8B3A42}' +
    '.cmp h4{margin:0 0 8px;font-family:"Montserrat Alternates",Montserrat,sans-serif;color:#5E2A30;font-size:14px}.cmp-tl{margin:0 0 12px;padding:0;list-style:none;max-height:240px;overflow:auto}.cmp-tl li{border-left:3px solid #EBD9DB;padding:3px 0 6px 10px;font-size:12.5px}.cmp-tl li b{color:#5E2A30}.cmp-tag.neutro{background:#F5EFEA;color:#8A7A78}' +
    '@media(max-width:700px){.cmp-fn{grid-template-columns:110px 1fr 36px}.cmp-fn small{display:none}}' +
    '.cmp-pres{position:fixed;inset:0;z-index:9998;background:#F5EFEA;overflow:auto;padding:18px 24px}.cmp-pres>.cmp-top,.cmp-pres>.cmp-tabs{display:none}' +
    '.dsh{display:flex;flex-direction:column;gap:14px;max-width:1280px;margin:0 auto}.dsh-topo{background:#5E2A30;color:#fff;border-radius:16px;padding:18px 22px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}' +
    '.dsh-topo small{color:#C99AA0;text-transform:uppercase;letter-spacing:.08em;font-size:11px}.dsh-topo h3{margin:2px 0;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:26px;color:#fff}.dsh-topo span{font-size:13px;color:#EBD9DB}' +
    '.dsh-btn{font:inherit;font-weight:600;font-size:13px;padding:10px 16px;border-radius:10px;border:1px solid #C99AA0;background:#fff;color:#5E2A30;cursor:pointer}' +
    '.dsh-heros{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:12px}.dsh-hero{background:#fff;border:1px solid #EADDE0;border-top:5px solid #8B3A42;border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:6px}' +
    '.dsh-hero>span{font-size:12.5px;font-weight:600;color:#5E2A30}.dsh-hero>b{font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:44px;line-height:1.05;color:#8B3A42}.dsh-hero>b em{font-size:20px;font-style:normal;color:#8A7A78}.dsh-hero>small{font-size:12px}' +
    '.dsh-num{display:flex;align-items:flex-end;justify-content:space-between;gap:8px}.dsh-num b{font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:40px;line-height:1.05;color:#8B3A42}.dsh-num b i{font-size:17px;font-style:normal;color:#8A7A78}.dsh-num u{text-decoration:none;text-align:right;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-weight:700;font-size:26px;line-height:1;color:#5E2A30}.dsh-num u em{display:block;font-family:Montserrat,sans-serif;font-style:normal;font-weight:500;font-size:11px;color:#8A7A78;margin-top:3px}' +
    '.dsh-analise p{display:grid;grid-template-columns:120px 1fr;gap:10px;margin:0;padding:8px 0;border-top:1px solid #EADDE0;font-size:13.5px;line-height:1.45}.dsh-analise p span{font-weight:700;color:#8B3A42}.dsh-analise q{quotes:none}.cmp .dsh-pc{display:inline;margin-left:4px;font-size:11px;font-weight:500}@media(max-width:700px){.dsh-analise p{grid-template-columns:1fr;gap:2px}}' +
    '.dsh-bar{background:#EBD9DB;height:8px;border-radius:5px;overflow:hidden}.dsh-bar i{display:block;height:100%;background:#8B3A42}.dsh mark{display:inline-block;background:#F5EFEA;color:#3A2A2E;border-radius:8px;padding:2px 8px;margin:2px 2px 0 0;font-weight:600}.dsh mark.ok{background:#E3F1EA;color:#2E7D5B}.dsh mark.warn{background:#FBEFDC;color:#8A5A10}' +
    '.dsh-faixa{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));background:#8B3A42;color:#fff;border-radius:14px;padding:6px}.dsh-faixa>div{padding:10px 14px;text-align:center}.dsh-faixa b{display:block;font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:26px}.dsh-faixa span{font-size:12.5px;font-weight:600}.cmp .dsh-faixa small{color:#EBD9DB;font-size:11px}' +
    '.dsh-duas{display:grid;grid-template-columns:repeat(auto-fit,minmax(430px,1fr));gap:14px;align-items:stretch}.dsh-box{background:#fff;border:1px solid #EADDE0;border-radius:14px;padding:14px 16px}.dsh-semp{overflow:auto}' +
    '.dsh-fn{display:grid;grid-template-columns:150px 1fr 46px 92px;gap:10px;align-items:center;margin:9px 0;font-size:13px}.dsh-fn>div{background:#F5EFEA;border-radius:8px;height:22px;overflow:hidden}.dsh-fn i{display:block;height:100%;background:#8B3A42;border-radius:8px}.dsh-fn>b{font-family:"Montserrat Alternates",Montserrat,sans-serif;font-size:18px;color:#8B3A42;text-align:right}.dsh-fn small{font-size:11px;line-height:1.2}' +
    '.cmp table.dsh-t{font-size:13.5px}.cmp .dsh-t th:not(:first-child),.cmp .dsh-t td:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}.cmp .dsh-t td{padding:7px 10px}.cmp .dsh-t tr.sub td{color:#8A7A78;font-size:12.5px;padding-top:4px;padding-bottom:4px}.cmp .dsh-t tr.sub td:first-child{padding-left:24px}.cmp .dsh-t th:last-child,.cmp .dsh-t td:last-child{font-weight:700}' +
    '.cmp-kpi.dsh-bad{border-color:#B23A48}.cmp-kpi.dsh-bad b{color:#B23A48}.cmp-kpi.dsh-warn b{color:#C9822B}.cmp .dsh-nota{margin:0;font-size:12px;color:#8A7A78}.dsh-det summary{cursor:pointer;font-weight:600;color:#8B3A42;font-size:13px;padding:6px 0}.dsh-det .cmp-card{margin-bottom:12px}' +
    '@media(max-width:700px){.cmp-pres{padding:10px}.dsh-duas{grid-template-columns:1fr}.dsh-fn{grid-template-columns:110px 1fr 40px}.dsh-fn>small{display:none}.dsh-hero>b{font-size:34px}}';

  function celUltima(it) {
    var u = ultima(it); if (!u) return '<small>sem registro</small>';
    var d = String(u.ts).slice(0, 10), n = difDias(hoje(), d);
    return '<b>' + esc(u.tipo) + '</b><small>' + br(d) + (n > 0 ? ' · há ' + n + (n === 1 ? ' dia' : ' dias') : ' · hoje') + '</small>' + (u.texto ? '<small>' + esc(String(u.texto).slice(0, 80)) + '</small>' : '');
  }
  function celProxima(p) {
    var cls = p.nivel === 'bad' ? 'bad' : (p.nivel === 'warn' ? 'warn' : (p.nivel === 'ok' ? 'ok' : 'neutro'));
    var rot = p.nivel === 'bad' ? 'janela vencida · ' + br(p.data) : (p.nivel === 'warn' ? 'hoje' : (p.data ? br(p.data) : ''));
    return esc(p.txt) + (rot ? '<small><span class="cmp-tag ' + cls + '">' + rot + '</span></small>' : '');
  }

  var COLS = [['contato', 'Contato'], ['empresa', 'Empresa'], ['campanha', 'Campanha'], ['estado', 'Estado'], ['ult', 'Última interação'], ['prox', 'Próxima ação'], ['nota', 'Nota']];
  function chaveOrd(x, k) {
    var it = x.it;
    if (k === 'contato') return norm((it.nome || '') + ' ' + (it.sobrenome || ''));
    if (k === 'empresa') return norm(it.empresaNome);
    if (k === 'campanha') return norm(it.campanha);
    if (k === 'estado') return ESTADOS.indexOf(it.estado || 'Na fila');
    if (k === 'ult') { var u = ultima(it); return u ? String(u.ts) : ''; }
    if (k === 'prox') return String(x.p.data || '9999');
    return x.c.total;
  }
  function cab() {
    var cf = S.f.col || {};
    var r1 = '<tr>' + COLS.map(function (c) {
      var on = S.f.cs === c[0];
      return '<th class="cmp-sort" data-cs="' + c[0] + '" title="Clique para ordenar (crescente, decrescente, sem ordem)">' + c[1] + '<span class="cmp-seta' + (on ? ' on' : '') + '">' + (on ? (S.f.cd === 'desc' ? ' ▼' : ' ▲') : ' ⇅') + '</span></th>';
    }).join('') + '<th></th></tr>';
    var r2 = '<tr class="cmp-fil">' + COLS.map(function (c) {
      var k = c[0], v = cf[k] || '';
      if (k === 'estado') return '<th><select data-c="estado"><option value="">Todos</option>' + ESTADOS.map(function (e) { return '<option' + (v === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select></th>';
      if (k === 'nota') return '<th><input data-c="nota" inputmode="numeric" placeholder="mín." value="' + esc(v) + '" style="width:70px;min-width:0"></th>';
      return '<th><input data-c="' + k + '" placeholder="filtrar" value="' + esc(v) + '"></th>';
    }).join('') + '<th><button class="cmp-btn" data-limpar="1">Limpar filtros</button></th></tr>';
    return r1 + (S.fil ? r2 : '');
  }
  function kbInat(it) { return it.estado === 'Inativo' || it.estado === 'Lixeira'; }
  function kbAnt(it) { var h = kbHist(it).filter(function (e) { return e && /Estado anterior: /.test(e.texto || ''); }); var u = h[h.length - 1]; var s = u ? String(u.texto).split('Estado anterior: ')[1] : ''; return ESTADOS.indexOf(s) > -1 ? s : 'Na fila'; }
  function kbDataSec(it, pref) { var h = kbHist(it).filter(function (e) { return e && e.ts && String(e.texto || '').indexOf(pref) === 0; }); var u = h[h.length - 1]; return u ? String(u.ts).slice(0, 10) : String(it.alteradoEm || '').slice(0, 10); }
  function kbDmy(s) { return s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) + '/' + String(s).slice(0, 4) : ''; }
  function kbMover(id, alvo) { var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (!it) return; var nome = ((it.nome || '') + ' ' + (it.sobrenome || '')).trim(); var ant = kbInat(it) ? kbAnt(it) : (it.estado || 'Na fila'); var txt, novo; if (alvo === 'Inativo') { txt = 'Inativado. Estado anterior: ' + ant; novo = 'Inativo'; } else if (alvo === 'Lixeira') { if (!confirm('Enviar ' + nome + ' para a lixeira? Fica 30 dias e pode ser restaurado.')) return; txt = 'Enviado à lixeira. Estado anterior: ' + ant; novo = 'Lixeira'; } else { txt = 'Reativado. Estado anterior: ' + ant; novo = ant; } var extra = aplicaEvento(it, 'Observação', hoje(), txt); salvar(id, Object.assign({}, extra, { estado: novo })); }
  async function kbExcluir(id) { var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (!it) return; var nome = ((it.nome || '') + ' ' + (it.sobrenome || '')).trim(); if (!confirm('Excluir ' + nome + ' de vez? Isso não pode ser desfeito.')) return; try { await jpost('/api/campanhas', 'DELETE', { id: id }); S.itens = S.itens.filter(function (x) { return String(x.__id) !== String(id); }); S.msg = ''; } catch (e) { S.msg = 'Não foi possível excluir: ' + e.message; } render(); }
  /* 17/11/2026 (Léo): excluir em lote e excluir tudo na Lixeira de Campanhas (exclusão definitiva, com confirmação) */
  async function kbExcluirLote(modo) {
    var lix = S.itens.filter(function (x) { return x.estado === 'Lixeira'; });
    var alvo = modo === 'all' ? lix : lix.filter(function (x) { return S.selLix && S.selLix[x.__id]; });
    if (!alvo.length) { S.msg = 'Nenhum contato selecionado na lixeira.'; render(); return; }
    if (!confirm('Excluir DE VEZ ' + alvo.length + ' contato(s) da lixeira? Isso não pode ser desfeito.')) return;
    var ok = 0, falha = 0;
    for (var i = 0; i < alvo.length; i += 5) {
      await Promise.all(alvo.slice(i, i + 5).map(function (it) {
        return jpost('/api/campanhas', 'DELETE', { id: it.__id }).then(function () { ok++; S.itens = S.itens.filter(function (x) { return x !== it; }); }).catch(function () { falha++; });
      }));
    }
    S.selLix = {};
    S.msg = ok + ' contato(s) excluído(s) de vez' + (falha ? ' (' + falha + ' falharam)' : '') + '.';
    render();
  }
  async function kbPurgar() { var lim = 30 * 86400000; var vencidos = S.itens.filter(function (it) { return it.estado === 'Lixeira' && Date.now() - Date.parse(kbDataSec(it, 'Enviado')) > lim; }); for (var i = 0; i < vencidos.length; i++) { try { await jpost('/api/campanhas', 'DELETE', { id: vencidos[i].__id }); S.itens = S.itens.filter(function (x) { return x !== vencidos[i]; }); } catch (e) {} } if (vencidos.length) render(); }
  function secaoHtml() { var lix = S.sec === 'lixeira'; var l = S.itens.filter(function (i) { return i.estado === (lix ? 'Lixeira' : 'Inativo'); }); var corpo = l.length ? l.map(function (it) { var id = esc(it.__id), d = kbDataSec(it, lix ? 'Enviado' : 'Inativado'), exp = ''; if (lix) { var dias = 30 - Math.floor((Date.now() - Date.parse(d)) / 86400000); exp = '<small>expira em ' + Math.max(dias, 0) + ' dia(s)</small>'; } return '<tr>' + (lix ? '<td><input type="checkbox" data-sel="' + id + '"' + (S.selLix && S.selLix[it.__id] ? ' checked' : '') + '></td>' : '') + '<td><b>' + esc((it.nome || '') + ' ' + (it.sobrenome || '')) + '</b><small>' + esc(it.cargo || '') + '</small></td><td>' + esc(it.empresaNome || '') + '</td><td>' + kbDmy(d) + exp + '</td><td>' + esc(kbAnt(it)) + '</td><td><div class="cmp-act2"><button class="cmp-btn p sm" data-rea="' + id + '">' + (lix ? 'Restaurar' : 'Reativar') + '</button>' + (lix ? '<button class="cmp-btn sm" data-del="' + id + '">Excluir de vez</button>' : '<button class="cmp-ic" data-lix="' + id + '" title="Enviar para a lixeira (30 dias)">🗑</button>') + '</div></td></tr>'; }).join('') : '<tr><td colspan="5" style="padding:22px;text-align:center;color:#8A7A78">' + (lix ? 'Lixeira vazia.' : 'Nenhum contato inativo.') + '</td></tr>'; return '<div class="cmp-card">' + (lix && l.length ? '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 12px"><button class="cmp-btn sm" data-selallb="1">Selecionar todos</button><button class="cmp-btn sm" data-selnone="1">Desfazer seleção</button><button class="cmp-btn sm" data-delsel="1">Excluir selecionados (' + l.filter(function (x) { return S.selLix && S.selLix[x.__id]; }).length + ')</button><button class="cmp-btn sm" data-delall="1">Excluir tudo (' + l.length + ')</button><small>Exclusão definitiva, não pode ser desfeita.</small></div>' : '') + '<table><tr>' + (lix ? '<th><input type="checkbox" data-selall="1"' + (l.length && l.every(function (x) { return S.selLix && S.selLix[x.__id]; }) ? ' checked' : '') + '></th>' : '') + '<th>Contato</th><th>Empresa</th><th>' + (lix ? 'Na lixeira desde' : 'Inativo desde') + '</th><th>Estado anterior</th><th></th></tr>' + corpo + '</table></div>'; }
  function kbHist(it) { var h = []; try { h = typeof it.historicoJson === 'string' ? JSON.parse(it.historicoJson || '[]') : (it.historicoJson || []); } catch (e) {} return Array.isArray(h) ? h : []; }
  function kbAdd(it) { var c = [it.dataConvite, it.dataAceite].concat(kbHist(it).map(function (e) { return e && e.ts; })).filter(Boolean).map(function (s) { return String(s).slice(0, 10); }).sort(); return c[0] || String(it.alteradoEm || '').slice(0, 10); }
  function kbResp(it) { var base = String(it.dataAceite || it.dataConvite || '').slice(0, 10); var ev = kbHist(it).filter(function (e) { return e && e.tipo === 'Resposta recebida' && e.ts; }).map(function (e) { return String(e.ts).slice(0, 10); }).sort()[0]; if (!base || !ev) return null; var d = Math.round((Date.parse(ev) - Date.parse(base)) / 86400000); return d < 0 ? 0 : d; }
  function kbDm(s) { return s ? String(s).slice(8, 10) + '/' + String(s).slice(5, 7) : ''; }
  var KB_ORDS = [['', 'Maior nota'], ['ant', 'Adicionado: mais antigo'], ['nov', 'Adicionado: mais novo'], ['resp', 'Resposta mais rápida']];
  function kbSort(l, o) { return l.slice().sort(function (a, b) { var r = 0; if (o === 'ant' || o === 'nov') { var da = kbAdd(a.it), db = kbAdd(b.it); if (!da || !db) r = (da ? 0 : 1) - (db ? 0 : 1); else r = o === 'ant' ? da.localeCompare(db) : db.localeCompare(da); } else if (o === 'resp') { var ra = kbResp(a.it), rb = kbResp(b.it); r = (ra === null ? 9999 : ra) - (rb === null ? 9999 : rb); } return r || (b.c.total - a.c.total); }); }
  function kanbanHtml(vis) {
    var cols = ESTADOS.map(function (est) {
      var o = (S.kbOrd || {})[est] || '';
      var l = kbSort(vis.filter(function (x) { return (x.it.estado || 'Na fila') === est; }), o);
      var mini = (S.kbMin || {})[est];
      return '<div class="kb-col' + (mini ? ' mini' : '') + '" data-estado="' + esc(est) + '"><div class="kb-h"><button class="kb-tg" data-kbt="' + esc(est) + '" title="' + (mini ? 'Maximizar' : 'Minimizar') + '">' + (mini ? '+' : '−') + '</button><b>' + esc(est) + '</b><span>' + l.length + '</span></div>'
        + '<div class="kb-s"><select data-kbo="' + esc(est) + '">' + KB_ORDS.map(function (p) { return '<option value="' + p[0] + '"' + (o === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select></div>'
        + '<div class="kb-b">' + (l.length ? l.map(function (x) {
          var it = x.it, c = x.c, id = esc(it.__id), u = ultima(it), rd = kbResp(it);
          var qc = c.qual === 'TARGET' ? 'kb-t' : c.qual === 'ICP A' ? 'kb-a' : (c.qual && c.qual !== 'FORA' && c.qual !== 'SEM EMPRESA') ? 'kb-y' : 'kb-n';
          var tip = 'Adicionado em ' + kbDm(kbAdd(it)) + (rd !== null ? ' · respondeu em ' + rd + ' dia(s)' : '');
          return '<div class="kb-card ' + qc + '" draggable="true" data-id="' + id + '" data-ed="' + id + '" title="' + esc(tip) + '">'
            + '<b>' + esc((it.nome || '') + ' ' + (it.sobrenome || '')) + '</b>'
            + '<small>' + esc(it.cargo || '') + '</small>'
            + '<div class="kb-emp">' + esc(it.empresaNome || 'Sem empresa') + '</div>'
            + '<div class="kb-chips"><span class="kb-reg" style="background:#EBD9DB;color:#5E2A30" title="Conta do LinkedIn">' + esc(contaDe(it)) + '</span>' + (c.qual ? '<span class="kb-q ' + qc + '">' + esc(c.qual) + '</span>' : '') + (c.emp ? '<span class="kb-reg ok">✓ no Cockpit</span>' : '<span class="kb-reg nova">Nova empresa</span>') + '</div>'
            + '<div class="kb-f"><span>Nota ' + c.total + '</span><span class="kb-d">' + (u && u.ts ? 'Últ. interação ' + kbDm(String(u.ts).slice(0, 10)) : 'sem interação') + '</span></div></div>';
        }).join('') : '<div class="kb-v">Vazio</div>') + '</div></div>';
    }).join('');
    return '<div class="kb">' + cols + '</div>'; }
  function ordena(a, b) {
    var o = S.f.ord, nt = b.c.total - a.c.total, s = function (t) { return norm(t); };
    if (S.f.cs) {
      var ka = chaveOrd(a, S.f.cs), kb = chaveOrd(b, S.f.cs), r = typeof ka === 'number' ? ka - kb : String(ka).localeCompare(String(kb));
      if (r) return S.f.cd === 'desc' ? -r : r;
      return nt;
    }
    if (o === 'prox') return String(a.p.data || '9').localeCompare(String(b.p.data || '9')) || nt;
    if (o === 'nome') return s((a.it.nome || '') + ' ' + (a.it.sobrenome || '')).localeCompare(s((b.it.nome || '') + ' ' + (b.it.sobrenome || '')));
    if (o === 'empresa') return s(a.it.empresaNome).localeCompare(s(b.it.empresaNome)) || nt;
    if (o === 'qual') return QORD.indexOf(a.c.qual) - QORD.indexOf(b.c.qual) || nt;
    if (o === 'estado') return ESTADOS.indexOf(a.it.estado || 'Na fila') - ESTADOS.indexOf(b.it.estado || 'Na fila') || nt;
    if (o === 'conv') return String(b.it.dataConvite || '').localeCompare(String(a.it.dataConvite || '')) || nt;
    if (S.f.acao) return String(a.p.data || '9').localeCompare(String(b.p.data || '9'));
    return nt;
  }

  function render() {
    var h = S.host; if (!h) return; if (!S.vis) { try { S.vis = localStorage.getItem('cmpVis'); } catch (e) {} S.vis = S.vis === 'kanban' ? 'kanban' : 'lista'; } if (!S.kbMin) { try { S.kbMin = JSON.parse(localStorage.getItem('cmpKbMin') || '{}'); } catch (e) { S.kbMin = {}; } } if (!S._purg) { S._purg = 1; kbPurgar(); } if (!S.kbOrd) { try { S.kbOrd = JSON.parse(localStorage.getItem('cmpKbOrd') || '{}'); } catch (e) { S.kbOrd = {}; } }
    if (!document.getElementById('cmp-css')) { var st = document.createElement('style'); st.id = 'cmp-css'; st.textContent = CSS; document.head.appendChild(st); }
    var camps = S.itens.map(function (i) { return i.campanha || ''; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort();
    var linhas = S.itens.filter(function (i) { return !kbInat(i) && (!S.f.conta || contaDe(i) === S.f.conta) && fmOk(i); }).map(function (it) { return { it: it, c: calc(it), p: proxima(it) }; });
    var cont = {}; ESTADOS.forEach(function (e) { cont[e] = 0; }); linhas.forEach(function (x) { cont[x.it.estado || 'Na fila'] = (cont[x.it.estado || 'Na fila'] || 0) + 1; });
    var prontos = linhas.filter(function (x) { return x.c.ok; }).length;
    var q = norm(S.f.q); var nIna = S.itens.filter(function (i) { return i.estado === 'Inativo'; }).length, nLix = S.itens.filter(function (i) { return i.estado === 'Lixeira'; }).length; var nFil = ['q', 'campanha', 'estado', 'qual', 'ord', 'acao'].filter(function (k) { return S.f[k]; }).length + Object.keys(S.f.col || {}).filter(function (k) { return S.f.col[k]; }).length;
    var vis = linhas.filter(function (x) {
      var it = x.it;
      if (S.f.campanha && (it.campanha || '') !== S.f.campanha) return false;
      if (S.f.estado && (it.estado || 'Na fila') !== S.f.estado) return false;
      if (S.f.qual && x.c.qual !== S.f.qual) return false;
      if (S.f.acao === 'hoje' && !acaoPrazo(x.p)) return false;
      if (S.f.acao === 'sem' && !(x.p.data && x.p.data <= addDias(hoje(), 7))) return false;
      if (q && norm([it.nome, it.sobrenome, it.cargo, it.empresaNome, it.email].join(' ')).indexOf(q) < 0) return false;
      var cf = S.f.col || {};
      if (cf.contato && norm([it.nome, it.sobrenome, it.cargo].join(' ')).indexOf(norm(cf.contato)) < 0) return false;
      if (cf.empresa && norm(it.empresaNome).indexOf(norm(cf.empresa)) < 0) return false;
      if (cf.campanha && norm((it.campanha || '') + ' ' + (it.listaOrigem || '')).indexOf(norm(cf.campanha)) < 0) return false;
      if (cf.estado && (it.estado || 'Na fila') !== cf.estado) return false;
      if (cf.ult) { var uu = ultima(it); if (norm(uu ? uu.tipo + ' ' + (uu.texto || '') : 'sem registro').indexOf(norm(cf.ult)) < 0) return false; }
      if (cf.prox && norm(x.p.txt).indexOf(norm(cf.prox)) < 0) return false;
      if (cf.nota !== undefined && cf.nota !== '' && x.c.total < Number(cf.nota)) return false;
      return true;
    }).sort(ordena);
    var hojeN = linhas.filter(function (x) { return (x.it.estado || 'Na fila') !== 'Na fila' && acaoPrazo(x.p); }).length;
    var filaN = linhas.filter(function (x) { return (x.it.estado || 'Na fila') === 'Na fila' && qualOk(x.c.qual); }).length;
    var foraN = linhas.filter(function (x) { return !qualOk(x.c.qual) && ['Na fila', 'Convite enviado', 'Conectado'].indexOf(x.it.estado || 'Na fila') > -1 && x.it.respondeu !== 'SIM'; }).length;

    var contaBar = '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 10px;font-size:12.5px;color:#8A7A78">Conta do LinkedIn:' + [['', 'Todas']].concat(CONTAS.map(function (c) { return [c, c]; })).map(function (p) { var n = S.itens.filter(function (i) { return !kbInat(i) && (!p[0] || contaDe(i) === p[0]) && fmOk(i); }).length; return '<button class="cmp-btn' + ((S.f.conta || '') === p[0] ? ' p' : '') + '" data-conta="' + esc(p[0]) + '">' + esc(p[1]) + (p[0] && p[0] === EU ? ' (você)' : '') + ' (' + n + ')</button>'; }).join('') + '</div>';
var html = '<div class="cmp' + (S.pres && S.aba === 'kpi' ? ' cmp-pres' : '') + '">' +
      '<div class="cmp-top"><h2>Campanhas</h2><span style="flex:1"></span>' +
      '<button class="cmp-btn p" data-aba="kpi">📊 Dashboard LinkedIn</button><button class="cmp-btn" data-a="imp">Importar lista (CSV)</button><button class="cmp-btn p" data-a="novo">+ Novo contato</button></div>' +
      contaBar + '<div class="cmp-tabs"><button class="cmp-tab' + (S.aba === 'op' ? ' on' : '') + '" data-aba="op">Operacional</button><button class="cmp-tab' + (S.aba === 'kpi' ? ' on' : '') + '" data-aba="kpi">📊 Dashboard</button><button class="cmp-tab' + (S.aba === 'emp' ? ' on' : '') + '" data-aba="emp">Empresas target</button>' + (S.aba === 'op' ? '<span class="cmp-vis"><button class="cmp-btn' + (S.fil ? ' p' : '') + '" data-fil="1">Filtros' + (nFil ? ' (' + nFil + ')' : '') + '</button><button class="cmp-btn' + (S.sec === 'inativos' ? ' p' : '') + '" data-sec="inativos" title="Contatos inativados">Inativos (' + nIna + ')</button><button class="cmp-btn' + (S.sec === 'lixeira' ? ' p' : '') + '" data-sec="lixeira" title="Lixeira: mantida por 30 dias">Lixeira (' + nLix + ')</button><button class="cmp-btn' + (S.vis !== 'kanban' ? ' p' : '') + '" data-vis="lista">Lista</button><button class="cmp-btn' + (S.vis === 'kanban' ? ' p' : '') + '" data-vis="kanban">Kanban</button></span>' : '') + '</div>' +
      (S.msg ? '<div class="cmp-msg">' + esc(S.msg) + '</div>' : '') +
      (fmTexto() && S.aba !== 'kpi' ? '<div class="cmp-msg">Filtros do menu: ' + esc(fmTexto()) + '</div>' : '') +
      (S.aba === 'emp' ? empHtml() + '</div>' : S.aba === 'kpi' ? htmlKpi(linhas) + '</div>' : '<div class="cmp-kpis"><div class="cmp-kpi"><b>' + S.itens.filter(function (i) { return (!S.f.conta || contaDe(i) === S.f.conta) && fmOk(i); }).length + '</b><span>contatos na tela</span></div>' +
      '<div class="cmp-kpi"><b>' + (cont['Convite enviado'] || 0) + '</b><span>convites pendentes</span></div>' +
      '<div class="cmp-kpi"><b>' + ((cont['Conectado'] || 0) + (cont['Em conversa'] || 0)) + '</b><span>conectados / em conversa</span></div>' +
      '<div class="cmp-kpi"><b>' + prontos + '</b><span>prontos para promover (nota ≥ ' + NOTA_MIN + ' + dor declarada na resposta)</span></div>' +
      '<div class="cmp-kpi"><b>' + (cont['Qualificado'] || 0) + '</b><span>já promovidos ao Kanban</span></div>' +
      '<div class="cmp-kpi"><b>' + hojeN + '</b><span>ações vencidas ou para hoje (já abordados)</span></div>' +
      '<div class="cmp-kpi"><b>' + envioHoje(linhas).env + ' de ' + envioHoje(linhas).fila + '</b><span>na fila (só TARGET/ICP A): envio de hoje (limite ' + LIMITE_DIA + ' por dia útil, por conta)' + (S.f.conta ? '' : '<br>' + esc(envioHoje(linhas).det)) + '</span></div>' +
      '<div class="cmp-kpi"><b>' + foraN + '</b><span>fora do critério (Regra de Ouro): sem abordagem</span></div></div>' +
      (S.fil ? '<div class="cmp-bar"><input data-f="q" placeholder="Buscar nome, cargo, empresa..." value="' + esc(S.f.q) + '" style="min-width:230px">' +
      '<select data-f="campanha"><option value="">Todas as campanhas</option>' + camps.map(function (c) { return '<option' + (S.f.campanha === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select data-f="estado"><option value="">Todos os estados</option>' + ESTADOS.map(function (e) { return '<option' + (S.f.estado === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>' +
      '<select data-f="qual"><option value="">Todas as qualificações</option>' + QUALS.map(function (q) { return '<option value="' + q[0] + '"' + (S.f.qual === q[0] ? ' selected' : '') + '>' + q[1] + '</option>'; }).join('') + '</select>' +
      '<select data-f="ord"><option value="">Ordenar: nota (maior primeiro)</option>' + ORDS.map(function (o) { return '<option value="' + o[0] + '"' + (S.f.ord === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<select data-f="acao"><option value="">Todas as ações</option><option value="hoje"' + (S.f.acao === 'hoje' ? ' selected' : '') + '>Vencidas ou para hoje</option><option value="sem"' + (S.f.acao === 'sem' ? ' selected' : '') + '>Nos próximos 7 dias</option></select>' +
      '<label style="font-size:12px;color:#8A7A78">Consultor ao promover <input data-cons value="' + esc(S.cons || 'Léo') + '" style="width:90px"></label></div>' : '') + (S.sec === 'inativos' || S.sec === 'lixeira' ? secaoHtml() : S.vis === 'kanban' ? kanbanHtml(vis) : '<div class="cmp-card"><table>' + cab() + (vis.length ? vis.map(function (x) {
        var it = x.it, c = x.c, id = esc(it.__id);
        return '<tr><td><b class="cmp-lk" data-ed="' + id + '" title="Abrir edição">' + esc((it.nome || '') + ' ' + (it.sobrenome || '')) + '</b><small>' + esc(it.cargo || '') + '</small>' + (it.linkedinUrl ? '<small><a href="' + esc(it.linkedinUrl) + '" target="_blank" rel="noopener">perfil no LinkedIn</a></small>' : '') + '</td>' +
          '<td>' + esc(it.empresaNome || '') + (c.qual === 'TARGET' ? ' <span class="cmp-tag t">TARGET</span>' : c.qual === 'ICP A' ? ' <span class="cmp-tag ok">ICP A</span>' : ' <span class="cmp-tag bad">' + (c.qual === 'FORA' ? 'FORA DO CRITÉRIO' : 'SEM EMPRESA') + '</span>') + (c.emp ? '' : ' <span class="cmp-tag warn">sem cadastro</span>') +
          (c.bloqueio ? '<span class="cmp-tag bad">bloqueado</span><small>' + esc(c.bloqueio) + '</small>' : '') + (c.aviso ? '<small>' + esc(c.aviso) + '</small>' : '') + '</td>' +
          '<td>' + esc(it.campanha || '') + '<small>' + esc(it.listaOrigem || '') + '</small><small>Conta: ' + esc(contaDe(it)) + '</small></td>' +
          '<td><select data-est="' + id + '">' + ESTADOS.map(function (e) { return '<option' + ((it.estado || 'Na fila') === e ? ' selected' : '') + '>' + e + '</option>'; }).join('') + '</select>' +
          (it.passo ? '<small>' + esc(it.passo) + '</small>' : '') + '</td>' +
          '<td class="cmp-lk" data-hi="' + id + '" title="Ver histórico">' + celUltima(it) + '</td><td>' + celProxima(x.p) + '</td>' +
          '<td><span class="cmp-nota">' + c.total + '</span><small>fit ' + c.fit + ' de 60</small><small>engaj. ' + c.eng + ' de 40</small></td>' +
          '<td><div class="cmp-act2"><button class="cmp-btn p sm" data-pr="' + id + '"' + (c.ok ? '' : ' disabled title="' + esc(c.razao) + '"') + '>Promover ao Kanban</button><button class="cmp-ic" data-ina="' + id + '" title="Inativar (pode reativar depois)">✕</button><button class="cmp-ic" data-lix="' + id + '" title="Enviar para a lixeira (30 dias)">🗑</button></div>' +
          (!c.ok && c.razao && it.estado !== 'Qualificado' ? '<small>' + esc(c.razao) + '</small>' : '') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" style="padding:22px;text-align:center;color:#8A7A78">Nenhum contato. Use "Importar lista (CSV)" ou "+ Novo contato".</td></tr>') +
      '</table></div>')) + '</div>';
    h.innerHTML = html;
    bind();
  }

  /* ---------- aba "Empresas target" (13/11/2026, Léo) ----------
     Visão por empresa TARGET (cadastro de empresas): contatos, conectados, respostas, interações e histórico.
     Só LÊ o que a tela já carregou (empresas, campanhas, leads): nada novo é gravado. */
  var EMP_INTER = ['Interação', 'Mensagem', 'Resposta recebida'];
  /* ---------- classe da empresa (16/11/2026, Léo) ----------
     Classe efetiva = coluna 'classe' do cadastro; se vazia, empresas marcadas TARGET no cadastro antigo contam como TARGET (a confirmar). */
  var CLASSES = ['TARGET', 'ICP A', 'ICP B', 'ICP C', 'ICP D', 'FORA'];
  var NEG_ABERTA = ['em negociacao', 'na mesa', 'oportunidade', 'lead', 'nao enviada'];
  function classeEf(e) {
    var c = String(e.classe || '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (CLASSES.indexOf(c) > -1) return c;
    return String(e.target || '').toUpperCase() === 'TARGET' ? 'TARGET' : '';
  }
  function classeConf(e) {
    var c = String(e.classe || '').trim();
    return c && String(e.classeStatus || '').toUpperCase() === 'CONFIRMADA' ? 'confirmada' : 'a confirmar';
  }
  function negDaEmpresa(e) {
    var ls = leadsDaEmpresa({ empresaId: e.__id, empresaNome: e.cliente }, e), ab = [], v26 = [];
    ls.forEach(function (l) {
      var st = norm(l.status);
      if (NEG_ABERTA.indexOf(st) > -1) ab.push(l);
      if (st === 'vendida') {
        var ano = l.dataVenda ? String(l.dataVenda).slice(0, 4) : String(l.y || '');
        if (ano === '2026') v26.push(l);
      }
    });
    return { todos: ls, ab: ab, v26: v26 };
  }
  function clBadge(o) {
    var cor = o.conf === 'confirmada' ? '#2E7D5B' : '#C9822B';
    return '<b>' + esc(o.cl) + '</b><br><small style="color:' + cor + '">' + o.conf + '</small>';
  }
  function negTxt(o) {
    var p = [];
    if (o.neg.ab.length) p.push('<b style="color:#B23A48">' + o.neg.ab.length + ' em negociação</b>');
    if (o.neg.v26.length) p.push('<span style="color:#B23A48">' + o.neg.v26.length + ' venda(s) em 2026</span>');
    return p.length ? p.join('<br>') : '<small>—</small>';
  }
  async function salvarClasse(e, c) {
    var por = window.__heu || window.__meEmail || 'usuário';
    var campos = { classe: c, classeStatus: 'CONFIRMADA', classeFonte: 'manual — ' + por, classeData: hoje(), target: c === 'TARGET' ? 'TARGET' : 'NÃO TARGET' };
    await jpost('/api/empresas', 'PATCH', { id: e.__id, fields: campos });
    Object.assign(e, campos);
  }
  function vincularUm(emp) {
    var nome = emp.cliente || emp.razaoSocial || emp.nomeFantasia || '(sem nome)', nn = vcN(nome), st = { q: '' };
    var ov = modal('Vincular contato a ' + nome,
      '<div class="cmp-bar"><input data-vq placeholder="Buscar contato sem empresa (nome, cargo ou empresa informada)..." style="min-width:260px"></div><div data-vl></div>',
      '<button class="cmp-btn" data-x="1">Fechar</button>');
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); render(); });
    function lista() {
      var q = norm(st.q);
      var L = S.itens.filter(function (it) { return !kbInat(it) && !empresaDe(it); }).filter(function (it) {
        return !q || norm((it.nome || '') + ' ' + (it.sobrenome || '') + ' ' + (it.cargo || '') + ' ' + (it.empresaNome || '')).indexOf(q) > -1;
      });
      L.sort(function (a, b) { return (vcN(a.empresaNome) === nn ? 0 : 1) - (vcN(b.empresaNome) === nn ? 0 : 1); });
      var box = ov.querySelector('[data-vl]');
      box.innerHTML = '<p class="cmp-msg">' + L.length + ' contato(s) sem empresa' + (L.length > 40 ? ' — mostrando 40' : '') + '. Nada é enviado a ninguém: só grava o vínculo e registra no histórico.</p><table>' +
        L.slice(0, 40).map(function (it) {
          var sug = nn && vcN(it.empresaNome) === nn ? ' <small style="color:#2E7D5B">(empresa informada bate)</small>' : '';
          return '<tr><td><b>' + esc(((it.nome || '') + ' ' + (it.sobrenome || '')).trim()) + '</b>' + sug + '<br><small>' + esc(it.cargo || '') + (it.empresaNome ? ' · ' + esc(it.empresaNome) : '') + '</small></td><td><button class="cmp-btn p" data-v1="' + esc(it.__id) + '">Vincular</button></td></tr>';
        }).join('') + '</table>';
      box.querySelectorAll('[data-v1]').forEach(function (b) {
        b.addEventListener('click', async function () {
          b.disabled = true; b.textContent = 'Gravando...';
          var r = await vcGravar([{ id: b.dataset.v1, emp: emp }]);
          if (r.ok) lista(); else { b.disabled = false; b.textContent = 'Falhou — tentar de novo'; }
        });
      });
    }
    ov.querySelector('[data-vq]').addEventListener('input', function (ev) { st.q = ev.target.value; lista(); });
    lista();
  }
  function empLinhas() {
    var por = {}, semEmp = 0, foraTarget = 0;
    S.itens.forEach(function (it) {
      if (kbInat(it) || !fmOk(it)) return;
      var e = empresaDe(it);
      if (!e) { semEmp++; return; }
      var k = String(e.__id);
      var o = por[k] || (por[k] = { its: [], ace: 0, res: 0, inter: 0, ult: '', soma: 0 });
      var c = calc(it);
      o.its.push({ it: it, c: c });
      o.soma += c.total;
      if (it.dataAceite || ['Conectado', 'Em conversa', 'Qualificado'].indexOf(it.estado) > -1) o.ace++;
      if (String(it.respondeu || '').toUpperCase() === 'SIM') o.res++;
      eventos(it).forEach(function (ev) {
        if (EMP_INTER.indexOf(ev.tipo) > -1) o.inter++;
        if (String(ev.ts) > o.ult) o.ult = String(ev.ts);
      });
    });
    var f0 = FM(), soComContato = !!(f0.unidade || (f0.serv && f0.serv.length) || f0.tipo || f0.tc || f0.prop || (f0.cons && f0.cons.length));
    var alvo = S.empresas.filter(function (e) { return classeEf(e) !== '' && fmEmpresa(e) && (!soComContato || por[String(e.__id)]); });
    var ids = {};
    alvo.forEach(function (e) { ids[String(e.__id)] = 1; });
    Object.keys(por).forEach(function (k) { if (!ids[k]) foraTarget += por[k].its.length; });
    var linhas = alvo.map(function (e) {
      var o = por[String(e.__id)] || { its: [], ace: 0, res: 0, inter: 0, ult: '', soma: 0 };
      o.emp = e;
      o.nome = e.cliente || e.razaoSocial || e.nomeFantasia || '(sem nome)';
      o.cl = classeEf(e); o.conf = classeConf(e); o.neg = negDaEmpresa(e); o.leads = o.neg.todos.length;
      o.media = o.its.length ? Math.round(o.soma / o.its.length) : 0;
      return o;
    });
    return { linhas: linhas, semEmp: semEmp, foraTarget: foraTarget };
  }
  function empHtml() {
    var f = S.ef || (S.ef = { q: '', sit: '', ord: 'contatos', cl: 'TARGET' });
    if (f.cl === undefined) f.cl = 'TARGET';
    var D = empLinhas();
    var L = D.linhas.filter(function (o) { return !f.cl || (f.cl === 'conf' ? o.conf !== 'confirmada' : o.cl === f.cl); });
    var comC = L.filter(function (o) { return o.its.length; }).length;
    var totC = 0, totA = 0, totI = 0;
    L.forEach(function (o) { totC += o.its.length; totA += o.ace; totI += o.inter; });
    var q = norm(f.q);
    var vis = L.filter(function (o) {
      if (q && norm(o.nome + ' ' + (o.emp.razaoSocial || '') + ' ' + (o.emp.nomeFantasia || '')).indexOf(q) < 0) return false;
      if (f.sit === 'com' && !o.its.length) return false;
      if (f.sit === 'sem' && o.its.length) return false;
      if (f.sit === 'int' && !o.inter) return false;
      return true;
    }).sort(function (a, b) {
      if (f.ord === 'nome') return a.nome.localeCompare(b.nome);
      if (f.ord === 'inter') return (b.inter - a.inter) || (b.its.length - a.its.length);
      if (f.ord === 'ult') return String(b.ult).localeCompare(String(a.ult));
      return (b.its.length - a.its.length) || (b.inter - a.inter) || a.nome.localeCompare(b.nome);
    });
    function op(v, t, cur) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t + '</option>'; }
    var h = '<div class="cmp-kpis">' +
      '<div class="cmp-kpi"><b>' + L.length + '</b><span>empresas ' + (f.cl && f.cl !== 'conf' ? f.cl : 'classificadas') + ' no cadastro</span></div>' +
      '<div class="cmp-kpi"><b>' + comC + '</b><span>com algum contato nas campanhas</span></div>' +
      '<div class="cmp-kpi"><b>' + (L.length - comC) + '</b><span>sem nenhum contato</span></div>' +
      '<div class="cmp-kpi"><b>' + totC + '</b><span>contatos nessas empresas</span></div>' +
      '<div class="cmp-kpi"><b>' + L.filter(function (o) { return o.neg.ab.length || o.neg.v26.length; }).length + '</b><span>com negociação aberta ou venda em 2026 (não abordar a frio)</span></div>' +
      '<div class="cmp-kpi"><b>' + totA + '</b><span>conectados</span></div>' +
      '<div class="cmp-kpi"><b>' + totI + '</b><span>interações registradas</span></div>' +
      '<div class="cmp-kpi"><b>' + D.semEmp + '</b><span>contatos sem empresa vinculada (não entram nesta conta)</span></div></div>' +
      '<div class="cmp-bar"><input data-ef="q" placeholder="Buscar empresa..." value="' + esc(f.q) + '" style="min-width:230px">' +
      '<select data-ef="cl">' + op('TARGET', 'Classe: TARGET', f.cl) + op('ICP A', 'Classe: ICP A', f.cl) + op('ICP B', 'Classe: ICP B', f.cl) + op('ICP C', 'Classe: ICP C', f.cl) + op('ICP D', 'Classe: ICP D', f.cl) + op('FORA', 'Classe: FORA', f.cl) + op('conf', 'Classe a confirmar', f.cl) + op('', 'Todas as classificadas', f.cl) + '</select>' +
      '<select data-ef="sit">' + op('', 'Todas as TARGET', f.sit) + op('com', 'Com contatos', f.sit) + op('sem', 'Sem nenhum contato', f.sit) + op('int', 'Com interações', f.sit) + '</select>' +
      '<select data-ef="ord">' + op('contatos', 'Mais contatos primeiro', f.ord) + op('inter', 'Mais interações primeiro', f.ord) + op('ult', 'Atividade mais recente', f.ord) + op('nome', 'Nome (A–Z)', f.ord) + '</select>' +
      '<button class="cmp-btn p" data-vinc="1">Vincular contatos sem empresa (' + D.semEmp + ')</button>' +
      '<span class="cmp-msg" style="margin:0">' + vis.length + ' de ' + L.length + ' empresas</span></div>' +
      '<table><tr><th>Empresa</th><th>Classe</th><th>Contatos</th><th>Conectados</th><th>Responderam</th><th>Interações</th><th>Nota média</th><th>Leads no SIGE</th><th>Negociação</th><th>Última atividade</th></tr>' +
      vis.map(function (o) {
        return '<tr data-emp="' + esc(o.emp.__id) + '" style="cursor:pointer" title="Ver contatos e histórico"><td><b>' + esc(o.nome) + '</b>' +
          (o.emp.segmento ? '<br><small>' + esc(o.emp.segmento) + '</small>' : '') + '</td><td>' + clBadge(o) + '</td><td>' +
          (o.its.length ? o.its.length : '<small>sem contato</small>') + '</td><td>' + o.ace + '</td><td>' + o.res + '</td><td>' + o.inter + '</td><td>' +
          (o.its.length ? o.media : '') + '</td><td>' + o.leads + '</td><td>' + negTxt(o) + '</td><td>' + (o.ult ? br(o.ult.slice(0, 10)) + '/' + o.ult.slice(0, 4) : '') + '</td></tr>';
      }).join('') + '</table>' +
      '<p class="cmp-msg">Clique na empresa para ver os contatos e o histórico. Interações = interação, mensagem e resposta recebida registradas no histórico dos contatos.</p>';
    return h;
  }
  function empDetalhe(id) {
    var o = empLinhas().linhas.find(function (x) { return String(x.emp.__id) === String(id); });
    if (!o) return;
    var evs = [];
    o.its.forEach(function (p) {
      var nm = ((p.it.nome || '') + ' ' + (p.it.sobrenome || '')).trim();
      eventos(p.it).forEach(function (e) { evs.push({ ts: String(e.ts), tipo: e.tipo, texto: e.texto || '', nm: nm }); });
    });
    evs.sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var cont = o.its.slice().sort(function (a, b) { return b.c.total - a.c.total; }).map(function (p) {
      var it = p.it;
      return '<tr><td><b>' + esc(((it.nome || '') + ' ' + (it.sobrenome || '')).trim()) + '</b><br><small>' + esc(it.cargo || '') + '</small></td><td>' + esc(it.estado || 'Na fila') + '</td><td>' + p.c.total + '</td><td><button class="cmp-btn" data-hi2="' + esc(it.__id) + '">Histórico</button></td></tr>';
    }).join('');
    var ov = modal(o.nome + ' — ' + o.cl,
      '<div class="cmp-msg" style="margin-top:0">' + o.its.length + ' contato(s) · ' + o.ace + ' conectado(s) · ' + o.res + ' respondeu(ram) · ' + o.inter + ' interação(ões) · ' + o.leads + ' lead(s) no SIGE</div>' +
      '<h4>Classe</h4><div class="cmp-bar" style="margin:0 0 8px"><select data-cl>' + CLASSES.map(function (c) { return '<option' + (c === o.cl ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select><button class="cmp-btn p" data-clsave="1">Salvar classe</button><small>Situação atual: ' + o.conf + '. Ao salvar, fica confirmada com seu nome e a data de hoje.</small></div>' +
      '<h4>Negociações no SIGE</h4>' + (o.neg.todos.length ? ((o.neg.ab.length || o.neg.v26.length) ? '<p class="cmp-msg" style="color:#B23A48">Atenção: negociação aberta ou venda em 2026. Não abordar a frio — alinhar antes com o consultor responsável.</p>' : '') + '<table><tr><th>Situação</th><th>Serviço</th><th>Consultor</th><th>Período</th></tr>' + o.neg.todos.slice().sort(function (a, b) { return String(b.y || '').localeCompare(String(a.y || '')) || (Number(b.m || 0) - Number(a.m || 0)); }).slice(0, 30).map(function (l) { return '<tr><td>' + esc(l.status || '') + '</td><td>' + esc(l.serv || '') + '</td><td>' + esc(l.cons || '') + '</td><td>' + (l.m && l.y ? pad(Number(l.m)) + '/' + esc(l.y) : '') + '</td></tr>'; }).join('') + '</table>' : '<p class="cmp-msg">Nenhum lead/negociação desta empresa no SIGE.</p>') +
      
      '<h4>Contatos</h4>' + (cont ? '<table><tr><th>Contato</th><th>Situação</th><th>Nota</th><th></th></tr>' + cont + '</table>' : '<p class="cmp-msg">Nenhum contato desta empresa nas campanhas ainda.</p>') +
      '<h4>Histórico da empresa</h4><ul class="cmp-tl">' + (evs.length ? evs.slice(0, 80).map(function (e) {
        return '<li><b>' + esc(e.tipo) + '</b> · ' + esc(e.nm) + ' · ' + br(e.ts.slice(0, 10)) + '/' + e.ts.slice(0, 4) + (e.texto ? '<small>' + esc(e.texto) + '</small>' : '') + '</li>';
      }).join('') + (evs.length > 80 ? '<li><small>Mostrando os 80 mais recentes de ' + evs.length + '.</small></li>' : '') : '<li><small>Nenhuma interação registrada.</small></li>') + '</ul>',
      '<button class="cmp-btn" data-vc1="1">Vincular contato a esta empresa</button><button class="cmp-btn" data-x="1">Fechar</button>');
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); });
    ov.querySelector('[data-clsave]').addEventListener('click', async function (ev) {
      var b = ev.target, c = ov.querySelector('[data-cl]').value;
      b.disabled = true; b.textContent = 'Gravando...';
      try { await salvarClasse(o.emp, c); ov.remove(); render(); empDetalhe(id); } catch (x) { b.disabled = false; b.textContent = 'Falhou — tentar de novo'; }
    });
    ov.querySelector('[data-vc1]').addEventListener('click', function () { ov.remove(); vincularUm(o.emp); });
    ov.querySelectorAll('[data-hi2]').forEach(function (el) { el.addEventListener('click', function () { ov.remove(); historico(el.dataset.hi2); }); });
  }

  /* ---------- vínculo de contatos sem empresa (13/11/2026, Léo) ----------
     Contatos da sincronização do LinkedIn chegam só com nome e perfil. Aqui o usuário escolhe a empresa do cadastro
     (com sugestão automática pelo nome, quando houver, ou lida de um CSV com perfil + empresa). O vínculo é gravado
     no contato e registrado no histórico com o usuário. Não promove lead automaticamente. */
  function vcN(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(s a|sa|ltda|brasil|do|da|de|industria|comercio|e|cia|grupo)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  function vcPerfil(u) { return String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').split('?')[0].split('#')[0].replace(/\/+$/, ''); }
  function vcIndice() {
    var idx = {}, lab = {}, rot = {}, lista = [];
    S.empresas.forEach(function (e) {
      var nome = e.cliente || e.razaoSocial || e.nomeFantasia;
      if (!nome) return;
      var l = nome;
      if (lab[l]) l = nome + ' #' + e.__id;
      lab[l] = e; rot[String(e.__id)] = l; lista.push({ l: l, e: e });
      [e.cliente, e.razaoSocial, e.nomeFantasia].forEach(function (v) {
        var k = vcN(v);
        if (!k) return;
        if (!idx[k] || (String(e.target || '').toUpperCase() === 'TARGET' && String(idx[k].target || '').toUpperCase() !== 'TARGET')) idx[k] = e;
      });
    });
    return { idx: idx, lab: lab, rot: rot, lista: lista };
  }
  function vcAcha(nome, I) {
    var k = vcN(nome);
    if (!k) return null;
    if (I.idx[k]) return I.idx[k];
    var ks = Object.keys(I.idx).filter(function (x) { return x.length >= 4 && (k.indexOf(x) === 0 || x.indexOf(k) === 0); });
    return ks.length === 1 ? I.idx[ks[0]] : null;
  }
  async function vcGravar(pares) {
    var ok = 0, err = 0;
    for (var i = 0; i < pares.length; i++) {
      var cur = S.itens.find(function (x) { return String(x.__id) === String(pares[i].id); });
      if (!cur) continue;
      var e = pares[i].emp;
      var nome = e.cliente || e.razaoSocial || e.nomeFantasia;
      var campos = { empresaId: String(e.__id), empresaNome: nome };
      campos = Object.assign({}, aplicaEvento(cur, 'Observação', hoje(), 'Empresa vinculada: ' + nome), campos);
      try { await jpost('/api/campanhas', 'PATCH', { id: cur.__id, fields: campos }); Object.assign(cur, campos); ok++; } catch (x) { err++; }
    }
    return { ok: ok, err: err };
  }
  function vincular() {
    var I = vcIndice(), st = S.vc || (S.vc = { sug: {}, q: '', so: 'sug', conf: false });
    var ov = modal('Vincular contatos sem empresa', '<div data-vcorpo></div>', '<button class="cmp-btn" data-x="1">Fechar</button>');
    var md = ov.querySelector('.cmp-md');
    md.style.width = 'min(1000px, 96vw)'; md.style.maxWidth = '96vw';
    ov.querySelector('[data-x]').addEventListener('click', function () { ov.remove(); render(); });
    function pend() { return S.itens.filter(function (it) { return !kbInat(it) && !empresaDe(it); }); }
    function resolve(label) { return I.lab[String(label || '').trim()] || null; }
    function desenha(aviso) {
      var P = pend(), q = norm(st.q);
      P.forEach(function (it) {
        var id = String(it.__id);
        if (!(id in st.sug)) { var e = vcAcha(it.empresaNome, I); st.sug[id] = e ? I.rot[String(e.__id)] : ''; }
      });
      var nSug = P.filter(function (it) { return st.sug[String(it.__id)]; }).length;
      var vis = P.filter(function (it) {
        if (st.so === 'sug' && !st.sug[String(it.__id)]) return false;
        if (q && norm([it.nome, it.sobrenome, it.cargo, it.empresaNome].join(' ')).indexOf(q) < 0) return false;
        return true;
      });
      var tr = vis.slice(0, 40).map(function (it) {
        var id = esc(it.__id), u = String(it.linkedinUrl || '');
        return '<tr><td><b>' + esc(((it.nome || '') + ' ' + (it.sobrenome || '')).trim()) + '</b><br><small>' + esc(it.cargo || '') + (it.empresaNome ? ' · veio como: ' + esc(it.empresaNome) : '') + '</small></td><td>' +
          (/^https?:\/\//i.test(u) ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">perfil</a>' : '') + '</td><td><input list="cmp-emps" data-vc="' + id + '" value="' + esc(st.sug[String(it.__id)] || '') + '" placeholder="Digite para buscar a empresa..." style="min-width:250px"></td><td><button class="cmp-btn" data-vc1="' + id + '">Vincular</button></td></tr>';
      }).join('');
      var nAll = vis.filter(function (it) { return resolve(st.sug[String(it.__id)]); }).length;
      var corpo = ov.querySelector('[data-vcorpo]');
      corpo.innerHTML = '<div class="cmp-msg" style="margin-top:0">' + P.length + ' contato(s) sem empresa · ' + nSug + ' com sugestão automática. Escolha a empresa do cadastro e clique em Vincular. Cada vínculo fica registrado no histórico do contato, com o seu usuário.</div>' +
        '<div class="cmp-bar"><input data-vq placeholder="Buscar contato..." value="' + esc(st.q) + '" style="min-width:200px">' +
        '<select data-vso><option value="">Todos</option><option value="sug"' + (st.so === 'sug' ? ' selected' : '') + '>Só com sugestão</option></select>' +
        '<button class="cmp-btn" data-vcsv="1">Atualizar por CSV</button>' +
        '<button class="cmp-btn p" data-vall="1"' + (nAll ? '' : ' disabled') + '>' + (st.conf ? 'Confirmar vínculo de ' + nAll + ' contato(s)' : 'Aceitar as ' + nAll + ' sugestões listadas') + '</button>' +
        '<span class="cmp-msg" style="margin:0">' + vis.length + ' na lista (mostrando até 40)</span></div>' +
        (aviso ? '<div class="cmp-msg">' + esc(aviso) + '</div>' : '') +
        '<datalist id="cmp-emps">' + I.lista.map(function (x) { return '<option value="' + esc(x.l) + '" label="' + (String(x.e.target || '').toUpperCase() === 'TARGET' ? 'TARGET' : '') + '"></option>'; }).join('') + '</datalist>' +
        (tr ? '<table><tr><th>Contato</th><th>LinkedIn</th><th>Empresa do cadastro</th><th></th></tr>' + tr + '</table>' : '<p class="cmp-msg">Nenhum contato nesta lista. Use "Todos" para ver os que não têm sugestão.</p>');
      corpo.querySelector('[data-vq]').addEventListener('change', function (ev) { st.q = ev.target.value; st.conf = false; desenha(); });
      corpo.querySelector('[data-vso]').addEventListener('change', function (ev) { st.so = ev.target.value; st.conf = false; desenha(); });
      corpo.querySelectorAll('[data-vc]').forEach(function (el) { el.addEventListener('input', function () { st.sug[el.dataset.vc] = el.value; st.conf = false; }); });
      corpo.querySelectorAll('[data-vc1]').forEach(function (el) {
        el.addEventListener('click', async function () {
          var id = el.dataset.vc1, e = resolve(st.sug[id]);
          if (!e) { desenha('Escolha uma empresa da lista de sugestões antes de vincular.'); return; }
          el.disabled = true;
          var r = await vcGravar([{ id: id, emp: e }]);
          delete st.sug[id];
          desenha(r.ok ? 'Vinculado a ' + (e.cliente || e.razaoSocial) + '.' : 'Não foi possível gravar o vínculo.');
        });
      });
      corpo.querySelector('[data-vall]').addEventListener('click', async function () {
        if (!st.conf) { st.conf = true; desenha(); return; }
        st.conf = false;
        var pares = vis.map(function (it) { return { id: String(it.__id), emp: resolve(st.sug[String(it.__id)]) }; }).filter(function (p) { return p.emp; });
        this.disabled = true;
        var r = await vcGravar(pares);
        pares.forEach(function (p) { delete st.sug[p.id]; });
        desenha(r.ok + ' contato(s) vinculado(s)' + (r.err ? '; ' + r.err + ' com erro' : '') + '.');
      });
      corpo.querySelector('[data-vcsv]').addEventListener('click', function () {
        var fi = document.createElement('input');
        fi.type = 'file'; fi.accept = '.csv,text/csv,text/plain';
        fi.onchange = async function () {
          var f = fi.files[0];
          if (!f) return;
          var rows = parseCsv(await f.text());
          if (rows.length < 2) { desenha('CSV vazio.'); return; }
          var cab = rows[0].map(norm);
          var ci = -1, ce = -1;
          cab.forEach(function (c, i) {
            if (ci < 0 && (c.indexOf('linkedin') > -1 || c === 'perfil' || c === 'url' || c === 'profile url')) ci = i;
            if (ce < 0 && (c === 'empresa' || c === 'company' || c === 'company name' || c.indexOf('empresa') === 0)) ce = i;
          });
          if (ci < 0 || ce < 0) { desenha('Não achei as colunas de perfil do LinkedIn e de empresa na primeira linha.'); return; }
          var mapa = {};
          for (var r = 1; r < rows.length; r++) { var k = vcPerfil(rows[r][ci]); if (k && rows[r][ce]) mapa[k] = String(rows[r][ce]).trim(); }
          var casou = 0, achou = 0, sem = 0;
          pend().forEach(function (it) {
            var nm = mapa[vcPerfil(it.linkedinUrl)];
            if (!nm) return;
            casou++;
            var e = vcAcha(nm, I);
            if (e) { st.sug[String(it.__id)] = I.rot[String(e.__id)]; achou++; } else sem++;
          });
          st.so = 'sug'; st.conf = false;
          desenha('CSV lido: ' + casou + ' contato(s) casado(s) pelo perfil; ' + achou + ' com empresa encontrada no cadastro (sugestão preenchida, confira e confirme); ' + sem + ' com empresa que não existe no cadastro.');
        };
        fi.click();
      });
    }
    desenha();
  }

  function bind() {
    var h = S.host;
    h.querySelectorAll('[data-vis]').forEach(function (el) { el.addEventListener('click', function () { S.vis = el.dataset.vis; try { localStorage.setItem('cmpVis', S.vis); } catch (e) {} render(); }); });
    h.querySelectorAll('[data-sec]').forEach(function (el) { el.addEventListener('click', function () { S.sec = S.sec === el.dataset.sec ? 'ativos' : el.dataset.sec; render(); }); });
    h.querySelectorAll('[data-ina]').forEach(function (el) { el.addEventListener('click', function () { kbMover(el.dataset.ina, 'Inativo'); }); });
    h.querySelectorAll('[data-lix]').forEach(function (el) { el.addEventListener('click', function () { kbMover(el.dataset.lix, 'Lixeira'); }); });
    h.querySelectorAll('[data-rea]').forEach(function (el) { el.addEventListener('click', function () { kbMover(el.dataset.rea, 'Reativar'); }); });
    h.querySelectorAll('[data-del]').forEach(function (el) { el.addEventListener('click', function () { kbExcluir(el.dataset.del); }); });
    h.querySelectorAll('[data-sel]').forEach(function (el) { el.addEventListener('change', function () { S.selLix = S.selLix || {}; if (el.checked) S.selLix[el.dataset.sel] = 1; else delete S.selLix[el.dataset.sel]; render(); }); });
    h.querySelectorAll('[data-selall]').forEach(function (el) { el.addEventListener('change', function () { S.selLix = {}; if (el.checked) S.itens.forEach(function (x) { if (x.estado === 'Lixeira') S.selLix[x.__id] = 1; }); render(); }); });
    h.querySelectorAll('[data-selallb]').forEach(function (el) { el.addEventListener('click', function () { S.selLix = {}; S.itens.forEach(function (x) { if (x.estado === 'Lixeira') S.selLix[x.__id] = 1; }); render(); }); });
    h.querySelectorAll('[data-selnone]').forEach(function (el) { el.addEventListener('click', function () { S.selLix = {}; render(); }); });
    h.querySelectorAll('[data-delsel]').forEach(function (el) { el.addEventListener('click', function () { kbExcluirLote('sel'); }); });
    h.querySelectorAll('[data-delall]').forEach(function (el) { el.addEventListener('click', function () { kbExcluirLote('all'); }); });
    h.querySelectorAll('[data-fil]').forEach(function (el) { el.addEventListener('click', function () { S.fil = !S.fil; render(); }); });
    h.querySelectorAll('[data-kbo]').forEach(function (el) { el.addEventListener('change', function () { S.kbOrd = S.kbOrd || {}; S.kbOrd[el.dataset.kbo] = el.value; try { localStorage.setItem('cmpKbOrd', JSON.stringify(S.kbOrd)); } catch (e) {} render(); }); });
    h.querySelectorAll('[data-kbt]').forEach(function (el) { el.addEventListener('click', function (ev) { ev.stopPropagation(); S.kbMin = S.kbMin || {}; S.kbMin[el.dataset.kbt] = !S.kbMin[el.dataset.kbt]; try { localStorage.setItem('cmpKbMin', JSON.stringify(S.kbMin)); } catch (e) {} render(); }); });
    h.querySelectorAll('.kb-card').forEach(function (c) { c.addEventListener('dragstart', function (ev) { ev.dataTransfer.setData('text/plain', c.dataset.id); ev.dataTransfer.effectAllowed = 'move'; c.classList.add('drag'); }); c.addEventListener('dragend', function () { c.classList.remove('drag'); }); });
    h.querySelectorAll('.kb-col').forEach(function (col) { col.addEventListener('dragover', function (ev) { ev.preventDefault(); col.classList.add('over'); }); col.addEventListener('dragleave', function () { col.classList.remove('over'); }); col.addEventListener('drop', function (ev) { ev.preventDefault(); col.classList.remove('over'); var id = ev.dataTransfer.getData('text/plain'); var novo = col.dataset.estado; var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (!it || (it.estado || 'Na fila') === novo) return; if (!confirm('Mover ' + (it.nome || '') + ' ' + (it.sobrenome || '') + ' de "' + (it.estado || 'Na fila') + '" para "' + novo + '"?')) return; salvar(id, { estado: novo }); }); });
    h.querySelectorAll('[data-f]').forEach(function (el) { el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', function () { S.f[el.dataset.f] = el.value; if (el.tagName === 'INPUT') { clearTimeout(S._t); S._t = setTimeout(function () { render(); var i = h.querySelector('[data-f="q"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250); } else render(); }); });
    h.querySelectorAll('[data-cs]').forEach(function (el) { el.addEventListener('click', function () { var k = el.dataset.cs; if (S.f.cs === k) { if (S.f.cd === 'asc') S.f.cd = 'desc'; else { S.f.cs = ''; S.f.cd = 'asc'; } } else { S.f.cs = k; S.f.cd = k === 'nota' ? 'desc' : 'asc'; } render(); }); });
    h.querySelectorAll('[data-c]').forEach(function (el) { el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', function () { S.f.col = S.f.col || {}; S.f.col[el.dataset.c] = el.value; if (el.tagName === 'INPUT') { clearTimeout(S._t); S._t = setTimeout(function () { render(); var i = S.host.querySelector('[data-c="' + el.dataset.c + '"]'); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { } } }, 250); } else render(); }); });
    h.querySelectorAll('[data-limpar]').forEach(function (el) { el.addEventListener('click', function () { S.f = { conta: S.f.conta || '', q: '', campanha: '', estado: '', acao: '', qual: '', ord: '', cs: '', cd: 'asc', col: {} }; render(); }); });
    h.querySelectorAll('[data-conta]').forEach(function (el) { el.addEventListener('click', function () { S.f.conta = el.dataset.conta; render(); }); });
var cons = h.querySelector('[data-cons]'); if (cons) cons.addEventListener('input', function () { S.cons = cons.value; });
    h.querySelectorAll('[data-est]').forEach(function (el) { el.addEventListener('change', function () { salvar(el.dataset.est, { estado: el.value }); }); });
    h.querySelectorAll('[data-pres]').forEach(function (el) { el.addEventListener('click', function () { S.pres = !S.pres; render(); }); });
    h.querySelectorAll('[data-det]').forEach(function (el) { el.addEventListener('click', function () { S.det = !S.det; }); });
    if (!S._esc) { S._esc = 1; document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.pres) { S.pres = false; render(); } }); }
    h.querySelectorAll('[data-aba]').forEach(function (el) { el.addEventListener('click', function () { S.aba = el.dataset.aba; render(); }); });
    h.querySelectorAll('[data-emp]').forEach(function (el) { el.addEventListener('click', function () { empDetalhe(el.dataset.emp); }); });
    h.querySelectorAll('[data-vinc]').forEach(function (el) { el.addEventListener('click', function () { vincular(); }); });
    h.querySelectorAll('[data-ef]').forEach(function (el) {
      el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', function () {
        var k = el.dataset.ef, pos = el.selectionStart;
        S.ef[k] = el.value; render();
        var n = h.querySelector('[data-ef="' + k + '"]');
        if (n && el.tagName === 'INPUT') { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) { } }
      });
    });
    h.querySelectorAll('[data-hi]').forEach(function (el) { el.addEventListener('click', function () { historico(el.dataset.hi); }); });
    h.querySelectorAll('[data-ed]').forEach(function (el) { el.addEventListener('click', function () { editar(el.dataset.ed); }); });
    h.querySelectorAll('[data-pr]').forEach(function (el) { el.addEventListener('click', function () { promover(el.dataset.pr); }); });
    h.querySelectorAll('[data-a]').forEach(function (el) { el.addEventListener('click', function () { if (el.dataset.a === 'novo') editar(''); else importar(); }); });
  }

  async function salvar(id, campos) {
    var cur = S.itens.find(function (x) { return String(x.__id) === String(id); });
    if (cur && campos.estado && campos.estado !== (cur.estado || 'Na fila') && !campos.historicoJson) {
      /* mudança de estado pela lista também entra no histórico (convite/aceite/resposta ganham o evento certo) */
      var map = { 'Convite enviado': 'Convite enviado', 'Conectado': 'Aceite', 'Em conversa': 'Resposta recebida', 'Sem fit': 'Observação', 'Não contatar': 'Observação' };
      var tp = map[campos.estado];
      if (tp) { var extra = aplicaEvento(cur, tp, hoje(), tp === 'Observação' ? 'Estado alterado para ' + campos.estado : ''); campos = Object.assign({}, extra, campos); }
    }
    try { await jpost('/api/campanhas', 'PATCH', { id: id, fields: campos }); var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (it) Object.assign(it, campos); S.msg = ''; }
    catch (e) { S.msg = 'Não foi possível salvar: ' + e.message; }
    render();
    auto(S.itens.find(function (x) { return String(x.__id) === String(id); }));
  }

  /* ---------- modal ---------- */
  function modal(titulo, corpo, botoes) {
    var ov = document.createElement('div'); ov.className = 'cmp-ov cmp';
    ov.innerHTML = '<div class="cmp-md"><h3>' + esc(titulo) + '</h3>' + corpo + '<div class="cmp-act" style="justify-content:flex-end;margin-top:14px">' + botoes + '</div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov); return ov;
  }
  function campo(l, n, v, extra) { return '<label' + (extra && extra.w ? ' class="w"' : '') + '>' + l + '<input data-k="' + n + '" value="' + esc(v || '') + '"></label>'; }
  function sel(l, n, v, ops) { return '<label>' + l + '<select data-k="' + n + '">' + ops.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>'; }

  function scoreHtml(it) {
    var c = calc(it), tr = it.tipoResposta || '';
    var aceitou = !!(it.dataAceite || ['Conectado', 'Em conversa', 'Qualificado'].indexOf(it.estado) > -1);
    var pend = !aceitou && (it.estado === 'Convite enviado' || !!it.dataConvite);
    var qOk = qualOk(c.qual), cg = pontosCargo(it.cargo), respondeu = it.respondeu === 'SIM' || !!tr, rp = respondeu ? (TRESP_PTS[tr] || 0) : 0;
    function lin(nome, det, base, pts, cor) { return '<tr><td>' + nome + '<small>' + esc(det) + '</small></td><td class="sc-n">' + base + '</td><td class="sc-n"><span class="sc-p ' + cor + '">' + pts + '</span></td></tr>'; }
    var linhas = lin('Empresa TARGET ou ICP A', c.qual === 'TARGET' ? 'TARGET' : c.qual === 'ICP A' ? 'ICP A' : c.qual === 'FORA' ? 'Fora do crit\u00e9rio' : 'Sem empresa', 25, c.qual && qOk ? 25 : 0, qOk ? 'ok' : 'bad')
      + lin('Setor e porte compat\u00edveis', qOk ? 'Compat\u00edvel (vem da classifica\u00e7\u00e3o da empresa)' : 'N\u00e3o compat\u00edvel', 15, qOk ? 15 : 0, qOk ? 'ok' : 'bad')
      + lin('Cargo / persona', it.cargo || 'Sem cargo', 20, cg, cg >= 20 ? 'ok' : cg > 0 ? 'warn' : 'bad')
      + lin('Convite aceito', aceitou ? 'Convite aceito' : pend ? 'Convite pendente' : 'Convite n\u00e3o enviado', 10, aceitou ? 10 : 0, aceitou ? 'ok' : pend ? 'warn' : 'mut')
      + lin('Resposta recebida', respondeu ? (tr || 'Respondeu, tipo n\u00e3o classificado') : 'Sem resposta', 30, rp, rp >= 30 ? 'ok' : rp > 0 ? 'warn' : respondeu ? 'bad' : 'mut');
    var fim = c.bloqueio ? c.bloqueio : c.ok ? 'Pronto para promover ao Kanban' : (c.razao || '');
    var cor = c.bloqueio ? 'bad' : c.ok ? 'ok' : c.total >= 40 ? 'warn' : 'bad';
    return '<div class="sc"><table><tr><th>Crit\u00e9rio</th><th class="sc-n">Base</th><th class="sc-n">Atingido</th></tr>' + linhas + '<tr class="sc-t"><td>Nota final<small>' + esc(fim) + '</small></td><td class="sc-n">100</td><td class="sc-n"><span class="sc-p ' + cor + '">' + c.total + '</span></td></tr></table>' + (it.resumoResposta ? '<div class="sc-r"><b>\u00daltima resposta:</b> ' + esc(it.resumoResposta) + '</div>' : '') + '</div>';
  }
  function histBlock(it) {
    var ev = eventos(it).slice().reverse();
    var li = ev.length ? ev.map(function (e) { return '<li><b>' + esc(e.tipo) + '</b> \u00b7 ' + br(String(e.ts).slice(0, 10)) + '/' + String(e.ts).slice(0, 4) + (e.texto ? '<small>' + esc(e.texto) + '</small>' : '') + '</li>'; }).join('') : '<li><small>Nenhuma intera\u00e7\u00e3o registrada.</small></li>';
    var aceitou = !!(it.dataAceite || ['Conectado', 'Em conversa', 'Qualificado'].indexOf(it.estado) > -1);
    var cv = it.dataConvite ? kbDmy(String(it.dataConvite).slice(0, 10)) : 'sem registro (conex\u00e3o anterior ao sistema)';
    var ac = it.dataAceite ? kbDmy(String(it.dataAceite).slice(0, 10)) : aceitou ? 'sem registro' : 'ainda n\u00e3o aceitou';
    return '<h4>Hist\u00f3rico</h4><div class="cmp-msg" style="margin-top:0">Convite: ' + cv + ' \u00b7 Aceite: ' + ac + '</div><ul class="cmp-tl">' + li + '</ul><button class="cmp-btn" data-regint>Registrar intera\u00e7\u00e3o</button>';
  }
  function editar(id) {
    var it = id ? S.itens.find(function (x) { return String(x.__id) === String(id); }) : null; var v = it || { estado: 'Na fila', campanha: '' };
    var camps = S.itens.map(function (i) { return i.campanha; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
    var ov = modal(it ? 'Editar contato' : 'Novo contato',
      (it ? scoreHtml(it) : '') + '<div class="cmp-g">' + campo('Nome', 'nome', v.nome) + campo('Sobrenome', 'sobrenome', v.sobrenome) + campo('Cargo', 'cargo', v.cargo) + campo('Empresa', 'empresaNome', v.empresaNome) +
      campo('Link do perfil no LinkedIn', 'linkedinUrl', v.linkedinUrl, { w: 1 }) + campo('E-mail', 'email', v.email) + campo('Telefone', 'telefone', v.telefone) +
      '<label>Campanha<input data-k="campanha" list="cmp-dl-camp" value="' + esc(v.campanha || '') + '"><datalist id="cmp-dl-camp">' + camps.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></label>' +
      campo('Lista de origem (TARGET MED, CPMT...)', 'listaOrigem', v.listaOrigem) +
        sel('Conta do LinkedIn', 'contaLinkedin', v.contaLinkedin || (it ? contaDe(v) : (S.f.conta || EU || CONTAS[0])), (v.contaLinkedin && CONTAS.indexOf(v.contaLinkedin) < 0) ? CONTAS.concat([v.contaLinkedin]) : CONTAS) +
      sel('Estado', 'estado', v.estado || 'Na fila', ESTADOS) + sel('Passo da cadência', 'passo', v.passo || '', (v.passo && PASSOS.indexOf(v.passo) < 0) ? PASSOS.concat([v.passo]) : PASSOS) +
      sel('Qualificação da empresa', 'empresaTag', v.empresaTag || '', ['', 'TARGET', 'ICP A', 'FORA']) + '</div>' + (it ? histBlock(it) : '') + '<div class="cmp-msg" id="cmp-em"></div>',
      '<button class="cmp-btn" data-x>Cancelar</button><button class="cmp-btn p" data-s>Salvar</button>');
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); };
    var rb = ov.querySelector('[data-regint]'); if (rb) rb.onclick = function () { ov.remove(); historico(it.__id); };
    ov.querySelector('[data-s]').onclick = async function () {
      var d = {}; ov.querySelectorAll('[data-k]').forEach(function (el) { d[el.dataset.k] = el.value.trim(); });
      if (!d.nome) { ov.querySelector('#cmp-em').textContent = 'Informe o nome.'; return; }
      var emp = empresaDe(Object.assign({}, d)); d.empresaId = emp ? String(emp.__id) : '';
      if (!it && !qualOk(qualif(d))) { ov.querySelector('#cmp-em').textContent = 'Regra de Ouro: só entram na campanha contatos de empresa TARGET ou ICP A, e esta empresa não qualifica. Se ela for TARGET ou ICP A, ajuste a Qualificação da empresa.'; return; }
      try {
        if (it) { await jpost('/api/campanhas', 'PATCH', { id: it.__id, fields: d }); Object.assign(it, d); }
        else { var j = await jpost('/api/campanhas', 'POST', d); S.itens.push(j.item || Object.assign({ __id: j.id }, d)); }
        ov.remove(); S.msg = ''; render();
        if (it) auto(it);
      } catch (e) { ov.querySelector('#cmp-em').textContent = 'Erro ao salvar: ' + e.message; }
    };
  }

  /* ---------- histórico do contato ---------- */
  function historico(id) {
    var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (!it) return;
    function tl() {
      var ev = eventos(it).slice().reverse();
      return ev.length ? ev.map(function (e) { return '<li><b>' + esc(e.tipo) + '</b> · ' + br(String(e.ts).slice(0, 10)) + '/' + String(e.ts).slice(0, 4) + (e.derivado ? ' <small style="display:inline">(a partir das datas do cadastro)</small>' : '') + (e.texto ? '<small>' + esc(e.texto) + '</small>' : '') + '</li>'; }).join('') : '<li><small>Nenhuma interação registrada.</small></li>';
    }
    var p = proxima(it);
    var ov = modal('Histórico — ' + ((it.nome || '') + ' ' + (it.sobrenome || '')).trim(),
      '<div class="cmp-msg" style="margin-top:0">' + esc(it.empresaNome || '') + ' · ' + esc(it.estado || 'Na fila') + '</div>' +
      '<h4>Próxima ação</h4><div style="margin-bottom:12px" data-prox>' + celProxima(p) + '</div>' +
      '<h4>Linha do tempo</h4><ul class="cmp-tl" data-tl>' + tl() + '</ul>' +
      '<h4>Registrar interação</h4><div class="cmp-g">' + sel('Tipo', 'tipo', 'Observação', TIPOS) + campo('Data (AAAA-MM-DD)', 'data', hoje()) + sel('Tipo da resposta (só para Resposta recebida)', 'tresp', '', [''].concat(TRESP)) +
      '<label class="w">Texto / material enviado / resumo da resposta<textarea data-k="texto" rows="2"></textarea></label></div><div class="cmp-msg" id="cmp-hm"></div>',
      '<button class="cmp-btn" data-x>Fechar</button><button class="cmp-btn p" data-s>Registrar</button>');
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); render(); };
    ov.querySelector('[data-s]').onclick = async function () {
      var tipo = ov.querySelector('[data-k="tipo"]').value, data = ov.querySelector('[data-k="data"]').value.trim(), texto = ov.querySelector('[data-k="texto"]').value.trim(), m = ov.querySelector('#cmp-hm');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { m.textContent = 'Use a data no formato AAAA-MM-DD.'; return; }
      var campos = aplicaEvento(it, tipo, data, texto), tresp = ov.querySelector('[data-k="tresp"]').value;
      if (tipo === 'Resposta recebida' && tresp) campos.tipoResposta = tresp;
      try {
        await jpost('/api/campanhas', 'PATCH', { id: it.__id, fields: campos }); Object.assign(it, campos);
        ov.querySelector('[data-tl]').innerHTML = tl(); ov.querySelector('[data-prox]').innerHTML = celProxima(proxima(it));
        ov.querySelector('[data-k="texto"]').value = ''; m.textContent = 'Registrado.'; auto(it);
      } catch (e) { m.textContent = 'Erro ao salvar: ' + e.message; }
    };
  }

  /* ---------- importação CSV ---------- */
  function parseCsv(txt) {
    var sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < txt.length; i++) {
      var ch = txt[i];
      if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(function (c) { return c.trim(); })) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur); if (row.some(function (c) { return c.trim(); })) rows.push(row);
    return rows;
  }
  var MAPA = { nome: 'nome', sobrenome: 'sobrenome', cargo: 'cargo', empresa: 'empresaNome', linkedin: 'linkedinUrl', perfil: 'linkedinUrl', email: 'email', telefone: 'telefone', campanha: 'campanha', lista: 'listaOrigem', icp: 'icpA', tag: 'empresaTag', conta: 'contaLinkedin' };
  function importar() {
    var ov = modal('Importar lista (CSV)',
      '<p style="font-size:12.5px;color:#8A7A78;margin-top:0">Primeira linha com os títulos das colunas: <b>nome, sobrenome, cargo, empresa, linkedin, email, telefone, campanha, lista, icp</b> (só nome é obrigatório; icp = SIM marca empresa ICP A; tag = TARGET ou ICP A para empresa fora do cadastro). <b>Regra de Ouro:</b> contato de empresa que não seja TARGET nem ICP A não é importado. Separador vírgula ou ponto e vírgula. Contatos que já existem (mesmo perfil ou mesmo nome e empresa) são ignorados.</p>' +
      '<input type="file" accept=".csv,text/csv,.txt" data-file><textarea data-txt rows="8" style="width:100%;margin-top:8px" placeholder="ou cole aqui o conteúdo do CSV"></textarea><div class="cmp-msg" id="cmp-im"></div>',
      '<button class="cmp-btn" data-x>Fechar</button><button class="cmp-btn p" data-go>Importar</button>');
    ov.querySelector('[data-x]').onclick = function () { ov.remove(); };
    ov.querySelector('[data-file]').onchange = function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { ov.querySelector('[data-txt]').value = r.result; }; r.readAsText(f, 'UTF-8'); };
    ov.querySelector('[data-go]').onclick = async function () {
      var msg = ov.querySelector('#cmp-im'), btn = this, rows = parseCsv(ov.querySelector('[data-txt]').value || '');
      if (rows.length < 2) { msg.textContent = 'Nada para importar.'; return; }
      var cab = rows[0].map(function (c) { return MAPA[norm(c)] || ''; });
      if (cab.indexOf('nome') < 0) { msg.textContent = 'Não achei a coluna "nome" na primeira linha.'; return; }
      btn.disabled = true; var ok = 0, dup = 0, err = 0, fora = 0;
      var chaves = {}; S.itens.forEach(function (i) { chaves[chave(i)] = 1; });
      for (var r = 1; r < rows.length; r++) {
        var d = { estado: 'Na fila' };
        cab.forEach(function (k, idx) { if (k) d[k] = (rows[r][idx] || '').trim(); });
        if (d.empresaTag) { var tg0 = d.empresaTag.toUpperCase().replace(/\s+/g, ' '); d.empresaTag = tg0 === 'TARGET' ? 'TARGET' : (tg0 === 'ICP A' || tg0 === 'A' ? 'ICP A' : ''); }
        if (!d.empresaTag && /target/i.test(d.listaOrigem || '')) d.empresaTag = 'TARGET';
      if (!d.contaLinkedin) d.contaLinkedin = S.f.conta || EU || CONTAS[0];
        if (d.icpA) d.icpA = /^(sim|s|a|x|1)$/i.test(d.icpA) ? 'SIM' : '';
        if (!d.nome) continue;
        var ch = chave(d); if (chaves[ch]) { dup++; continue; } chaves[ch] = 1;
        var emp = empresaDe(d); d.empresaId = emp ? String(emp.__id) : '';
        if (!qualOk(qualif(d))) { fora++; continue; }
        try { var j = await jpost('/api/campanhas', 'POST', d); S.itens.push(j.item || Object.assign({ __id: j.id }, d)); ok++; } catch (e) { err++; }
        msg.textContent = 'Importando... ' + ok + ' criados, ' + dup + ' repetidos, ' + fora + ' fora do critério, ' + err + ' com erro.';
      }
      msg.textContent = 'Concluído: ' + ok + ' criados, ' + dup + ' repetidos ignorados, ' + fora + ' fora do critério (Regra de Ouro) ignorados, ' + err + ' com erro.'; btn.disabled = false; render();
    };
  }
  function chave(i) { return i.linkedinUrl ? 'u:' + norm(i.linkedinUrl).replace(/\/+$/, '') : 'n:' + norm((i.nome || '') + ' ' + (i.sobrenome || '') + ' ' + (i.empresaNome || '')); }

  /* ---------- promoção ao Kanban ---------- */
  /* Regra (10/11/2026, Léo): atingiu a pontuação (nota >= NOTA_MIN + resposta, empresa TARGET/ICP A, sem bloqueio) -> abre o cadastro da Empresa
     (se ainda não existir) com o contato do LinkedIn e envia ao Kanban na coluna LEAD NOVO com a tag de campanha 'LKD LS - [Nome da campanha]'. Sem confirmação. */
  async function auto(it) {
    if (!it || S._auto || it.leadIdCriado || it.estado === 'Qualificado') return;
    if (!calc(it).ok) return;
    S._auto = true;
    try { await promover(it.__id, true); } finally { S._auto = false; }
  }
  async function promover(id, auto) {
    var it = S.itens.find(function (x) { return String(x.__id) === String(id); }); if (!it) return;
    var c = calc(it); if (!c.ok) { S.msg = c.razao; render(); return; }
    var cons = (S.cons || 'Léo').trim();
    var txt = 'Promover ' + (it.nome || '') + ' ' + (it.sobrenome || '') + ' (' + (it.empresaNome || '') + ') ao Kanban como LEAD?\n\nNota ' + c.total + ' (fit ' + c.fit + ' + engajamento ' + c.eng + '): ' + c.motivo + '.\nConsultor: ' + cons + '. Fonte: LinkedIn.' + (c.aviso ? '\n\nAtenção: ' + c.aviso : '');
    if (!auto && !window.confirm(txt)) return;
    var emp = c.emp, d = hoje(), dd = new Date(d + 'T00:00:00'), por = (window.__heu || window.__meEmail || '');
    var tagCamp = 'LKD LS - ' + (it.campanha || 'LinkedIn'), empNova = false;
    if (!emp) {
      try {
        var rE = await jpost('/api/empresas', 'POST', { cliente: it.empresaNome, target: c.qual === 'TARGET' ? 'TARGET' : 'NÃO TARGET',
          obs: 'Cadastro aberto automaticamente pela tela Campanhas (LinkedIn), campanha ' + tagCamp + '. Qualificação: ' + c.qual + (it.empresaTagFonte ? ' (' + it.empresaTagFonte + ')' : '') + '. Contato: ' + (it.nome || '') + ' ' + (it.sobrenome || '') + (it.cargo ? ', ' + it.cargo : '') + (it.linkedinUrl ? '. Perfil: ' + it.linkedinUrl : '') + '. Completar CNPJ, endereço e demais dados.' });
        emp = (rE && rE.item) ? rE.item : { cliente: it.empresaNome };
        if (!emp.__id) emp.__id = rE.id;
        if (!emp.__id) throw new Error('cadastro sem identificador');
        S.empresas.push(emp); empNova = true;
      } catch (e) { S.msg = 'Não foi possível abrir o cadastro da empresa: ' + e.message; render(); return; }
    }
    var rec = { dt: d, y: dd.getFullYear(), m: dd.getMonth() + 1, cliente: emp.cliente || emp.razaoSocial || it.empresaNome, empresaId: String(emp.__id), unidade: '', origem: 'NÃO SÓCIOS', cons: cons,
      fonte: 'LinkedIn', campanha: tagCamp, icp: (it.icpA === 'SIM' || c.qual === 'ICP A') ? 'A' : 'NA', prop: 'NÃO', status: 'LEAD', tipo: 'N/A', valor: 0, tc: 'NOVO', serv: 'NA',
      cnpj: emp.cnpj || '', razaoSocial: emp.razaoSocial || '', nome: it.nome || '', contatoSobrenome: it.sobrenome || '', telefone: it.telefone || '', email: it.email || '',
      obs: 'Origem: tela Campanhas (LinkedIn), tag ' + tagCamp + '.' + (empNova ? ' Cadastro da empresa aberto automaticamente.' : '') + ' Nota ' + c.total + ' = ' + c.motivo + '.' + (it.linkedinUrl ? ' Perfil: ' + it.linkedinUrl + '.' : '') + (it.resumoResposta ? ' Última resposta: ' + it.resumoResposta : ''),
      histEventosJson: JSON.stringify([{ ts: new Date().toISOString(), texto: 'Lead criado pela tela Campanhas (LinkedIn) — nota ' + c.total + ': ' + c.motivo, por: por || '(você)' }]) };
    try {
      var j = await jpost('/api/leads', 'POST', rec);
      /* contato: cria em Contatos_Comercial se ainda não existir (mesmo e-mail, ou mesmo nome na mesma empresa) */
      try {
        var nm = norm((it.nome || '') + ' ' + (it.sobrenome || ''));
        var ja = S.contatos.some(function (k) { return (it.email && norm(k.email) === norm(it.email)) || (String(k.empresaId || '') === String(emp.__id) && norm((k.nome || '') + ' ' + (k.sobrenome || '')) === nm); });
        if (!ja) await jpost('/api/contatos', 'POST', { nome: it.nome || '', sobrenome: it.sobrenome || '', telefone: it.telefone || '', email: it.email || '', empresaId: String(emp.__id), empresaNome: emp.cliente || emp.razaoSocial || '', tipo: '', cargo: it.cargo || '', obs: it.linkedinUrl ? 'LinkedIn: ' + it.linkedinUrl : '' });
      } catch (e) { /* contato é complemento: não desfaz o lead */ }
      var campos = { estado: 'Qualificado', empresaId: String(emp.__id), leadIdCriado: String(j.id || ''), promovidoEm: new Date().toISOString(), notaTotal: c.total, motivoPromocao: c.motivo };
      await jpost('/api/campanhas', 'PATCH', { id: id, fields: campos }); Object.assign(it, campos);
      S.msg = 'Lead criado no Kanban (coluna LEAD NOVO, tag ' + tagCamp + '): ' + (it.nome || '') + ' — ' + rec.cliente + (empNova ? ' (cadastro da empresa aberto)' : '') + '.';
      if (typeof window.reloadData === 'function') { try { await window.reloadData(); } catch (e) { } }
      try { var cs = await api('/api/contatos'); S.contatos = cs.items || S.contatos; var ls = await api('/api/leads'); S.leads = ls.items || S.leads; } catch (e) { }
    } catch (e) { S.msg = 'Não foi possível promover: ' + e.message; }
    render();
  }

  /* ---------- API pública ---------- */
  window.CampanhasModule = {
    render: function () { if (S.host) render(); },
    mount: async function (host) {
      S.host = host; host.innerHTML = '<div class="cmp"><p class="cmp-msg">Carregando campanhas...</p></div>';
      try { await carregar(); S.msg = ''; } catch (e) { S.msg = 'Não foi possível carregar: ' + e.message; }
      render();
    },
    refresh: async function () { if (!S.host) return; try { await carregar(); } catch (e) { } render(); }
  };
})();
