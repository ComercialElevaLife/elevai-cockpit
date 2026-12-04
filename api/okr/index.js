// /api/okr — módulo OKR do SIGE-novasreceitas (04/12/2026, Léo). Lista própria no SharePoint (OKR_Comercial).
// Leitura: qualquer usuário @elevalife.com.br (o crud já trava o domínio).
// Escrita (regra do Léo): diretoria (Léo, Rafael, João) altera tudo; o responsável de uma iniciativa (e-mail em donoEmails)
// só atualiza status, %, valor atual, evidência e observação da PRÓPRIA iniciativa. Criar, excluir e trocar responsável é só da diretoria.
// A trava real é aqui no servidor; esconder botão na tela é só visual.
const { makeHandler, json, readUser } = require('../_shared/crud');
const { LISTS } = require('../_shared/schema');
const g = require('../_shared/graph');

// Definição da lista (registrada aqui, sem mexer em schema.js, para não conflitar com os outros chats que editam o arquivo).
// Uma lista só guarda 4 tipos de linha, separados pela coluna `tipo`: KR (resultado-chave), INDICADOR (meta numérica, com `fonteAuto` quando
// o número vem do SIGE), INICIATIVA (mini goal: status, % e responsável) e FECHAMENTO (foto do ciclo em snapshotJson).
// Nomes de coluna SEM dígito no final (SharePoint mutila nomes assim; ver aviso em observacoesLead no schema.js).
LISTS.okr = {
  displayName: 'OKR_Comercial',
  lixeira: true,
  titleFrom: 'titulo',
  columns: [
    { name: 'lixeiraEm', type: 'text' },
    { name: 'lixeiraPor', type: 'text' },
    { name: 'ciclo', type: 'text' },          // ex.: 2026-2S
    { name: 'area', type: 'text' },           // Novas Receitas | Produtos | ...
    { name: 'tipo', type: 'text' },           // KR | INDICADOR | INICIATIVA | FECHAMENTO
    { name: 'objetivo', type: 'text', long: true },
    { name: 'krCod', type: 'text' },
    { name: 'krTexto', type: 'text', long: true },
    { name: 'titulo', type: 'text' },
    { name: 'responsavel', type: 'text' },
    { name: 'donoEmails', type: 'text' },     // e-mails que podem atualizar status, %, evidência e observação (diretoria sempre pode)
    { name: 'status', type: 'text' },         // Concluído | Em andamento | Não iniciado | Bloqueado | A definir
    { name: 'pct', type: 'number' },
    { name: 'meta', type: 'number' },
    { name: 'unidade', type: 'text' },        // R$ | % | un
    { name: 'atual', type: 'number' },
    { name: 'fonteAuto', type: 'text' },      // vendas | propostas | conversao | mix | ticket
    { name: 'prazo', type: 'text' },
    { name: 'evidencia', type: 'text', long: true },
    { name: 'evidenciaLink', type: 'text', long: true },
    { name: 'obs', type: 'text', long: true },
    { name: 'ordem', type: 'number' },
    { name: 'snapshotJson', type: 'text', long: true },
    { name: 'alteradoEm', type: 'text' },
    { name: 'alteradoPor', type: 'text' },
  ],
};

const DIRETORIA = ['leonardo@elevalife.com.br', 'rafael@elevalife.com.br', 'joao@elevalife.com.br'];
const CAMPOS_DONO = new Set(['status', 'pct', 'atual', 'evidencia', 'evidenciaLink', 'obs']);
const base = makeHandler('okr');

function camposDoPedido(req) {
  const b = req.body || {};
  const f = b.fields || b;
  return Object.keys(f).filter(k => !['__id', 'id', 'fields', '_base'].includes(k));
}

module.exports = async function (context, req) {
  const metodo = (req.method || 'GET').toUpperCase();
  if (metodo !== 'GET') {
    const user = String(readUser(req) || '').toLowerCase();
    if (!DIRETORIA.includes(user)) {
      try {
        const b = req.body || {};
        const itemId = b.id || b.__id;
        if (metodo === 'DELETE' || !itemId) { context.res = json(403, { ok: false, error: 'Só a diretoria cria ou exclui itens do OKR.' }); return; }
        const extras = camposDoPedido(req).filter(k => !CAMPOS_DONO.has(k));
        if (extras.length) { context.res = json(403, { ok: false, error: 'Você pode atualizar status, %, valor atual, evidência e observação. Campo não permitido: ' + extras.join(', ') + '.' }); return; }
        const { id: listId } = await g.ensureList(LISTS.okr);
        const item = await g.getItem(listId, itemId);
        const donos = String((item && item.donoEmails) || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
        if (!donos.includes(user)) { context.res = json(403, { ok: false, error: 'Você não é o responsável por esta iniciativa. Peça à diretoria para incluir seu e-mail.' }); return; }
      } catch (e) { context.res = json(e.status || 500, { ok: false, error: String(e.message || e) }); return; }
    }
  }
  return base(context, req);
};
