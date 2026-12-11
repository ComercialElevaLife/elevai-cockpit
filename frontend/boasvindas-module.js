/* Módulo Boas-vindas — e-mail de boas-vindas (marco zero) de cada novo contrato.
 * O e-mail em si (função build) vem do gerador aprovado; aqui só foram acrescentadas as 3 situações do kick-off.
 * Nunca lê nem mostra valor/investimento. As imagens ficam em boasvindas-assets.js (carregado sob demanda). */
(function(){
const MAIL_LEO='leonardo@elevalife.com.br';
const TEAM={
 alexandre:{n:'Alexandre Berloffa',e:'alexandre.berloffa@elevalife.com.br',p:'alexandre'},
 dhanilo:{n:'Dhanilo Cruz',e:'dhanilo@elevalife.com.br',p:'dhanilo'},
 cristiano:{n:'Cristiano Goulart',e:'cristiano@elevalife.com.br',p:'cristiano'},
 gisleiny:{n:'Gisleiny Ribeiro',e:'gisleiny@elevalife.com.br',p:'gisleiny',c:'Coord. de RH'},
 gabriele:{n:'Gabriele Paes',e:'gabrielepaes@elevalife.com.br',p:'gabriele',c:'Coordenadora de Departamento Pessoal'},
 leonardo:{n:'Leonardo Scaccabarozzi',e:'leonardo@elevalife.com.br',p:'leonardo',c:'Executivo de Novos Negócios'},
 joao:{n:'João Barbosa',e:'joao@elevalife.com.br',p:'joao',c:'Co-founder e Diretor de Operações/Pessoas'},
 rafael:{n:'Rafael Piacenti',e:'rafael@elevalife.com.br',p:'rafael',c:'CEO e Diretor ADM/Financeiro'}};
/* ÁREAS: quem lidera cada área. Para mudar o líder, troque a chave abaixo. */
const AREAS={ergonomia:{l:'Ergonomia',lider:'alexandre'},fisio:{l:'Atividades Físicas e Fisioterapia',lider:'dhanilo'},enf:{l:'Enfermagem e Medicina do Trabalho',lider:'cristiano'}};
/* CATÁLOGO: cada serviço tem seus campos de escopo. Para criar um serviço novo, copie uma linha e ajuste. */
const C_DIAG=['diag','Quantidade de diagnósticos'],C_VIS=['visita','Dias de visita'],C_PROF=['prof','Quantidade de profissionais'],C_DIA=['diarias','Quantidade de diárias'],C_ATD=['atend','Quantidade de atendimentos'],C_AUL=['aulas','Quantidade de aulas'],C_PAL=['pal','Número de palestras'],C_LOC=['locais','Locais de aula'];
const SERVICES=[
 {id:'aep',n:'Análise Ergonômica Preliminar (AEP)',a:'ergonomia',m:'pontual',c:[['diag','Quantidade de AEPs'],C_VIS,C_PROF]},
 {id:'aet',n:'Análise Ergonômica do Trabalho (AET)',a:'ergonomia',m:'pontual',c:[['diag','Quantidade de AETs'],C_VIS,C_PROF]},
 {id:'psi',n:'Avaliação de riscos psicossociais (NR-1)',a:'ergonomia',m:'pontual',c:[C_DIAG,C_VIS,C_PROF]},
 {id:'pal',n:'Palestras e educação em saúde',a:'fisio',m:'pontual',c:[C_PAL,C_PROF,C_DIA]},
 {id:'aco',n:'Ação pontual de promoção da saúde',a:'fisio',m:'pontual',c:[C_DIA,C_PROF,C_ATD]},
 {id:'ger',n:'Gestão de ergonomia',a:'ergonomia',m:'recorrente',c:[C_DIAG,C_VIS,C_PROF]},
 {id:'gl',n:'Ginástica laboral',a:'fisio',m:'recorrente',c:[C_AUL,C_PROF,C_LOC]},
 {id:'fis',n:'Fisioterapia corporativa',a:'fisio',m:'recorrente',c:[C_ATD,C_PROF,C_DIA]},
 {id:'amb',n:'Ambulatório e saúde corporativa',a:'enf',m:'recorrente',c:[C_PROF,C_DIA,C_ATD]},
 {id:'out',n:'Outro serviço (digitar o nome)',a:'ergonomia',m:'pontual',c:[C_DIAG,C_VIS,C_DIA,C_PROF,C_ATD,C_AUL,C_PAL]}
];
/* TEXTOS por tom */
const HF="font-family:'Montserrat Alternates',Montserrat,Arial,sans-serif;";
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
var cliLogoData='';
function fdate(v){if(!v)return '';const [y,m,d]=v.split('-').map(Number);const dt=new Date(y,m-1,d);return dt.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});}
function fshort(v){if(!v)return '';const [y,m,d]=v.split('-');return `${d}/${m}/${y}`;}
var A={logoB:"",ph:{},ic:[]};

function build(c,marks){
 const F=(val,ph)=>val?esc(val):(marks?`<mark class="f">[${esc(ph)}]</mark>`:`[${esc(ph)}]`);
 const ph0=(t)=>marks?`<mark class="f">[${t}]</mark>`:`[${t}]`;
 const cliT=c.cli?esc(c.cli):ph0('CLIENTE');
 const nomes=[c.fc,c.ft].filter(Boolean).map(esc).map(n=>`<b>${n}</b>`);
 const sauda=nomes.length?nomes.join(' e '):ph0('Nome do ponto focal');
 const area=AREAS[c.area],lider=TEAM[area.lider],first=(t)=>t.n.split(' ')[0];
 const isFisio=c.area==='fisio';
 const liderRole='Líder de '+area.l;
 const focalW='o Líder da área';
 const W='#FFFFFF',BO='#8C3941',DP='#5F2A30',TX='#3D2A2D',TI='#ECD9DD',BG='#F4EFE9',MU='#6B474B',LN='#ECD9DD';
 const TF='font-family:Montserrat,Arial,sans-serif;font-weight:800;';
 const STY=`<style>@media only screen and (max-width:620px){.col{display:block!important;width:100%!important;padding:0 0 12px 0!important}.fl{width:100%!important}.hm{display:none!important}.k3{display:inline-block!important;width:33%!important}}</style>`;
 const img=(src,s,alt)=>`<img src="${src}" width="${s}" height="${s}" alt="${esc(alt||'')}" style="display:block;border:0;width:${s}px;height:${s}px;border-radius:${s/2}px;">`;
 const btn=(href,txt,solid)=>solid?`<td align="center" bgcolor="${BO}" style="background:${BO};border-radius:30px;"><a href="${href}" style="display:inline-block;padding:14px 26px;font-size:14px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:30px;">${txt}</a></td>`:`<td align="center" style="border:2px solid ${BO};border-radius:30px;"><a href="${href}" style="display:inline-block;padding:12px 24px;font-size:14px;font-weight:bold;color:${BO};text-decoration:none;border-radius:30px;">${txt}</a></td>`;
 const cliLogo=cliLogoData?`<img src="${cliLogoData}" alt="${cliT}" style="display:block;border:0;max-width:120px;max-height:34px;width:auto;height:auto;">`:`<span style="color:${MU};font-size:10px;background:${BG};display:inline-block;padding:9px 14px;">Logo do cliente</span>`;
 // kick-off
 const hh=c.kh?(c.kh.endsWith(':00')?c.kh.slice(0,2).replace(/^0/,'')+'h':c.kh.replace(/^0/,'').replace(':','h')):'';
 const dt=c.kd?esc(fdate(c.kd)):ph0('data'),hr=hh?esc(hh):ph0('horário'),loc=c.kl?esc(c.kl):ph0('formato ou local');
 const cl=c.cli||'[CLIENTE]',dd=c.kd?fdate(c.kd):'[data]',hs=hh||'[horário]';
 const m1=`mailto:${c.rep}?subject=${encodeURIComponent('Confirmado: '+dd+' às '+hs+' | '+cl)}&body=${encodeURIComponent(`Olá, Leonardo.\n\nConfirmamos a reunião de kick-off em ${dd}, às ${hs}.\n\nParticipantes da ${cl}:\n`)}`;
 const m2=c.cal||`mailto:${c.rep}?subject=${encodeURIComponent('Sugestão de outra data | '+cl)}&body=${encodeURIComponent(`Olá, Leonardo.\n\nNão conseguiremos na data sugerida. Podemos fazer o kick-off em:\n\nOpção 1: dia ____ às ____\nOpção 2: dia ____ às ____\n\nParticipantes da ${cl}:\n`)}`;
 const m3=`mailto:${c.rep}?subject=${encodeURIComponent('Contatos para a implantação | '+cl)}&body=${encodeURIComponent('1. Cadastro, sistemas e documentações\nNome:\nE-mail:\nTelefone:\n\n2. Faturamento\nNome:\nE-mail:\nTelefone:')}`;
 // escopo
 const per=c.mod==='pontual'?(c.ini||c.fim?`${c.ini?fshort(c.ini):'[início]'} a ${c.fim?fshort(c.fim):'[término]'}`:''):(c.ini?`Início em ${fshort(c.ini)}${c.fim?', até '+fshort(c.fim):', conforme contrato'}`:'');
 const kp=[],rows=[['Serviço',F(c.svc,'nome do serviço')],['Modalidade',c.mod==='pontual'?'Pontual':'Recorrente'],['Unidade',F(c.uni,'unidades, setores ou público')]];
 let areas='';
 c.campos.filter(x=>x.v||marks).forEach(x=>{const v=x.v||'';const m=v.match(/^(\d[\d.,]*)\s*(.*)$/);
  if(m&&kp.length<3){let lab=x.l.replace(/^Quantidade de /i,'').replace(/^Número de /i,'');lab=lab.charAt(0).toLowerCase()+lab.slice(1);let rest=m[2];
   if(rest.startsWith('(')){areas=rest.replace(/^\(|\)$/g,'');}else if(rest){lab+=' '+rest;}
   kp.push([esc(m[1]),esc(lab)]);}
  else rows.push([x.l,F(v,'informar')]);});
 if(areas)rows.splice(3,0,['Áreas atendidas',esc(areas)]);
 c.extras.forEach(x=>rows.push([x.l,x.v?esc(x.v):'']));
 rows.push([c.mod==='pontual'?'Período':'Vigência',per?(marks?per.replace(/\[([^\]]+)\]/g,'<mark class="f">[$1]</mark>'):esc(per)):ph0('datas')]);
 const sec=(inner,pad)=>`<tr><td style="padding:${pad}">${inner}</td></tr>`;
 const H2=(t)=>`<div style="${TF}font-size:22px;line-height:28px;color:${DP};">${t}</div>`;
 const card=(inner,extra)=>`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:14px;overflow:hidden;${extra||''}"><tr><td>${inner}</td></tr></table>`;
 const stepRow=(p,t,o,last)=>`<tr><td style="padding:14px 20px;${last?'':'border-bottom:1px solid '+LN+';'}"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="58" valign="middle">${img(A.ph[TEAM[p].p],44,'')}</td><td valign="middle" style="font-size:14px;line-height:20px;color:${TX};"><b>${t}</b><br><span style="font-size:12px;color:${BO};">${o}</span></td></tr></table></td></tr>`;
 const step=(hdrBg,title,rowsH)=>`<tr><td style="padding:7px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:14px;overflow:hidden;"><tr><td bgcolor="${hdrBg}" style="background:${hdrBg};padding:10px 20px;font-size:14px;font-weight:bold;color:#FFFFFF;">${title}</td></tr>${rowsH}</table></td></tr>`;
 const dnaRows=[['Resultado é compromisso.','Metas combinadas junto e números à vista.'],['Evoluir é obrigatório.','Feedback e ajuste de rota quando precisar.'],['Respeito é inegociável.','Todo mundo da operação com o mesmo cuidado.'],['Ritmo é estratégia.','Intensidade com foco, sem correria.'],['Processos inteligentes, impacto real.','Menos burocracia, mais dados no S.I.G.E.']];
 const teamCard=(p,role,cu,last)=>`<td class="col" width="50%" valign="top" style="padding:0 ${last?0:6}px 0 ${last?6:0}px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:14px;"><tr><td align="center" valign="top" height="176" style="padding:16px 10px;height:176px;font-size:12px;line-height:17px;color:${TX};"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td>${img(A.ph[TEAM[p].p],64,TEAM[p].n)}</td></tr></table><div style="padding-top:6px;font-weight:bold;font-size:13px;">${esc(TEAM[p].n)}</div><div style="color:${BO};">${esc(role)}</div><div style="padding-top:6px;">${esc(cu)}</div></td></tr></table></td>`;
 const m4=c.cal||`mailto:${c.rep}?subject=${encodeURIComponent('Agendar uma conversa rápida | '+cl)}&body=${encodeURIComponent(`Olá, Leonardo.\n\nGostaríamos de uma conversa rápida. Sugestões de dia e horário:\n\nOpção 1: dia ____ às ____\nOpção 2: dia ____ às ____\n\nParticipantes da ${cl}:\n`)}`;
 const topBlock=()=>{
  if(c.kick==='realizado'){
   const quando=c.kdReal?esc(fshort(c.kdReal)):ph0('data da conversa');
   const resumo=c.resumoKick?`<div style="padding-top:10px;font-size:14px;line-height:22px;color:${TX};">${esc(c.resumoKick).replace(/\n/g,'<br>')}</div>`:'';
   return `<tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:0 0 16px 16px;"><tr><td align="center" style="padding:24px 20px;"><div style="${TF}font-size:22px;line-height:28px;color:${DP};">Seguimos juntos</div><div style="padding-top:12px;font-size:14px;line-height:22px;color:${TX};">Obrigado pela conversa de ${quando}.</div>${resumo}<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin-top:16px;"><tr>${btn(m3,'Informar os contatos',true)}</tr></table></td></tr></table></td></tr>`;
  }
  if(c.kick==='nao'){
   const quick=c.quick?`<td width="12">&nbsp;</td>${btn(m4,'Agendar uma conversa rápida',false)}`:'';
   return `<tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:0 0 16px 16px;"><tr><td align="center" style="padding:24px 20px;"><div style="${TF}font-size:22px;line-height:28px;color:${DP};">Vamos direto ao primeiro passo</div><div style="padding-top:12px;font-size:14px;line-height:22px;color:${TX};">Para começar, precisamos saber quem vai nos apoiar aí com cadastro, sistemas, documentações e faturamento.</div><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin-top:16px;"><tr>${btn(m3,'Informar os contatos',true)}${quick}</tr></table></td></tr></table></td></tr>`;
  }
  return `<tr><td style="padding:0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:0 0 16px 16px;"><tr><td align="center" style="padding:24px 20px;"><div style="${TF}font-size:22px;line-height:28px;color:${DP};">Vamos marcar nossa conversa de início?</div><div style="padding-top:12px;font-size:14px;line-height:22px;color:${TX};">Que tal ${dt}, às ${hr}, pelo ${loc}? Vamos combinar agenda, responsáveis e o jeito de nos falarmos.</div><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin-top:16px;"><tr>${btn(m1,'Combinado, pode ser',true)}<td width="12">&nbsp;</td>${btn(m2,'Prefiro outra data',false)}</tr></table><div style="padding-top:8px;font-size:10px;color:${MU};">${c.cal?'Ao pedir outra data, você escolhe um horário na agenda do Leonardo.':'Ao pedir outra data, abre-se uma resposta de e-mail para informar dia e horário.'}</div></td></tr></table></td></tr>`;
 };

 let h='';
 // hero
 h+=`<tr><td align="center" bgcolor="${BO}" style="background:${BO};padding:32px 40px 40px 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" bgcolor="${W}" style="background:${W};border-radius:40px;"><tr><td style="padding:10px 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle"><img src="${A.logoB}" width="108" alt="ElevaLife" style="display:block;border:0;width:108px;height:auto;"></td><td valign="middle" style="padding:0 14px;color:${BO};font-weight:bold;font-size:18px;">+</td><td valign="middle">${cliLogo}</td></tr></table></td></tr></table><div style="padding-top:20px;font-size:13px;font-weight:bold;letter-spacing:3px;color:#F6DFE2;">COMEÇOU!</div><div style="${TF}padding-top:20px;font-size:34px;line-height:40px;color:#FFFFFF;">Que bom ter a ${cliT} com a gente!</div><div style="padding-top:20px;font-size:16px;line-height:24px;color:#FBEEF0;">A partir de agora, cuidar da saúde e da produtividade do seu time é nossa prioridade. E a gente já chega com data, responsável e próximo passo.</div></td></tr>`;
 // convite kick-off (situação escolhida)
 h+=topBlock();
 // saudação
 h+=sec(`<div style="font-size:15px;line-height:23px;color:${TX};">Olá, ${sauda}!<br><br>Foi um prazer construir este contrato com vocês. Agora o time técnico entra em campo, animado para começar, e eu continuo por perto.<br><br>Reuni aqui quem vai cuidar de vocês, o nosso escopo, a implantação e o nosso DNA, para vocês terem tudo num só lugar.</div>`,'32px 40px 8px 40px');
 // time
 h+=sec(`${H2('Seu time ElevaLife')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:14px;"><tr>${teamCard(area.lider,liderRole,'Cuida da execução do trabalho')}${teamCard('gabriele','Coordenadora de Departamento Pessoal','Cuida de cadastro e documentação',true)}</tr></table>`,'20px 40px 0 40px');
 // escopo
 const kpiH=kp.length?`<tr><td style="padding:18px 20px;border-bottom:1px solid ${LN};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${kp.map(k=>`<td class="k3" width="${Math.floor(100/kp.length)}%" align="center" valign="top" style="font-size:12px;line-height:16px;color:${TX};"><div style="${TF}font-size:30px;line-height:36px;color:${BO};">${k[0]}</div>${k[1]}</td>`).join('')}</tr></table></td></tr>`:'';
 h+=`<tr><td style="padding:16px 24px 0 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:16px;overflow:hidden;"><tr><td bgcolor="${DP}" style="background:${DP};padding:20px;color:#FFFFFF;"><div style="font-size:11px;font-weight:bold;letter-spacing:2px;color:#F6DFE2;">ESCOPO CONTRATADO</div><div style="${TF}padding:4px 0 6px 0;font-size:22px;line-height:28px;">Nosso compromisso com vocês</div><div style="font-size:13px;line-height:20px;">${F(c.desc,'resumo do escopo fechado')}</div></td></tr>${kpiH}<tr><td style="padding:18px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(r=>`<tr><td width="130" valign="top" style="padding:0 12px 8px 0;font-size:13px;line-height:19px;font-weight:bold;color:${BO};">${esc(r[0])}</td><td valign="top" style="padding:0 0 8px 0;font-size:13px;line-height:19px;color:${TX};">${r[1]}</td></tr>`).join('')}</table></td></tr></table></td></tr>`;
 // implantação
 h+=`<tr><td style="padding:32px 40px 0 40px;">${H2('Como vai ser a implantação')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:14px 0 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:14px;"><tr><td width="92" valign="middle" style="padding:18px 0 18px 20px;">${img(A.ph[lider.p],72,lider.n)}</td><td valign="middle" style="padding:18px 20px;font-size:15px;line-height:23px;color:${TX};">Seu ponto focal para a implantação, comunicação e atividades técnicas será ${focalW}, neste caso o <b style="color:${BO};">${esc(first(lider))}</b>.</td></tr></table></td></tr>`
  +step(BO,'Passo 1 · Cadastro e planejamento',stepRow('gabriele','Cadastros e documentações','Gabriele')+stepRow(area.lider,'Organização do serviço, metas e métricas',esc(first(lider)),true))
  +step(BO,'Passo 2 · Time e acessos',stepRow('gisleiny','Definição do perfil dos profissionais e processo seletivo','Gisleiny · Pessoas e Cultura')+stepRow('gabriele','Agendamento de integrações e liberações de entrada','Gabriele',true))
  +step(DP,'Passo 3 · Day 1 com o time de operações',stepRow(area.lider,'Condução do Day 1',esc(first(lider))+' ou Supervisão Técnica da área')+`<tr><td style="padding:14px 20px;font-size:14px;line-height:23px;color:${TX};"><b style="color:${BO};">•</b> Plant tour<br><b style="color:${BO};">•</b> Alinhamento de roteiros<br><b style="color:${BO};">•</b> Apresentação do time às lideranças</td></tr>`)
  +`</table></td></tr>`;
 // contatos do cliente
 h+=`<tr><td style="padding:32px 24px 32px 24px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${TI}" style="background:${TI};border-radius:16px;"><tr><td style="padding:24px 20px;font-size:14px;line-height:22px;color:${TX};"><div style="${TF}font-size:20px;line-height:26px;color:${DP};">Quem vai nos ajudar aí?</div><div style="padding:12px 0;">Respondam com nome, e-mail e telefone de cada contato:</div>${card(`<div style="padding:14px 16px;font-size:14px;line-height:21px;"><b style="color:${BO};">1. Cadastro, sistemas e documentações</b><br>Quem nos ajudará a fazer o cadastro da ElevaLife e com os detalhes sobre sistemas e documentações?</div>`)}<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>${card(`<div style="padding:14px 16px;font-size:14px;line-height:21px;"><b style="color:${BO};">2. Faturamento</b><br>Quem nos ajudará a tirar dúvidas sobre faturamento?</div>`)}<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin-top:16px;"><tr>${btn(m3,'Informar os contatos',true)}</tr></table></td></tr></table></td></tr>`;
 // DNA
 h+=`<tr><td bgcolor="${TI}" style="background:${TI};padding:32px 40px;"><div align="center"><div style="font-size:12px;font-weight:bold;letter-spacing:2px;color:${BO};">NOSSO DNA</div><div style="${TF}padding:4px 0 6px 0;font-size:26px;line-height:32px;color:${DP};">Alta Performance Saudável</div><div style="font-size:14px;line-height:22px;color:${TX};">Cuidamos das pessoas para que performem melhor. É assim que vamos estar com vocês no dia a dia.</div></div><div style="height:18px;line-height:18px;font-size:0;">&nbsp;</div>`
  +`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${W}" style="background:${W};border-radius:14px;"><tr><td style="padding:6px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">`+dnaRows.map((r,i)=>`<tr><td width="44" valign="middle" style="padding:12px 0;${i<4?'border-bottom:1px solid '+LN+';':''}"><img src="${A.ic[i]}" width="30" height="30" alt="" style="display:block;border:0;width:30px;height:30px;"></td><td valign="middle" style="padding:12px 0;${i<4?'border-bottom:1px solid '+LN+';':''}font-size:14px;line-height:21px;color:${TX};"><b style="color:${BO};">${r[0]}</b> ${r[1]}</td></tr>`).join('')+`</table></td></tr></table><div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>`
  +`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="col" width="50%" valign="top" style="padding:0 6px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BO}" style="background:${BO};border-radius:12px;"><tr><td height="140" valign="top" style="padding:16px;height:140px;font-size:12px;line-height:18px;color:#FFFFFF;"><b style="font-size:10px;letter-spacing:2px;">POR QUE EXISTIMOS</b><br>Desenvolver soluções integradas em ergonomia, prevenção e promoção da saúde, transformando ambientes de trabalho e gerando resultados sustentáveis, sempre junto com vocês.</td></tr></table></td><td class="col" width="50%" valign="top" style="padding:0 0 0 6px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${DP}" style="background:${DP};border-radius:12px;"><tr><td height="140" valign="top" style="padding:16px;height:140px;font-size:12px;line-height:18px;color:#FFFFFF;"><b style="font-size:10px;letter-spacing:2px;">AONDE QUEREMOS CHEGAR</b><br>Ser referência nacional em ergonomia e soluções integradas para saúde e bem-estar no trabalho.</td></tr></table></td></tr></table></td></tr>`;
 // fecho
 h+=`<tr><td style="padding:28px 40px;font-size:14px;line-height:22px;color:${TX};">Qualquer dúvida, é só me chamar.<br><br>Um abraço,<br><b style="font-size:16px;">${esc(c.sig)}</b><br><span style="font-size:12px;color:${MU};">Leonardo Scaccabarozzi · Executivo de Novos Negócios | ElevaLife<br>${c.tel?esc(c.tel):ph0('telefone')} · <a href="mailto:${MAIL_LEO}" style="color:${MU};text-decoration:none;">${MAIL_LEO}</a></span></td></tr>`;
 h+=`<tr><td align="center" bgcolor="${TI}" style="background:${TI};padding:18px;font-size:12px;color:${DP};">Um abraço de todo o time ElevaLife · elevalife.com.br</td></tr>`;
 return STY+`<table role="presentation" class="fl" width="640" cellpadding="0" cellspacing="0" border="0" bgcolor="${BG}" style="width:640px;max-width:100%;background:${BG};font-family:Montserrat,Arial,sans-serif;color:${TX};">${h}</table>`;
}

  /* ================= Interface do módulo (nova; o e-mail em si vem do gerador aprovado) ================= */
  var st = { d: null, raw: null, rowId: null, rows: [], user: '', ready: false };

  function g(id) { return document.getElementById(id); }
  function val(id) { var e = g(id); return e ? String(e.value || '').trim() : ''; }
  function setv(id, v) { var e = g(id); if (e) e.value = (v == null ? '' : v); }
  function toastBV(t) { try { if (typeof toast === 'function') { toast(t); return; } } catch (e) {} var e = g('bv-toast'); if (!e) return; e.textContent = t; e.style.display = 'block'; setTimeout(function () { e.style.display = 'none'; }, 2800); }
  function quando(iso) { try { return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return String(iso || ''); } }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function store() { try { return (typeof STORE !== 'undefined') ? STORE : null; } catch (e) { return null; } }

  /* ---------- carga das imagens (só quando a janela é aberta) ---------- */
  function carregarImagens(cb) {
    if (window.BV_ASSETS) { A = window.BV_ASSETS; cb(); return; }
    var s = document.createElement('script');
    s.src = '/boasvindas-assets.js';
    s.onload = function () { A = window.BV_ASSETS || A; cb(); };
    s.onerror = function () { alert('Não consegui carregar as imagens do e-mail. Atualize a página e tente de novo.'); };
    document.head.appendChild(s);
  }

  /* ---------- API do histórico (lista Boas-vindas, ver api/boasvindas) ---------- */
  function api(metodo, corpo) {
    return fetch('/api/boasvindas', { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
      .then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); });
  }
  function carregarHistorico() {
    return api('GET').then(function (j) {
      var id = String(st.d && st.d.leadId || '');
      st.rows = ((j && j.items) || []).filter(function (x) { return String(x.leadId || '') === id; })
        .sort(function (a, b) { return String(b.criadoEm || '').localeCompare(String(a.criadoEm || '')); });
      desenharHistorico();
    }).catch(function () { st.rows = []; var h = g('bv-hist'); if (h) h.innerHTML = '<div class="bvh">Não consegui ler o histórico agora.</div>'; });
  }
  function desenharHistorico() {
    var h = g('bv-hist'); if (!h) return;
    if (!st.rows.length) { h.innerHTML = '<div class="bvh">Nenhum rascunho ou envio registrado para este contrato.</div>'; return; }
    h.innerHTML = st.rows.map(function (r) {
      var env = r.status === 'enviado';
      var quem = env ? (r.enviadoPor || '') : (r.criadoPor || '');
      var qd = env ? r.enviadoEm : r.criadoEm;
      return '<div class="bvh"><b>' + (env ? 'Enviado' : 'Rascunho') + '</b> em ' + esc(quando(qd)) + ' · por ' + esc(quem || 'não informado') +
        '<br><span style="color:#8A7A78">Para: ' + esc(r.para || '—') + '</span>' +
        (r.cc ? '<br><span style="color:#8A7A78">Cc: ' + esc(r.cc) + '</span>' : '') +
        '<br><a href="#" data-bv-abrir="' + esc(r.__id) + '">' + (env ? 'ver, editar ou reenviar' : 'abrir este rascunho') + '</a></div>';
    }).join('');
  }

  /* ---------- leitura do formulário ---------- */
  function cfg() {
    var sv = SERVICES.filter(function (s) { return s.id === val('bv-svc'); })[0] || SERVICES[0];
    var campos = sv.c.map(function (p) { return { l: p[1], v: val('bv-cf-' + p[0]), k: p[0] }; });
    var extras = val('bv-extras').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { var i = x.indexOf(':'); return i > 0 ? { l: x.slice(0, i).trim(), v: x.slice(i + 1).trim() } : { l: x, v: '' }; });
    var kick = (document.querySelector('input[name=bv-kick]:checked') || {}).value || 'agendar';
    return {
      cli: val('bv-cli'), fc: val('bv-fc'), ft: val('bv-ft'), fce: val('bv-fce'), fte: val('bv-fte'),
      svcId: sv.id, svc: sv.id === 'out' ? val('bv-svcNome') : sv.n, mod: val('bv-mod'), area: val('bv-area'),
      campos: campos, extras: extras, desc: val('bv-desc'), uni: val('bv-uni'), ini: val('bv-ini'), fim: val('bv-fim'),
      kick: kick, kd: val('bv-kd'), kh: val('bv-kh'), kl: val('bv-kl'), kdReal: val('bv-kdReal'), resumoKick: val('bv-resumoKick'), quick: !!(g('bv-quick') || {}).checked,
      rep: val('bv-rep') || MAIL_LEO, cal: val('bv-cal'), sig: val('bv-sig'), tel: val('bv-tel'),
      paraEd: val('bv-pe'), ccEd: val('bv-ce')
    };
  }
  function destinatarios(c) {
    var area = AREAS[c.area] || AREAS.ergonomia, l = TEAM[area.lider];
    var para = [c.fce, c.fte].filter(Boolean).join('; ') || '[e-mails dos pontos focais do cliente]';
    var cc = [l.e, TEAM.gisleiny.e, TEAM.gabriele.e, TEAM.joao.e, TEAM.rafael.e].join('; ');
    if (c.paraEd) para = c.paraEd;
    if (c.ccEd) cc = c.ccEd;
    var assunto = 'Começou! Boas-vindas à ElevaLife | ' + (c.svc || '[serviço]') + ' | ' + (c.cli || '[CLIENTE]');
    return { para: para, cc: cc, assunto: assunto };
  }
  function desenhar() {
    var c = cfg();
    g('bv-pv').innerHTML = build(c, true);
    var d = destinatarios(c);
    g('bv-dest').innerHTML = '<b>Para:</b> ' + esc(d.para) + '<br><b>Cc:</b> ' + esc(d.cc) + '<br><b>Assunto:</b> ' + esc(d.assunto);
    var k = c.kick;
    ['agendar', 'realizado', 'nao'].forEach(function (x) { var e = g('bv-k-' + x); if (e) e.style.display = (x === k) ? 'block' : 'none'; });
  }

  /* ---------- pré-preenchimento a partir do card (nunca lê valor/investimento) ---------- */
  function achaServico(txt) {
    var t = semAcento(txt);
    if (/ginastica|laboral|\bgl\b/.test(t)) return 'gl';
    if (/fisio/.test(t)) return 'fis';
    if (/\baep\b|preliminar/.test(t)) return 'aep';
    if (/\baet\b/.test(t)) return 'aet';
    if (/psicossoc|nr-?1\b/.test(t)) return 'psi';
    if (/palestra/.test(t)) return 'pal';
    if (/ambulat|enferm|med.* trab|saude corporativa/.test(t)) return 'amb';
    if (/gestao.*ergo/.test(t)) return 'ger';
    return 'out';
  }
  function dataIso(t) {
    t = String(t || '').trim(); var m;
    if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) return m[1] + '-' + m[2] + '-' + m[3];
    if ((m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t))) return m[3] + '-' + m[2] + '-' + m[1];
    return '';
  }
  function nomeCompleto(o) { return [o && o.nome, o && (o.sobrenome || o.contatoSobrenome)].filter(Boolean).join(' ').trim(); }
  function prefill() {
    var d = st.d || {}, raw = st.raw || {}, S = store();
    setv('bv-cli', d.cliente || raw.cliente || '');
    var sid = achaServico(d.servico || raw.serv || '');
    setv('bv-svc', sid);
    montarCampos();
    var sv = SERVICES.filter(function (s) { return s.id === sid; })[0];
    if (sid === 'out') setv('bv-svcNome', d.servico || raw.serv || '');
    if (/^r/i.test(String(raw.tipo || ''))) setv('bv-mod', 'recorrente');
    setv('bv-desc', d.resumo || '');
    setv('bv-uni', d.unidade || '');
    setv('bv-ini', dataIso(d.inicio));
    // contatos do cliente: lista de contatos da empresa (Comercial / Técnico); senão, o contato do próprio card
    var cs = [];
    try { cs = ((S && S.contatos) || []).filter(function (c) { return raw.empresaId && String(c.empresaId) === String(raw.empresaId) && !c.lixeiraEm; }); } catch (e) {}
    var com = cs.filter(function (c) { return /comercial/i.test(c.tipo || ''); })[0];
    var tec = cs.filter(function (c) { return /t[eé]cnic/i.test(c.tipo || ''); })[0];
    if (!com && /comercial/i.test(raw.contatoTipo || '')) com = { nome: raw.nome, sobrenome: raw.contatoSobrenome, email: raw.email };
    if (!tec && /t[eé]cnic/i.test(raw.contatoTipo || '')) tec = { nome: raw.nome, sobrenome: raw.contatoSobrenome, email: raw.email };
    if (com) { setv('bv-fc', nomeCompleto(com)); setv('bv-fce', com.email || ''); }
    if (tec) { setv('bv-ft', nomeCompleto(tec)); setv('bv-fte', tec.email || ''); }
    // referência do comunicado (NÃO entra no e-mail): ajuda a preencher quantitativos e vigência
    var ref = [];
    if (d.volume) ref.push('Volume: ' + d.volume);
    if (d.escopo) ref.push('Escopo: ' + d.escopo);
    if (d.horarios) ref.push('Horários: ' + d.horarios);
    if (d.mobilizacao) ref.push('Mobilização: ' + d.mobilizacao);
    if (d.pontosFocais && d.pontosFocais.length) ref.push('Pontos focais: ' + d.pontosFocais.join(' | '));
    g('bv-ref').textContent = ref.length ? ref.join('\n') : 'Nada preenchido no comunicado ainda.';
    if (sv) { setv('bv-area', sv.a); }
  }

  function montarCampos() {
    var sv = SERVICES.filter(function (s) { return s.id === val('bv-svc'); })[0] || SERVICES[0];
    g('bv-campos').innerHTML = '<label>Quantitativos do escopo (deixe em branco o que não se aplica)</label>' +
      sv.c.map(function (p) { return '<div class="bvh0">' + esc(p[1]) + '</div><input id="bv-cf-' + p[0] + '" placeholder="Ex.: 12">'; }).join('');
    Array.prototype.forEach.call(g('bv-campos').querySelectorAll('input'), function (i) { i.addEventListener('input', desenhar); });
    setv('bv-mod', sv.m); setv('bv-area', sv.a);
    var o = sv.id === 'out'; g('bv-svcNome').style.display = o ? 'block' : 'none'; g('bv-svcNomeL').style.display = o ? 'block' : 'none';
  }

  /* ---------- gravar rascunho / marcar como enviado (histórico) ---------- */
  function camposGravar(c, status) {
    var d = destinatarios(c), agora = new Date().toISOString();
    var cfgSalvar = JSON.parse(JSON.stringify(c));
    var f = { leadId: String(st.d.leadId || ''), cliente: c.cli, situacao: c.kick, status: status, assunto: d.assunto, para: d.para, cc: d.cc, config: JSON.stringify(cfgSalvar) };
    if (status === 'enviado') { f.enviadoEm = agora; f.enviadoPor = st.user || ''; }
    return f;
  }
  function gravar(status, semConfirmar, extra) {
    if (!st.d || !st.d.leadId) { alert('Abra o comunicado de uma venda antes.'); return; }
    var c = cfg();
    if (!c.cli) { alert('Informe o nome do cliente antes de gravar.'); return; }
    if (status === 'enviado' && !semConfirmar) {
      if (!confirm('Marcar este e-mail como ENVIADO?\n\nIsso só registra no histórico do contrato (quando e por quem). O e-mail em si você envia pelo Outlook.')) return;
    }
    var f = camposGravar(c, status), p;
    if (extra && extra.enviadoEm) f.enviadoEm = extra.enviadoEm;
    if (extra && extra.para != null) { f.para = extra.para; f.cc = extra.cc || ''; }
    if (st.rowId) { p = api('PATCH', { id: st.rowId, fields: f }); }
    else { f.criadoEm = new Date().toISOString(); f.criadoPor = st.user || ''; p = api('POST', f); }
    p.then(function (j) {
      if (!j || !j.ok) { toastBV('Não consegui gravar: ' + ((j && (j.error || j.erro)) || 'erro do servidor')); return; }
      if (!st.rowId && j.id) st.rowId = j.id;
      toastBV(status === 'enviado' ? 'Marcado como enviado ✓' : 'Rascunho salvo ✓');
      if (status === 'enviado') st.rowId = null; // o próximo registro começa um novo rascunho
      carregarHistorico();
    }).catch(function () { toastBV('Não consegui gravar agora. Tente de novo.'); });
  }
  function abrirRascunho(id) {
    var r = st.rows.filter(function (x) { return String(x.__id) === String(id); })[0]; if (!r) return;
    var c; try { c = JSON.parse(r.config || '{}'); } catch (e) { c = {}; }
    setv('bv-cli', c.cli); setv('bv-fc', c.fc); setv('bv-ft', c.ft); setv('bv-fce', c.fce); setv('bv-fte', c.fte);
    setv('bv-svc', c.svcId || 'out'); montarCampos();
    if (c.svcId === 'out') setv('bv-svcNome', c.svc);
    setv('bv-mod', c.mod); setv('bv-area', c.area);
    (c.campos || []).forEach(function (x) { setv('bv-cf-' + x.k, x.v); });
    setv('bv-extras', (c.extras || []).map(function (x) { return x.v ? x.l + ': ' + x.v : x.l; }).join('\n'));
    setv('bv-desc', c.desc); setv('bv-uni', c.uni); setv('bv-ini', c.ini); setv('bv-fim', c.fim);
    var rk = document.querySelector('input[name=bv-kick][value=' + (c.kick || 'agendar') + ']'); if (rk) rk.checked = true;
    setv('bv-kd', c.kd); setv('bv-kh', c.kh); setv('bv-kl', c.kl); setv('bv-kdReal', c.kdReal); setv('bv-resumoKick', c.resumoKick);
    if (g('bv-quick')) g('bv-quick').checked = !!c.quick;
    setv('bv-rep', c.rep); setv('bv-cal', c.cal); setv('bv-sig', c.sig); setv('bv-tel', c.tel);
    setv('bv-pe', c.paraEd); setv('bv-ce', c.ccEd);
    cliLogoData = ''; setv('bv-logo', '');
    // e-mail já enviado: o registro original fica intacto; novo envio vira um novo registro
    st.rowId = (r.status === 'enviado') ? null : r.__id;
    desenhar();
    toastBV(r.status === 'enviado' ? 'E-mail aberto. Confira os destinatários; a logo do cliente não fica guardada, carregue de novo se precisar.' : 'Rascunho aberto.');
  }

  /* ---------- envio pelo Cockpit (Graph sendMail, a partir da caixa do Léo) ---------- */
  var enviando = false;
  function enviar(modo) {
    var teste = (modo === true), interno = (modo === 'interno');
    if (enviando) return;
    if (!st.d || !st.d.leadId) { alert('Abra o comunicado de uma venda antes.'); return; }
    var c = cfg(), d = destinatarios(c);
    var paraEnv = interno ? d.cc : d.para, ccEnv = interno ? '' : d.cc;
    var vazios = (build(c, true).match(/class="f"/g) || []).length;
    if (!teste) {
      if (vazios) { alert('Ainda há ' + vazios + ' campo(s) em amarelo sem preencher no e-mail. Preencha tudo (ou faça um teste) antes de enviar ao cliente.'); return; }
      if (!interno && /^\[/.test(d.para)) { alert('Informe o e-mail de pelo menos um ponto focal do cliente.'); return; }
      if (interno) {
        if (!confirm('REENVIAR SÓ AO TIME INTERNO (o cliente NÃO recebe).\n\nPara: ' + paraEnv + '\nAssunto: ' + d.assunto + '\n\nDepois de enviado não dá para desfazer.')) return;
      } else if (!confirm('ENVIAR AO CLIENTE agora, pelo Cockpit, a partir da sua caixa?\n\nPara: ' + d.para + '\nCc: ' + d.cc + '\nAssunto: ' + d.assunto + '\n\nDepois de enviado não dá para desfazer.')) return;
    } else if (!confirm('Enviar um TESTE só para você (' + MAIL_LEO + ')?\n\nAssunto: [TESTE] ' + d.assunto)) return;
    enviando = true;
    ['bv-teste', 'bv-envcli', 'bv-interno'].forEach(function (i) { var e = g(i); if (e) e.disabled = true; });
    toastBV(teste ? 'Enviando teste...' : 'Enviando...');
    fetch('/api/boasvindas-enviar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teste: teste, assunto: d.assunto, para: teste ? '' : paraEnv, cc: teste ? '' : ccEnv, html: build(c, false) }) })
      .then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); })
      .then(function (j) {
        if (!j || !j.ok) { toastBV('Não foi enviado: ' + ((j && j.error) || 'erro do servidor')); alert('O e-mail NÃO foi enviado.\n\n' + ((j && j.error) || 'Erro do servidor.')); return; }
        if (teste) { toastBV('Teste enviado para ' + MAIL_LEO + ' ✓'); return; }
        toastBV(interno ? 'E-mail enviado ao time interno ✓' : 'E-mail enviado ao cliente ✓');
        gravar('enviado', true, { enviadoEm: j.enviadoEm, para: paraEnv, cc: ccEnv });
      })
      .catch(function () { toastBV('Não consegui enviar agora. Nada foi enviado.'); })
      .then(function () { enviando = false; ['bv-teste', 'bv-envcli', 'bv-interno'].forEach(function (i) { var e = g(i); if (e) e.disabled = false; }); });
  }

  /* ---------- copiar (HTML rico para o Outlook) ---------- */
  function copiarEmail() {
    var c = cfg(), t = document.createElement('div');
    t.style.cssText = 'position:fixed;left:-9999px;top:0;width:700px;background:#F5EFEA;';
    t.innerHTML = '<div style="padding:12px;background:#F5EFEA;">' + build(c, false) + '</div>';
    document.body.appendChild(t);
    var r = document.createRange(); r.selectNodeContents(t); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    s.removeAllRanges(); document.body.removeChild(t);
    toastBV(ok ? 'E-mail copiado. Cole no corpo de um novo e-mail do Outlook.' : 'Não consegui copiar. Tente de novo.');
  }
  function copiarTexto(t, msg) { if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toastBV(msg); }, function () { toastBV('Não consegui copiar.'); }); }

  /* Logo do cliente: qualquer formato (PNG, JPG, WebP, SVG...) vira PNG pequeno, que o Outlook exibe de forma confiável. */
  function logoParaPng(file, cb) {
    var fr = new FileReader();
    fr.onerror = function () { alert('Não consegui ler o arquivo da logo.'); };
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || 300, h = img.naturalHeight || 100, k = Math.min(1, 480 / w, 136 / h);
          var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
          var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
          var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, cw, ch);
          cb(cv.toDataURL('image/png'));
        } catch (e) { alert('Não consegui converter a logo. Tente um arquivo PNG ou JPG.'); }
      };
      img.onerror = function () { alert('Esse arquivo não parece uma imagem válida. Tente PNG ou JPG.'); };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* ---------- janela ---------- */
  var CSS = '#ov-bv{z-index:70}#ov-bv .bvw{display:grid;grid-template-columns:380px 1fr;gap:16px}@media(max-width:980px){#ov-bv .bvw{grid-template-columns:1fr}}' +
    '#ov-bv .bvp{background:#fff;border:1px solid #EADDE0;border-radius:10px;padding:12px 14px;margin-bottom:10px}#ov-bv .bvp h4{margin:0 0 6px;font-size:13px;color:#5E2A30}' +
    '#ov-bv label{display:block;font-size:11.5px;color:#8A7A78;margin:8px 0 3px;font-weight:600}#ov-bv input,#ov-bv select,#ov-bv textarea{width:100%;border:1px solid #EADDE0;border-radius:8px;padding:7px 9px;font:inherit;font-size:12.5px;color:#3A2A2E;background:#fff;box-sizing:border-box}' +
    '#ov-bv textarea{min-height:54px;resize:vertical}#ov-bv .r2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ov-bv .bvh0{font-size:11px;color:#8A7A78;margin:6px 0 2px}' +
    '#ov-bv .bvk label{display:flex;gap:8px;align-items:flex-start;color:#3A2A2E;font-weight:600;margin:6px 0;font-size:12.5px}#ov-bv .bvk input{width:auto;margin-top:2px}' +
    '#ov-bv .bvd{background:#F5EFEA;border:1px dashed #C99AA0;border-radius:8px;padding:9px 11px;font-size:11.5px;line-height:18px;word-break:break-word}' +
    '#ov-bv .bvh{font-size:12px;padding:6px 0;border-bottom:1px solid #EADDE0}#ov-bv .bvh:last-child{border:0}#ov-bv #bv-pvbox{background:#F5EFEA;border:1px solid #EADDE0;border-radius:10px;padding:12px;overflow:auto}' +
    '#ov-bv .bvref{white-space:pre-wrap;font-size:11.5px;color:#3A2A2E;background:#FBF8F5;border:1px solid #EADDE0;border-radius:8px;padding:8px 10px;max-height:140px;overflow:auto}' +
    '#ov-bv mark.f{background:#FFF0B8;color:#6b4a00;border-radius:3px;padding:0 2px}#bv-toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#5E2A30;color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;display:none;z-index:99}';

  function montarJanela() {
    if (g('ov-bv')) return;
    var st0 = document.createElement('style'); st0.textContent = CSS; document.head.appendChild(st0);
    var o = document.createElement('div'); o.className = 'ov'; o.id = 'ov-bv';
    o.innerHTML =
      '<div class="mdl" style="max-width:1240px;width:100%"><div class="mh"><h3>✉ E-mail de boas-vindas (marco zero do contrato)</h3><button class="x" id="bv-x">&times;</button></div>' +
      '<div class="mb"><div class="bvw"><div>' +
      '<div class="bvp"><h4>1. Cliente</h4><label>Nome do cliente</label><input id="bv-cli"><label>Logo do cliente (PNG ou JPG, opcional)</label><input id="bv-logo" type="file" accept="image/*">' +
      '<div class="r2"><div><label>Ponto focal comercial</label><input id="bv-fc"></div><div><label>Ponto focal técnico</label><input id="bv-ft"></div></div>' +
      '<div class="r2"><div><label>E-mail do comercial</label><input id="bv-fce"></div><div><label>E-mail do técnico</label><input id="bv-fte"></div></div></div>' +
      '<div class="bvp"><h4>2. Serviço contratado</h4><label>Serviço (catálogo)</label><select id="bv-svc"></select>' +
      '<label id="bv-svcNomeL" style="display:none">Nome do serviço</label><input id="bv-svcNome" style="display:none">' +
      '<div class="r2"><div><label>Modalidade</label><select id="bv-mod"><option value="pontual">Pontual</option><option value="recorrente">Recorrente</option></select></div><div><label>Área responsável</label><select id="bv-area"></select></div></div>' +
      '<div id="bv-campos"></div><label>Itens extras do escopo (um por linha, no formato Nome: valor)</label><textarea id="bv-extras"></textarea>' +
      '<label>Descrição resumida do escopo fechado</label><textarea id="bv-desc"></textarea><label>Unidades, setores ou público</label><input id="bv-uni">' +
      '<div class="r2"><div><label>Início</label><input id="bv-ini" type="date"></div><div><label>Término / vigência</label><input id="bv-fim" type="date"></div></div>' +
      '<label>Referência do comunicado (não vai no e-mail)</label><div class="bvref" id="bv-ref"></div></div>' +
      '<div class="bvp"><h4>3. Situação do kick-off</h4><div class="bvk">' +
      '<label><input type="radio" name="bv-kick" value="agendar" checked><span>A agendar (convite com data, hora e formato)</span></label>' +
      '<label><input type="radio" name="bv-kick" value="realizado"><span>Já realizado (agradece a conversa e resume o combinado)</span></label>' +
      '<label><input type="radio" name="bv-kick" value="nao"><span>Não necessário (vamos direto ao primeiro passo)</span></label></div>' +
      '<div id="bv-k-agendar"><div class="r2"><div><label>Data sugerida</label><input id="bv-kd" type="date"></div><div><label>Horário</label><input id="bv-kh" type="time"></div></div><label>Formato ou local</label><input id="bv-kl" placeholder="Ex.: Microsoft Teams, ou nome da unidade"></div>' +
      '<div id="bv-k-realizado" style="display:none"><label>Data da conversa</label><input id="bv-kdReal" type="date"><label>Resumo curto do combinado</label><textarea id="bv-resumoKick" placeholder="2 a 3 linhas, só o que foi de fato combinado"></textarea></div>' +
      '<div id="bv-k-nao" style="display:none"><label style="display:flex;gap:8px;align-items:center;color:#3A2A2E"><input type="checkbox" id="bv-quick" style="width:auto"> Incluir o botão opcional "Agendar uma conversa rápida"</label></div>' +
      '<label>Seu e-mail para as respostas dos botões</label><input id="bv-rep" value="' + MAIL_LEO + '"><label>Link da sua agenda (opcional)</label><input id="bv-cal" placeholder="Cole o link aqui"></div>' +
      '<div class="bvp"><h4>4. Assinatura</h4><label>Assinar como</label><select id="bv-sig"><option>Leonardo Scaccabarozzi</option><option selected>Leonardo</option><option>Léo</option></select><label>Telefone</label><input id="bv-tel" placeholder="(11) 00000-0000"></div>' +
      '</div><div>' +
      '<div class="bvp" style="position:sticky;top:0;z-index:3"><button class="btn" id="bv-copiar">Copiar e-mail</button> <button class="btn gh" id="bv-assunto">Copiar assunto</button> <button class="btn gh" id="bv-rasc">Salvar rascunho</button> <button class="btn gh" id="bv-env">Marcar como enviado</button> ' +
      '<button class="btn gh" id="bv-teste" title="Envia o e-mail só para você, com [TESTE] no assunto, para conferir no Outlook">Enviar teste para mim</button> <button class="btn" id="bv-envcli" title="Envia o e-mail ao cliente pelo Cockpit, a partir da sua caixa">Enviar ao cliente pelo Cockpit</button> <button class="btn gh" id="bv-interno" title="Reenvia o mesmo e-mail só para o time interno (a lista do Cc); o cliente não recebe">Reenviar só ao time interno</button></div>' +
      '<div class="bvp"><h4>Destinatários e assunto sugeridos</h4><div class="bvd" id="bv-dest"></div>' +
      '<label>Para (opcional: preencha só para trocar o automático)</label><input id="bv-pe" placeholder="e-mails separados por ponto e vírgula"><label>Cc (opcional: preencha só para trocar o automático)</label><input id="bv-ce" placeholder="e-mails separados por ponto e vírgula"><div style="margin-top:6px"><button class="btn gh" id="bv-cpara">Copiar Para</button> <button class="btn gh" id="bv-ccc">Copiar Cc</button></div></div>' +
      '<div id="bv-pvbox"><div id="bv-pv"></div></div>' +
      '<div class="bvp" style="margin-top:10px"><h4>Histórico deste contrato</h4><div id="bv-hist"></div></div>' +
      '<div class="hint">Campos em amarelo ainda estão vazios e saem entre colchetes. Ao colar no Outlook, preencha ou apague o que sobrar. Valores e investimento nunca entram neste e-mail.</div>' +
      '</div></div></div></div><div id="bv-toast"></div>';
    document.body.appendChild(o);
    g('bv-svc').innerHTML = SERVICES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.n) + ' (' + s.m + ')</option>'; }).join('');
    g('bv-area').innerHTML = Object.keys(AREAS).map(function (k) { return '<option value="' + k + '">' + esc(AREAS[k].l) + '</option>'; }).join('');
    g('bv-x').onclick = function () { o.classList.remove('on'); };
    g('bv-svc').addEventListener('change', function () { montarCampos(); desenhar(); });
    Array.prototype.forEach.call(o.querySelectorAll('input:not([type=file]),select,textarea'), function (e) { e.addEventListener('input', desenhar); e.addEventListener('change', desenhar); });
    g('bv-logo').addEventListener('change', function (ev) { var f = ev.target.files[0]; if (!f) { cliLogoData = ''; desenhar(); return; } logoParaPng(f, function (url) { cliLogoData = url; desenhar(); }); });
    g('bv-copiar').onclick = copiarEmail;
    g('bv-assunto').onclick = function () { copiarTexto(destinatarios(cfg()).assunto, 'Assunto copiado.'); };
    g('bv-cpara').onclick = function () { copiarTexto(destinatarios(cfg()).para, 'Destinatários (Para) copiados.'); };
    g('bv-ccc').onclick = function () { copiarTexto(destinatarios(cfg()).cc, 'Cópia (Cc) copiada.'); };
    g('bv-rasc').onclick = function () { gravar('rascunho'); };
    g('bv-env').onclick = function () { gravar('enviado'); };
    g('bv-teste').onclick = function () { enviar(true); };
    g('bv-envcli').onclick = function () { enviar(false); };
    g('bv-interno').onclick = function () { enviar('interno'); };
    g('bv-hist').addEventListener('click', function (ev) { var a = ev.target.closest ? ev.target.closest('[data-bv-abrir]') : null; if (a) { ev.preventDefault(); abrirRascunho(a.getAttribute('data-bv-abrir')); } });
  }

  window.abrirBoasVindas = function () {
    var d = (typeof window.dadosComunicadoVenda === 'function') ? window.dadosComunicadoVenda() : null;
    if (!d || !d.leadId) { alert('Abra o comunicado de uma venda (contrato fechado) para gerar o e-mail de boas-vindas.'); return; }
    carregarImagens(function () {
      montarJanela();
      st.d = d; st.rowId = null; cliLogoData = ''; setv('bv-logo', '');
      var S = store(), raw = null;
      try { raw = ((S && S.leads) || []).filter(function (x) { return String(x.__id || x.id) === String(d.leadId) || String(x.spid || '') === String(d.leadId); })[0] || null; } catch (e) {}
      st.raw = raw;
      ['bv-fc', 'bv-ft', 'bv-fce', 'bv-fte', 'bv-extras', 'bv-fim', 'bv-kd', 'bv-kh', 'bv-kl', 'bv-kdReal', 'bv-resumoKick', 'bv-cal', 'bv-tel', 'bv-pe', 'bv-ce'].forEach(function (i) { setv(i, ''); });
      var r0 = document.querySelector('input[name=bv-kick][value=agendar]'); if (r0) r0.checked = true;
      if (g('bv-quick')) g('bv-quick').checked = false;
      prefill(); desenhar();
      g('ov-bv').classList.add('on');
      if (!st.user) { fetch('/.auth/me').then(function (r) { return r.json(); }).then(function (j) { st.user = (j && j.clientPrincipal && j.clientPrincipal.userDetails) || ''; }).catch(function () {}); }
      carregarHistorico();
    });
  };

  /* botão dentro do Comunicado de nova venda (rodapé), no mesmo estilo do módulo de Budget */
  function injetarBotao() {
    try {
      var ov = g('ov-venda'); if (!ov || g('bv-open')) return;
      var mf = ov.querySelector('.mf'); if (!mf) return;
      var b = document.createElement('button'); b.className = 'btn gh'; b.id = 'bv-open'; b.type = 'button';
      b.title = 'Gera o e-mail de boas-vindas (marco zero) deste contrato, para copiar no Outlook';
      b.textContent = '✉ E-mail de boas-vindas'; b.onclick = function () { window.abrirBoasVindas(); };
      mf.appendChild(b);
    } catch (e) { /* nunca atrapalha o comunicado */ }
  }
  function iniciar() {
    injetarBotao();
    var agenda = false;
    try { new MutationObserver(function () { if (!agenda) { agenda = true; setTimeout(function () { agenda = false; injetarBotao(); }, 120); } }).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  }
  if (document.readyState === 'complete') iniciar(); else window.addEventListener('load', iniciar);
})();
