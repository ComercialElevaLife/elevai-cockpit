/* 21/12/2026 -- Léo: Analisador de demanda (submenu de Propostas no Cockpit).
   - Gera o link público de cada formulário (demanda.html?s=<serviço>), opcionalmente com a empresa pré-preenchida.
   - Lista as respostas gravadas na lista Demandas_Comercial (SharePoint/SIGE) via /api/demandas (com login).
   - "Levar para Proposta": marca a resposta como MIGRADA e abre o módulo Propostas já preenchido
     (PropostasModule.preencher, ver propostas-module.js).
   Perguntas, escalas e faixas de valor por serviço: demanda-servicos.js (mesmo arquivo da página pública). */
(function(){
'use strict';
var CSS='\
.dm{font-family:Montserrat,system-ui,sans-serif;color:#3D2E30;display:grid;gap:14px}\
.dm-card{background:#fff;border:1px solid #E7D8D9;border-radius:14px;padding:16px 18px}\
.dm h2{margin:0 0 4px;font-size:17px;color:#5E2A30;font-weight:800}\
.dm .dm-sub{margin:0 0 12px;color:#8A7A78;font-size:13px}\
.dm-links{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px}\
.dm-link{border:1.5px solid #E7D8D9;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}\
.dm-link b{color:#5E2A30;font-size:13.5px}\
.dm-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}\
.dm input,.dm select{font:inherit;font-size:13px;border:1.5px solid #E7D8D9;border-radius:9px;padding:7px 10px;background:#F7F2EE;color:#3D2E30;min-height:36px}\
.dm button{font:inherit;font-size:12.5px;font-weight:700;border:0;border-radius:9px;padding:7px 12px;cursor:pointer;min-height:34px}\
.dm .dm-p{background:#8B3A42;color:#fff}.dm .dm-s{background:#F3E3E4;color:#5E2A30}\
.dm button:focus-visible,.dm input:focus,.dm select:focus{outline:3px solid #C99AA0;outline-offset:1px}\
.dm table{width:100%;border-collapse:collapse;font-size:13px}\
.dm th{text-align:left;font-size:11px;letter-spacing:.3px;text-transform:uppercase;color:#8A7A78;padding:8px;border-bottom:1.5px solid #E7D8D9}\
.dm td{padding:9px 8px;border-bottom:1px solid #F0E6E7;vertical-align:top}\
.dm td small{color:#8A7A78}\
.dm .dm-pill{display:inline-block;border-radius:99px;padding:2px 9px;font-size:11.5px;font-weight:700;white-space:nowrap}\
.dm .n-alta{background:#8B3A42;color:#fff}.dm .n-média{background:#F3E3E4;color:#5E2A30}.dm .n-baixa{background:#EEF3F3;color:#2E5F62}\
.dm .st-NOVA{background:#FFF4E0;color:#8A5A12}.dm .st-MIGRADA{background:#E6F0EF;color:#2E5F62}\
.dm pre{white-space:pre-wrap;font:12px/1.5 ui-monospace,Menlo,monospace;background:#F7F2EE;border-radius:10px;padding:12px;margin:6px 0 0}\
.dm-scroll{overflow-x:auto}\
.dm-msg{font-size:12.5px;color:#8A7A78;min-height:18px}\
.dm-empty{padding:24px;text-align:center;color:#8A7A78;font-size:13px}';

var host,D,ITEMS=[],me='',F={svc:'',st:'NOVA',q:''},aberto={};
function $(s){return host.querySelector(s);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function dBR(s){return s?String(s).slice(0,10).split('-').reverse().join('/'):'';}
/* k vazio = link único (o cliente marca um ou mais serviços; grava uma resposta por serviço). */
function link(k,cli){var q=new URLSearchParams();if(k)q.set('s',k);if(cli)q.set('cli',cli);if(me)q.set('cons',me);var t=q.toString();return location.origin+'/demanda'+(t?'?'+t:'');}
function msg(t,err){var m=$('.dm-msg');if(m){m.textContent=t;m.style.color=err?'#B3261E':'#8A7A78';}}
function copiar(t,btn){
  var ok=function(){if(btn){var o=btn.textContent;btn.textContent='Copiado';setTimeout(function(){btn.textContent=o;},1600);}};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok,function(){prompt('Copie o link:',t);});else prompt('Copie o link:',t);
}

function render(){
  var S=D.SERVICOS,ks=Object.keys(S);
  host.innerHTML='<style>'+CSS+'</style><div class="dm">'+
   '<div class="dm-card"><h2>Analisador de demanda</h2><p class="dm-sub">Envie o link para o cliente. Cada serviço marcado gera uma resposta própria. As respostas ficam gravadas no SIGE e podem ser levadas para o módulo Propostas.</p>'+
   '<div class="dm-row" style="margin-bottom:10px"><label for="dm-cli" style="font-size:12.5px;font-weight:700">Empresa (opcional, já vem preenchida no formulário)</label><input id="dm-cli" placeholder="Ex.: Aliança Metalúrgica" style="flex:1;min-width:220px"></div>'+
   '<div class="dm-link" style="margin-bottom:8px;border-color:#8B3A42"><b>Link único · o cliente escolhe um ou mais serviços</b><div class="dm-row"><button type="button" class="dm-p" data-copy="">Copiar link</button><button type="button" class="dm-s" data-open="">Abrir</button></div></div>'+
   '<p class="dm-sub" style="margin:4px 0 6px">Ou o link de um serviço específico:</p>'+
   '<div class="dm-links">'+ks.map(function(k){return '<div class="dm-link"><b>'+esc(S[k].nome)+'</b><div class="dm-row"><button type="button" class="dm-p" data-copy="'+k+'">Copiar link</button><button type="button" class="dm-s" data-open="'+k+'">Abrir</button></div></div>';}).join('')+'</div></div>'+
   '<div class="dm-card"><h2>Respostas recebidas</h2>'+
   '<div class="dm-row" style="margin:8px 0 10px"><select id="dm-fs" aria-label="Serviço"><option value="">Todos os serviços</option>'+ks.map(function(k){return '<option value="'+k+'">'+esc(S[k].nome)+'</option>';}).join('')+'</select>'+
   '<select id="dm-fst" aria-label="Status"><option value="NOVA">Novas</option><option value="MIGRADA">Levadas para proposta</option><option value="">Todas</option></select>'+
   '<input id="dm-q" placeholder="Buscar empresa ou contato" style="flex:1;min-width:180px"><button type="button" class="dm-s" id="dm-rel">Atualizar</button></div>'+
   '<div class="dm-msg" role="status"></div><div class="dm-scroll" id="dm-tab"></div></div></div>';
  host.querySelectorAll('[data-copy]').forEach(function(b){b.onclick=function(){copiar(link(b.dataset.copy,$('#dm-cli').value.trim()),b);};});
  host.querySelectorAll('[data-open]').forEach(function(b){b.onclick=function(){window.open(link(b.dataset.open,$('#dm-cli').value.trim()),'_blank','noopener');};});
  $('#dm-fs').value=F.svc;$('#dm-fst').value=F.st;$('#dm-q').value=F.q;
  $('#dm-fs').onchange=function(){F.svc=this.value;tabela();};
  $('#dm-fst').onchange=function(){F.st=this.value;tabela();};
  $('#dm-q').oninput=function(){F.q=this.value;tabela();};
  $('#dm-rel').onclick=carregar;
  tabela();
}

function tabela(){
  var el=$('#dm-tab');if(!el)return;
  var q=F.q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  var L=ITEMS.filter(function(r){
    if(r.lixeiraEm)return false;
    if(F.svc&&r.servico!==F.svc)return false;
    if(F.st&&(r.status||'NOVA')!==F.st)return false;
    if(q){var t=((r.empresa||'')+' '+(r.nome||'')+' '+(r.cargo||'')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');if(t.indexOf(q)<0)return false;}
    return true;
  }).sort(function(a,b){return String(b.criadoEm||b.dt||'').localeCompare(String(a.criadoEm||a.dt||''));});
  if(!L.length){el.innerHTML='<div class="dm-empty">'+(ITEMS.length?'Nenhuma resposta com estes filtros.':'Nenhuma resposta ainda. Copie um link acima e envie ao cliente.')+'</div>';return;}
  el.innerHTML='<table><thead><tr><th>Data</th><th>Empresa / contato</th><th>Serviço</th><th>Demanda</th><th>Equipe sugerida</th><th>Investimento</th><th>Status</th><th></th></tr></thead><tbody>'+
   L.map(function(r){var id=String(r.__id),st=r.status||'NOVA';
    return '<tr><td>'+esc(dBR(r.dt))+'</td><td><b>'+esc(r.empresa)+'</b>'+'<br><small>'+esc(r.nome)+(r.cargo?' · '+esc(r.cargo):'')+(r.email?' · '+esc(r.email):'')+'</small></td>'+
     '<td>'+esc(r.servicoNome||r.servico)+'</td>'+
     '<td><span class="dm-pill n-'+esc(r.nivelDemanda)+'">'+esc(r.nivelDemanda||'—')+'</span>'+(r.maturidade?'<br><small>maturidade '+esc(String(r.maturidade).replace('.',','))+'</small>':'')+'</td>'+
     '<td>'+esc(r.equipe||'—')+'</td><td>'+esc(r.investimento||'—')+(r.investimentoTipo?'<br><small>'+esc(r.investimentoTipo)+'</small>':'')+'</td>'+
     '<td><span class="dm-pill st-'+esc(st)+'">'+(st==='MIGRADA'?'Na proposta':'Nova')+'</span>'+(r.migradoEm?'<br><small>'+esc(dBR(r.migradoEm))+'</small>':'')+'</td>'+
     '<td><div class="dm-row" style="flex-wrap:nowrap"><button type="button" class="dm-s" data-ver="'+esc(id)+'">'+(aberto[id]?'Fechar':'Ver')+'</button><button type="button" class="dm-p" data-prop="'+esc(id)+'">Levar para Proposta</button></div></td></tr>'+
     (aberto[id]?'<tr><td colspan="8"><pre>'+esc(r.resumo||'')+'</pre></td></tr>':'');
   }).join('')+'</tbody></table>';
  el.querySelectorAll('[data-ver]').forEach(function(b){b.onclick=function(){aberto[b.dataset.ver]=!aberto[b.dataset.ver];tabela();};});
  el.querySelectorAll('[data-prop]').forEach(function(b){b.onclick=function(){levar(b.dataset.prop,b);};});
}

function carregar(){
  msg('Carregando respostas…');
  return fetch('/api/demandas',{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(j){
    if(!j||!j.ok)throw new Error((j&&j.error)||'erro');
    ITEMS=j.items||[];msg(ITEMS.length?'':'');tabela();
  }).catch(function(e){msg('Não foi possível carregar as respostas ('+(e.message||e)+').',true);});
}

function levar(id,btn){
  var r=ITEMS.filter(function(x){return String(x.__id)===String(id);})[0];if(!r)return;
  btn.disabled=true;btn.textContent='Abrindo…';
  var agora=new Date().toISOString();
  var marcar=(r.status==='MIGRADA')?Promise.resolve():fetch('/api/demandas',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:id,fields:{status:'MIGRADA',migradoEm:agora,migradoPor:me||''}})}).then(function(x){return x.json();}).then(function(j){
      if(!j||!j.ok)throw new Error((j&&j.error)||'erro');r.status='MIGRADA';r.migradoEm=agora;});
  marcar.then(function(){
    var nav=document.querySelector('.nav button[data-v="propostas"]');if(nav)nav.click();
    var n=0;(function esperar(){
      if(window.PropostasModule&&window.PropostasModule.preencher){window.PropostasModule.preencher(r);return;}
      if(n++<60)setTimeout(esperar,250);
    })();
  }).catch(function(e){btn.disabled=false;btn.textContent='Levar para Proposta';msg('Não foi possível marcar a resposta ('+(e.message||e)+').',true);});
}

function comDados(cb){
  if(window.DEMANDA)return cb();
  var s=document.createElement('script');s.src='demanda-servicos.js';s.onload=cb;
  s.onerror=function(){host.textContent='Não foi possível carregar o Analisador de demanda.';};
  document.head.appendChild(s);
}

window.DemandaModule={
  mount:function(h){
    host=h;
    comDados(function(){
      D=window.DEMANDA;me=window.__meEmail||'';render();carregar();
      if(!me)fetch('/.auth/me').then(function(r){return r.json();}).then(function(d){me=(d&&d.clientPrincipal&&d.clientPrincipal.userDetails)||'';}).catch(function(){});
    });
  },
  refresh:function(){ if(D){ render(); carregar(); } }
};
})();
