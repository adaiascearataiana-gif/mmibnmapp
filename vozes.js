/* ============================================================
   MM IBNM — Áudios por voz (v1.5.0 · edição de cantores/observação e fila por naipe)
   Na aba Áudio de cada música (ADM): PRINCIPAL, BACK 1 e BACK 2.
   É possível selecionar vários arquivos de uma vez, gravar áudios
   ou adicionar links; cada item da fila tem observação e cantores
   próprios. Salve a fila inteira de uma só vez. Quem for marcado
   recebe notificação. Também aceita marcação sem arquivo de áudio.
============================================================ */
(function(){
'use strict';
const e = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jsAttr = s => JSON.stringify(String(s)).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sem = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const $id = id => document.getElementById(id);
const SLOTS=[['principal','🎤 PRINCIPAL'],['back1','🎶 BACK 1'],['back2','🎶 BACK 2']];
const NOME_SLOT={principal:'Principal',back1:'Back 1',back2:'Back 2'};
const PEND=Object.create(null);              /* PEND[slot] = itens ainda não salvos */
const SALVANDO=Object.create(null);
const EDITANDO=Object.create(null);          /* alterações locais de cantores/observação */
const EDIT_SALVANDO=Object.create(null);
let MID=null, REC=null;

function fila(k){ if(!Array.isArray(PEND[k])) PEND[k]=[]; return PEND[k]; }
function porId(k,id){ return fila(k).find(x=>x.id===id)||null; }
function limpaFila(){
  Object.keys(PEND).forEach(k=>{ (PEND[k]||[]).forEach(liberaPreview); PEND[k]=[]; });
}
function limpaEdicoes(){
  Object.keys(EDITANDO).forEach(k=>{ delete EDITANDO[k]; });
}
function liberaPreview(p){
  if(p&&p.previewLocal&&p.previewUrl){ try{ URL.revokeObjectURL(p.previewUrl); }catch(_){} }
}
const idsDo = a => !a? [] : (Array.isArray(a.cantores)&&a.cantores.length? a.cantores.map(c=>typeof c==='string'?c:c&&c.id).filter(Boolean) : (a.cantor_id? [a.cantor_id] : []));
const usu = id => (DB.usuarios||[]).find(x=>x.id===id);
function nomeDe(m,k,id,p){
  const u=usu(id); if(u) return u.nome;
  const q=(p&&Array.isArray(p.cantores)?p.cantores:[]).find(x=>(typeof x==='string'?x:x&&x.id)===id);
  if(q&&typeof q==='object'&&q.nome) return q.nome;
  const a=(m.audios||[]).find(x=>x&&x.slot===k&&((Array.isArray(x.cantores)&&x.cantores.some(c=>(typeof c==='string'?c:c&&c.id)===id))||x.cantor_id===id));
  const c=a&&(a.cantores||[]).find(x=>(typeof x==='string'?x:x&&x.id)===id);
  return c&&typeof c==='object'&&c.nome?c.nome:(a&&a.cantor_id===id?a.cantor_nome:'?');
}
function audiosDaVoz(m,k){ return (Array.isArray(m.audios)?m.audios:[]).map((a,i)=>({a,i})).filter(x=>x.a&&x.a.slot===k); }
function nomeCantoresAudio(a){
  const nomes=[];
  (Array.isArray(a&&a.cantores)?a.cantores:[]).forEach(c=>{ const id=typeof c==='string'?c:c&&c.id, u=id?usu(id):null; const n=(typeof c==='string'?'':c&&c.nome)||(u&&u.nome)||''; if(n&&!nomes.includes(n)) nomes.push(n); });
  if(nomes.length) return nomes.join(', ');
  if(a&&a.cantor_nome) return String(a.cantor_nome);
  const u=a&&a.cantor_id?usu(a.cantor_id):null; return u?u.nome:'';
}
function chaveEdicao(m,k,a,index){ return String(m.id)+'|'+k+'|'+String(a.id||('indice-'+index)); }
function estadoEdicao(m,k,a,index,criar){
  const key=chaveEdicao(m,k,a,index);
  if(!EDITANDO[key]&&criar) EDITANDO[key]={key,obs:String(a.obs||a.observacao||''),cantores:idsDo(a).slice()};
  return EDITANDO[key]||null;
}
function chipsEdicaoHTML(m,k,a,index,st){
  return (st.cantores||[]).map(id=>{ const u=usu(id), nm=nomeDe(m,k,id,{cantores:st.cantores});
    return '<span class="vz-chip">'+(u&&u.foto?'<img src="'+e(u.foto)+'" alt="">':'<i>'+e(nm.charAt(0))+'</i>')+e(nm.split(' ').slice(0,2).join(' '))+'<button type="button" onclick="vzEditTira('+jsAttr(k)+','+index+','+jsAttr(id)+')" aria-label="Tirar '+e(nm)+'">✕</button></span>'; }).join('');
}
function editorAudioHTML(m,k,a,index,st){
  return '<div class="vz-edit-box" id="vzEditBox_'+e(k)+'_'+index+'"><b class="vz-edit-title">Editar cantores e observação</b>'+
    '<div class="vz-edit-field vz-edit-cant"><label>Quem vai cantar <small>(pode marcar mais de uma pessoa)</small></label><div class="vz-chips" id="vzEditChips_'+e(k)+'_'+index+'">'+chipsEdicaoHTML(m,k,a,index,st)+'</div><input id="vzEditCan_'+e(k)+'_'+index+'" autocomplete="off" placeholder="'+((st.cantores||[]).length?'+ Adicionar outra pessoa…':'Digite o nome (só quem tem voz no cadastro)')+'" value="" oninput="vzEditBusca('+jsAttr(k)+','+index+')" onfocus="vzFecha('+jsAttr('vzEditSug_'+k+'_'+index)+')" onblur="setTimeout(()=>vzFecha(),180)"><div class="vz-sug" id="vzEditSug_'+e(k)+'_'+index+'"></div></div>'+
    '<div class="vz-obs"><label for="vzEditObs_'+e(k)+'_'+index+'">Observação deste áudio <small>(opcional)</small></label><textarea id="vzEditObs_'+e(k)+'_'+index+'" rows="2" maxlength="600" oninput="vzEditObs('+jsAttr(k)+','+index+',this.value)" placeholder="Ex.: guia vocal, segunda opção, trecho específico…">'+e(st.obs||'')+'</textarea></div>'+
    '<div class="vz-edit-actions"><button class="vz-edit-save" id="vzEditSave_'+e(k)+'_'+index+'" onclick="vzSalvarEdicao('+jsAttr(k)+','+index+')">💾 Salvar alterações</button><button class="vz-edit-cancel" onclick="vzCancelarEdicao('+jsAttr(k)+','+index+')">Cancelar</button></div></div>';
}
function proximoNumeroAudio(m,k){
  const items=audiosDaVoz(m,k); let max=items.length;
  items.forEach(x=>{ const r=String(x.a.nome||'').match(/áudio\s*(\d+)/i); if(r) max=Math.max(max,+r[1]||0); });
  return max+1;
}
const novoIdAudio=()=> 'voz-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
function criaPendente(op){
  op=op||{};
  const blob=op.blob||null, url=String(op.url||'');
  let previewUrl=op.previewUrl||'', previewLocal=!!op.previewLocal;
  if(!previewUrl&&blob){ try{ previewUrl=URL.createObjectURL(blob); previewLocal=true; }catch(_){} }
  if(!previewUrl&&url) previewUrl=url;
  return {id:novoIdAudio(),blob,url,drive:op.drive||'',ext:String(op.ext||''),fileName:String(op.fileName||''),obs:'',cantores:[],noAudio:!!op.noAudio,previewUrl,previewLocal};
}
function chipsHTML(m,k,p){ const ids=Array.isArray(p&&p.cantores)?p.cantores:[];
  return ids.map(id=>{ const u=usu(id), nm=nomeDe(m,k,id,p);
    return '<span class="vz-chip">'+(u&&u.foto?'<img src="'+e(u.foto)+'" alt="">':'<i>'+e(nm.charAt(0))+'</i>')+e(nm.split(' ').slice(0,2).join(' '))+'<button type="button" onclick="vzTira('+jsAttr(k)+','+jsAttr(p.id)+','+jsAttr(id)+')" aria-label="Tirar '+e(nm)+'">✕</button></span>'; }).join(''); }

function audioSalvoHTML(m,k,a,index,n){
  const obs=String(a.obs||a.observacao||'').trim(), nomes=nomeCantoresAudio(a), ed=estadoEdicao(m,k,a,index,false);
  const cab='<div class="vz-track-head"><div><b>'+(a.url?'🎧 Áudio '+n:'👥 Marcação '+n)+'</b><small>'+e(a.nome||NOME_SLOT[k])+'</small></div>'+
    (ed?'':'<button class="vz-edit-btn" onclick="vzEditar('+jsAttr(k)+','+index+')" aria-label="Editar cantores e observação">✏️ Editar</button><button class="vz-del" onclick="vzRemover('+jsAttr(k)+','+index+')" aria-label="Remover registro '+n+'">🗑️</button>')+'</div>';
  const player=a.url?'<audio controls preload="none" src="'+e(a.url)+'"></audio><button class="vz-bpm" onclick="vzBpm('+jsAttr(k)+','+index+')">📈 Detectar BPM, compasso e tom</button>':'<div class="vz-so-nome-txt">👤 Marcação salva sem arquivo de áudio</div>';
  const detalhes=ed?editorAudioHTML(m,k,a,index,ed):'<div class="vz-track-info"><b>Quem canta:</b> '+e(nomes||'Ninguém marcado')+'</div><div class="vz-track-note"><b>📝 Observação:</b> '+(obs?e(obs):'<span class="vz-note-empty">Sem observação registrada</span>')+'</div>';
  return '<div class="vz-track">'+cab+player+detalhes+'</div>';
}
function pendenteHTML(m,k,p,n){
  const nome=p.fileName||('Áudio '+n);
  const fonte=p.previewUrl||p.url;
  return '<div class="vz-pending" id="vz_pending_'+e(k)+'_'+e(p.id)+'"><div class="vz-pending-head"><div><b>📥 Na fila · '+n+'</b><small>'+e(nome)+'</small></div><button class="vz-del" type="button" onclick="vzRemoverFila('+jsAttr(k)+','+jsAttr(p.id)+')" aria-label="Remover da fila">🗑️</button></div>'+
    (fonte?'<audio controls preload="none" src="'+e(fonte)+'"></audio>':'<div class="vz-q-noaudio">Marcação sem arquivo. Escolha quem vai cantar abaixo.</div>')+
    '<div class="vz-obs"><label for="vzObs_'+e(k)+'_'+e(p.id)+'">Observação deste áudio <small>(opcional)</small></label><textarea id="vzObs_'+e(k)+'_'+e(p.id)+'" rows="2" maxlength="600" placeholder="Ex.: guia vocal, segunda opção, trecho específico…" oninput="vzObs('+jsAttr(k)+','+jsAttr(p.id)+',this.value)">'+e(p.obs||'')+'</textarea></div>'+
    '<div class="vz-cant"><label>Quem canta <small>(pode marcar mais de uma pessoa)</small></label><div class="vz-chips" id="vzChips_'+e(k)+'_'+e(p.id)+'">'+chipsHTML(m,k,p)+'</div><input id="vzCan_'+e(k)+'_'+e(p.id)+'" autocomplete="off" placeholder="'+((p.cantores||[]).length?'+ Adicionar outra pessoa…':'Digite o nome (só quem tem voz no cadastro)')+'" value="" oninput="vzBusca('+jsAttr(k)+','+jsAttr(p.id)+')" onfocus="vzFecha('+jsAttr('vzSug_'+k+'_'+p.id)+')" onblur="setTimeout(()=>vzFecha(),180)"><div class="vz-sug" id="vzSug_'+e(k)+'_'+e(p.id)+'"></div></div></div>';
}
function cartao(m){
  MID=m.id;
  return '<div class="card vz-card"><h3>🎧 Áudios por voz <span class="admin-tag">ADM</span></h3><p class="vz-p">Selecione vários arquivos de uma vez ou adicione gravações e links à fila. Cada áudio tem sua própria observação e seus cantores; salve a fila inteira quando estiver pronta. Quem for marcado recebe um aviso.</p>'+
    SLOTS.map(([k,t])=>slotHTML(m,k,t)).join('')+'</div>';
}
function slotHTML(m,k,t){
  const items=audiosDaVoz(m,k), pend=fila(k);
  const salvos=items.map((x,i)=>audioSalvoHTML(m,k,x.a,x.i,i+1)).join('');
  const naFila=pend.length?pend.map((p,i)=>pendenteHTML(m,k,p,i+1)).join(''):'<div class="vz-q-empty">Nenhum áudio preparado para salvar.</div>';
  return '<div class="vz-slot" id="vz_'+e(k)+'"><div class="vz-h"><b>'+t+'</b>'+(items.length?'<span class="vz-ok">'+items.length+' registro(s) salvo(s)</span>':'<span class="vz-no">sem áudio salvo</span>')+'</div>'+
    (salvos||'<div class="vz-slot-empty">Nenhum áudio salvo nesta voz ainda.</div>')+
    '<div class="vz-new"><div class="vz-new-title">➕ Preparar áudio(s) para '+NOME_SLOT[k]+'</div><p class="vz-new-help">Escolha vários arquivos no mesmo seletor. Depois, coloque observação e cantores em cada item e salve todos juntos.</p>'+
      '<div class="vz-acts"><button class="vz-b rec" id="vzRec_'+e(k)+'" onclick="vzGravar('+jsAttr(k)+')">🎙️ Gravar</button>'+
        '<button class="vz-b" onclick="vzArquivo('+jsAttr(k)+')">📁 Selecionar áudio(s)</button><input type="file" id="vzArq_'+e(k)+'" hidden multiple accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac" onchange="vzArquivoEscolhido('+jsAttr(k)+',this)">'+
        '<button class="vz-b" onclick="vzLink('+jsAttr(k)+')">🔗 Adicionar link</button><button class="vz-b" onclick="vzMarcarSemAudio('+jsAttr(k)+')">👥 Marcar sem áudio</button></div>'+
      '<div class="vz-queue" id="vzQueue_'+e(k)+'" aria-live="polite">'+naFila+'</div>'+
      (pend.length?'<button class="vz-salvar" id="vzSave_'+e(k)+'" onclick="vzSalvarFila('+jsAttr(k)+')">💾 Salvar '+pend.length+' item(ns) deste naipe</button>':'')+'</div></div>';
}
function redesenha(){ const c=document.querySelector('.vz-card'); const m=(DB.musicas||[]).find(x=>x.id===MID); if(c&&m) c.outerHTML=cartao(m); }

/* ---------- observação e seleção de cantores por item da fila ---------- */
window.vzObs=function(k,id,v){ const p=porId(k,id); if(p) p.obs=String(v||'').slice(0,600); };
window.vzFecha=function(exceto){ document.querySelectorAll('.vz-sug').forEach(b=>{ if(!exceto || b.id!==exceto) b.innerHTML=''; }); };
function cantores(q){
  const t=sem(q).split(/\s+/).filter(Boolean);
  return (DB.usuarios||[]).filter(u=>(u.vocal||[]).length && t.every(x=>sem(u.nome).includes(x)))
    .sort((a,b)=>a.nome.localeCompare(b.nome,'pt')).slice(0,8);
}
window.vzBusca=function(k,id){
  const inp=$id('vzCan_'+k+'_'+id), box=$id('vzSug_'+k+'_'+id), p=porId(k,id); if(!inp||!box||!p) return;
  vzFecha(box.id);
  if(!inp.value.trim()){ box.innerHTML=''; return; }
  const ja=Array.isArray(p.cantores)?p.cantores:[];
  const lista=cantores(inp.value).filter(u=>!ja.includes(u.id));
  box.innerHTML=lista.length? lista.map(u=>'<button type="button" onmousedown="event.preventDefault()" onclick="vzEscolhe('+jsAttr(k)+','+jsAttr(id)+','+jsAttr(u.id)+')">'+(u.foto?'<img src="'+e(u.foto)+'" alt="">':'<span class="ini">'+e((u.nome||'?').charAt(0))+'</span>')+'<span><b>'+e(u.nome)+'</b><small>'+e((u.vocal||[]).join(', '))+'</small></span></button>').join('')
    : '<div class="vz-nada">Ninguém com voz cadastrada com esse nome.</div>';
};
window.vzEscolhe=function(k,id,uid){
  const u=(DB.usuarios||[]).find(x=>x.id===uid), p=porId(k,id); if(!u||!p) return;
  if(!Array.isArray(p.cantores)) p.cantores=[];
  if(!p.cantores.includes(u.id)) p.cantores.push(u.id);
  const inp=$id('vzCan_'+k+'_'+id); if(inp){ inp.value=''; inp.placeholder='+ Adicionar outra pessoa…'; }
  vzFecha();
  const c=$id('vzChips_'+k+'_'+id), m=(DB.musicas||[]).find(x=>x.id===MID); if(c&&m) c.innerHTML=chipsHTML(m,k,p);
};
window.vzTira=function(k,id,uid){
  const p=porId(k,id), m=(DB.musicas||[]).find(x=>x.id===MID); if(!p||!m) return;
  p.cantores=(p.cantores||[]).filter(x=>x!==uid);
  const c=$id('vzChips_'+k+'_'+id); if(c) c.innerHTML=chipsHTML(m,k,p);
  const inp=$id('vzCan_'+k+'_'+id); if(inp&&!p.cantores.length) inp.placeholder='Digite o nome (só quem tem voz no cadastro)';
};
document.addEventListener('click',ev=>{ if(!ev.target.closest('.vz-cant,.vz-edit-cant')) document.querySelectorAll('.vz-sug').forEach(b=>b.innerHTML=''); });

/* ---------- editar cantores e observação de um áudio já salvo ---------- */
function audioEditavel(k,index){
  const m=(DB.musicas||[]).find(x=>x.id===MID), a=m&&Array.isArray(m.audios)?m.audios[index]:null;
  return m&&a&&a.slot===k?{m,a}:null;
}
window.vzEditar=function(k,index){
  const x=audioEditavel(k,index); if(!x) return;
  estadoEdicao(x.m,k,x.a,index,true); redesenha();
};
window.vzCancelarEdicao=function(k,index){
  const x=audioEditavel(k,index); if(!x) return;
  const st=estadoEdicao(x.m,k,x.a,index,false); if(st) delete EDITANDO[st.key];
  redesenha();
};
window.vzEditObs=function(k,index,v){
  const x=audioEditavel(k,index); if(!x) return;
  const st=estadoEdicao(x.m,k,x.a,index,true); st.obs=String(v||'').slice(0,600);
};
window.vzEditBusca=function(k,index){
  const x=audioEditavel(k,index); if(!x) return;
  const st=estadoEdicao(x.m,k,x.a,index,true), inp=$id('vzEditCan_'+k+'_'+index), box=$id('vzEditSug_'+k+'_'+index);
  if(!inp||!box) return; vzFecha(box.id);
  if(!inp.value.trim()){ box.innerHTML=''; return; }
  const ja=st.cantores||[], lista=cantores(inp.value).filter(u=>!ja.includes(u.id));
  box.innerHTML=lista.length?lista.map(u=>'<button type="button" onmousedown="event.preventDefault()" onclick="vzEditEscolhe('+jsAttr(k)+','+index+','+jsAttr(u.id)+')">'+(u.foto?'<img src="'+e(u.foto)+'" alt="">':'<span class="ini">'+e((u.nome||'?').charAt(0))+'</span>')+'<span><b>'+e(u.nome)+'</b><small>'+e((u.vocal||[]).join(', '))+'</small></span></button>').join(''):'<div class="vz-nada">Ninguém com voz cadastrada com esse nome.</div>';
};
window.vzEditEscolhe=function(k,index,uid){
  const x=audioEditavel(k,index); if(!x) return;
  const u=(DB.usuarios||[]).find(y=>y.id===uid); if(!u) return;
  const st=estadoEdicao(x.m,k,x.a,index,true); if(!st.cantores.includes(uid)) st.cantores.push(uid);
  const inp=$id('vzEditCan_'+k+'_'+index); if(inp){ inp.value=''; inp.placeholder='+ Adicionar outra pessoa…'; }
  vzFecha(); const c=$id('vzEditChips_'+k+'_'+index); if(c) c.innerHTML=chipsEdicaoHTML(x.m,k,x.a,index,st);
};
window.vzEditTira=function(k,index,uid){
  const x=audioEditavel(k,index); if(!x) return;
  const st=estadoEdicao(x.m,k,x.a,index,true); st.cantores=st.cantores.filter(id=>id!==uid);
  const c=$id('vzEditChips_'+k+'_'+index); if(c) c.innerHTML=chipsEdicaoHTML(x.m,k,x.a,index,st);
  const inp=$id('vzEditCan_'+k+'_'+index); if(inp&&!st.cantores.length) inp.placeholder='Digite o nome (só quem tem voz no cadastro)';
};
function nomeAudioEditado(a,k,index,nomes){
  const antigo=String(a.nome||'').trim(), match=antigo.match(/^(.+?\s*·\s*áudio\s*\d+)/i);
  const base=match?match[1]:(antigo.split(/\s+—\s+/)[0]||NOME_SLOT[k]+' · áudio '+(index+1));
  return base+(nomes?' — '+nomes:'');
}
window.vzSalvarEdicao=async function(k,index){
  const x=audioEditavel(k,index); if(!x) return;
  const {m,a}=x, st=estadoEdicao(m,k,a,index,true), key=st.key;
  if(EDIT_SALVANDO[key]) return;
  const inp=$id('vzEditCan_'+k+'_'+index); if(inp&&inp.value.trim()) return toast('Toque no nome na lista para adicionar o cantor.');
  const ta=$id('vzEditObs_'+k+'_'+index); st.obs=String(ta?ta.value:st.obs||'').slice(0,600).trim();
  const pessoas=[...new Set(st.cantores||[])].map(id=>({id,nome:nomeDe(m,k,id,{cantores:st.cantores})}));
  const nomes=pessoas.map(p=>p.nome).filter(Boolean).join(', '), idsAntes=idsDo(a), antes=m.audios.slice();
  const atualizado=Object.assign({},a,{id:a.id||novoIdAudio(),nome:nomeAudioEditado(a,k,index,nomes),cantores:pessoas,cantor_id:pessoas.length?pessoas[0].id:'',cantor_nome:nomes,obs:st.obs,observacao:st.obs});
  m.audios[index]=atualizado; EDIT_SALVANDO[key]=true;
  const box=document.querySelector('#vzEditBox_'+k+'_'+index), btn=$id('vzEditSave_'+k+'_'+index);
  if(box) box.querySelectorAll('button,input,textarea').forEach(el=>{el.disabled=true;});
  if(btn) btn.textContent='Salvando…';
  try{
    await gravaLista(m); delete EDITANDO[key];
    const eu=(typeof usuarioAtual==='function'&&usuarioAtual())||{}, emailEu=String(eu.email||'').toLowerCase();
    const novos=pessoas.filter(p=>!idsAntes.includes(p.id)).map(p=>usu(p.id)).filter(u=>u&&u.email&&String(u.email).toLowerCase()!==emailEu);
    novos.forEach(u=>{try{notificar(u.email,'🎤','Você foi marcado(a) em um áudio','"'+m.titulo+'" — '+atualizado.nome+'. Toque para ouvir e ensaiar.'+(st.obs?' Observação: '+st.obs:''),{link:'musaudio:'+m.id});}catch(_){}});
    toast('Cantores e observação atualizados.'+(novos.length?' '+novos.length+' novo(s) cantor(es) avisado(s). 🔔':''));
    redesenha();
  }catch(err){
    m.audios=antes; toast('Não foi possível atualizar: '+(err.message||err));
    if(box) box.querySelectorAll('button,input,textarea').forEach(el=>{el.disabled=false;});
    if(btn) btn.textContent='💾 Salvar alterações';
  }finally{ EDIT_SALVANDO[key]=false; }
};

/* ---------- entrada de áudios: arquivos múltiplos / gravação / link ---------- */
function poeNaFila(k,p){ fila(k).push(p); redesenha(); }
window.vzArquivo=function(k){
  const D=window.__drive; if(!D||!D.ok()) return toast('Configure o Google Drive no Painel do ADM primeiro.');
  if(!D.conectado()){ D.conectar().then(ok=>{ if(ok) toast('Conectado! Toque novamente em “Selecionar áudio(s)”.'); }); return; }
  const i=$id('vzArq_'+k); if(i) i.click();
};
window.vzArquivoEscolhido=function(k,inp){
  const arquivos=Array.from(inp.files||[]); inp.value=''; if(!arquivos.length) return;
  const ps=arquivos.map(f=>criaPendente({blob:f,ext:(String(f.name||'').split('.').pop()||'mp3').toLowerCase(),fileName:f.name||'Arquivo de áudio'}));
  fila(k).push(...ps); redesenha();
  toast(ps.length===1?'Áudio adicionado à fila. Preencha os cantores e a observação antes de salvar.':ps.length+' áudios adicionados à fila. Preencha cantores e observação de cada um antes de salvar.');
};
window.vzMarcarSemAudio=function(k){
  poeNaFila(k,criaPendente({noAudio:true,fileName:'Marcação sem arquivo de áudio'}));
  toast('Marcação adicionada à fila. Escolha quem vai cantar antes de salvar.');
};
window.vzGravar=async function(k){
  if(REC&&REC.mr.state==='recording'){ REC.mr.stop(); return; }
  if(!window.MediaRecorder||!navigator.mediaDevices) return toast('Este navegador não grava áudio. Use “Selecionar áudio(s)”.');
  const D=window.__drive; if(D&&D.ok()&&!D.conectado()){ const ok=await D.conectar(); if(!ok) return; }
  let st; try{ st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}}); }catch(_){ return toast('Permita o uso do microfone para gravar.'); }
  const tipos=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm']; let tipo=''; for(const t of tipos){ try{ if(MediaRecorder.isTypeSupported(t)){ tipo=t; break; } }catch(_){} }
  const mr=new MediaRecorder(st,tipo?{mimeType:tipo,audioBitsPerSecond:64000}:{});
  const rec={mr,st,partes:[],k,mid:MID,ini:Date.now(),t:null}; REC=rec;
  mr.ondataavailable=ev=>{ if(ev.data&&ev.data.size) rec.partes.push(ev.data); };
  mr.onstop=()=>{
    clearInterval(rec.t); rec.st.getTracks().forEach(t=>t.stop());
    const b=new Blob(rec.partes,{type:mr.mimeType||tipo||'audio/webm'}); if(REC===rec) REC=null;
    if(b.size){
      const ext=/mp4|m4a|aac/.test(b.type)?'m4a':/ogg/.test(b.type)?'ogg':'webm';
      const nome='Gravação '+new Date().toLocaleString('pt-BR');
      poeNaFila(k,criaPendente({blob:b,ext,fileName:nome}));
      toast('Gravação adicionada à fila. Você pode preparar outros áudios antes de salvar.');
    } else toast('A gravação ficou vazia. Tente novamente.');
    const bt=$id('vzRec_'+k); if(bt){ bt.classList.remove('on'); bt.textContent='🎙️ Gravar'; }
  };
  mr.start(1000);
  const bt=$id('vzRec_'+k); if(bt) bt.classList.add('on');
  rec.t=setInterval(()=>{ const s=Math.floor((Date.now()-rec.ini)/1000), b=$id('vzRec_'+k); if(b) b.textContent='⏹ Parar ('+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+')'; if(s>=600) mr.stop(); },500);
};
window.vzLink=function(k){
  let v=prompt('Cole o link do áudio (Google Drive, MP3…):'); if(!v) return; v=v.trim();
  const d=v.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([-\w]{20,})/); let url=v, drive='';
  if(d){ drive=d[1]; url=(typeof driveUrl==='function'?driveUrl(drive):'https://drive.google.com/uc?export=download&id='+drive); }
  else if(!/^https?:\/\//i.test(v)) return toast('Link inválido.');
  poeNaFila(k,criaPendente({url,drive,fileName:'Link de áudio'}));
  toast('Link adicionado à fila. Preencha os cantores e a observação antes de salvar.');
};
window.vzRemoverFila=function(k,id){
  const q=fila(k), i=q.findIndex(x=>x.id===id); if(i<0) return;
  liberaPreview(q[i]); q.splice(i,1); redesenha();
};

/* ---------- salvar todos os itens da fila de uma só vez ---------- */
async function gravaLista(m){
  const ordem={principal:0,back1:1,back2:2};
  m.audios=(Array.isArray(m.audios)?m.audios:[]).slice().sort((a,b)=>(a.slot?ordem[a.slot]:9)-(b.slot?ordem[b.slot]:9));
  if(typeof sb==='undefined'||!sb) throw new Error('Não foi possível conectar ao Supabase.');
  const {error}=await sb.from('musicas').update({audios:m.audios}).eq('id',m.id);
  if(error) throw new Error(error.message||'erro ao atualizar os áudios');
}
function tornaSlotOcupado(k,ocupado){
  const el=document.querySelector('#vz_'+k); if(!el) return;
  el.classList.toggle('vz-saving',!!ocupado);
  el.querySelectorAll('button,input,textarea').forEach(x=>{ x.disabled=!!ocupado; });
}
window.vzSalvarFila=async function(k){
  const m=(DB.musicas||[]).find(x=>x.id===MID); if(!m) return;
  const q=fila(k); if(!q.length) return toast('Adicione pelo menos um áudio ou uma marcação à fila.');
  if(SALVANDO[k]) return;
  const lote=q.map(p=>Object.assign({},p,{cantores:(p.cantores||[]).slice()}));
  const vazio=lote.find(p=>!p.blob&&!p.url&&!p.cantores.length);
  if(vazio) return toast('O item “'+(vazio.fileName||'sem nome')+'” não tem áudio nem cantor marcado. Remova-o ou escolha quem vai cantar.');
  const antes=Array.isArray(m.audios)?m.audios.slice():[];
  const enviados=[]; let persistiu=false;
  SALVANDO[k]=true; tornaSlotOcupado(k,true);
  const bt=$id('vzSave_'+k);
  try{
    let D=null;
    if(lote.some(p=>p.blob)){
      D=window.__drive; if(!D||!D.ok()) throw new Error('Configure o Google Drive no Painel do ADM.');
      if(!D.conectado()){ const ok=await D.conectar(); if(!ok) throw new Error('Conecte ao Google Drive.'); }
    }
    const novos=[]; let numero=proximoNumeroAudio(m,k);
    for(let i=0;i<lote.length;i++){
      const p=lote[i], pessoas=(p.cantores||[]).map(id=>({id,nome:nomeDe(m,k,id,p)})), u=pessoas.length?usu(pessoas[0].id)||pessoas[0]:null;
      const nomesTxt=pessoas.map(x=>x.nome).filter(Boolean).join(', ');
      const nomeAudio=NOME_SLOT[k]+' · áudio '+numero+++(nomesTxt?' — '+nomesTxt:'');
      let url=p.url||'', drive=p.drive||'';
      if(p.blob){
        const carimbo=new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14);
        const ext=(p.ext||'webm').replace(/[^a-z0-9]/gi,'').slice(0,8)||'webm';
        const nomeArq=(m.titulo+' - '+nomeAudio+' - '+carimbo+' - '+(i+1)).replace(/[\\/:*?"<>|]+/g,' ').slice(0,110)+'.'+ext;
        const fid=await D.sobe(p.blob,nomeArq,'MM IBNM - Áudios',f=>{ if(bt) bt.textContent='Enviando '+(i+1)+'/'+lote.length+' · '+Math.round(f*100)+'%'; });
        if(!fid) throw new Error('O Google Drive não retornou o arquivo enviado.');
        enviados.push(fid); drive=fid;
        url=(typeof driveUrl==='function'?driveUrl(fid):'https://drive.google.com/uc?export=download&id='+fid);
      }
      novos.push({id:novoIdAudio(),slot:k,nome:nomeAudio,url,drive:drive||'',cantores:pessoas,cantor_id:u?u.id:'',cantor_nome:nomesTxt,obs:String(p.obs||'').trim()});
    }
    m.audios=antes.concat(novos);
    await gravaLista(m); persistiu=true;
    const idsLote=new Set(lote.map(p=>p.id));
    PEND[k]=fila(k).filter(p=>!idsLote.has(p.id)); lote.forEach(liberaPreview);
    /* Cada registro avisa os seus próprios cantores e leva sua observação. */
    const eu=(typeof usuarioAtual==='function'&&usuarioAtual())||{};
    const emailEu=String(eu.email||'').toLowerCase(); let totalAvisos=0;
    novos.forEach(a=>{
      const alvos=(a.cantores||[]).map(c=>usu(c.id)).filter(x=>x&&x.email&&String(x.email).toLowerCase()!==emailEu);
      totalAvisos+=alvos.length;
      alvos.forEach(x=>{ try{
        const corpo=a.url?('"'+m.titulo+'" — novo áudio: '+a.nome+'. Toque para ouvir e ensaiar.'):
          ('"'+m.titulo+'" — você foi marcado(a) para cantar em '+a.nome+'. Ainda sem arquivo; fique de olho.');
        notificar(x.email,'🎤',a.url?'Novo áudio para ensaiar':'Você foi marcado(a) para cantar',corpo+(a.obs?' Observação: '+a.obs:''),{link:'musaudio:'+m.id});
      }catch(_){} });
    });
    const qtdAudio=novos.filter(a=>a.url).length, qtdMarca=novos.length-qtdAudio;
    const resumo=[qtdAudio?(qtdAudio+' áudio(s)'):null,qtdMarca?(qtdMarca+' marcação(ões)'):null].filter(Boolean).join(' e ');
    toast(resumo+' salvo(s) no naipe '+NOME_SLOT[k]+'.'+(totalAvisos?' '+totalAvisos+' aviso(s) enviado(s). 🔔':''));
    redesenha();
  }catch(err){
    if(!persistiu) m.audios=antes;
    if(!persistiu&&enviados.length&&window.__drive&&window.__drive.conectado()&&typeof _gisTok!=='undefined'){
      enviados.forEach(fid=>{ try{ fetch('https://www.googleapis.com/drive/v3/files/'+fid,{method:'DELETE',headers:{Authorization:'Bearer '+_gisTok}}); }catch(_){} });
    }
    toast('Não foi possível salvar a fila: '+(err.message||err));
    tornaSlotOcupado(k,false);
    const save=$id('vzSave_'+k); if(save) save.textContent='💾 Salvar '+fila(k).length+' item(ns) deste naipe';
  }finally{ SALVANDO[k]=false; }
};
window.vzBpm=function(k,index){
  const m=(DB.musicas||[]).find(x=>x.id===MID); if(!m) return;
  const a=Number.isInteger(index)?m.audios[index]:(m.audios||[]).find(x=>x&&x.slot===k&&x.url);
  if(!a||a.slot!==k||!a.url) return;
  if(typeof window.cpsDoAudio!=='function') return toast('Atualize o app para usar o detector de BPM.');
  cpsDoAudio(a.url,a.drive||'',m.titulo,a.nome||NOME_SLOT[k]);
};
window.vzRemover=async function(k,index){
  const m=(DB.musicas||[]).find(x=>x.id===MID); if(!m||!Array.isArray(m.audios)) return;
  const idx=Number.isInteger(index)?index:m.audios.findIndex(x=>x&&x.slot===k);
  const a=m.audios[idx]; if(!a||a.slot!==k) return;
  if(!confirm(a.url?'Remover este áudio de '+NOME_SLOT[k]+'?':'Remover esta marcação de '+NOME_SLOT[k]+'?')) return;
  const antes=m.audios.slice(); m.audios.splice(idx,1);
  try{
    await gravaLista(m);
    try{ if(a.drive&&window.__drive&&window.__drive.conectado()&&typeof _gisTok!=='undefined') fetch('https://www.googleapis.com/drive/v3/files/'+a.drive,{method:'DELETE',headers:{Authorization:'Bearer '+_gisTok}}); }catch(_){}
    toast(a.url?'Áudio removido.':'Marcação removida.'); redesenha();
  }catch(err){ m.audios=antes; toast('Não foi possível remover: '+(err.message||err)); }
};

/* ---------- na aba Áudio ---------- */
if(typeof renderMusica==='function'){
  const _rm=renderMusica;
  window.renderMusica=renderMusica=function(){
    let h=_rm.apply(this,arguments);
    try{ if(typeof h==='string'&&abaAtual==='audio'&&ehAdmin()){
      const m=(DB.musicas||[]).find(x=>x.id===musicaAberta);
      if(m){ if(MID!==m.id){ limpaFila(); limpaEdicoes(); }
        const k=h.indexOf('<div class="card au-card">'), bloco=cartao(m);
        h=k>=0?h.slice(0,k)+bloco+h.slice(k).replace('🎧 Áudios da música','📂 Outros áudios'):h.slice(0,h.lastIndexOf('</div>'))+bloco+h.slice(h.lastIndexOf('</div>'));
      }
    }}catch(_){}
    return h;
  };
}
const st=document.createElement('style'); st.textContent=`
.vz-p{font-size:12.5px;color:#556;margin:0 0 10px}
.vz-slot{border:1px solid #e3ece7;border-radius:14px;padding:12px;margin-bottom:12px;background:#fbfdfc}
.vz-slot-empty{padding:8px 2px;color:#8a9;font-size:12.5px}
.vz-track{margin:8px 0;padding:10px;border:1px solid #dfe8e3;border-radius:12px;background:#fff}
.vz-edit-btn{min-height:40px;padding:0 10px;border:1px solid #bcd9c8;border-radius:10px;background:#f4faf6;color:var(--verde-escuro);font-size:12px;font-weight:800;white-space:nowrap;flex:none}
.vz-edit-box{margin-top:9px;padding:10px;border:1px solid #c8ded2;border-radius:11px;background:#f7fbf8}
.vz-edit-title{display:block;color:var(--verde-escuro);font-size:13px;margin-bottom:5px}
.vz-edit-field{position:relative;margin-top:8px}
.vz-edit-field label{display:block;margin-bottom:4px;color:#5d7c6e;font-size:12px;font-weight:800}
.vz-edit-field label small{font-weight:600;color:#8aa196}
.vz-edit-field input{width:100%;height:42px;box-sizing:border-box;border:1px solid #cfdad4;border-radius:10px;padding:0 12px;background:#fff;font-size:14px}
.vz-edit-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
.vz-edit-save,.vz-edit-cancel{min-height:42px;border-radius:10px;padding:0 12px;font-weight:800;font-size:13px}
.vz-edit-save{flex:1;border:0;background:var(--dourado);color:#3a2f00}
.vz-edit-cancel{border:1px solid #cfdad4;background:#fff;color:#52675d}
.vz-track-head,.vz-pending-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.vz-track-head>div,.vz-pending-head>div{flex:1;min-width:0}
.vz-track-head b,.vz-pending-head b{display:block;color:var(--verde-escuro);font-size:13.5px}
.vz-track-head small,.vz-pending-head small{display:block;color:#71857c;font-size:11.5px;overflow-wrap:anywhere}
.vz-track audio,.vz-pending audio{display:block;width:100%;height:40px;margin:4px 0}
.vz-track-info{margin-top:6px;color:#52675d;font-size:12.5px;overflow-wrap:anywhere}
.vz-track-note{margin-top:7px;padding:8px 9px;border-radius:9px;background:#fff8dc;color:#594a11;font-size:12.5px;line-height:1.4;overflow-wrap:anywhere}
.vz-note-empty{color:#9a8b54;font-style:italic}
.vz-bpm{width:100%;min-height:36px;margin:3px 0;border:1px solid #d5e4dc;border-radius:9px;background:#f6faf7;color:var(--verde-escuro);font-size:12px;font-weight:700}
.vz-new{margin-top:12px;padding:11px;border:1px dashed #b9d2c5;border-radius:12px;background:#f5f9f6}
.vz-new-title{margin-bottom:4px;color:var(--verde-escuro);font-size:14px;font-weight:900}
.vz-new-help{margin:0 0 9px;color:#60766b;font-size:12px;line-height:1.4}
.vz-h{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.vz-h b{font-size:15px;color:var(--verde-escuro);flex:1}
.vz-ok{font-size:11px;font-weight:800;color:#1c6b47;background:#e1f4ea;border-radius:10px;padding:2px 8px}
.vz-no{font-size:11px;font-weight:800;color:#8a9;background:#eef1ef;border-radius:10px;padding:2px 8px}
.vz-queue{margin-top:10px}
.vz-q-empty{padding:9px;border:1px dashed #d5e1da;border-radius:10px;color:#8a9;font-size:12px;text-align:center}
.vz-pending{margin:8px 0;padding:10px;border:1px solid #efd979;border-radius:12px;background:#fffbed}
.vz-pending-head{align-items:flex-start}
.vz-pending-head small{margin-top:2px}
.vz-q-noaudio{padding:8px;border-radius:9px;background:#fdf8e8;color:#806b1b;font-size:12px}
.vz-obs{margin:7px 0 9px}
.vz-obs label{display:block;margin-bottom:4px;color:#5d7c6e;font-size:12px;font-weight:800}
.vz-obs label small{font-weight:600;color:#8aa196}
.vz-obs textarea{display:block;width:100%;min-height:58px;box-sizing:border-box;border:1px solid #cfdad4;border-radius:10px;padding:9px 10px;background:#fff;color:#263b32;font:inherit;font-size:13px;resize:vertical}
.vz-track-info{overflow-wrap:anywhere}
.vz-so-nome-txt{font-size:12.5px;font-weight:700;color:#8a6a00;background:#fdf8e8;border:1px solid #f0d97a;border-radius:10px;padding:8px 10px}
.vz-del{border:1px solid #efc2ba;background:#fff5f3;border-radius:10px;width:42px;height:40px;flex:none}
.vz-acts{display:flex;gap:6px;flex-wrap:wrap}
.vz-b{flex:1;min-width:105px;min-height:42px;border-radius:12px;border:1px solid var(--verde-med);background:#fff;color:var(--verde-escuro);font-weight:800;font-size:13px}
.vz-b.rec{background:#c0392b;border-color:#c0392b;color:#fff}
.vz-b.rec.on{animation:auPulse 1s infinite}
.vz-cant{position:relative;margin-top:10px}
.vz-cant label{display:block;font-size:12px;font-weight:800;color:#5d7c6e;margin-bottom:4px}
.vz-cant input{width:100%;height:42px;border:1px solid #cfdad4;border-radius:10px;padding:0 12px;font-size:14px;background:#fff;box-sizing:border-box}
.vz-sug{display:flex;flex-direction:column;gap:4px;margin-top:4px}
.vz-sug:empty{display:none}
.vz-sug button{display:flex;align-items:center;gap:10px;border:1px solid #dfe7e3;background:#fff;border-radius:10px;padding:6px 10px;text-align:left}
.vz-sug img,.vz-sug .ini{width:30px;height:30px;border-radius:50%;object-fit:cover;background:var(--verde-med);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none}
.vz-sug span{display:flex;flex-direction:column}
.vz-sug b{font-size:14px;color:var(--verde-escuro)}
.vz-sug small{font-size:11.5px;color:#6b8378}
.vz-cant label small{font-weight:600;color:#8aa196}
.vz-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}
.vz-chips:empty{display:none}
.vz-chip{display:inline-flex;align-items:center;gap:6px;background:#e7f3ec;border:1px solid #bcd9c8;color:var(--verde-escuro);border-radius:20px;padding:3px 4px;font-size:13px;font-weight:800}
.vz-chip img,.vz-chip i{width:24px;height:24px;border-radius:50%;object-fit:cover;background:var(--verde-med);color:#fff;font-style:normal;display:inline-flex;align-items:center;justify-content:center;font-size:12px}
.vz-chip button{border:0;background:#fff;color:#a33;border-radius:50%;width:24px;height:24px;font-size:12px;font-weight:900;line-height:1;padding:0}
.vz-nada{font-size:12.5px;color:#9aa;padding:4px 2px}
.vz-salvar{width:100%;min-height:46px;margin-top:10px;border:0;border-radius:12px;background:var(--dourado);color:#3a2f00;font-weight:900;font-size:14.5px}
.vz-salvar:disabled{opacity:.65}
.vz-saving{opacity:.96}
`; document.head.appendChild(st);
})();
