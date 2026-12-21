/* 21/12/2026 -- Léo: Analisador de demanda (submenu de Propostas).
   Configuração ÚNICA dos formulários por serviço, usada por:
     - demanda.html (página PÚBLICA que o cliente preenche, sem login)
     - demanda-module.js (tela interna do Cockpit: respostas + "Levar para Proposta")
   Escala de maturidade: 1 = ponto mais frágil (Inexistente) ... 5 = totalmente estruturado (Consolidado).
   Leitura para a ElevaLife é invertida: maturidade baixa = demanda alta.
   Faixas de investimento são por serviço (ajustar aqui se o Rafa pedir outras). */
(function(){
'use strict';
var NIVEIS=[
  ['Inexistente','Não é feito'],
  ['Inicial','Ações pontuais, sem rotina'],
  ['Em construção','Existe, mas incompleto'],
  ['Estruturado','Rotina definida e registrada'],
  ['Consolidado','Monitorado, com indicadores']
];
/* 21/12/2026 -- Léo (feedback do Rafa): dois formatos em todos os serviços.
   - corp: corporativo, várias unidades. A pessoa digita nº de unidades fabris/escritórios/outras e colaboradores de cada.
           Sem turnos, presença ou frequência: isso a ElevaLife propõe depois.
   - unid: uma unidade. Tipo de unidade, colaboradores, e as perguntas próprias do serviço.
   Presença/frequência do profissional virou pergunta ABERTA (campo obs) e o investimento é o DESEJADO (budget). */
var TURNOS=['1','2','3'];
var INICIO=['Em até 30 dias','1 a 3 meses','3 a 6 meses','Sem data'];
var TIPO=['Valor mensal','Valor total do projeto'];
/* 21/12/2026 -- Rafa: tipo do investimento em cartões, como o formato; descrição de cada um. */
/* 21/12/2026 -- Rafa: as faixas de cada serviço valem para o valor MENSAL; para o valor total do projeto, faixas maiores e iguais para todos. */
var BUDGET_TOTAL=['Até R$ 100 mil','R$ 100 a 200 mil','Acima de R$ 200 mil','Ainda não definido'];
var TIPO_DESC={'Valor mensal':'Contrato recorrente, valor por mês','Valor total do projeto':'Escopo fechado, valor do projeto inteiro'};
var FORMATOS={corp:['Corporativo','Várias unidades, visão do grupo como um todo'],unid:['Unidade','Uma planta, escritório ou site específico']};
/* Grade numérica do formato corporativo: [chave nº unidades, chave colaboradores, rótulo] */
var GRADE=[['unFab','colFab','Unidades fabris'],['unEsc','colEsc','Escritórios'],['unOut','colOut','Outras (CDs, lojas, laboratórios)']];
var TIPO_UNID=['Fabril','Escritório','Fabril + escritório','Outra'];

var S={
  ergo:{
    nome:'Gestão de Ergonomia', prop:'s-ergo', prof:'ergonomista',
    intro:'Com suas respostas desenhamos a proposta certa: escopo, equipe e formato.',
    temas:[
      /* 21/12/2026 -- Rafa: dois pilares que faltavam (restritos e gestão de casos). Volume de demandas por tema fica para depois. */
      'Gestão de restritos e controle das queixas osteomusculares',
      'Gestão de casos: intervenção preventiva e sintomática (queixas osteomusculares e demandas jurídicas)',
      'Gestão de afastamentos e retorno ao trabalho',
      'Gestão dos riscos ergonômicos (diagnóstico e adequação dos postos)',
      'Gestão dos riscos psicossociais da NR-1 (diagnóstico e ações)',
      'Documentação de ergonomia atualizada (AEP/AET, integração ao PGR)',
      'Treinamentos (níveis operacional e estratégico) até comitê de ergonomia'
    ],
    corp:[],
    unid:[['postos','Postos ou funções diferentes',['Até 20','21 a 50','51 a 100','Mais de 100']],['turnos','Turnos de trabalho',TURNOS]],
    aberta:'presença do ergonomista, frequência, prioridades',
    budget:['Até R$ 10 mil','R$ 10 a 20 mil','R$ 20 a 40 mil','Acima de R$ 40 mil','Ainda não definido']
  },
  gl:{
    nome:'Ginástica Laboral e Pausa Ativa', prop:'s-gl', prof:'profissional de educação física',
    intro:'Com suas respostas dimensionamos o programa: setores, formato das pausas e equipe.',
    temas:[
      'Programa de pausas ativas ou ginástica laboral nos setores',
      'Adesão e participação dos colaboradores nas pausas',
      'Mapeamento dos setores com maior exigência física ou repetição',
      'Controle das queixas de dor e desconforto',
      'Indicadores do programa (participação, queixas, satisfação)',
      'Integração com SESMT, ergonomia e ações de qualidade de vida'
    ],
    corp:[],
    unid:[['setores','Setores participantes',['Até 5','6 a 15','Mais de 15']],['turnos','Turnos de trabalho',TURNOS]],
    aberta:'frequência e duração das pausas, setores prioritários',
    budget:['Até R$ 3 mil','R$ 3 a 6 mil','R$ 6 a 12 mil','R$ 12 a 25 mil','Acima de R$ 25 mil','Ainda não definido']
  },
  fisio:{
    nome:'Fisioterapia', prop:'s-fisio', prof:'fisioterapeuta',
    intro:'Com suas respostas definimos o modelo de atendimento, a carga horária e a equipe.',
    temas:[
      'Atendimento das queixas osteomusculares dentro da empresa',
      'Acompanhamento de casos e retorno de afastados',
      'Controle dos afastamentos e atestados osteomusculares',
      'Programa de prevenção e reabilitação',
      'Indicadores (atendimentos, altas, dias perdidos)',
      'Integração com SESMT, ambulatório e plano de saúde'
    ],
    corp:[],
    unid:[['turnos','Turnos de trabalho',TURNOS],['espaco','Espaço para atendimento',['Já temos','Precisa adaptar','Não temos']]],
    aberta:'presença do fisioterapeuta, dias e horários, prioridades',
    budget:['Até R$ 10 mil','R$ 10 a 20 mil','R$ 20 a 40 mil','Acima de R$ 40 mil','Ainda não definido']
  },
  enf:{
    nome:'Enfermagem e Medicina do Trabalho', prop:'s-enf', propMed:'s-med', prof:'profissional de saúde',
    intro:'Com suas respostas definimos a equipe de saúde ocupacional: enfermagem, médico do trabalho e carga horária.',
    temas:[
      'Atendimento ambulatorial e primeiros socorros no local',
      'Gestão do PCMSO e exames ocupacionais em dia',
      'Controle de atestados e absenteísmo',
      'Gestão de afastados e retorno ao trabalho (INSS)',
      'Campanhas de saúde (vacinação, doenças crônicas)',
      'eSocial de saúde (S-2220, S-2240) em dia'
    ],
    corp:[['quem','Profissional desejado',['Enfermagem do Trabalho','Médico do Trabalho','Ambos','Não sei']]],
    unid:[['quem','Profissional desejado',['Enfermagem do Trabalho','Médico do Trabalho','Ambos','Não sei']],['turnos','Turnos de trabalho',TURNOS],['ambul','Ambulatório no local',['Já temos','Precisa montar','Não temos']]],
    aberta:'presença no local, carga horária, prioridades',
    budget:['Até R$ 8 mil','R$ 8 a 15 mil','R$ 15 a 30 mil','R$ 30 a 60 mil','Acima de R$ 60 mil','Ainda não definido']
  },
  masso:{
    nome:'Massoterapia', prop:'s-masso', prof:'massoterapeuta',
    intro:'Com suas respostas montamos as ações de bem-estar: formato, volume de atendimentos e equipe.',
    temas:[
      'Ações de bem-estar e qualidade de vida para os colaboradores',
      'Cuidado com tensão muscular e estresse nas equipes',
      'Calendário de ações (SIPAT, datas comemorativas)',
      'Espaço adequado para atendimento (quick massage)',
      'Avaliação de satisfação das ações de bem-estar'
    ],
    corp:[['formato','Formato',['Ação pontual (evento, SIPAT)','Recorrente']]],
    unid:[['formato','Formato',['Ação pontual (evento, SIPAT)','Recorrente']],['turnos','Turnos de trabalho',TURNOS]],
    aberta:'datas, volume de atendimentos, frequência',
    budget:['Até R$ 2 mil','R$ 2 a 5 mil','R$ 5 a 10 mil','R$ 10 a 20 mil','Acima de R$ 20 mil','Ainda não definido']
  }
};

/* Lista de campos de porte por formato: [chave, rótulo]. Usada no resumo e no banner da Proposta. */
function campos(k,fmt){
  var svc=S[k],L=[['fmt','Formato']];
  if(fmt==='corp'){
    GRADE.forEach(function(g){L.push([g[0],g[2]+' (nº de unidades)']);L.push([g[1],g[2]+' (colaboradores)']);});
    L.push(['colOper','Colaboradores em área operacional']);
    svc.corp.forEach(function(p){L.push([p[0],p[1]]);});
  }else{
    L.push(['local','Unidade e cidade'],['tipo','Tipo de unidade'],['colab','Colaboradores na unidade'],['colOper','Colaboradores em área operacional']);
    svc.unid.forEach(function(p){L.push([p[0],p[1]]);});
  }
  L.push(['inicio','Pretensão de início']);
  return L;
}
/* Compatível com o banner/visualização antigos: porte = todos os rótulos possíveis. */
Object.keys(S).forEach(function(k){
  var seen={},all=[];campos(k,'corp').concat(campos(k,'unid')).forEach(function(c){if(!seen[c[0]]){seen[c[0]]=1;all.push([c[0],c[1],[]]);}});
  S[k].porte=all;
});

function media(notas){var v=(notas||[]).map(Number).filter(function(n){return n>=1&&n<=5;});return v.length?v.reduce(function(a,b){return a+b;},0)/v.length:0;}
function nivel(m){return !m?'sem resposta':m<2.5?'alta':m<3.5?'média':'baixa';}

/* Equipe: com a presença virando pergunta aberta, a ElevaLife define na proposta.
   Exceção: Enfermagem/Medicina, onde o profissional escolhido decide s-enf/s-med. */
function equipe(k,p){
  p=p||{};
  if(k==='enf'){var q=p.quem||'';return (q==='Médico do Trabalho'?'médico do trabalho':q==='Ambos'?'enfermagem + médico do trabalho':q==='Enfermagem do Trabalho'?'enfermagem do trabalho':'profissional a definir')+', carga a definir na proposta';}
  if(k==='masso'&&p.formato)return 'a definir na proposta ('+p.formato.toLowerCase()+')';
  return 'a definir na proposta';
}

function leitura(k,notas,porte){
  var m=media(notas);
  return {maturidade:Math.round(m*10)/10,nivel:nivel(m),equipe:equipe(k,porte)};
}

function resumo(k,d){
  var svc=S[k],L=[],l=leitura(k,d.notas,d.porte),p=d.porte||{},fmt=p.fmt==='Corporativo'?'corp':'unid';
  L.push('ANÁLISE DE DEMANDA · '+svc.nome.toUpperCase()+' · ELEVALIFE','');
  L.push('Empresa: '+(d.empresa||'—'),'Nome: '+(d.nome||'—'),'Cargo: '+(d.cargo||'—'),'');
  L.push('MATURIDADE (1 = inexistente · 5 = consolidado)');
  svc.temas.forEach(function(t,i){L.push('['+((d.notas||[])[i]||'-')+'] '+t);});L.push('');
  L.push('PORTE');campos(k,fmt).forEach(function(c){if(p[c[0]])L.push(c[1]+': '+p[c[0]]);});
  if(d.obs)L.push('O que já imaginam: '+d.obs);
  L.push('');
  L.push('LEITURA','Maturidade média: '+(l.maturidade?String(l.maturidade).replace('.',','):'—'),'Demanda: '+l.nivel,'Equipe e formato: '+l.equipe,'');
  L.push('INVESTIMENTO DESEJADO: '+(d.investimento||'—')+(d.investimentoTipo?' ('+d.investimentoTipo.toLowerCase()+')':''));
  return L.join('\n');
}

window.DEMANDA={SERVICOS:S,NIVEIS:NIVEIS,TIPO:TIPO,TIPO_DESC:TIPO_DESC,BUDGET_TOTAL:BUDGET_TOTAL,FORMATOS:FORMATOS,GRADE:GRADE,TIPO_UNID:TIPO_UNID,INICIO:INICIO,campos:campos,media:media,nivel:nivel,equipe:equipe,leitura:leitura,resumo:resumo};
})();
