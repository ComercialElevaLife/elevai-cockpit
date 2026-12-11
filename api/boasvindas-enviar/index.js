// /api/boasvindas-enviar — envia o e-mail de boas-vindas (marco zero) pelo Cockpit, via Graph sendMail (Mail.Send).
// Sai da caixa do Léo (BV_SENDER, senão RENOV_SENDER, senão leonardo@) e fica em "Itens Enviados" dele.
// Só o próprio remetente consegue acionar. As imagens do e-mail (data:) viram anexos embutidos (cid), que o Outlook exibe.
const g = require('../_shared/graph');
const AUD = require('../_shared/auditoria');
const { json, requireDomain } = require('../_shared/crud');

const SENDER = (process.env.BV_SENDER || process.env.RENOV_SENDER || 'leonardo@elevalife.com.br').trim();
const RE_MAIL = /^[^\s@;,<>]+@[^\s@;,<>]+\.[^\s@;,<>]+$/;

function usuario(req) {
  try {
    const raw = req.headers['x-ms-client-principal'];
    if (!raw) return '';
    const p = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    return String(p.userDetails || '').trim().toLowerCase();
  } catch (e) { return ''; }
}
function lista(v) {
  const arr = Array.isArray(v) ? v : String(v || '').split(/[;,]/);
  const out = [];
  arr.map(s => String(s).trim()).filter(Boolean).forEach(s => { if (!out.some(o => o.toLowerCase() === s.toLowerCase())) out.push(s); });
  return out;
}
// troca <img src="data:image/...;base64,..."> por cid:, juntando imagens repetidas num só anexo
function embutirImagens(html) {
  const anexos = [], mapa = {};
  const out = html.replace(/src="data:(image\/(?:png|jpeg|jpg|gif));base64,([A-Za-z0-9+\/=]+)"/g, (m, mime, b64) => {
    const chave = mime + ':' + b64.length + ':' + b64.slice(0, 40) + b64.slice(-40);
    if (!mapa[chave]) {
      const n = anexos.length + 1;
      const ext = mime.split('/')[1].replace('jpeg', 'jpg');
      mapa[chave] = 'bv' + n + '@elevalife';
      anexos.push({ '@odata.type': '#microsoft.graph.fileAttachment', name: 'imagem' + n + '.' + ext, contentType: mime, contentBytes: b64, isInline: true, contentId: mapa[chave] });
    }
    return 'src="cid:' + mapa[chave] + '"';
  });
  return { html: out, anexos };
}

module.exports = async function (context, req) {
  try {
    if (!requireDomain(context, req)) return;
    const quem = usuario(req);
    if (quem !== SENDER.toLowerCase()) { context.res = json(403, { ok: false, error: 'Envio disponível só para ' + SENDER + '.' }); return; }
    const b = req.body || {};
    const teste = b.teste === true;
    const html0 = String(b.html || '');
    if (!html0 || html0.length > 2500000) { context.res = json(400, { ok: false, error: 'Conteúdo do e-mail ausente ou grande demais.' }); return; }
    const assunto0 = String(b.assunto || '').trim().slice(0, 250);
    if (!assunto0) { context.res = json(400, { ok: false, error: 'Falta o assunto.' }); return; }
    let para = lista(b.para), cc = lista(b.cc);
    if (teste) { para = [SENDER]; cc = []; }
    const todos = para.concat(cc);
    if (!para.length) { context.res = json(400, { ok: false, error: 'Informe ao menos um destinatário (Para).' }); return; }
    if (todos.length > 15) { context.res = json(400, { ok: false, error: 'Destinatários demais (máximo 15).' }); return; }
    const ruim = todos.filter(a => !RE_MAIL.test(a));
    if (ruim.length) { context.res = json(400, { ok: false, error: 'Endereço inválido: ' + ruim.join(', ') }); return; }
    const im = embutirImagens(html0);
    if (/src="data:/i.test(im.html)) { context.res = json(400, { ok: false, error: 'Há uma imagem em formato não suportado (use PNG ou JPG na logo do cliente). Nada foi enviado.' }); return; }
    const rec = a => ({ emailAddress: { address: a } });
    const msg = {
      message: {
        subject: (teste ? '[TESTE] ' : '') + assunto0,
        body: { contentType: 'HTML', content: '<div style="background:#F4EFE9;">' + im.html + '</div>' },
        toRecipients: para.map(rec),
        ccRecipients: cc.map(rec),
        replyTo: [rec(SENDER)],
        attachments: im.anexos,
      },
      saveToSentItems: true,
    };
    await g.graph('POST', '/users/' + encodeURIComponent(SENDER) + '/sendMail', msg);
    await AUD.registrar(req, 'enviou', { entidade: 'boasvindas', resumo: (teste ? 'Enviou TESTE do e-mail de boas-vindas: ' : 'Enviou e-mail de boas-vindas: ') + assunto0, detalhe: 'para: ' + para.join('; ') + (cc.length ? ' | cc: ' + cc.join('; ') : '') });
    context.res = json(200, { ok: true, teste: teste, para: para, cc: cc, enviadoEm: new Date().toISOString() });
  } catch (e) {
    context.res = json(e.status || 500, { ok: false, error: String(e.message || e).slice(0, 400) });
  }
};
