// crud.js — fábrica de handler GET/POST/PATCH por tipo (leads|vendas|eventos)
const { LISTS, toFields, fromFields } = require('./schema');
const g = require('./graph');
const H = require('./historico');
const A = require('./auditoria');

// Identidade do usuário logado, injetada pela SWA no header x-ms-client-principal (base64 JSON)
function readPrincipal(req) {
  try {
    const h = (req.headers && (req.headers['x-ms-client-principal'] || req.headers['X-MS-CLIENT-PRINCIPAL'])) || '';
    if (!h) return null;
    return JSON.parse(Buffer.from(h, 'base64').toString('utf8'));
  } catch (e) { return null; }
}

function readUser(req) {
  const p = readPrincipal(req);
  if (!p) return '';
  return p.userDetails || p.userId || '';
}

// 11/09/2026 -- Léo: trava de domínio. Por padrão o provedor AAD pré-configurado da SWA aceita
// QUALQUER conta Microsoft (pessoal ou de outra empresa), não só do nosso domínio -- não dá pra
// restringir por tenant sem um app registration próprio (fora do nosso alcance sem acesso ao
// portal do Azure). Este guard fecha a brecha na camada da API: bloqueia qualquer usuário LOGADO
// cujo e-mail não termine em @elevalife.com.br. Requisições sem login (as rotas explicitamente
// anônimas, ex.: POST /api/lead-publico e POST /api/notificacoes) não são afetadas -- a decisão de
// permitir anônimo ali já é do staticwebapp.config.json, este guard só olha pra quem FEZ login.
const DOMINIO_PERMITIDO = '@elevalife.com.br';
function domainOk(req) {
  const p = readPrincipal(req);
  if (!p) return true;
  const email = String(p.userDetails || '').toLowerCase();
  return email.endsWith(DOMINIO_PERMITIDO);
}
function requireDomain(context, req) {
  if (domainOk(req)) return true;
  context.res = json(403, { ok: false, error: 'Acesso restrito a contas @elevalife.com.br' });
  return false;
}

/* 21/10/2026 — desempenho: a leitura da lista inteira no SharePoint leva 1–3 s. Guarda a resposta por alguns segundos
   (e junta pedidos simultâneos num só). Qualquer gravação (POST/PATCH/DELETE) apaga a cópia na hora. */
const _getCache = {}; // kind -> { t, p }
const GET_TTL_MS = 8000;

function makeHandler(kind) {
  const def = LISTS[kind];
  return async function (context, req) {
    try {
      if (!requireDomain(context, req)) return;
      const { id: listId } = await g.ensureList(def); // provisão + garante colunas (inclui auditoria)
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET') delete _getCache[kind];

      if (method === 'GET') {
        let c = _getCache[kind];
        if (!c || Date.now() - c.t >= GET_TTL_MS) {
          c = _getCache[kind] = { t: Date.now(), p: g.listItemsMeta(listId) };
          const cc = c; cc.p.catch(() => { if (_getCache[kind] === cc) delete _getCache[kind]; });
        }
        const raw = await c.p;
        let items = raw.map(r => Object.assign({ __id: r.id }, fromFields(kind, r.fields)));
        if (def.lixeira) items = await _tratarLixeira(kind, listId, items, req);
        context.res = json(200, { ok: true, kind, count: items.length, items });
        return;
      }

      if (method === 'POST') {
        const rec = req.body || {};
        // POST com __id/id = atualização (mesmo efeito do PATCH), senão cria
        if (rec.__id || rec.id) { return await doUpdate(context, req, kind, listId, rec.__id || rec.id, rec.fields || rec); }
        // 24/09/2026 -- Léo: reestruturação Reativar/Pausada -- todo lead novo nasce com
        // origemFunil='NOVO' por padrão (frontend nunca manda esse campo na criação); vira
        // 'REATIVADO' depois, só quando sai de PAUSADA/PERDIDA pela 1a vez (ver _efeitosStatus
        // no frontend, que grava por PATCH). Default aqui em vez de nos 3 pontos que criam lead
        // no frontend (elevaiCad/_criarOportunidadeDeEmpresa/opSalvar) -- um lugar só, sem risco
        // de esquecer algum.
        if (kind === 'leads' && !rec.origemFunil) rec.origemFunil = 'NOVO';
    // 04/12/2026 -- Léo: duas contas de LinkedIn (Léo e Rafael). Contato de Campanhas só entra se disser de qual conta veio
    // (contaLinkedin); sem isso os indicadores das contas se misturariam. A tela e a importação já enviam o campo.
    if (kind === 'campanhas' && !String(rec.contaLinkedin || '').trim()) { context.res = json(400, { ok: false, erro: "Informe contaLinkedin ('Léo' ou 'Rafael') para criar contato em Campanhas." }); return; }
        const created = await g.addItem(listId, toFields(kind, rec));
        delete _getCache[kind];
        // 05/11/2026 -- Histórico (regra fixa): toda criação é registrada com o autor real. Falha aqui não desfaz a criação,
        // mas é sinalizada na resposta (historicoOk:false) e no log do servidor (HISTORICO_FALHOU).
        const hc = await _auditar(() => H.registrarCriacao(kind, created.id, rec, readUser(req) || 'desconhecido'));
        await A.registrar(req, 'criou', { entidade: kind, registroId: created.id, registroNome: rec[def.titleFrom] || rec.cliente || rec.nome, resumo: 'Criou ' + kind + (rec.cliente ? ': ' + rec.cliente : '') });
        context.res = json(201, { ok: true, kind, id: created.id, historicoOk: hc.ok, item: Object.assign({ __id: created.id }, fromFields(kind, created.fields || {})) });
        return;
      }

      if (method === 'PATCH') {
        const body = req.body || {};
        const itemId = body.id || body.__id;
        if (!itemId) { context.res = json(400, { ok: false, error: 'faltou id do item' }); return; }
        return await doUpdate(context, req, kind, listId, itemId, body.fields || {});
      }

      if (method === 'DELETE') {
        const body = req.body || {};
        const itemId = body.id || body.__id || (req.query && req.query.id);
        if (!itemId) { context.res = json(400, { ok: false, error: 'faltou id do item' }); return; }
        // 05/11/2026 -- Histórico (regra fixa): exclusão só acontece DEPOIS de gravar a foto completa do registro no histórico.
        // Se não conseguir gravar a foto, NÃO exclui (a exclusão é irreversível; o histórico é a única cópia).
        let foto = null;
        try { foto = await g.getItem(listId, itemId); } catch (e) { if (e.status !== 404) throw e; }
        if (foto) {
          const hx = await _auditar(() => H.registrarExclusao(kind, itemId, foto, readUser(req) || 'desconhecido'));
          if (hx.ok) await A.registrar(req, 'excluiu', { entidade: kind, registroId: itemId, registroNome: foto.Title || foto.cliente || foto.nome, resumo: (def.lixeira ? 'Enviou para a Lixeira ' : 'Excluiu ') + kind + ': ' + (foto.cliente || foto.Title || itemId) });
          if (!hx.ok) { context.res = json(503, { ok: false, error: 'Não foi possível registrar o histórico da exclusão; nada foi excluído. Tente de novo.' }); return; }
        }
        /* 17/11/2026 (Léo): exclusão definitiva só vale para item que JÁ está na Lixeira e com body.definitivo === true */
        if (def.lixeira && !(body.definitivo === true && foto && foto.lixeiraEm)) {
          // 05/11/2026 -- Léo: exclusão liberada a todos, registrada (quem e quando) e com Lixeira de 30 dias; depois a limpeza exclui de vez.
          await g.updateItem(listId, itemId, { lixeiraEm: new Date().toISOString(), lixeiraPor: readUser(req) || 'desconhecido' });
          delete _getCache[kind];
          context.res = json(200, { ok: true, kind, deleted: itemId, lixeira: true, historicoOk: true });
          return;
        }
        await g.deleteItem(listId, itemId);
        delete _getCache[kind];
        context.res = json(200, { ok: true, kind, deleted: itemId, historicoOk: true });
        return;
      }

      context.res = json(405, { ok: false, error: 'Método não suportado' });
    } catch (e) {
      context.res = json(e.status || 500, { ok: false, error: String(e.message || e), body: e.body });
    }
  };
}

// Atualiza campos + carimba alteradoEm (ISO) e alteradoPor (usuário logado)
async function doUpdate(context, req, kind, listId, itemId, patchFields) {
  const def = LISTS[kind];
  const allowed = new Set(def.columns.map(c => c.name));
  const fields = {};
  for (const [k, v] of Object.entries(patchFields || {})) {
    if (k === '__id' || k === 'id' || k === 'fields') continue;
    // 11/09/2026 -- Léo (caso Caldic): leads.obs é coluna legada de linha única (255 chars) que
    // 21/09/2026 -- URGENTE (Léo): obs2 parou de ser reconhecida pelo Graph nesse endpoint
    // ("Field 'obs2' is not recognized"), quebrando TODO PATCH de lead -- ver comentário na coluna
    // obs3 em schema.js (mesmíssimo padrão de historicoJson/tarefasJson: Graph/SharePoint não
    // reaproveita nome interno de coluna de forma confiável). Todo PATCH de "obs" agora vai pra
    // obs3; obs2 fica só como fallback de leitura (ver fromFields em schema.js).
    // 21/09/2026 -- CORRECAO DEFINITIVA: obs3 (e antes obs2) nunca existiram de fato --
    // SharePoint mutilava o nome interno a cada tentativa de criacao (ver schema.js).
    // observacoesLead e a coluna real confirmada via /api/diag.
    // 08/12/2026 -- servicosJson (linha unica, 255 chars) estourava com 2+ servicos; a tela continua mandando `servicosJson`, o servidor grava em servicosJson2 (multi-linha). Ver schema.js.
    const key = (kind === 'leads' && k === 'obs') ? 'observacoesLead' : (kind === 'leads' && k === 'servicosJson') ? 'servicosJson2' : k;
    if (allowed.has(key) && v !== undefined) fields[key] = (v === null ? '' : v);
  }
  fields.alteradoEm = new Date().toISOString();
  fields.alteradoPor = readUser(req) || 'desconhecido';
  // 05/11/2026 -- Histórico (regra fixa): lê o registro ANTES de gravar, para registrar o que mudou (antes -> depois) e quem mudou.
  let antes = null;
  try { antes = await g.getItem(listId, itemId); } catch (e) { console.error('HISTORICO: não leu o registro antes da edição', e.message || e); }
  /* 17/11/2026 — Léo: sistema multiusuário, um não pode sobrepor o outro. A tela manda _base (o alteradoEm que ela viu ao
     carregar o registro). Se o registro foi alterado depois, por OUTRA pessoa, não grava e devolve 412 com quem/quando.
     Sem _base (rotinas do servidor, sincronizações) nada muda. Alteração da própria pessoa (outra aba) não conta. */
  const _base = req.body && req.body._base;
  if (_base !== undefined && _base !== null && antes) {
    const atual = String(antes.alteradoEm || ''), quem = String(antes.alteradoPor || '');
    if (atual !== String(_base) && quem.toLowerCase() !== String(readUser(req) || '').toLowerCase()) {
      let hora = '';
      try { hora = new Date(atual).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
      context.res = json(412, { ok: false, conflito: true, alteradoPor: quem, alteradoEm: atual,
        error: 'Este registro foi alterado por ' + (quem ? quem.split('@')[0] : 'outra pessoa') + (hora ? ' às ' + hora : '') + ' depois que você o abriu. Nada foi gravado. Atualize a tela (botão ↻), abra o registro de novo e refaça sua alteração.' });
      return;
    }
  }
  await g.updateItem(listId, itemId, fields);
  delete _getCache[kind];
  const restaurou = !!(def.lixeira && antes && antes.lixeiraEm && fields.lixeiraEm === '');
  const he = antes
    ? await _auditar(() => (restaurou ? H.registrarRestauracao(kind, itemId, antes, fields.alteradoPor) : Promise.resolve({ ok: true })).then(r1 => r1 && r1.ok ? H.registrarEdicao(kind, itemId, antes, fields, fields.alteradoPor) : r1))
    : { ok: false };
  await A.registrar(req, restaurou ? 'restaurou' : 'editou', { entidade: kind, registroId: itemId, registroNome: (antes && (antes.Title || antes.cliente || antes.nome)) || '', resumo: (restaurou ? 'Restaurou da Lixeira ' : 'Editou ') + kind + ': ' + ((antes && (antes.cliente || antes.Title)) || itemId), detalhe: restaurou ? '' : Object.keys(fields).filter(k => k !== 'alteradoEm' && k !== 'alteradoPor').join(', ') });
  context.res = json(200, { ok: true, kind, id: itemId, updated: fields, historicoOk: he.ok });
}

// 05/11/2026 -- Lixeira (Léo): registros com lixeiraEm ficam fora da lista normal; GET ?lixeira=1 devolve só a lixeira (com os dias que restam).
// Limpeza "preguiçosa" (o Static Web App gerenciado não tem timer): a cada 30 min, no GET, exclui de vez o que passou de 30 dias, SÓ depois de gravar a foto no histórico.
const LIXEIRA_DIAS = 30;
const _purgaT = {};
async function _tratarLixeira(kind, listId, items, req) {
  const dia = 86400000, agora = Date.now();
  const naLix = items.filter(i => i.lixeiraEm);
  const removidos = {};
  if (naLix.length && agora - (_purgaT[kind] || 0) > 30 * 60000) {
    _purgaT[kind] = agora;
    for (const i of naLix) {
      const t = Date.parse(i.lixeiraEm);
      if (!(t > 0) || agora - t <= LIXEIRA_DIAS * dia) continue;
      try {
        const foto = await g.getItem(listId, i.__id);
        const hx = await _auditar(() => H.registrarExclusao(kind, i.__id, foto, 'sistema (30 dias na lixeira)'));
        if (!hx.ok) continue;
        await g.deleteItem(listId, i.__id);
        removidos[i.__id] = true; delete _getCache[kind];
      } catch (e) { console.error('LIXEIRA_PURGA_FALHOU', e && (e.message || e)); }
    }
  }
  if (req.query && req.query.lixeira === '1') {
    return naLix.filter(i => !removidos[i.__id]).map(i => Object.assign(i, { lixeiraRestam: Math.max(0, Math.ceil(LIXEIRA_DIAS - (agora - Date.parse(i.lixeiraEm)) / dia)) }));
  }
  return items.filter(i => !i.lixeiraEm);
}

// Roda a gravação do histórico sem nunca derrubar a operação principal; devolve { ok }.
async function _auditar(fn) {
  try { const r = await fn(); return { ok: !!(r && r.ok) }; }
  catch (e) { console.error('HISTORICO_FALHOU', e && (e.message || e)); return { ok: false }; }
}

function json(status, obj) {
  return { status, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: obj };
}

module.exports = { makeHandler, json, requireDomain, domainOk, readUser };
// crud.js — fábrica de handler GET/POST/PATCH por tipo (leads|vendas|eventos)
const { LISTS, toFields, fromFields } = require('./schema');
const g = require('./graph');
const H = require('./historico');
const A = require('./auditoria');

// Identidade do usuário logado, injetada pela SWA no header x-ms-client-principal (base64 JSON)
function readPrincipal(req) {
  try {
    const h = (req.headers && (req.headers['x-ms-client-principal'] || req.headers['X-MS-CLIENT-PRINCIPAL'])) || '';
    if (!h) return null;
    return JSON.parse(Buffer.from(h, 'base64').toString('utf8'));
  } catch (e) { return null; }
}

function readUser(req) {
  const p = readPrincipal(req);
  if (!p) return '';
  return p.userDetails || p.userId || '';
}

// 11/09/2026 -- Léo: trava de domínio. Por padrão o provedor AAD pré-configurado da SWA aceita
// QUALQUER conta Microsoft (pessoal ou de outra empresa), não só do nosso domínio -- não dá pra
// restringir por tenant sem um app registration próprio (fora do nosso alcance sem acesso ao
// portal do Azure). Este guard fecha a brecha na camada da API: bloqueia qualquer usuário LOGADO
// cujo e-mail não termine em @elevalife.com.br. Requisições sem login (as rotas explicitamente
// anônimas, ex.: POST /api/lead-publico e POST /api/notificacoes) não são afetadas -- a decisão de
// permitir anônimo ali já é do staticwebapp.config.json, este guard só olha pra quem FEZ login.
const DOMINIO_PERMITIDO = '@elevalife.com.br';
function domainOk(req) {
  const p = readPrincipal(req);
  if (!p) return true;
  const email = String(p.userDetails || '').toLowerCase();
  return email.endsWith(DOMINIO_PERMITIDO);
}
function requireDomain(context, req) {
  if (domainOk(req)) return true;
  context.res = json(403, { ok: false, error: 'Acesso restrito a contas @elevalife.com.br' });
  return false;
}

/* 21/10/2026 — desempenho: a leitura da lista inteira no SharePoint leva 1–3 s. Guarda a resposta por alguns segundos
   (e junta pedidos simultâneos num só). Qualquer gravação (POST/PATCH/DELETE) apaga a cópia na hora. */
const _getCache = {}; // kind -> { t, p }
const GET_TTL_MS = 8000;

function makeHandler(kind) {
  const def = LISTS[kind];
  return async function (context, req) {
    try {
      if (!requireDomain(context, req)) return;
      const { id: listId } = await g.ensureList(def); // provisão + garante colunas (inclui auditoria)
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET') delete _getCache[kind];

      if (method === 'GET') {
        let c = _getCache[kind];
        if (!c || Date.now() - c.t >= GET_TTL_MS) {
          c = _getCache[kind] = { t: Date.now(), p: g.listItemsMeta(listId) };
          const cc = c; cc.p.catch(() => { if (_getCache[kind] === cc) delete _getCache[kind]; });
        }
        const raw = await c.p;
        let items = raw.map(r => Object.assign({ __id: r.id }, fromFields(kind, r.fields)));
        if (def.lixeira) items = await _tratarLixeira(kind, listId, items, req);
        context.res = json(200, { ok: true, kind, count: items.length, items });
        return;
      }

      if (method === 'POST') {
        const rec = req.body || {};
        // POST com __id/id = atualização (mesmo efeito do PATCH), senão cria
        if (rec.__id || rec.id) { return await doUpdate(context, req, kind, listId, rec.__id || rec.id, rec.fields || rec); }
        // 24/09/2026 -- Léo: reestruturação Reativar/Pausada -- todo lead novo nasce com
        // origemFunil='NOVO' por padrão (frontend nunca manda esse campo na criação); vira
        // 'REATIVADO' depois, só quando sai de PAUSADA/PERDIDA pela 1a vez (ver _efeitosStatus
        // no frontend, que grava por PATCH). Default aqui em vez de nos 3 pontos que criam lead
        // no frontend (elevaiCad/_criarOportunidadeDeEmpresa/opSalvar) -- um lugar só, sem risco
        // de esquecer algum.
        if (kind === 'leads' && !rec.origemFunil) rec.origemFunil = 'NOVO';
    // 04/12/2026 -- Léo: duas contas de LinkedIn (Léo e Rafael). Contato de Campanhas só entra se disser de qual conta veio
    // (contaLinkedin); sem isso os indicadores das contas se misturariam. A tela e a importação já enviam o campo.
    if (kind === 'campanhas' && !String(rec.contaLinkedin || '').trim()) { context.res = json(400, { ok: false, erro: "Informe contaLinkedin ('Léo' ou 'Rafael') para criar contato em Campanhas." }); return; }
        const created = await g.addItem(listId, toFields(kind, rec));
        delete _getCache[kind];
        // 05/11/2026 -- Histórico (regra fixa): toda criação é registrada com o autor real. Falha aqui não desfaz a criação,
        // mas é sinalizada na resposta (historicoOk:false) e no log do servidor (HISTORICO_FALHOU).
        const hc = await _auditar(() => H.registrarCriacao(kind, created.id, rec, readUser(req) || 'desconhecido'));
        await A.registrar(req, 'criou', { entidade: kind, registroId: created.id, registroNome: rec[def.titleFrom] || rec.cliente || rec.nome, resumo: 'Criou ' + kind + (rec.cliente ? ': ' + rec.cliente : '') });
        context.res = json(201, { ok: true, kind, id: created.id, historicoOk: hc.ok, item: Object.assign({ __id: created.id }, fromFields(kind, created.fields || {})) });
        return;
      }

      if (method === 'PATCH') {
        const body = req.body || {};
        const itemId = body.id || body.__id;
        if (!itemId) { context.res = json(400, { ok: false, error: 'faltou id do item' }); return; }
        return await doUpdate(context, req, kind, listId, itemId, body.fields || {});
      }

      if (method === 'DELETE') {
        const body = req.body || {};
        const itemId = body.id || body.__id || (req.query && req.query.id);
        if (!itemId) { context.res = json(400, { ok: false, error: 'faltou id do item' }); return; }
        // 05/11/2026 -- Histórico (regra fixa): exclusão só acontece DEPOIS de gravar a foto completa do registro no histórico.
        // Se não conseguir gravar a foto, NÃO exclui (a exclusão é irreversível; o histórico é a única cópia).
        let foto = null;
        try { foto = await g.getItem(listId, itemId); } catch (e) { if (e.status !== 404) throw e; }
        if (foto) {
          const hx = await _auditar(() => H.registrarExclusao(kind, itemId, foto, readUser(req) || 'desconhecido'));
          if (hx.ok) await A.registrar(req, 'excluiu', { entidade: kind, registroId: itemId, registroNome: foto.Title || foto.cliente || foto.nome, resumo: (def.lixeira ? 'Enviou para a Lixeira ' : 'Excluiu ') + kind + ': ' + (foto.cliente || foto.Title || itemId) });
          if (!hx.ok) { context.res = json(503, { ok: false, error: 'Não foi possível registrar o histórico da exclusão; nada foi excluído. Tente de novo.' }); return; }
        }
        /* 17/11/2026 (Léo): exclusão definitiva só vale para item que JÁ está na Lixeira e com body.definitivo === true */
        if (def.lixeira && !(body.definitivo === true && foto && foto.lixeiraEm)) {
          // 05/11/2026 -- Léo: exclusão liberada a todos, registrada (quem e quando) e com Lixeira de 30 dias; depois a limpeza exclui de vez.
          await g.updateItem(listId, itemId, { lixeiraEm: new Date().toISOString(), lixeiraPor: readUser(req) || 'desconhecido' });
          delete _getCache[kind];
          context.res = json(200, { ok: true, kind, deleted: itemId, lixeira: true, historicoOk: true });
          return;
        }
        await g.deleteItem(listId, itemId);
        delete _getCache[kind];
        context.res = json(200, { ok: true, kind, deleted: itemId, historicoOk: true });
        return;
      }

      context.res = json(405, { ok: false, error: 'Método não suportado' });
    } catch (e) {
      context.res = json(e.status || 500, { ok: false, error: String(e.message || e), body: e.body });
    }
  };
}

// Atualiza campos + carimba alteradoEm (ISO) e alteradoPor (usuário logado)
async function doUpdate(context, req, kind, listId, itemId, patchFields) {
  const def = LISTS[kind];
  const allowed = new Set(def.columns.map(c => c.name));
  const fields = {};
  for (const [k, v] of Object.entries(patchFields || {})) {
    if (k === '__id' || k === 'id' || k === 'fields') continue;
    // 11/09/2026 -- Léo (caso Caldic): leads.obs é coluna legada de linha única (255 chars) que
    // 21/09/2026 -- URGENTE (Léo): obs2 parou de ser reconhecida pelo Graph nesse endpoint
    // ("Field 'obs2' is not recognized"), quebrando TODO PATCH de lead -- ver comentário na coluna
    // obs3 em schema.js (mesmíssimo padrão de historicoJson/tarefasJson: Graph/SharePoint não
    // reaproveita nome interno de coluna de forma confiável). Todo PATCH de "obs" agora vai pra
    // obs3; obs2 fica só como fallback de leitura (ver fromFields em schema.js).
    // 21/09/2026 -- CORRECAO DEFINITIVA: obs3 (e antes obs2) nunca existiram de fato --
    // SharePoint mutilava o nome interno a cada tentativa de criacao (ver schema.js).
    // observacoesLead e a coluna real confirmada via /api/diag.
    const key = (kind === 'leads' && k === 'obs') ? 'observacoesLead' : k;
    if (allowed.has(key) && v !== undefined) fields[key] = (v === null ? '' : v);
  }
  fields.alteradoEm = new Date().toISOString();
  fields.alteradoPor = readUser(req) || 'desconhecido';
  // 05/11/2026 -- Histórico (regra fixa): lê o registro ANTES de gravar, para registrar o que mudou (antes -> depois) e quem mudou.
  let antes = null;
  try { antes = await g.getItem(listId, itemId); } catch (e) { console.error('HISTORICO: não leu o registro antes da edição', e.message || e); }
  /* 17/11/2026 — Léo: sistema multiusuário, um não pode sobrepor o outro. A tela manda _base (o alteradoEm que ela viu ao
     carregar o registro). Se o registro foi alterado depois, por OUTRA pessoa, não grava e devolve 412 com quem/quando.
     Sem _base (rotinas do servidor, sincronizações) nada muda. Alteração da própria pessoa (outra aba) não conta. */
  const _base = req.body && req.body._base;
  if (_base !== undefined && _base !== null && antes) {
    const atual = String(antes.alteradoEm || ''), quem = String(antes.alteradoPor || '');
    if (atual !== String(_base) && quem.toLowerCase() !== String(readUser(req) || '').toLowerCase()) {
      let hora = '';
      try { hora = new Date(atual).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }); } catch (e) {}
      context.res = json(412, { ok: false, conflito: true, alteradoPor: quem, alteradoEm: atual,
        error: 'Este registro foi alterado por ' + (quem ? quem.split('@')[0] : 'outra pessoa') + (hora ? ' às ' + hora : '') + ' depois que você o abriu. Nada foi gravado. Atualize a tela (botão ↻), abra o registro de novo e refaça sua alteração.' });
      return;
    }
  }
  await g.updateItem(listId, itemId, fields);
  delete _getCache[kind];
  const restaurou = !!(def.lixeira && antes && antes.lixeiraEm && fields.lixeiraEm === '');
  const he = antes
    ? await _auditar(() => (restaurou ? H.registrarRestauracao(kind, itemId, antes, fields.alteradoPor) : Promise.resolve({ ok: true })).then(r1 => r1 && r1.ok ? H.registrarEdicao(kind, itemId, antes, fields, fields.alteradoPor) : r1))
    : { ok: false };
  await A.registrar(req, restaurou ? 'restaurou' : 'editou', { entidade: kind, registroId: itemId, registroNome: (antes && (antes.Title || antes.cliente || antes.nome)) || '', resumo: (restaurou ? 'Restaurou da Lixeira ' : 'Editou ') + kind + ': ' + ((antes && (antes.cliente || antes.Title)) || itemId), detalhe: restaurou ? '' : Object.keys(fields).filter(k => k !== 'alteradoEm' && k !== 'alteradoPor').join(', ') });
  context.res = json(200, { ok: true, kind, id: itemId, updated: fields, historicoOk: he.ok });
}

// 05/11/2026 -- Lixeira (Léo): registros com lixeiraEm ficam fora da lista normal; GET ?lixeira=1 devolve só a lixeira (com os dias que restam).
// Limpeza "preguiçosa" (o Static Web App gerenciado não tem timer): a cada 30 min, no GET, exclui de vez o que passou de 30 dias, SÓ depois de gravar a foto no histórico.
const LIXEIRA_DIAS = 30;
const _purgaT = {};
async function _tratarLixeira(kind, listId, items, req) {
  const dia = 86400000, agora = Date.now();
  const naLix = items.filter(i => i.lixeiraEm);
  const removidos = {};
  if (naLix.length && agora - (_purgaT[kind] || 0) > 30 * 60000) {
    _purgaT[kind] = agora;
    for (const i of naLix) {
      const t = Date.parse(i.lixeiraEm);
      if (!(t > 0) || agora - t <= LIXEIRA_DIAS * dia) continue;
      try {
        const foto = await g.getItem(listId, i.__id);
        const hx = await _auditar(() => H.registrarExclusao(kind, i.__id, foto, 'sistema (30 dias na lixeira)'));
        if (!hx.ok) continue;
        await g.deleteItem(listId, i.__id);
        removidos[i.__id] = true; delete _getCache[kind];
      } catch (e) { console.error('LIXEIRA_PURGA_FALHOU', e && (e.message || e)); }
    }
  }
  if (req.query && req.query.lixeira === '1') {
    return naLix.filter(i => !removidos[i.__id]).map(i => Object.assign(i, { lixeiraRestam: Math.max(0, Math.ceil(LIXEIRA_DIAS - (agora - Date.parse(i.lixeiraEm)) / dia)) }));
  }
  return items.filter(i => !i.lixeiraEm);
}

// Roda a gravação do histórico sem nunca derrubar a operação principal; devolve { ok }.
async function _auditar(fn) {
  try { const r = await fn(); return { ok: !!(r && r.ok) }; }
  catch (e) { console.error('HISTORICO_FALHOU', e && (e.message || e)); return { ok: false }; }
}

function json(status, obj) {
  return { status, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: obj };
}

module.exports = { makeHandler, json, requireDomain, domainOk, readUser };
