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
var COLAB=['Até 100','101 a 300','301 a 700','701 a 1.500','Mais de 1.500'];
var TURNOS=['1','2','3'];
var UNID=['1','2 a 3','4 ou mais'];
var INICIO=['Em até 30 dias','1 a 3 meses','3 a 6 meses','Sem data'];
var PRESENCA=['1 vez por semana','2 a 3 vezes por semana','Diária, meio período','Diária, período integral','Não sei'];
var TIPO=['Valor mensal','Valor total do projeto'];

var S={
  ergo:{
    nome:'Gestão de Ergonomia', prop:'s-ergo', prof:'ergonomista',
    intro:'Com suas respostas desenhamos a proposta certa: escopo, quantos ergonomistas e em que formato.',
    temas:[
      'Controle das queixas de dor e desconforto osteomuscular',
      'Gestão de afastamentos e retorno ao trabalho',
      'Análise de riscos ergonômicos (AEP/AET) atualizada',
      'Adequação dos postos críticos (carga, repetição, postura)',
      'Diagnóstico dos riscos psicossociais exigido pela NR-1',
      'Ações sobre estresse, sobrecarga e pressão nas equipes',
      'Documentação pronta para fiscalização e auditoria (PGR, laudos)',
      'Comitê de ergonomia, treinamentos e acompanhamento contínuo'
    ],
    porte:[
      ['colab','Colaboradores na unidade',COLAB],
      ['postos','Postos ou funções diferentes',['Até 20','21 a 50','51 a 100','Mais de 100']],
      ['turnos','Turnos de trabalho',TURNOS],
      ['unid','Unidades no projeto',UNID],
      ['presenca','Presença do ergonomista no local',PRESENCA],
      ['inicio','Quando começar',INICIO]
    ],
    budget:['Até R$ 5 mil','R$ 5 a 10 mil','R$ 10 a 20 mil','R$ 20 a 40 mil','Acima de R$ 40 mil','Ainda não definido']
  },
  gl:{
    nome:'Ginástica Laboral e Pausa Ativa', prop:'s-gl', prof:'profissional de educação física',
    intro:'Com suas respostas dimensionamos o programa: setores, frequência das pausas e quantos profissionais.',
    temas:[
      'Programa de pausas ativas ou ginástica laboral nos setores',
      'Adesão e participação dos colaboradores nas pausas',
      'Mapeamento dos setores com maior exigência física ou repetição',
      'Controle das queixas de dor e desconforto',
      'Indicadores do programa (participação, queixas, satisfação)',
      'Integração com SESMT, ergonomia e ações de qualidade de vida'
    ],
    porte:[
      ['colab','Colaboradores que participariam',COLAB],
      ['setores','Setores participantes',['Até 5','6 a 15','Mais de 15']],
      ['turnos','Turnos de trabalho',TURNOS],
      ['freq','Frequência das pausas',['Diária','3 vezes por semana','2 vezes por semana','1 vez por semana','Não sei']],
      ['duracao','Duração de cada pausa',['10 minutos','15 minutos','20 minutos ou mais','Não sei']],
      ['unid','Unidades no projeto',UNID],
      ['inicio','Quando começar',INICIO]
    ],
    budget:['Até R$ 3 mil','R$ 3 a 6 mil','R$ 6 a 12 mil','R$ 12 a 25 mil','Acima de R$ 25 mil','Ainda não definido']
  },
  fisio:{
    nome:'Fisioterapia', prop:'s-fisio', prof:'fisioterapeuta',
    intro:'Com suas respostas definimos o modelo de atendimento, a carga horária e quantos fisioterapeutas.',
    temas:[
      'Atendimento das queixas osteomusculares dentro da empresa',
      'Acompanhamento de casos e retorno de afastados',
      'Controle dos afastamentos e atestados osteomusculares',
      'Programa de prevenção e reabilitação',
      'Indicadores (atendimentos, altas, dias perdidos)',
      'Integração com SESMT, ambulatório e plano de saúde'
    ],
    porte:[
      ['colab','Colaboradores na unidade',COLAB],
      ['turnos','Turnos de trabalho',TURNOS],
      ['espaco','Espaço para atendimento',['Já temos','Precisa adaptar','Não temos']],
      ['presenca','Presença do fisioterapeuta no local',PRESENCA],
      ['unid','Unidades no projeto',UNID],
      ['inicio','Quando começar',INICIO]
    ],
    budget:['Até R$ 5 mil','R$ 5 a 10 mil','R$ 10 a 20 mil','R$ 20 a 40 mil','Acima de R$ 40 mil','Ainda não definido']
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
    porte:[
      ['colab','Colaboradores na unidade',COLAB],
      ['turnos','Turnos de trabalho',TURNOS],
      ['quem','Profissional desejado',['Enfermagem do Trabalho','Médico do Trabalho','Ambos','Não sei']],
      ['ambul','Ambulatório no local',['Já temos','Precisa montar','Não temos']],
      ['presenca','Presença no local',PRESENCA],
      ['unid','Unidades no projeto',UNID],
      ['inicio','Quando começar',INICIO]
    ],
    budget:['Até R$ 8 mil','R$ 8 a 15 mil','R$ 15 a 30 mil','R$ 30 a 60 mil','Acima de R$ 60 mil','Ainda não definido']
  },
  masso:{
    nome:'Massoterapia', prop:'s-masso', prof:'massoterapeuta',
    intro:'Com suas respostas montamos as ações de bem-estar: formato, volume de atendimentos e quantos massoterapeutas.',
    temas:[
      'Ações de bem-estar e qualidade de vida para os colaboradores',
      'Cuidado com tensão muscular e estresse nas equipes',
      'Calendário de ações (SIPAT, datas comemorativas)',
      'Espaço adequado para atendimento (quick massage)',
      'Avaliação de satisfação das ações de bem-estar'
    ],
    porte:[
      ['colab','Colaboradores na unidade',COLAB],
      ['turnos','Turnos de trabalho',TURNOS],
      ['formato','Formato',['Ação pontual (evento, SIPAT)','Recorrente mensal','Recorrente semanal']],
      ['atend','Atendimentos previstos por dia',['Até 20','21 a 40','41 a 80','Mais de 80']],
      ['unid','Unidades no projeto',UNID],
      ['inicio','Quando começar',INICIO]
    ],
    budget:['Até R$ 2 mil','R$ 2 a 5 mil','R$ 5 a 10 mil','R$ 10 a 20 mil','Acima de R$ 20 mil','Ainda não definido']
  }
};

function media(notas){var v=(notas||[]).map(Number).filter(function(n){return n>=1&&n<=5;});return v.length?v.reduce(function(a,b){return a+b;},0)/v.length:0;}
function nivel(m){return !m?'sem resposta':m<2.5?'alta':m<3.5?'média':'baixa';}

/* Equipe sugerida a partir do porte. Regra simples e explícita, para o comercial revisar na proposta. */
function equipe(k,p){
  p=p||{};var t=parseInt(p.turnos,10)||1,pr=p.presenca||'',svc=S[k];
  function porPresenca(nome){
    if(pr==='Diária, período integral')return t>1?t+' '+nome+'s (1 por turno)':'1 '+nome+', período integral';
    if(pr&&pr!=='Não sei')return '1 '+nome+', '+pr.toLowerCase();
    return 'a definir na proposta';
  }
  if(k==='ergo'||k==='fisio')return porPresenca(svc.prof);
  if(k==='enf'){
    var q=p.quem||'';
    var base=q==='Médico do Trabalho'?'médico do trabalho':q==='Ambos'?'equipe de enfermagem + médico do trabalho':'profissional de enfermagem';
    if(pr==='Diária, período integral'&&q!=='Médico do Trabalho')return (t>1?t+' profissionais de enfermagem (1 por turno)':'1 profissional de enfermagem, período integral')+(q==='Ambos'?' + médico do trabalho':'');
    if(pr&&pr!=='Não sei')return base+', '+pr.toLowerCase();
    return base+', carga a definir';
  }
  if(k==='gl'){
    var f=p.freq||'';
    if(!f||f==='Não sei')return 'a definir na proposta';
    return (t>1?t+' profissionais (1 por turno)':'1 profissional')+', '+f.toLowerCase();
  }
  if(k==='masso'){
    var a=p.atend||'';
    var n=a==='Mais de 80'?'3 ou mais massoterapeutas':a==='41 a 80'?'2 massoterapeutas':a?'1 massoterapeuta':'a definir';
    return n+(p.formato?', '+p.formato.toLowerCase():'');
  }
  return 'a definir';
}

function leitura(k,notas,porte){
  var m=media(notas);
  return {maturidade:Math.round(m*10)/10,nivel:nivel(m),equipe:equipe(k,porte)};
}

function resumo(k,d){
  var svc=S[k],L=[],l=leitura(k,d.notas,d.porte);
  L.push('ANÁLISE DE DEMANDA · '+svc.nome.toUpperCase()+' · ELEVALIFE','');
  L.push('Empresa: '+(d.empresa||'—'),'Unidade: '+(d.unidade||'—'),'Contato: '+(d.nome||'—'),'E-mail/telefone: '+(d.email||'—'),'');
  L.push('MATURIDADE (1 = inexistente · 5 = consolidado)');
  svc.temas.forEach(function(t,i){L.push('['+((d.notas||[])[i]||'-')+'] '+t);});L.push('');
  L.push('PORTE E FORMATO');svc.porte.forEach(function(p){L.push(p[1]+': '+((d.porte||{})[p[0]]||'—'));});L.push('');
  L.push('LEITURA','Maturidade média: '+(l.maturidade?String(l.maturidade).replace('.',','):'—'),'Demanda: '+l.nivel,'Equipe sugerida: '+l.equipe,'');
  L.push('INVESTIMENTO: '+(d.investimento||'—')+(d.investimentoTipo?' ('+d.investimentoTipo.toLowerCase()+')':''));
  if(d.obs)L.push('','Observações: '+d.obs);
  return L.join('\n');
}

window.DEMANDA={SERVICOS:S,NIVEIS:NIVEIS,TIPO:TIPO,media:media,nivel:nivel,equipe:equipe,leitura:leitura,resumo:resumo};
})();
