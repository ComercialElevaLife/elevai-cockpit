// /api/demanda-publico — endpoint PÚBLICO (anônimo) do Analisador de demanda (demanda.html).
// 21/12/2026 -- Léo. Mesmo modelo do /api/lead-publico: só aceita POST e só CRIA uma resposta na lista
// Demandas_Comercial (nunca lê/edita/apaga). Leitura e "Levar para Proposta" ficam no Cockpit via /api/demandas (com login).
const { LISTS, toFields } = require('../_shared/schema');
const g = require('../_shared/graph');
const H = require('../_shared/historico');
const { json } = require('../_shared/crud');

const SERVICOS = ['ergo', 'gl', 'fisio', 'enf', 'masso'];
const txt = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

module.exports = async function (context, req) {
  try {
    if ((req.method || '').toUpperCase() !== 'POST') { context.res = json(405, { ok: false, error: 'somente POST' }); return; }
    const b = req.body || {};
    if (b.website) { context.res = json(200, { ok: true }); return; } // honeypot anti-bot
    const servico = txt(b.servico, 10);
    if (!SERVICOS.includes(servico)) { context.res = json(400, { ok: false, error: 'serviço inválido' }); return; }
    // 21/12/2026 -- Léo: cabeçalho só com empresa, nome e cargo (o contato já é conhecido: o link vai por e-mail/WhatsApp).
    const empresa = txt(b.empresa, 160), nome = txt(b.nome, 160);
    if (!empresa || !nome) { context.res = json(400, { ok: false, error: 'Informe empresa e nome.' }); return; }
    const respostasJson = JSON.stringify(b.respostas || {});
    if (respostasJson.length > 20000) { context.res = json(413, { ok: false, error: 'respostas grandes demais' }); return; }
    const m = Number(b.maturidade);
    const now = new Date();
    const rec = {
      dt: now.toISOString().slice(0, 10), criadoEm: now.toISOString(),
      servico, servicoNome: txt(b.servicoNome, 80),
      empresa, nome, cargo: txt(b.cargo, 120),
      cons: txt(b.cons, 120), ref: txt(b.ref, 60),
      maturidade: (m >= 1 && m <= 5) ? Math.round(m * 10) / 10 : null,
      nivelDemanda: txt(b.nivelDemanda, 20), equipe: txt(b.equipe, 200),
      investimento: txt(b.investimento, 60), investimentoTipo: txt(b.investimentoTipo, 60),
      obs: txt(b.obs, 1500), respostasJson, resumo: txt(b.resumo, 8000),
      status: 'NOVA',
    };
    const { id } = await g.ensureList(LISTS.demandas);
    const created = await g.addItem(id, toFields('demandas', rec));
    try { await H.registrarCriacao('demandas', created.id, rec, 'formulário público (sem login)', 'automatico'); } catch (e) { console.error('HISTORICO_FALHOU', e.message || e); }
    context.res = json(201, { ok: true, id: created.id });
  } catch (e) {
    context.res = json(e.status || 500, { ok: false, error: 'Não foi possível registrar agora.' });
    console.error('DEMANDA_PUBLICO_FALHOU', e.message || e);
  }
};
