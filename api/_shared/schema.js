// schema.js — definição canônica das 3 listas vivas do ElevAI (fonte: Dashboard_KPI_v1.3.html RAW)
// Datas ficam como Texto (ISO ou MM/YYYY) para round-trip 100% fiel ao RAW, sem deslocamento de fuso.
// Números nuláveis (dias, métricas de eventos) são OMITIDOS na gravação quando null e re-normalizados na leitura.

const LISTS = {
  leads: {
    displayName: 'Leads_Comercial',
    lixeira: true, // 05/11/2026 — exclusão vai para a Lixeira por 30 dias (ver crud.js); depois disso o servidor exclui de vez
    titleFrom: 'nome',
    columns: [
      { name: 'y', type: 'number' },
      { name: 'm', type: 'number' },
      { name: 'dt', type: 'text' },          // YYYY-MM-DD
      { name: 'nome', type: 'text' },
      { name: 'cliente', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'fonte', type: 'text' },
      { name: 'campanha', type: 'text' },
      { name: 'icp', type: 'text' },
      { name: 'cons', type: 'text' },
      { name: 'serv', type: 'text' },
      { name: 'prop', type: 'text' },         // SIM / NÃO
      { name: 'valor', type: 'number' },
      { name: 'tipo', type: 'text' },
      { name: 'envio', type: 'text' },        // YYYY-MM-DD | null
      { name: 'dias', type: 'number' },       // int | null
      { name: 'tc', type: 'text' },
      { name: 'status', type: 'text' },
      // 24/09/2026 -- Léo: reestruturação Reativar/Pausada -- Pausada vira a coluna "dormindo" e
      // Reativar vira uma coluna mestre ativa (status real, ao lado de LEAD), formando dois funis
      // paralelos (lead novo x lead reativado). origemFunil marca a ORIGEM do lead pra sempre
      // ('NOVO' na criação, 'REATIVADO' na 1a vez que sai de PAUSADA/PERDIDA -- ver _efeitosStatus
      // no frontend), diferente de `status` (que muda a cada etapa do funil) -- alimenta a quebra
      // "veio de lead novo x reativação" no Painel na hora da venda. Nome sem dígito no final de
      // propósito (ver aviso em observacoesLead/obs3 acima: SharePoint mutila StaticName de nomes
      // terminados em dígito, gerando coluna fantasma a cada request) -- conferir via /api/diag
      // depois de publicar que foi criada exatamente com este nome, sem mutilação.
      { name: 'origemFunil', type: 'text' },
      { name: 'telefone', type: 'text' },      // contato (LP/eventos)
      { name: 'email', type: 'text' },         // contato (LP/eventos)
      { name: 'obs', type: 'text' },           // observações livres -- LEGADO, ver obs2 abaixo: continua
      // na whitelist só pra não perder o histórico já gravado nela; nenhum PATCH novo grava mais aqui.
      // 31/08/2026 — `long:true` = coluna SharePoint criada/migrada como texto MULTI-LINHA, sem o
      // limite de 255 caracteres do texto de linha única padrão. Achado depois que o Léo reportou
      // "Falha ao salvar — revertido" ao mexer 2x em sub-etapa: historicoJson (JSON, cresce a cada
      // evento) passava de 255 chars já na 2ª entrada e o PATCH era rejeitado pelo Graph/SharePoint
      // (silenciosamente revertido no Cockpit). tarefasJson/servicosJson têm o mesmo risco
      // estrutural (também guardam JSON que cresce), marcados aqui por precaução.
      { name: 'tarefasJson', type: 'text', long: true },   // tarefas do lead (JSON) — persistencia da aba Tarefas/CRM
      // 02/09/2026 — mesmo problema do histEventosJson (ver comentário dele mais abaixo) apareceu
      // em `tarefasJson`: mesmo marcado `long:true` aqui no schema, a coluna já existia no
      // SharePoint ANTES dessa marcação (criada como texto linha única, limite de 255 chars) e a
      // migração best-effort do graph.js nunca confirmou ter migrado ela de fato — só voltou a
      // dar "Falha ao salvar — revertido" quando o fix do PATCH atômico do FUP (ver _iniciarFup/
      // _avancarFup no frontend) passou a gravar 2 tarefas no mesmo tarefasJson de uma vez
      // (>255 chars). Solução igual à de histEventosJson: coluna NOVA, nasce multi-linha desde a
      // criação. `tarefasJson` (a antiga) fica órfã só como fallback de LEITURA pra não perder
      // tarefas já gravadas nela antes de 02/09/2026 — todo PATCH novo grava em `tarefasJson2`.
      { name: 'tarefasJson2', type: 'text', long: true },
      // --- Reforma do cadastro (05/08/2026): fases do lead + condições comerciais ---
      { name: 'cnpj', type: 'text' },            // Fase 1 — CNPJ (dispara auto-preenchimento)
      { name: 'razaoSocial', type: 'text' },     // Fase 1 — razão social (auto via BrasilAPI)
      { name: 'endereco', type: 'text' },        // Fase 1 — endereço (auto via BrasilAPI)
      { name: 'cnae', type: 'text' },            // Fase 1 — CNAE fiscal (auto via BrasilAPI)
      { name: 'grauRisco', type: 'text' },       // Fase 1 — grau de risco (NR-4)
      { name: 'contatoSobrenome', type: 'text' },// Fase 1 — sobrenome do contato (nome fica em 'nome')
      { name: 'contatoTipo', type: 'text' },     // Fase 1 — Técnico / Comercial
      { name: 'origem', type: 'text' },          // SÓCIOS / NÃO SÓCIOS (meta 133k sócios / 200k não-sócios)
      { name: 'valorMensal', type: 'number' },   // Fase 2 — recorrente: valor do mês (× numMeses = valor total)
      { name: 'numMeses', type: 'number' },      // Fase 2 — recorrente: nº de meses (padrão 12, mín 3)
      { name: 'condPagamento', type: 'text' },   // Fase 2 — condições de pagamento
      { name: 'codServico', type: 'text' },      // Fase 2 — código de serviço (ISS/financeiro)
      { name: 'prazoMobilizacao', type: 'text' },// Fase 2 — prazo para mobilização
      { name: 'recebimento', type: 'text' },     // Fase 3 — forma de recebimento (Boleto/Crédito em conta/NF)
      { name: 'valorFechamento', type: 'number' },// Fase 3 — valor de fechamento da venda (redução vs proposta)
      { name: 'empresaId', type: 'text' },       // Fase C — vínculo com Empresas_Comercial (id do item)
      // 08/12/2026 -- Leo: card com 2+ servicos nao salvava ("Falha ao salvar"): a coluna servicosJson ficou de LINHA UNICA (255 chars) no SharePoint (confirmado em /api/diag) e o JSON passa disso. Solucao igual a tarefasJson2/histEventosJson: coluna NOVA multi-linha (servicosJson2). A tela continua usando o nome `servicosJson`; toFields/fromFields (abaixo) e crud.js redirecionam por baixo dos panos. servicosJson fica so como fallback de LEITURA.
      { name: 'servicosJson', type: 'text', long: true },    // Fase C — múltiplos serviços da oportunidade (JSON: cód/escopo/tipo/mensal/meses/valor)
      { name: 'servicosJson2', type: 'text', long: true },
      // 21/08/2026 — quando a tela de Cadastro cria N oportunidades de uma vez (um clique, "+
      // adicionar serviço", mesma empresa/contato/consultor), todas ganham o MESMO grupoNegociacaoId
      // pra sinalizar "vieram do mesmo lançamento" — cada uma continua sendo uma oportunidade normal,
      // independente, com seu próprio status/valor no Kanban (não muda o pipeline de status).
      { name: 'grupoNegociacaoId', type: 'text' },
      // 20/08/2026 — data OFICIAL da venda (YYYY-MM-DD), separada de alteradoEm (que o backend
      // sempre carimba com "agora" em TODO PATCH, então não serve pra guardar uma data corrigível).
      // Preenchida automaticamente quando o lead entra em VENDIDA; editável manualmente depois
      // (drawer do Kanban), pra corrigir histórico lançado com data errada.
      { name: 'dataVenda', type: 'text' },
      // 29/10/2026 — Léo: natureza da venda para o Kanban/indicadores: NOVA (cliente novo, Comercial) | UPSELL | CROSS (cliente ativo, Operações).
      // Vazio = o frontend sugere automaticamente (cliente NOVO -> NOVA; ATUAL -> UPSELL se já havia venda do mesmo serviço, senão CROSS).
      { name: 'natureza', type: 'text' },
      // 29/10/2026 — Léo: venda só vale com formalização comprovada. Tipo da evidência (Pedido de compra | Contrato assinado | E-mail | WhatsApp | Outro) e número do pedido/contrato ou link do arquivo (print).
      { name: 'evidenciaTipo', type: 'text' },
      { name: 'evidencia', type: 'text' },
      // 03/11/2026 — Léo: comunicado de nova venda ao Teams. Quando e por quem foi enviado (trava contra envio repetido e histórico mínimo).
      { name: 'comunicadoEm', type: 'text' },
      { name: 'comunicadoPor', type: 'text' },
      // 03/11/2026 — Léo: contrato/faturamento da venda gravado no lead (histórico + base de edição). ftDados = campos do contrato (JSON);
      // ftEnviado = último envio ao Faturamento (quando, quem e o que foi enviado) — base do alerta "alterado desde o último envio".
      { name: 'ftDados', type: 'text', long: true },
      { name: 'ftEnviado', type: 'text', long: true },
      // 01/12/2026 — Léo: último envio à Implantação (quando, quem e o escopo/budget enviados) — base do alerta "escopo/budget alterado desde o último envio".
      { name: 'implEnviado', type: 'text', long: true },
      // 24/11/2026 — Léo: Budget por vaga/escopo da venda (JSON {linhas:[{vaga,escopo,regime,moH,hDia,freq,entrada,saida,custos}]}); o que foi vendido, para RH/operação distribuir.
      { name: 'budgetJson', type: 'text', long: true },
      // 03/11/2026 — Léo: fluxo único da venda. vendaFicha = ficha da venda salva no card (JSON: resumo, volume, escopo, início, horários, focais, requisitos); fluxoVenda = resultado de cada passo (JSON).
      { name: 'vendaFicha', type: 'text', long: true },
      { name: 'fluxoVenda', type: 'text', long: true },
      // 05/11/2026 — Léo: trava em 2 níveis. pendencias = JSON {ids,itens} do que ficou pendente ao efetivar a venda ("concluído com pendência"); vazio de itens = 100% enviado.
      { name: 'pendencias', type: 'text', long: true },
      // 05/11/2026 — Léo: Lixeira. lixeiraEm = quando foi para a lixeira (ISO); lixeiraPor = quem excluiu. Vazio = registro ativo.
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      // 25/08/2026 — "inativar" oportunidade (Léo): backlog — nem perdida nem pausada, some do
      // Kanban/Painel por padrão (não entra em indicador nenhum) mas o registro continua existindo,
      // reversível a qualquer momento ("↩ Reativar" no drawer). SIM / '' (vazio = ativa, comportamento
      // de sempre). Não é um status novo do funil — é ortogonal ao `status`, que fica congelado como
      // estava no momento de inativar.
      { name: 'inativo', type: 'text' },
      // 31/08/2026 — sub-etapas DENTRO de EM NEGOCIAÇÃO (Rafael via Léo: "não está tendo clareza
      // do status das propostas em negociação"). Não é um novo status do funil (status/COLS
      // continuam intactos) — é ortogonal, só usado quando status==='EM NEGOCIAÇÃO'. Lista fixa
      // no frontend (SUBETAPAS): Apresentação Técnica | Escopo Técnico | Proposta | FUP |
      // Negociação | Repescagem (inspirado no funil do RD Station que o Léo trouxe de exemplo).
      { name: 'subEtapa', type: 'text' },
      // 31/08/2026 — histórico de eventos do lead (JSON: [{ts,texto,por}], mais recente primeiro,
      // limitado a 50 entradas). Registrado a partir de agora (criação, mudança de status, mudança
      // de sub-etapa, edição de dados comerciais) — não é retroativo, eventos anteriores a esta
      // data não existem na base. Mesmo padrão de tarefasJson (texto livre com JSON serializado).
      //
      // 31/08/2026 (correção) — a coluna nasceu `historicoJson` (linha única, limite de 255
      // chars), e a tentativa de MIGRAR essa coluna existente pra multi-linha via PATCH
      // (ensureColumns, ver graph.js) não resolveu — Léo testou de novo e bateu no mesmo erro.
      // O Graph/SharePoint não converte de forma confiável "Text" (linha única) em "Note"
      // (multi-linha) num campo já existente — são tipos internos diferentes, apesar de os dois
      // caírem sob o mesmo facet `text` na API. Solução: campo NOVO (`histEventosJson`), que já
      // nasce multi-linha desde a criação (nunca existiu como linha única). `historicoJson` foi
      // REMOVIDO da whitelist — fica órfão no SharePoint (só os testes do Léo, sem dado real).
      { name: 'histEventosJson', type: 'text', long: true },
      // 08/09/2026 — snapshot pra permitir reverter a ÚLTIMA mudança de status (Léo: "somos
      // humanos, humanos podem errar" — ex. clicar "Vendida" sem querer — precisa dar pra desfazer,
      // com histórico). Guarda {ts, statusAnterior, statusNovo, antes:{...valores de ANTES de cada
      // campo que essa transição mudou}, tarefaCriada:{...tarefa de FUP 1 criada, se houve}} —
      // grava no MESMO PATCH atômico de _efeitosStatus() (frontend), sem gravação extra, mesmo
      // racional do resto do fix de 08/09 (evitar corrida entre PATCHes). Limpo ('') depois de um
      // revert aplicado — revert é sempre de 1 nível, nunca desfaz-o-desfeito. `long:true` pelo
      // mesmo motivo de histEventosJson/tarefasJson2: o JSON pode passar de 255 chars.
      { name: 'desfazerStatus', type: 'text', long: true },
      // 31/08/2026 — fluxo automático de FUP pós-proposta (Léo, playbook comercial): ao marcar
      // "Proposta? SIM", o lead vai pra EM NEGOCIAÇÃO + sub-etapa FUP e ganha a 1ª tarefa de FUP
      // automaticamente. fupSeq guarda o número do FUP atual (1, 2, 3...) — incrementado toda vez
      // que o usuário escolhe "Revisar" no prompt que aparece ao concluir uma tarefa de FUP.
      { name: 'fupSeq', type: 'number' },
      // 11/09/2026 -- Léo (caso Caldic): `obs` nasceu coluna de texto de LINHA ÚNICA (limite de 255
      // chars) e cresce sozinha a cada reativação -- _dadosReativacao() (frontend) concatena uma
      // nota nova em cima do que já tinha toda vez que uma oportunidade é reativada -- além do texto
      // livre que o usuário digita no drawer. Caldic foi usada repetidamente como cobaia dos testes
      // de reativação (ver comentários de 08/09 acima) e foi a primeira a estourar os 255 chars: o
      // PATCH inteiro (não só o obs) passou a ser rejeitado pelo Graph/SharePoint, revertido em
      // silêncio no Cockpit ("Falha ao salvar — revertido"), sem indicar qual campo era o culpado --
      // mesmíssimo padrão que já tinha quebrado historicoJson e tarefasJson antes. Mesma solução das
      // duas vezes anteriores (ver aviso em graph.js: migrar uma coluna JÁ existente pra multi-linha
      // não é confiável) -- campo NOVO, que já nasce multi-linha. api/_shared/schema.js
      // (toFields/fromFields) e crud.js (doUpdate) redirecionam toda leitura/escrita de "obs" pra cá
      // por baixo dos panos -- o frontend continua só lendo/escrevendo `l.obs`, sem precisar mudar.
      // 21/09/2026 -- URGENTE (Leo/Claude): REMOVIDA da lista de colunas que ensureColumns
      // tenta criar. Causa raiz achada: o SharePoint NUNCA aceitou 'obs2'/'obs3' com o nome
      // pedido -- a cada requisicao (ensureColumns roda em toda chamada, ver crud.js) ele
      // criava uma coluna FANTASMA nova com nome mutilado (_x006f_bs2N) em vez de dar 409,
      // e nunca conseguia achar a que ja existia. Resultado: 145 colunas fantasma criadas e
      // crescendo a cada acesso ao Cockpit, empurrando a lista pro limite de schema do
      // SharePoint (~276-300 colunas) -- risco de derrubar a lista INTEIRA, nao so o campo
      // obs. Tirar daqui para essa sangria (mais colunas fantasma) mesmo antes da correcao
      // definitiva (nome de coluna verificado, ver observacoesLead no diag). obs2 NUNCA
      // existiu de fato como coluna real -- nao ha dado nela pra perder.
      // { name: 'obs2', type: 'text', long: true },
      // 21/09/2026 -- URGENTE (Léo): mesmíssimo padrão de novo -- Graph passou a rejeitar PATCH em
      // 'obs2' com "Field 'obs2' is not recognized" (confirmado direto: PATCH só com {obs2:...},
      // sem passar pelo remap de obs, mesmo erro -- não é bug de remapeamento, é a própria coluna
      // que o SharePoint não reconhece mais nesse endpoint). Já é a 3ª vez nesta base
      // (historicoJson->histEventosJson, tarefasJson->tarefasJson2, agora obs2->obs3) -- o
      // Graph/SharePoint não é confiável reaproveitando o nome interno de uma coluna depois de
      // qualquer mexida nela. Correção de sempre: coluna NOVA, nunca insistir na antiga. `obs2`
      // fica órfã só como fallback de LEITURA (dado já gravado antes de hoje, ver fromFields
      // abaixo); todo PATCH novo grava em obs3 (ver doUpdate em crud.js).
      // 21/09/2026 -- mesmo motivo do obs2 acima: obs3 tambem nunca existiu de fato (o
      // SharePoint mutilava pra _x006f_bs3N a cada tentativa). Removida daqui ate a
      // correcao definitiva com nome verificado.
      // { name: 'obs3', type: 'text', long: true },
      // 21/09/2026 -- CORRECAO DEFINITIVA (Leo/Claude): coluna real, nome escolhido SEM
      // digito no final (obs2/obs3 caiam no bug de mutilacao do StaticName do SharePoint --
      // ver comentarios acima). Confirmado direto via /api/diag que o SharePoint aceitou este
      // nome exatamente como pedido, sem mutilar. Esta e a coluna viva agora.
      { name: 'observacoesLead', type: 'text', long: true },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  vendas: {
    displayName: 'Vendas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'y', type: 'number' },
      { name: 'm', type: 'number' },
      { name: 'dt', type: 'text' },          // YYYY-MM-DD
      { name: 'cliente', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'fonte', type: 'text' },
      { name: 'serv', type: 'text' },
      { name: 'icp', type: 'text' },
      { name: 'cons', type: 'text' },
      { name: 'tipo', type: 'text' },         // P / R
      { name: 'valor', type: 'number' },
      { name: 'origem', type: 'text' },
      { name: 'tc', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  eventos: {
    displayName: 'Eventos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'data', type: 'text' },         // MM/YYYY
      { name: 'leads', type: 'number' },      // int | null
      { name: 'reunioes', type: 'number' },   // int | null
      { name: 'propostas', type: 'number' },  // int | null
      { name: 'fechamentos', type: 'number' },// int | null
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  contratos: {
    displayName: 'Contratos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'cnpj', type: 'text' },
      { name: 'cliente', type: 'text' },
      { name: 'servico', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'vigInicio', type: 'text' },        // YYYY-MM-DD
      { name: 'vigFim', type: 'text' },           // YYYY-MM-DD
      { name: 'status', type: 'text' },           // status da planilha (VIGENTE/ATRASADO/PRÓX. VENC/CANCELADO)
      { name: 'responsavel', type: 'text' },
      { name: 'responsavelEmail', type: 'text' },
      { name: 'valorPadrao', type: 'number' },    // mensal (R$)
      { name: 'dll', type: 'number' },            // prazo de pagamento (dias) | null
      { name: 'ipcaPct', type: 'number' },        // % IPCA no aniversário | null
      { name: 'novoValor', type: 'number' },      // valor reajustado | null
      { name: 'statusRenovacao', type: 'text' },  // fluxo: PENDENTE/MINUTA/ENVIADA/RENOVADA
      { name: 'obsRenovacao', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Redesenho CRM (05/08/2026): Empresa / Contato / Oportunidade (padrão de CRM) ---
  empresas: {
    displayName: 'Empresas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'cliente', type: 'text' },        // nome de exibição / carteira (chave-ponte com leads.cliente)
      { name: 'cnpj', type: 'text' },
      { name: 'razaoSocial', type: 'text' },
      { name: 'nomeFantasia', type: 'text' },
      { name: 'ie', type: 'text' },             // inscrição estadual (ou ISENTO)
      { name: 'im', type: 'text' },             // inscrição municipal (NFS-e)
      { name: 'logradouro', type: 'text' },
      { name: 'numero', type: 'text' },
      { name: 'complemento', type: 'text' },
      { name: 'bairro', type: 'text' },
      { name: 'municipio', type: 'text' },
      { name: 'codigoIbge', type: 'text' },     // código IBGE do município (NFS-e/OMIE)
      { name: 'uf', type: 'text' },
      { name: 'cep', type: 'text' },
      { name: 'cnae', type: 'text' },
      { name: 'regimeTributario', type: 'text' },
      { name: 'grauRisco', type: 'text' },      // NR-4 (1-4)
      { name: 'target', type: 'text' },         // TARGET / NÃO TARGET
      { name: 'segmento', type: 'text' },
      // 13/11/2026 — classificação de porte da empresa para as campanhas (Regra de Ouro): TARGET (2.000+), ICP A (1.000-1.999), ICP B/C (200-999), ICP D (<200), FORA (fora do critério)
      { name: 'classe', type: 'text' },         // TARGET / ICP A / ICP B / ICP C / ICP D / FORA (vazio = não classificada)
      { name: 'headcount', type: 'text' },      // faixa ou número de colaboradores (ex.: 2.001-5.000)
      { name: 'multisites', type: 'text' },     // SIM / NÃO
      { name: 'sesmt', type: 'text' },          // SIM / NÃO (SESMT próprio: ambulatório e EHS)
      { name: 'classeFonte', type: 'text' },    // de onde veio a informação (site, LinkedIn, portal, planilha)
      { name: 'classeData', type: 'text' },     // AAAA-MM-DD da conferência
      { name: 'classeStatus', type: 'text' },   // CONFIRMADA / A CONFIRMAR
      { name: 'obs', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  contatos: {
    displayName: 'Contatos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'sobrenome', type: 'text' },
      { name: 'telefone', type: 'text' },       // WhatsApp
      { name: 'email', type: 'text' },          // corporativo
      { name: 'empresaId', type: 'text' },      // vínculo (id do item Empresa)
      { name: 'empresaNome', type: 'text' },    // denormalizado p/ exibição/busca
      { name: 'tipo', type: 'text' },           // Técnico / Comercial
      { name: 'cargo', type: 'text' },
      { name: 'obs', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Campanhas (10/11/2026, Léo): "sala de espera" da prospecção (LinkedIn etc.). Lista PRÓPRIA e separada de
  // Contatos/Leads de propósito (Leads já é larga e o SharePoint tem histórico de coluna fantasma em lista cheia).
  // O contato só vira lead (status LEAD no Kanban, Fonte LinkedIn) quando o usuário clica "Promover ao Kanban".
  // Nomes de coluna SEM dígito no final (ver aviso em observacoesLead: SharePoint mutila nomes assim).
  campanhas: {
    displayName: 'Campanhas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'sobrenome', type: 'text' },
      { name: 'cargo', type: 'text' },
      { name: 'empresaNome', type: 'text' }, // nome como veio da lista de origem
      { name: 'empresaId', type: 'text' }, // vínculo com Empresas_Comercial (preenchido pela tela quando acha a empresa)
      { name: 'linkedinUrl', type: 'text' },
      { name: 'email', type: 'text' },
      { name: 'telefone', type: 'text' },
      { name: 'campanha', type: 'text' }, // ex.: LinkedIn Médicos do Trabalho
      { name: 'contaLinkedin', type: 'text' }, // 04/12/2026 (Léo): conta do LinkedIn que opera o contato: Léo | Rafael (vazio = Léo; "(Rafael)" no nome da campanha = Rafael)
      { name: 'listaOrigem', type: 'text' }, // TARGET MED | TARGET NÃO MED | CPMT | ...
      { name: 'icpA', type: 'text' }, // SIM = empresa ICP A (pontua fit)
      { name: 'setorPorte', type: 'text' }, // SIM = setor e porte compatíveis (pontua fit)
      { name: 'estado', type: 'text' }, // Na fila | Convite enviado | Conectado | Em conversa | Qualificado | Sem fit | Não contatar
      { name: 'passo', type: 'text' }, // Agradecimento | Follow-up | Encerramento
      { name: 'dataConvite', type: 'text' }, // YYYY-MM-DD
      { name: 'dataAceite', type: 'text' }, // YYYY-MM-DD
      { name: 'respondeu', type: 'text' }, // SIM | ''
      { name: 'interesse', type: 'text' }, // SIM | ''
      { name: 'tipoResposta', type: 'text' }, // 10/11/2026: Dor/necessidade declarada | Pedido de orçamento | Pedido de material | Resposta subjetiva (sem dor). Só a 1ª pontua cheio e promove
      { name: 'resumoResposta', type: 'text', long: true },
      { name: 'notaTotal', type: 'number' }, // gravada na promoção (histórico)
      { name: 'motivoPromocao', type: 'text', long: true },
      { name: 'leadIdCriado', type: 'text' }, // id do lead criado no Kanban
      { name: 'promovidoEm', type: 'text' }, // ISO
      { name: 'empresaTag', type: 'text' }, // 10/11/2026 Regra de Ouro: TARGET | ICP A | FORA (classificação da empresa do contato; vale quando a empresa não está no cadastro ou só consta na lista TARGET_RP)
      { name: 'empresaTagFonte', type: 'text' }, // de onde veio a classificação (ex.: TARGET_RP.xlsx; SIGE target; perfil do LinkedIn)
      { name: 'historicoJson', type: 'text', long: true }, // 10/11/2026: histórico de interações [{ts,tipo,texto,por}] (coluna NOVA, multi-linha, mesmo padrão do histEventosJson)
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Sino de notificações (10/09/2026): aprovação de leads detectados em e-mail/Teams por
  // palavra-chave (Léo pediu um jeito de aprovar/atualizar/ignorar o que o scan encontra, em vez
  // de criar direto) + changelog automático de deploys ("novidades do sistema"). Mesma lista serve
  // os dois casos (campo `tipo` distingue); o sino no frontend filtra por `tipo` pra montar as
  // duas abas (Aprovações / Novidades do sistema) sem precisar de duas listas no SharePoint.
  notificacoes: {
    displayName: 'Notificacoes_Comercial',
    titleFrom: 'titulo',
    columns: [
      { name: 'tipo', type: 'text' },              // 'aprovacao' | 'sistema'
      { name: 'status', type: 'text' },             // aprovacao: pendente/aprovado/ignorado | sistema: lida/''
      { name: 'titulo', type: 'text' },
      { name: 'detalhe', type: 'text', long: true },// resumo/trecho do e-mail-Teams, ou corpo da novidade
      { name: 'origem', type: 'text' },             // 'email' | 'teams' | 'sistema'
      { name: 'origemLink', type: 'text' },         // deep link pro e-mail/mensagem original (webLink Graph)
      { name: 'palavraChave', type: 'text' },       // qual termo da lista bateu (proposta/cotação/BID/...)
      { name: 'remetente', type: 'text' },
      { name: 'dataOrigem', type: 'text' },         // ISO — data do e-mail/mensagem original
      { name: 'empresaSugerida', type: 'text' },    // nome da empresa candidata (heurística do scan)
      { name: 'empresaId', type: 'text' },          // preenchido quando o scan já casou c/ Empresas_Comercial
      { name: 'contatoSugeridoNome', type: 'text' },
      { name: 'contatoSugeridoSobrenome', type: 'text' },
      { name: 'contatoSugeridoEmail', type: 'text' },
      { name: 'contatoSugeridoTelefone', type: 'text' },
      // 11/09/2026 -- Léo (regra do funil): a varredura tem que dizer se o que achou ainda é só um
      // LEAD (sem reunião marcada, sem escopo, sem proposta) ou já é uma OPORTUNIDADE (reunião
      // marcada, negociação em andamento, ou reativação de um histórico anterior). Em QUALQUER dos
      // dois casos a Empresa/Contato(s) têm que ser conferidos/cadastrados primeiro; só a
      // OPORTUNIDADE abre card na coluna Oportunidade do Kanban -- o Lead fica só com Empresa/Contato
      // registrados, pra alguém decidir depois se avança (mesmo espírito do "LEAD começa vazio" que
      // já valia pro Kanban). `contatosExtraJson` carrega os demais contatos vistos em cópia no
      // e-mail/thread (além do principal, que continua nos campos contatoSugerido*), pra também
      // cadastrar os cc'ds -- cada item: {nome,sobrenome,email,telefone}.
      { name: 'classificacao', type: 'text' },        // 'lead' | 'oportunidade'
      { name: 'empresaTarget', type: 'text' },        // 'SIM' | 'NÃO' -- heurística do scan p/ marcar a Empresa como TARGET
      { name: 'contatosExtraJson', type: 'text', long: true },
      { name: 'leadIdCriado', type: 'text' },        // rastreabilidade: id do lead criado ao aprovar
      { name: 'criadoEm', type: 'text' },            // ISO — quando a notificação foi gerada
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Histórico das negociações (05/11/2026, regra fixa do Léo): trilha de auditoria SÓ DE ACRÉSCIMO.
  // Cada linha = uma mudança (ou criação/exclusão) de um registro, com O QUE mudou (campo, antes, depois)
  // e QUEM mudou (usuário logado, lido no servidor — não vem da tela). Nenhuma rota do sistema edita ou
  // apaga linhas desta lista (api/historico só aceita GET). Gravação feita em _shared/historico.js.
  // Nomes sem dígito no final de propósito (ver aviso em observacoesLead: SharePoint mutila nomes assim).
  historico: {
    displayName: 'Historico_Comercial',
    titleFrom: 'resumo',
    indexed: ['registroId', 'quando'],      // índice: evita o limite de 5.000 itens do SharePoint nas consultas por negociação
    columns: [
      { name: 'entidade', type: 'text' },      // leads | empresas | contatos | vendas | contratos
      { name: 'registroId', type: 'text' },    // id do item na lista de origem
      { name: 'registroNome', type: 'text' },  // nome/cliente no momento da mudança
      { name: 'acao', type: 'text' },          // criou | editou | excluiu | evento | migracao
      { name: 'campo', type: 'text' },         // coluna alterada (ou 'Tarefas', 'status', ...)
      { name: 'antes', type: 'text', long: true },
      { name: 'depois', type: 'text', long: true },
      { name: 'resumo', type: 'text' },        // frase legível (até 250 caracteres)
      { name: 'autor', type: 'text' },         // e-mail do usuário logado (ou origem automática)
      { name: 'quando', type: 'text' },        // ISO
      { name: 'origem', type: 'text' },        // sistema | migracao | automatico
    ],
  },

  // --- Auditoria (05/11/2026, regra fixa do Léo): registro SÓ NO BACK de tudo o que o usuário logado faz
  // (criar, editar, excluir, restaurar, enviar, baixar relatório, criar tarefa...), para revisão quando necessário.
  // Uma linha por ação (o detalhe campo-a-campo continua no Historico_Comercial, que aparece na tela).
  // Só de acréscimo; leitura restrita (api/auditoria, GET só para a lista de revisores). usuario vem do servidor, nunca da tela.
  auditoria: {
    displayName: 'Auditoria_Comercial',
    titleFrom: 'resumo',
    indexed: ['quando'],
    columns: [
      { name: 'quando', type: 'text' },        // ISO
      { name: 'usuario', type: 'text' },       // e-mail do usuário logado
      { name: 'acao', type: 'text' },          // criou | editou | excluiu | restaurou | enviou | baixou | tarefa ...
      { name: 'entidade', type: 'text' },      // leads | vendas | proposta | relatorio ...
      { name: 'registroId', type: 'text' },
      { name: 'registroNome', type: 'text' },
      { name: 'resumo', type: 'text' },        // frase curta (até 250)
      { name: 'detalhe', type: 'text', long: true },
      { name: 'origem', type: 'text' },        // sistema | tela | automatico
      { name: 'ip', type: 'text' },
    ],
  },
};

// 16/11/2026 -- Regra do Léo: nome de empresa (coluna `cliente`) sempre em CAIXA ALTA, em qualquer entrada
// (formulário, importação, outro chat). Ponto único: toda gravação passa por toFields.
function _upCli(nome, v) {
  return (nome === 'cliente' && typeof v === 'string') ? v.trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR') : v;
}

function toFields(kind, rec) {
  const def = LISTS[kind];
  const fields = {};
  const titleVal = rec[def.titleFrom];
  fields.Title = (titleVal == null || titleVal === '') ? '(sem titulo)' : String(_upCli(def.titleFrom, titleVal));
  for (const col of def.columns) {
    let name = col.name;
    // 21/09/2026 -- ver comentário na coluna obs3 (leads, acima): `obs` é campo lógico só no
    // frontend/registro de entrada -- nunca mais grava na coluna obs2 (que parou de ser
    // reconhecida pelo Graph), sempre redireciona pra obs3 por baixo dos panos.
    if (kind === 'leads' && name === 'obs') continue;
    if (kind === 'leads' && name === 'servicosJson') continue; // 08/12/2026 -- grava so em servicosJson2
    let v = (kind === 'leads' && name === 'observacoesLead') ? rec.obs
      : (kind === 'leads' && name === 'servicosJson2') ? (rec.servicosJson !== undefined && rec.servicosJson !== null ? rec.servicosJson : rec.servicosJson2)
      : rec[name];
    if (v === null || v === undefined) continue; // omite nulos (Graph rejeita null em Number)
    fields[name] = _upCli(name, v);
  }
  return fields;
}

function fromFields(kind, fields) {
  const def = LISTS[kind];
  const out = {};
  for (const col of def.columns) {
    const v = fields[col.name];
    out[col.name] = (v === undefined) ? null : v;
  }
  if (kind === 'leads') {
    // 21/09/2026 -- obs3 é a coluna viva agora (ver comentário dela acima); obs2 e obs (legado)
    // ficam só como fallback de LEITURA, nessa ordem, pra não perder nada gravado antes de hoje.
    out.obs = (out.observacoesLead !== null && out.observacoesLead !== undefined && out.observacoesLead !== '') ? out.observacoesLead
      : (out.obs3 !== null && out.obs3 !== undefined && out.obs3 !== '') ? out.obs3
      : (out.obs2 !== null && out.obs2 !== undefined && out.obs2 !== '') ? out.obs2
      : out.obs;
    delete out.obs2; delete out.obs3; delete out.observacoesLead;
    // 08/12/2026 -- servicosJson2 (multi-linha) e a coluna viva; servicosJson (255 chars) so como fallback de leitura.
    if (out.servicosJson2 !== null && out.servicosJson2 !== undefined && out.servicosJson2 !== '') out.servicosJson = out.servicosJson2;
    delete out.servicosJson2;
  }
  return out;
}

module.exports = { LISTS, toFields, fromFields };
// schema.js — definição canônica das 3 listas vivas do ElevAI (fonte: Dashboard_KPI_v1.3.html RAW)
// Datas ficam como Texto (ISO ou MM/YYYY) para round-trip 100% fiel ao RAW, sem deslocamento de fuso.
// Números nuláveis (dias, métricas de eventos) são OMITIDOS na gravação quando null e re-normalizados na leitura.

const LISTS = {
  leads: {
    displayName: 'Leads_Comercial',
    lixeira: true, // 05/11/2026 — exclusão vai para a Lixeira por 30 dias (ver crud.js); depois disso o servidor exclui de vez
    titleFrom: 'nome',
    columns: [
      { name: 'y', type: 'number' },
      { name: 'm', type: 'number' },
      { name: 'dt', type: 'text' },          // YYYY-MM-DD
      { name: 'nome', type: 'text' },
      { name: 'cliente', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'fonte', type: 'text' },
      { name: 'campanha', type: 'text' },
      { name: 'icp', type: 'text' },
      { name: 'cons', type: 'text' },
      { name: 'serv', type: 'text' },
      { name: 'prop', type: 'text' },         // SIM / NÃO
      { name: 'valor', type: 'number' },
      { name: 'tipo', type: 'text' },
      { name: 'envio', type: 'text' },        // YYYY-MM-DD | null
      { name: 'dias', type: 'number' },       // int | null
      { name: 'tc', type: 'text' },
      { name: 'status', type: 'text' },
      // 24/09/2026 -- Léo: reestruturação Reativar/Pausada -- Pausada vira a coluna "dormindo" e
      // Reativar vira uma coluna mestre ativa (status real, ao lado de LEAD), formando dois funis
      // paralelos (lead novo x lead reativado). origemFunil marca a ORIGEM do lead pra sempre
      // ('NOVO' na criação, 'REATIVADO' na 1a vez que sai de PAUSADA/PERDIDA -- ver _efeitosStatus
      // no frontend), diferente de `status` (que muda a cada etapa do funil) -- alimenta a quebra
      // "veio de lead novo x reativação" no Painel na hora da venda. Nome sem dígito no final de
      // propósito (ver aviso em observacoesLead/obs3 acima: SharePoint mutila StaticName de nomes
      // terminados em dígito, gerando coluna fantasma a cada request) -- conferir via /api/diag
      // depois de publicar que foi criada exatamente com este nome, sem mutilação.
      { name: 'origemFunil', type: 'text' },
      { name: 'telefone', type: 'text' },      // contato (LP/eventos)
      { name: 'email', type: 'text' },         // contato (LP/eventos)
      { name: 'obs', type: 'text' },           // observações livres -- LEGADO, ver obs2 abaixo: continua
      // na whitelist só pra não perder o histórico já gravado nela; nenhum PATCH novo grava mais aqui.
      // 31/08/2026 — `long:true` = coluna SharePoint criada/migrada como texto MULTI-LINHA, sem o
      // limite de 255 caracteres do texto de linha única padrão. Achado depois que o Léo reportou
      // "Falha ao salvar — revertido" ao mexer 2x em sub-etapa: historicoJson (JSON, cresce a cada
      // evento) passava de 255 chars já na 2ª entrada e o PATCH era rejeitado pelo Graph/SharePoint
      // (silenciosamente revertido no Cockpit). tarefasJson/servicosJson têm o mesmo risco
      // estrutural (também guardam JSON que cresce), marcados aqui por precaução.
      { name: 'tarefasJson', type: 'text', long: true },   // tarefas do lead (JSON) — persistencia da aba Tarefas/CRM
      // 02/09/2026 — mesmo problema do histEventosJson (ver comentário dele mais abaixo) apareceu
      // em `tarefasJson`: mesmo marcado `long:true` aqui no schema, a coluna já existia no
      // SharePoint ANTES dessa marcação (criada como texto linha única, limite de 255 chars) e a
      // migração best-effort do graph.js nunca confirmou ter migrado ela de fato — só voltou a
      // dar "Falha ao salvar — revertido" quando o fix do PATCH atômico do FUP (ver _iniciarFup/
      // _avancarFup no frontend) passou a gravar 2 tarefas no mesmo tarefasJson de uma vez
      // (>255 chars). Solução igual à de histEventosJson: coluna NOVA, nasce multi-linha desde a
      // criação. `tarefasJson` (a antiga) fica órfã só como fallback de LEITURA pra não perder
      // tarefas já gravadas nela antes de 02/09/2026 — todo PATCH novo grava em `tarefasJson2`.
      { name: 'tarefasJson2', type: 'text', long: true },
      // --- Reforma do cadastro (05/08/2026): fases do lead + condições comerciais ---
      { name: 'cnpj', type: 'text' },            // Fase 1 — CNPJ (dispara auto-preenchimento)
      { name: 'razaoSocial', type: 'text' },     // Fase 1 — razão social (auto via BrasilAPI)
      { name: 'endereco', type: 'text' },        // Fase 1 — endereço (auto via BrasilAPI)
      { name: 'cnae', type: 'text' },            // Fase 1 — CNAE fiscal (auto via BrasilAPI)
      { name: 'grauRisco', type: 'text' },       // Fase 1 — grau de risco (NR-4)
      { name: 'contatoSobrenome', type: 'text' },// Fase 1 — sobrenome do contato (nome fica em 'nome')
      { name: 'contatoTipo', type: 'text' },     // Fase 1 — Técnico / Comercial
      { name: 'origem', type: 'text' },          // SÓCIOS / NÃO SÓCIOS (meta 133k sócios / 200k não-sócios)
      { name: 'valorMensal', type: 'number' },   // Fase 2 — recorrente: valor do mês (× numMeses = valor total)
      { name: 'numMeses', type: 'number' },      // Fase 2 — recorrente: nº de meses (padrão 12, mín 3)
      { name: 'condPagamento', type: 'text' },   // Fase 2 — condições de pagamento
      { name: 'codServico', type: 'text' },      // Fase 2 — código de serviço (ISS/financeiro)
      { name: 'prazoMobilizacao', type: 'text' },// Fase 2 — prazo para mobilização
      { name: 'recebimento', type: 'text' },     // Fase 3 — forma de recebimento (Boleto/Crédito em conta/NF)
      { name: 'valorFechamento', type: 'number' },// Fase 3 — valor de fechamento da venda (redução vs proposta)
      { name: 'empresaId', type: 'text' },       // Fase C — vínculo com Empresas_Comercial (id do item)
      { name: 'servicosJson', type: 'text', long: true },    // Fase C — múltiplos serviços da oportunidade (JSON: cód/escopo/tipo/mensal/meses/valor)
      // 21/08/2026 — quando a tela de Cadastro cria N oportunidades de uma vez (um clique, "+
      // adicionar serviço", mesma empresa/contato/consultor), todas ganham o MESMO grupoNegociacaoId
      // pra sinalizar "vieram do mesmo lançamento" — cada uma continua sendo uma oportunidade normal,
      // independente, com seu próprio status/valor no Kanban (não muda o pipeline de status).
      { name: 'grupoNegociacaoId', type: 'text' },
      // 20/08/2026 — data OFICIAL da venda (YYYY-MM-DD), separada de alteradoEm (que o backend
      // sempre carimba com "agora" em TODO PATCH, então não serve pra guardar uma data corrigível).
      // Preenchida automaticamente quando o lead entra em VENDIDA; editável manualmente depois
      // (drawer do Kanban), pra corrigir histórico lançado com data errada.
      { name: 'dataVenda', type: 'text' },
      // 29/10/2026 — Léo: natureza da venda para o Kanban/indicadores: NOVA (cliente novo, Comercial) | UPSELL | CROSS (cliente ativo, Operações).
      // Vazio = o frontend sugere automaticamente (cliente NOVO -> NOVA; ATUAL -> UPSELL se já havia venda do mesmo serviço, senão CROSS).
      { name: 'natureza', type: 'text' },
      // 29/10/2026 — Léo: venda só vale com formalização comprovada. Tipo da evidência (Pedido de compra | Contrato assinado | E-mail | WhatsApp | Outro) e número do pedido/contrato ou link do arquivo (print).
      { name: 'evidenciaTipo', type: 'text' },
      { name: 'evidencia', type: 'text' },
      // 03/11/2026 — Léo: comunicado de nova venda ao Teams. Quando e por quem foi enviado (trava contra envio repetido e histórico mínimo).
      { name: 'comunicadoEm', type: 'text' },
      { name: 'comunicadoPor', type: 'text' },
      // 03/11/2026 — Léo: contrato/faturamento da venda gravado no lead (histórico + base de edição). ftDados = campos do contrato (JSON);
      // ftEnviado = último envio ao Faturamento (quando, quem e o que foi enviado) — base do alerta "alterado desde o último envio".
      { name: 'ftDados', type: 'text', long: true },
      { name: 'ftEnviado', type: 'text', long: true },
      // 01/12/2026 — Léo: último envio à Implantação (quando, quem e o escopo/budget enviados) — base do alerta "escopo/budget alterado desde o último envio".
      { name: 'implEnviado', type: 'text', long: true },
      // 24/11/2026 — Léo: Budget por vaga/escopo da venda (JSON {linhas:[{vaga,escopo,regime,moH,hDia,freq,entrada,saida,custos}]}); o que foi vendido, para RH/operação distribuir.
      { name: 'budgetJson', type: 'text', long: true },
      // 03/11/2026 — Léo: fluxo único da venda. vendaFicha = ficha da venda salva no card (JSON: resumo, volume, escopo, início, horários, focais, requisitos); fluxoVenda = resultado de cada passo (JSON).
      { name: 'vendaFicha', type: 'text', long: true },
      { name: 'fluxoVenda', type: 'text', long: true },
      // 05/11/2026 — Léo: trava em 2 níveis. pendencias = JSON {ids,itens} do que ficou pendente ao efetivar a venda ("concluído com pendência"); vazio de itens = 100% enviado.
      { name: 'pendencias', type: 'text', long: true },
      // 05/11/2026 — Léo: Lixeira. lixeiraEm = quando foi para a lixeira (ISO); lixeiraPor = quem excluiu. Vazio = registro ativo.
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      // 25/08/2026 — "inativar" oportunidade (Léo): backlog — nem perdida nem pausada, some do
      // Kanban/Painel por padrão (não entra em indicador nenhum) mas o registro continua existindo,
      // reversível a qualquer momento ("↩ Reativar" no drawer). SIM / '' (vazio = ativa, comportamento
      // de sempre). Não é um status novo do funil — é ortogonal ao `status`, que fica congelado como
      // estava no momento de inativar.
      { name: 'inativo', type: 'text' },
      // 31/08/2026 — sub-etapas DENTRO de EM NEGOCIAÇÃO (Rafael via Léo: "não está tendo clareza
      // do status das propostas em negociação"). Não é um novo status do funil (status/COLS
      // continuam intactos) — é ortogonal, só usado quando status==='EM NEGOCIAÇÃO'. Lista fixa
      // no frontend (SUBETAPAS): Apresentação Técnica | Escopo Técnico | Proposta | FUP |
      // Negociação | Repescagem (inspirado no funil do RD Station que o Léo trouxe de exemplo).
      { name: 'subEtapa', type: 'text' },
      // 31/08/2026 — histórico de eventos do lead (JSON: [{ts,texto,por}], mais recente primeiro,
      // limitado a 50 entradas). Registrado a partir de agora (criação, mudança de status, mudança
      // de sub-etapa, edição de dados comerciais) — não é retroativo, eventos anteriores a esta
      // data não existem na base. Mesmo padrão de tarefasJson (texto livre com JSON serializado).
      //
      // 31/08/2026 (correção) — a coluna nasceu `historicoJson` (linha única, limite de 255
      // chars), e a tentativa de MIGRAR essa coluna existente pra multi-linha via PATCH
      // (ensureColumns, ver graph.js) não resolveu — Léo testou de novo e bateu no mesmo erro.
      // O Graph/SharePoint não converte de forma confiável "Text" (linha única) em "Note"
      // (multi-linha) num campo já existente — são tipos internos diferentes, apesar de os dois
      // caírem sob o mesmo facet `text` na API. Solução: campo NOVO (`histEventosJson`), que já
      // nasce multi-linha desde a criação (nunca existiu como linha única). `historicoJson` foi
      // REMOVIDO da whitelist — fica órfão no SharePoint (só os testes do Léo, sem dado real).
      { name: 'histEventosJson', type: 'text', long: true },
      // 08/09/2026 — snapshot pra permitir reverter a ÚLTIMA mudança de status (Léo: "somos
      // humanos, humanos podem errar" — ex. clicar "Vendida" sem querer — precisa dar pra desfazer,
      // com histórico). Guarda {ts, statusAnterior, statusNovo, antes:{...valores de ANTES de cada
      // campo que essa transição mudou}, tarefaCriada:{...tarefa de FUP 1 criada, se houve}} —
      // grava no MESMO PATCH atômico de _efeitosStatus() (frontend), sem gravação extra, mesmo
      // racional do resto do fix de 08/09 (evitar corrida entre PATCHes). Limpo ('') depois de um
      // revert aplicado — revert é sempre de 1 nível, nunca desfaz-o-desfeito. `long:true` pelo
      // mesmo motivo de histEventosJson/tarefasJson2: o JSON pode passar de 255 chars.
      { name: 'desfazerStatus', type: 'text', long: true },
      // 31/08/2026 — fluxo automático de FUP pós-proposta (Léo, playbook comercial): ao marcar
      // "Proposta? SIM", o lead vai pra EM NEGOCIAÇÃO + sub-etapa FUP e ganha a 1ª tarefa de FUP
      // automaticamente. fupSeq guarda o número do FUP atual (1, 2, 3...) — incrementado toda vez
      // que o usuário escolhe "Revisar" no prompt que aparece ao concluir uma tarefa de FUP.
      { name: 'fupSeq', type: 'number' },
      // 11/09/2026 -- Léo (caso Caldic): `obs` nasceu coluna de texto de LINHA ÚNICA (limite de 255
      // chars) e cresce sozinha a cada reativação -- _dadosReativacao() (frontend) concatena uma
      // nota nova em cima do que já tinha toda vez que uma oportunidade é reativada -- além do texto
      // livre que o usuário digita no drawer. Caldic foi usada repetidamente como cobaia dos testes
      // de reativação (ver comentários de 08/09 acima) e foi a primeira a estourar os 255 chars: o
      // PATCH inteiro (não só o obs) passou a ser rejeitado pelo Graph/SharePoint, revertido em
      // silêncio no Cockpit ("Falha ao salvar — revertido"), sem indicar qual campo era o culpado --
      // mesmíssimo padrão que já tinha quebrado historicoJson e tarefasJson antes. Mesma solução das
      // duas vezes anteriores (ver aviso em graph.js: migrar uma coluna JÁ existente pra multi-linha
      // não é confiável) -- campo NOVO, que já nasce multi-linha. api/_shared/schema.js
      // (toFields/fromFields) e crud.js (doUpdate) redirecionam toda leitura/escrita de "obs" pra cá
      // por baixo dos panos -- o frontend continua só lendo/escrevendo `l.obs`, sem precisar mudar.
      // 21/09/2026 -- URGENTE (Leo/Claude): REMOVIDA da lista de colunas que ensureColumns
      // tenta criar. Causa raiz achada: o SharePoint NUNCA aceitou 'obs2'/'obs3' com o nome
      // pedido -- a cada requisicao (ensureColumns roda em toda chamada, ver crud.js) ele
      // criava uma coluna FANTASMA nova com nome mutilado (_x006f_bs2N) em vez de dar 409,
      // e nunca conseguia achar a que ja existia. Resultado: 145 colunas fantasma criadas e
      // crescendo a cada acesso ao Cockpit, empurrando a lista pro limite de schema do
      // SharePoint (~276-300 colunas) -- risco de derrubar a lista INTEIRA, nao so o campo
      // obs. Tirar daqui para essa sangria (mais colunas fantasma) mesmo antes da correcao
      // definitiva (nome de coluna verificado, ver observacoesLead no diag). obs2 NUNCA
      // existiu de fato como coluna real -- nao ha dado nela pra perder.
      // { name: 'obs2', type: 'text', long: true },
      // 21/09/2026 -- URGENTE (Léo): mesmíssimo padrão de novo -- Graph passou a rejeitar PATCH em
      // 'obs2' com "Field 'obs2' is not recognized" (confirmado direto: PATCH só com {obs2:...},
      // sem passar pelo remap de obs, mesmo erro -- não é bug de remapeamento, é a própria coluna
      // que o SharePoint não reconhece mais nesse endpoint). Já é a 3ª vez nesta base
      // (historicoJson->histEventosJson, tarefasJson->tarefasJson2, agora obs2->obs3) -- o
      // Graph/SharePoint não é confiável reaproveitando o nome interno de uma coluna depois de
      // qualquer mexida nela. Correção de sempre: coluna NOVA, nunca insistir na antiga. `obs2`
      // fica órfã só como fallback de LEITURA (dado já gravado antes de hoje, ver fromFields
      // abaixo); todo PATCH novo grava em obs3 (ver doUpdate em crud.js).
      // 21/09/2026 -- mesmo motivo do obs2 acima: obs3 tambem nunca existiu de fato (o
      // SharePoint mutilava pra _x006f_bs3N a cada tentativa). Removida daqui ate a
      // correcao definitiva com nome verificado.
      // { name: 'obs3', type: 'text', long: true },
      // 21/09/2026 -- CORRECAO DEFINITIVA (Leo/Claude): coluna real, nome escolhido SEM
      // digito no final (obs2/obs3 caiam no bug de mutilacao do StaticName do SharePoint --
      // ver comentarios acima). Confirmado direto via /api/diag que o SharePoint aceitou este
      // nome exatamente como pedido, sem mutilar. Esta e a coluna viva agora.
      { name: 'observacoesLead', type: 'text', long: true },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  vendas: {
    displayName: 'Vendas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'y', type: 'number' },
      { name: 'm', type: 'number' },
      { name: 'dt', type: 'text' },          // YYYY-MM-DD
      { name: 'cliente', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'fonte', type: 'text' },
      { name: 'serv', type: 'text' },
      { name: 'icp', type: 'text' },
      { name: 'cons', type: 'text' },
      { name: 'tipo', type: 'text' },         // P / R
      { name: 'valor', type: 'number' },
      { name: 'origem', type: 'text' },
      { name: 'tc', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  eventos: {
    displayName: 'Eventos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'data', type: 'text' },         // MM/YYYY
      { name: 'leads', type: 'number' },      // int | null
      { name: 'reunioes', type: 'number' },   // int | null
      { name: 'propostas', type: 'number' },  // int | null
      { name: 'fechamentos', type: 'number' },// int | null
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  contratos: {
    displayName: 'Contratos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'cnpj', type: 'text' },
      { name: 'cliente', type: 'text' },
      { name: 'servico', type: 'text' },
      { name: 'unidade', type: 'text' },
      { name: 'vigInicio', type: 'text' },        // YYYY-MM-DD
      { name: 'vigFim', type: 'text' },           // YYYY-MM-DD
      { name: 'status', type: 'text' },           // status da planilha (VIGENTE/ATRASADO/PRÓX. VENC/CANCELADO)
      { name: 'responsavel', type: 'text' },
      { name: 'responsavelEmail', type: 'text' },
      { name: 'valorPadrao', type: 'number' },    // mensal (R$)
      { name: 'dll', type: 'number' },            // prazo de pagamento (dias) | null
      { name: 'ipcaPct', type: 'number' },        // % IPCA no aniversário | null
      { name: 'novoValor', type: 'number' },      // valor reajustado | null
      { name: 'statusRenovacao', type: 'text' },  // fluxo: PENDENTE/MINUTA/ENVIADA/RENOVADA
      { name: 'obsRenovacao', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Redesenho CRM (05/08/2026): Empresa / Contato / Oportunidade (padrão de CRM) ---
  empresas: {
    displayName: 'Empresas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'cliente',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'cliente', type: 'text' },        // nome de exibição / carteira (chave-ponte com leads.cliente)
      { name: 'cnpj', type: 'text' },
      { name: 'razaoSocial', type: 'text' },
      { name: 'nomeFantasia', type: 'text' },
      { name: 'ie', type: 'text' },             // inscrição estadual (ou ISENTO)
      { name: 'im', type: 'text' },             // inscrição municipal (NFS-e)
      { name: 'logradouro', type: 'text' },
      { name: 'numero', type: 'text' },
      { name: 'complemento', type: 'text' },
      { name: 'bairro', type: 'text' },
      { name: 'municipio', type: 'text' },
      { name: 'codigoIbge', type: 'text' },     // código IBGE do município (NFS-e/OMIE)
      { name: 'uf', type: 'text' },
      { name: 'cep', type: 'text' },
      { name: 'cnae', type: 'text' },
      { name: 'regimeTributario', type: 'text' },
      { name: 'grauRisco', type: 'text' },      // NR-4 (1-4)
      { name: 'target', type: 'text' },         // TARGET / NÃO TARGET
      { name: 'segmento', type: 'text' },
      // 13/11/2026 — classificação de porte da empresa para as campanhas (Regra de Ouro): TARGET (2.000+), ICP A (1.000-1.999), ICP B/C (200-999), ICP D (<200), FORA (fora do critério)
      { name: 'classe', type: 'text' },         // TARGET / ICP A / ICP B / ICP C / ICP D / FORA (vazio = não classificada)
      { name: 'headcount', type: 'text' },      // faixa ou número de colaboradores (ex.: 2.001-5.000)
      { name: 'multisites', type: 'text' },     // SIM / NÃO
      { name: 'sesmt', type: 'text' },          // SIM / NÃO (SESMT próprio: ambulatório e EHS)
      { name: 'classeFonte', type: 'text' },    // de onde veio a informação (site, LinkedIn, portal, planilha)
      { name: 'classeData', type: 'text' },     // AAAA-MM-DD da conferência
      { name: 'classeStatus', type: 'text' },   // CONFIRMADA / A CONFIRMAR
      { name: 'obs', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  contatos: {
    displayName: 'Contatos_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'sobrenome', type: 'text' },
      { name: 'telefone', type: 'text' },       // WhatsApp
      { name: 'email', type: 'text' },          // corporativo
      { name: 'empresaId', type: 'text' },      // vínculo (id do item Empresa)
      { name: 'empresaNome', type: 'text' },    // denormalizado p/ exibição/busca
      { name: 'tipo', type: 'text' },           // Técnico / Comercial
      { name: 'cargo', type: 'text' },
      { name: 'obs', type: 'text' },
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Campanhas (10/11/2026, Léo): "sala de espera" da prospecção (LinkedIn etc.). Lista PRÓPRIA e separada de
  // Contatos/Leads de propósito (Leads já é larga e o SharePoint tem histórico de coluna fantasma em lista cheia).
  // O contato só vira lead (status LEAD no Kanban, Fonte LinkedIn) quando o usuário clica "Promover ao Kanban".
  // Nomes de coluna SEM dígito no final (ver aviso em observacoesLead: SharePoint mutila nomes assim).
  campanhas: {
    displayName: 'Campanhas_Comercial',
    lixeira: true, // 18/11/2026 — Léo: Lixeira (30 dias, restaura) para todos os cadastros
    titleFrom: 'nome',
    columns: [
      { name: 'lixeiraEm', type: 'text' },
      { name: 'lixeiraPor', type: 'text' },
      { name: 'nome', type: 'text' },
      { name: 'sobrenome', type: 'text' },
      { name: 'cargo', type: 'text' },
      { name: 'empresaNome', type: 'text' }, // nome como veio da lista de origem
      { name: 'empresaId', type: 'text' }, // vínculo com Empresas_Comercial (preenchido pela tela quando acha a empresa)
      { name: 'linkedinUrl', type: 'text' },
      { name: 'email', type: 'text' },
      { name: 'telefone', type: 'text' },
      { name: 'campanha', type: 'text' }, // ex.: LinkedIn Médicos do Trabalho
      { name: 'contaLinkedin', type: 'text' }, // 04/12/2026 (Léo): conta do LinkedIn que opera o contato: Léo | Rafael (vazio = Léo; "(Rafael)" no nome da campanha = Rafael)
      { name: 'listaOrigem', type: 'text' }, // TARGET MED | TARGET NÃO MED | CPMT | ...
      { name: 'icpA', type: 'text' }, // SIM = empresa ICP A (pontua fit)
      { name: 'setorPorte', type: 'text' }, // SIM = setor e porte compatíveis (pontua fit)
      { name: 'estado', type: 'text' }, // Na fila | Convite enviado | Conectado | Em conversa | Qualificado | Sem fit | Não contatar
      { name: 'passo', type: 'text' }, // Agradecimento | Follow-up | Encerramento
      { name: 'dataConvite', type: 'text' }, // YYYY-MM-DD
      { name: 'dataAceite', type: 'text' }, // YYYY-MM-DD
      { name: 'respondeu', type: 'text' }, // SIM | ''
      { name: 'interesse', type: 'text' }, // SIM | ''
      { name: 'tipoResposta', type: 'text' }, // 10/11/2026: Dor/necessidade declarada | Pedido de orçamento | Pedido de material | Resposta subjetiva (sem dor). Só a 1ª pontua cheio e promove
      { name: 'resumoResposta', type: 'text', long: true },
      { name: 'notaTotal', type: 'number' }, // gravada na promoção (histórico)
      { name: 'motivoPromocao', type: 'text', long: true },
      { name: 'leadIdCriado', type: 'text' }, // id do lead criado no Kanban
      { name: 'promovidoEm', type: 'text' }, // ISO
      { name: 'empresaTag', type: 'text' }, // 10/11/2026 Regra de Ouro: TARGET | ICP A | FORA (classificação da empresa do contato; vale quando a empresa não está no cadastro ou só consta na lista TARGET_RP)
      { name: 'empresaTagFonte', type: 'text' }, // de onde veio a classificação (ex.: TARGET_RP.xlsx; SIGE target; perfil do LinkedIn)
      { name: 'historicoJson', type: 'text', long: true }, // 10/11/2026: histórico de interações [{ts,tipo,texto,por}] (coluna NOVA, multi-linha, mesmo padrão do histEventosJson)
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Sino de notificações (10/09/2026): aprovação de leads detectados em e-mail/Teams por
  // palavra-chave (Léo pediu um jeito de aprovar/atualizar/ignorar o que o scan encontra, em vez
  // de criar direto) + changelog automático de deploys ("novidades do sistema"). Mesma lista serve
  // os dois casos (campo `tipo` distingue); o sino no frontend filtra por `tipo` pra montar as
  // duas abas (Aprovações / Novidades do sistema) sem precisar de duas listas no SharePoint.
  notificacoes: {
    displayName: 'Notificacoes_Comercial',
    titleFrom: 'titulo',
    columns: [
      { name: 'tipo', type: 'text' },              // 'aprovacao' | 'sistema'
      { name: 'status', type: 'text' },             // aprovacao: pendente/aprovado/ignorado | sistema: lida/''
      { name: 'titulo', type: 'text' },
      { name: 'detalhe', type: 'text', long: true },// resumo/trecho do e-mail-Teams, ou corpo da novidade
      { name: 'origem', type: 'text' },             // 'email' | 'teams' | 'sistema'
      { name: 'origemLink', type: 'text' },         // deep link pro e-mail/mensagem original (webLink Graph)
      { name: 'palavraChave', type: 'text' },       // qual termo da lista bateu (proposta/cotação/BID/...)
      { name: 'remetente', type: 'text' },
      { name: 'dataOrigem', type: 'text' },         // ISO — data do e-mail/mensagem original
      { name: 'empresaSugerida', type: 'text' },    // nome da empresa candidata (heurística do scan)
      { name: 'empresaId', type: 'text' },          // preenchido quando o scan já casou c/ Empresas_Comercial
      { name: 'contatoSugeridoNome', type: 'text' },
      { name: 'contatoSugeridoSobrenome', type: 'text' },
      { name: 'contatoSugeridoEmail', type: 'text' },
      { name: 'contatoSugeridoTelefone', type: 'text' },
      // 11/09/2026 -- Léo (regra do funil): a varredura tem que dizer se o que achou ainda é só um
      // LEAD (sem reunião marcada, sem escopo, sem proposta) ou já é uma OPORTUNIDADE (reunião
      // marcada, negociação em andamento, ou reativação de um histórico anterior). Em QUALQUER dos
      // dois casos a Empresa/Contato(s) têm que ser conferidos/cadastrados primeiro; só a
      // OPORTUNIDADE abre card na coluna Oportunidade do Kanban -- o Lead fica só com Empresa/Contato
      // registrados, pra alguém decidir depois se avança (mesmo espírito do "LEAD começa vazio" que
      // já valia pro Kanban). `contatosExtraJson` carrega os demais contatos vistos em cópia no
      // e-mail/thread (além do principal, que continua nos campos contatoSugerido*), pra também
      // cadastrar os cc'ds -- cada item: {nome,sobrenome,email,telefone}.
      { name: 'classificacao', type: 'text' },        // 'lead' | 'oportunidade'
      { name: 'empresaTarget', type: 'text' },        // 'SIM' | 'NÃO' -- heurística do scan p/ marcar a Empresa como TARGET
      { name: 'contatosExtraJson', type: 'text', long: true },
      { name: 'leadIdCriado', type: 'text' },        // rastreabilidade: id do lead criado ao aprovar
      { name: 'criadoEm', type: 'text' },            // ISO — quando a notificação foi gerada
      { name: 'alteradoEm', type: 'text' },
      { name: 'alteradoPor', type: 'text' },
    ],
  },
  // --- Histórico das negociações (05/11/2026, regra fixa do Léo): trilha de auditoria SÓ DE ACRÉSCIMO.
  // Cada linha = uma mudança (ou criação/exclusão) de um registro, com O QUE mudou (campo, antes, depois)
  // e QUEM mudou (usuário logado, lido no servidor — não vem da tela). Nenhuma rota do sistema edita ou
  // apaga linhas desta lista (api/historico só aceita GET). Gravação feita em _shared/historico.js.
  // Nomes sem dígito no final de propósito (ver aviso em observacoesLead: SharePoint mutila nomes assim).
  historico: {
    displayName: 'Historico_Comercial',
    titleFrom: 'resumo',
    indexed: ['registroId', 'quando'],      // índice: evita o limite de 5.000 itens do SharePoint nas consultas por negociação
    columns: [
      { name: 'entidade', type: 'text' },      // leads | empresas | contatos | vendas | contratos
      { name: 'registroId', type: 'text' },    // id do item na lista de origem
      { name: 'registroNome', type: 'text' },  // nome/cliente no momento da mudança
      { name: 'acao', type: 'text' },          // criou | editou | excluiu | evento | migracao
      { name: 'campo', type: 'text' },         // coluna alterada (ou 'Tarefas', 'status', ...)
      { name: 'antes', type: 'text', long: true },
      { name: 'depois', type: 'text', long: true },
      { name: 'resumo', type: 'text' },        // frase legível (até 250 caracteres)
      { name: 'autor', type: 'text' },         // e-mail do usuário logado (ou origem automática)
      { name: 'quando', type: 'text' },        // ISO
      { name: 'origem', type: 'text' },        // sistema | migracao | automatico
    ],
  },

  // --- Auditoria (05/11/2026, regra fixa do Léo): registro SÓ NO BACK de tudo o que o usuário logado faz
  // (criar, editar, excluir, restaurar, enviar, baixar relatório, criar tarefa...), para revisão quando necessário.
  // Uma linha por ação (o detalhe campo-a-campo continua no Historico_Comercial, que aparece na tela).
  // Só de acréscimo; leitura restrita (api/auditoria, GET só para a lista de revisores). usuario vem do servidor, nunca da tela.
  auditoria: {
    displayName: 'Auditoria_Comercial',
    titleFrom: 'resumo',
    indexed: ['quando'],
    columns: [
      { name: 'quando', type: 'text' },        // ISO
      { name: 'usuario', type: 'text' },       // e-mail do usuário logado
      { name: 'acao', type: 'text' },          // criou | editou | excluiu | restaurou | enviou | baixou | tarefa ...
      { name: 'entidade', type: 'text' },      // leads | vendas | proposta | relatorio ...
      { name: 'registroId', type: 'text' },
      { name: 'registroNome', type: 'text' },
      { name: 'resumo', type: 'text' },        // frase curta (até 250)
      { name: 'detalhe', type: 'text', long: true },
      { name: 'origem', type: 'text' },        // sistema | tela | automatico
      { name: 'ip', type: 'text' },
    ],
  },
};

// 16/11/2026 -- Regra do Léo: nome de empresa (coluna `cliente`) sempre em CAIXA ALTA, em qualquer entrada
// (formulário, importação, outro chat). Ponto único: toda gravação passa por toFields.
function _upCli(nome, v) {
  return (nome === 'cliente' && typeof v === 'string') ? v.trim().replace(/\s+/g, ' ').toLocaleUpperCase('pt-BR') : v;
}

function toFields(kind, rec) {
  const def = LISTS[kind];
  const fields = {};
  const titleVal = rec[def.titleFrom];
  fields.Title = (titleVal == null || titleVal === '') ? '(sem titulo)' : String(_upCli(def.titleFrom, titleVal));
  for (const col of def.columns) {
    let name = col.name;
    // 21/09/2026 -- ver comentário na coluna obs3 (leads, acima): `obs` é campo lógico só no
    // frontend/registro de entrada -- nunca mais grava na coluna obs2 (que parou de ser
    // reconhecida pelo Graph), sempre redireciona pra obs3 por baixo dos panos.
    if (kind === 'leads' && name === 'obs') continue;
    let v = (kind === 'leads' && name === 'observacoesLead') ? rec.obs : rec[name];
    if (v === null || v === undefined) continue; // omite nulos (Graph rejeita null em Number)
    fields[name] = _upCli(name, v);
  }
  return fields;
}

function fromFields(kind, fields) {
  const def = LISTS[kind];
  const out = {};
  for (const col of def.columns) {
    const v = fields[col.name];
    out[col.name] = (v === undefined) ? null : v;
  }
  if (kind === 'leads') {
    // 21/09/2026 -- obs3 é a coluna viva agora (ver comentário dela acima); obs2 e obs (legado)
    // ficam só como fallback de LEITURA, nessa ordem, pra não perder nada gravado antes de hoje.
    out.obs = (out.observacoesLead !== null && out.observacoesLead !== undefined && out.observacoesLead !== '') ? out.observacoesLead
      : (out.obs3 !== null && out.obs3 !== undefined && out.obs3 !== '') ? out.obs3
      : (out.obs2 !== null && out.obs2 !== undefined && out.obs2 !== '') ? out.obs2
      : out.obs;
    delete out.obs2; delete out.obs3; delete out.observacoesLead;
  }
  return out;
}

module.exports = { LISTS, toFields, fromFields };
