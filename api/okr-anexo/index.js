// okr-anexo/index.js — anexo de evidência do módulo OKR (imagem JPG/PNG, PDF ou Excel XLS/XLSX).
// 04/12/2026 — Léo: a evidência do Mini Goal precisa ser link, imagem ou arquivo (PDF e/ou Excel).
// Função separada de /api/evidencia (que é só print de venda e não foi alterada).
// POST {ref, ext, b64} -> grava o arquivo no SharePoint do Comercial e devolve {ok, nome}.
// GET ?n=<nome> -> devolve o arquivo (só usuários @elevalife.com.br logados).
// No registro do OKR fica só o link "/api/okr-anexo?n=<nome>" (campo Link da evidência).
const g = require('../_shared/graph');
const AUD = require('../_shared/auditoria');
const { json, requireDomain, readUser } = require('../_shared/crud');

const GRAPH = 'https://graph.microsoft.com/v1.0';
const BASE_PROP = (process.env.SP_PROPOSTAS_PATH || '1 - ATENDIMENTO COMERCIAL/2026/1 - PROPOSTAS/Propostas geradas no SIGE').replace(/^\/+|\/+$/g, '');
const BASE_OKR = (process.env.SP_EVIDENCIAS_OKR_PATH || BASE_PROP.split('/').slice(0, -1).concat('Evidencias OKR').join('/')).replace(/^\/+|\/+$/g, '');
const MAX = 4 * 1024 * 1024;
const MIME = {
  jpg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};
const encPath = p => p.split('/').map(encodeURIComponent).join('/');

// confere o conteúdo real do arquivo (não só a extensão que veio do navegador)
function confere(ext, b) {
  const hex = b.slice(0, 8).toString('hex');
  if (ext === 'jpg') return b.length > 4 && b[0] === 0xff && b[1] === 0xd8;
  if (ext === 'png') return hex === '89504e470d0a1a0a';
  if (ext === 'pdf') return b.slice(0, 5).toString('latin1') === '%PDF-';
  if (ext === 'xlsx') return hex.slice(0, 8) === '504b0304';
  if (ext === 'xls') return hex === 'd0cf11e0a1b11ae1';
  return false;
}

module.exports = async function (context, req) {
  try {
    if (!requireDomain(context, req)) return;
    const method = (req.method || 'GET').toUpperCase();
    const siteId = await g.getSiteId();
    const token = await g.getToken();
    if (method === 'GET') {
      const n = String((req.query && req.query.n) || '');
      const m = /^[A-Za-z0-9_.-]{3,120}\.(jpg|png|pdf|xls|xlsx)$/.exec(n);
      if (!m) { context.res = json(400, { ok: false, error: 'nome inválido' }); return; }
      const ext = m[1];
      const r = await fetch(GRAPH + '/sites/' + siteId + '/drive/root:/' + encPath(BASE_OKR) + '/' + encodeURIComponent(n) + ':/content', { headers: { Authorization: 'Bearer ' + token }, redirect: 'follow' });
      if (r.status === 404) { context.res = json(404, { ok: false, error: 'arquivo não encontrado' }); return; }
      if (!r.ok) { context.res = json(502, { ok: false, error: 'falha ao ler o arquivo (' + r.status + ')' }); return; }
      const buf = Buffer.from(await r.arrayBuffer());
      const inline = ext === 'jpg' || ext === 'png' || ext === 'pdf';
      context.res = { status: 200, isRaw: true, headers: { 'Content-Type': MIME[ext], 'Content-Disposition': (inline ? 'inline' : 'attachment') + '; filename="' + n + '"', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600' }, body: buf };
      return;
    }
    if (method !== 'POST') { context.res = json(405, { ok: false, error: 'método não permitido' }); return; }
    const b = req.body || {};
    let ext = String(b.ext || '').toLowerCase().replace(/^\./, '');
    if (ext === 'jpeg') ext = 'jpg';
    if (!MIME[ext]) { context.res = json(400, { ok: false, error: 'envie imagem (JPG/PNG), PDF ou Excel (XLS/XLSX)' }); return; }
    const buf = Buffer.from(String(b.b64 || ''), 'base64');
    if (!buf.length) { context.res = json(400, { ok: false, error: 'arquivo vazio' }); return; }
    if (buf.length > MAX) { context.res = json(413, { ok: false, error: 'arquivo acima de 4 MB' }); return; }
    if (!confere(ext, buf)) { context.res = json(400, { ok: false, error: 'o conteúdo do arquivo não corresponde ao tipo .' + ext }); return; }
    const ref = String(b.ref || 'okr').replace(/[^A-Za-z0-9]/g, '').slice(0, 20) || 'okr';
    const nome = 'okr_' + ref + '_' + Date.now() + '.' + ext;
    const r = await fetch(GRAPH + '/sites/' + siteId + '/drive/root:/' + encPath(BASE_OKR) + '/' + encodeURIComponent(nome) + ':/content?@microsoft.graph.conflictBehavior=rename', { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': MIME[ext] }, body: buf });
    const t = await r.text();
    if (!r.ok) { context.log && context.log('okr-anexo PUT ' + r.status + ': ' + t); context.res = json(502, { ok: false, error: 'não foi possível gravar no SharePoint (' + r.status + ')' }); return; }
    context.log && context.log('okr-anexo gravado por ' + readUser(req) + ': ' + nome);
    await AUD.registrar(req, 'anexou', { entidade: 'okr', resumo: 'Anexou evidência do OKR: ' + nome });
    context.res = json(200, { ok: true, nome });
  } catch (e) {
    context.res = json(500, { ok: false, error: String((e && e.message) || e) });
  }
};
