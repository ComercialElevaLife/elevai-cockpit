// /api/base-export — 21/12/2026 — Léo: cópia automática do CRM do Cockpit numa pasta do SharePoint.
// Para o Claude (e quem mais precisar) ler leads, contatos, empresas, contratos e vendas SEM ninguém
// ter que exportar nada: as listas do SharePoint não são lidas pelo conector de arquivos, mas uma
// pasta de documentos é. Roda quando alguém logado abre o Cockpit (ver loadStore no index.html) e
// só regrava se a última cópia tiver mais de 6 h (?force=1 regrava na hora).
//   GET/POST /api/base-export          -> regrava se a cópia estiver velha
//   GET/POST /api/base-export?force=1  -> regrava agora
// Pasta: SP_BASE_EXPORT_PATH (padrão abaixo). Um JSON por lista + _info.json. Itens na lixeira ficam de fora.
// Usa a mesma permissão Graph Sites.ReadWrite.All (Application) das propostas.
const g = require('../_shared/graph');
const { LISTS, fromFields } = require('../_shared/schema');
const { json, requireDomain, readUser } = require('../_shared/crud');

const BASE = (process.env.SP_BASE_EXPORT_PATH || '1 - ATENDIMENTO COMERCIAL/2026/99 - OPERAÇÕES ESTRATÉGICAS/Base CRM Cockpit (cópia automática)').replace(/^\/+|\/+$/g, '');
const GRAPH = 'https://graph.microsoft.com/v1.0';
const KINDS = ['leads', 'contatos', 'empresas', 'contratos', 'vendas'];
const MAX_IDADE_MS = 6 * 3600 * 1000;
let _rodando = null;

function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }

async function put(siteId, name, obj) {
  const buf = Buffer.from(JSON.stringify(obj), 'utf8');
  const token = await g.getToken();
  if (buf.length <= 3.5 * 1024 * 1024) {
    const r = await fetch(`${GRAPH}/sites/${siteId}/drive/root:/${encPath(BASE)}/${encodeURIComponent(name)}:/content?@microsoft.graph.conflictBehavior=replace`, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: buf });
    if (!r.ok) throw new Error('Graph PUT ' + name + ' -> ' + r.status + ': ' + (await r.text()));
    return;
  }
  const s = await g.graph('POST', `/sites/${siteId}/drive/root:/${encPath(BASE)}/${encodeURIComponent(name)}:/createUploadSession`, { item: { '@microsoft.graph.conflictBehavior': 'replace' } });
  const r = await fetch(s.uploadUrl, { method: 'PUT', headers: { 'Content-Length': String(buf.length), 'Content-Range': `bytes 0-${buf.length - 1}/${buf.length}` }, body: buf });
  if (!r.ok) throw new Error('Graph upload ' + name + ' -> ' + r.status + ': ' + (await r.text()));
}

async function idadeUltima(siteId) {
  try {
    const j = await g.graph('GET', `/sites/${siteId}/drive/root:/${encPath(BASE)}/_info.json?$select=lastModifiedDateTime`);
    return Date.now() - new Date(j.lastModifiedDateTime).getTime();
  } catch (e) { return Infinity; } // ainda não existe
}

async function exportar(siteId, quem) {
  const contagem = {};
  for (const kind of KINDS) {
    const def = LISTS[kind];
    if (!def) continue;
    const listId = await g.findList(def.displayName);
    if (!listId) { contagem[kind] = 0; continue; }
    const raw = await g.listItemsMeta(listId);
    const items = raw.map(r => Object.assign({ __id: r.id }, fromFields(kind, r.fields))).filter(it => !it.lixeiraEm);
    await put(siteId, kind + '.json', { lista: def.displayName, geradoEm: new Date().toISOString(), count: items.length, items });
    contagem[kind] = items.length;
  }
  const info = { geradoEm: new Date().toISOString(), disparadoPor: quem || '', contagem, obs: 'Cópia automática das listas do Cockpit (somente leitura). Editar aqui não muda o CRM.' };
  await put(siteId, '_info.json', info);
  return info;
}

module.exports = async function (context, req) {
  try {
    if (!requireDomain(context, req)) return;
    const siteId = await g.getSiteId();
    const force = req.query && (req.query.force === '1' || req.query.force === 'true');
    if (!force) {
      const idade = await idadeUltima(siteId);
      if (idade < MAX_IDADE_MS) { context.res = json(200, { ok: true, pulado: true, idadeMin: Math.round(idade / 60000) }); return; }
    }
    if (!_rodando) _rodando = exportar(siteId, readUser(req)).finally(() => { _rodando = null; });
    const info = await _rodando;
    context.res = json(200, Object.assign({ ok: true }, info));
  } catch (e) {
    context.log.error('base-export', e);
    context.res = json(500, { ok: false, error: String(e.message || e) });
  }
};
