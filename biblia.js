/* ============================================================
   MM IBNM — 📖 Bíblia + Versículo do momento (v1.1 / app v157)
   • Menu → 📖 Bíblia: leitura completa (livro, capítulo, busca,
     tamanho da letra, copiar/compartilhar). O texto (biblia-texto.js)
     só é baixado na 1ª vez que abre e depois fica no aparelho.
   • Versículo do momento: um versículo por aviso. O servidor agenda seis
     horários aleatórios por dia (24h); o Web Push chega mesmo com o app fechado.
     Com o app aberto, a mesma passagem aparece numa janela individual.
   Texto: Bíblia Livre — CC BY 3.0 BR (bibliaportugues.com)
============================================================ */
(function(){
'use strict';
if(typeof window.BIBLIA_VERSOS==='undefined') return;
const e = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sem = s => String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const LS = { g:k=>{ try{ return localStorage.getItem(k); }catch(_){ return null; } }, s:(k,v)=>{ try{ localStorage.setItem(k,v); }catch(_){} } };
const LIV = window.BIBLIA_LIVROS, CAPS = window.BIBLIA_CAPS, VS = window.BIBLIA_VERSOS;
const ref = (b,c,v) => LIV[b][0]+' '+c+':'+v;
const CREDITO = 'Bíblia Livre · CC BY 3.0 BR';
/* Logo local do app: incluída na arte do versículo e disponível mesmo sem CDN. */
const LOGO_VERSICULO = typeof Image==='undefined' ? Promise.resolve(null) : new Promise(resolve=>{
  const im=new Image(); im.onload=()=>resolve(im); im.onerror=()=>resolve(null); im.src='icon-512.png';
});
/* Versões: a Bíblia Livre fica no aparelho; as outras têm direitos autorais e abrem no Bible.com (YouVersion) no mesmo capítulo */
const VERSOES=[{k:'BL',nm:'Bíblia Livre',sub:'no aparelho · funciona sem internet'},
  {k:'ARA',id:1608,nm:'Almeida Revista e Atualizada'},{k:'ARC',id:212,nm:'Almeida Revista e Corrigida'},{k:'A21',id:2645,nm:'Almeida Século 21'},
  {k:'NTLH',id:211,nm:'Nova Tradução na Linguagem de Hoje'},{k:'NVI',id:129,nm:'Nova Versão Internacional'},{k:'NVT',id:1930,nm:'Nova Versão Transformadora'}];
const USFM='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const versao=()=>VERSOES.find(x=>x.k===(LS.g('ibnm_biblia_ver')||'BL'))||VERSOES[0];
const urlVer=(V,b,c,v)=>'https://www.bible.com/pt/bible/'+V.id+'/'+USFM[b]+'.'+c+(v?'.'+v:'')+'.'+V.k;
function abreVer(b,c,v){ const V=versao(); if(!V.id) return false; window.open(urlVer(V,b,c,v),'_blank','noopener'); return true; }

/* ---------- Versículo único por aviso ---------- */
const desligado = () => LS.g('ibnm_vers_off')==='1';
const versoAleatorio = () => VS.length ? VS[Math.floor(Math.random()*VS.length)] : null;
function versoPorLink(link){
  const m=/^versiculo:(\d+):(\d+):(\d+)$/.exec(String(link||''));
  if(!m) return null;
  const b=+m[1], c=+m[2], n=+m[3];
  return VS.find(v=>v[0]===b && v[1]===c && v[2]===n)||null;
}
function podeMostrar(){
  if(document.querySelector('.vd-bg,.modal-bg.show,.cc-sheet-bg,#bvScreen,#cadGate,.av-bg,#tourBox,.tr-bv')) return false;
  const m=document.getElementById('modal');
  if(m && (m.classList.contains('show')||m.classList.contains('open')||getComputedStyle(m).display!=='none')) return false;
  return true;
}
let _versosPendentes=[], _timerVersoPendente=null;
function limparFilaVersiculos(){
  _versosPendentes=[];
  if(_timerVersoPendente){ clearTimeout(_timerVersoPendente); _timerVersoPendente=null; }
}
window.limparVersiculosPendentes=limparFilaVersiculos;
function tentarMostrarVersoPendente(){
  if(!_versosPendentes.length || document.visibilityState!=='visible' || desligado()) return;
  if(!podeMostrar()){
    if(!_timerVersoPendente) _timerVersoPendente=setTimeout(()=>{ _timerVersoPendente=null; tentarMostrarVersoPendente(); },2000);
    return;
  }
  const v=_versosPendentes.shift();
  popup(v,false);
}
function popup(verso,manual){
  document.querySelectorAll('.vd-bg').forEach(x=>x.remove());
  const v=(Array.isArray(verso)&&Array.isArray(verso[0]))?verso[0]:verso;
  if(!Array.isArray(v)||v.length<4) return;
  const [b,c,n,t]=v, referencia=ref(b,c,n);
  const bg=document.createElement('div'); bg.className='vd-bg';
  bg.innerHTML='<div class="vd" role="dialog" aria-modal="true" aria-label="Versículo do momento">'+
    '<div class="vd-top"><span>📖 Versículo do momento</span><button class="vd-x" aria-label="Fechar">✕</button></div>'+
    '<div class="vd-verso"><blockquote class="vd-txt">'+e(t)+'</blockquote><div class="vd-ref">'+e(referencia)+'</div></div>'+
    '<div class="vd-acts"><button class="vd-b" data-a="ler">📖 Ler o capítulo'+(versao().id?' ('+versao().k+')':'')+'</button><button class="vd-b" data-a="comp">📤 Compartilhar</button></div>'+
    '<button class="vd-amem">Amém 🙏</button>'+
    '<div class="vd-pe"><span>'+CREDITO+'</span>'+(manual?'':'<button data-a="off">Não mostrar mais</button>')+'</div></div>';
  document.body.appendChild(bg);
  const fecha=()=>{ bg.remove(); if(!manual) setTimeout(tentarMostrarVersoPendente,500); };
  bg.addEventListener('click',ev=>{ if(ev.target===bg) fecha(); });
  bg.querySelector('.vd-x').onclick=fecha; bg.querySelector('.vd-amem').onclick=fecha;
  bg.querySelectorAll('[data-a]').forEach(x=>x.onclick=()=>{ const a=x.dataset.a;
    if(a==='ler'){ fecha(); BB.b=b; BB.c=c; BB.v=n; BB.modo='ler'; salvaPos(); go('biblia'); abreVer(b,c,n); }
    else if(a==='comp') compartilha(t,referencia);
    else if(a==='off'){ LS.s('ibnm_vers_off','1'); limparFilaVersiculos(); if(window.definirPrefPush) window.definirPrefPush('versiculo',false); fecha(); try{ toast('Versículo do momento desligado. Para ligar: Menu → Bíblia.'); }catch(_){} } });
}
window.versiculoAgora=function(){ const v=versoAleatorio(); if(v) popup(v,true); };
window.abrirVersiculoPush=function(link){
  const v=versoPorLink(link); if(!v) return false;
  if(desligado()) return true;
  if(!_versosPendentes.some(x=>x[0]===v[0]&&x[1]===v[1]&&x[2]===v[2])) _versosPendentes.push(v);
  if(_versosPendentes.length>6) _versosPendentes.shift();
  tentarMostrarVersoPendente();
  return true;
};
function caminhoArredondado(ctx,x,y,w,h,r){
  const q=Math.min(r,w/2,h/2); ctx.beginPath();
  if(ctx.roundRect){ ctx.roundRect(x,y,w,h,q); return; }
  ctx.moveTo(x+q,y); ctx.arcTo(x+w,y,x+w,y+h,q); ctx.arcTo(x+w,y+h,x,y+h,q);
  ctx.arcTo(x,y+h,x,y,q); ctx.arcTo(x,y,x+w,y,q); ctx.closePath();
}
function quebraTextoCanvas(ctx,txt,maxW){
  const palavras=String(txt||'').replace(/\s+/g,' ').trim().split(' ').filter(Boolean), linhas=[]; let atual='';
  palavras.forEach(p=>{
    if(ctx.measureText(p).width>maxW){
      if(atual){ linhas.push(atual); atual=''; }
      let parte=''; Array.from(p).forEach(ch=>{ if(parte&&ctx.measureText(parte+ch).width>maxW){ linhas.push(parte); parte=ch; } else parte+=ch; });
      if(parte) atual=parte;
      return;
    }
    const teste=atual? atual+' '+p : p;
    if(atual&&ctx.measureText(teste).width>maxW){ linhas.push(atual); atual=p; } else atual=teste;
  });
  if(atual) linhas.push(atual); return linhas.length?linhas:[''];
}
async function geraArteVersiculo(texto,referencia){
  const W=1080, cv=document.createElement('canvas'); cv.width=W; cv.height=1350;
  let ctx=cv.getContext('2d'); if(!ctx) throw new Error('canvas indisponível');
  const fonte='system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
  let tam=58, linhas=[], alturaLinha=0;
  for(let size=58;size>=38;size-=2){ tam=size; ctx.font='normal '+size+'px Georgia, "Times New Roman", serif'; linhas=quebraTextoCanvas(ctx,texto,W-220); alturaLinha=Math.round(size*1.42); if(linhas.length*alturaLinha<=560) break; }
  const alturaTexto=linhas.length*alturaLinha, areaY=465, areaH=560;
  const textoY=areaY+Math.max(0,(areaH-alturaTexto)/2), textoFim=textoY+alturaTexto;
  ctx.font='700 32px '+fonte; const refs=quebraTextoCanvas(ctx,referencia,W-220), refY=textoFim+48, alturaRef=refs.length*42;
  const linhaRodape=Math.max(1120,refY+alturaRef+55), H=Math.max(1350,linhaRodape+180);
  cv.height=H; ctx=cv.getContext('2d');
  const fundo=ctx.createLinearGradient(0,0,W,H); fundo.addColorStop(0,'#062d23'); fundo.addColorStop(.52,'#0b4d38'); fundo.addColorStop(1,'#082f26');
  ctx.fillStyle=fundo; ctx.fillRect(0,0,W,H);
  const brilho=ctx.createRadialGradient(W/2,300,30,W/2,300,720); brilho.addColorStop(0,'rgba(55,145,101,.32)'); brilho.addColorStop(1,'rgba(5,36,27,0)');
  ctx.fillStyle=brilho; ctx.fillRect(0,0,W,H);
  /* Moldura verde e dourada, com detalhes musicais discretos. */
  ctx.save(); ctx.globalAlpha=.09; ctx.fillStyle='#f4d56a'; ctx.font='220px Georgia,serif'; ctx.fillText('♪',82,H-270); ctx.font='190px Georgia,serif'; ctx.fillText('♫',W-250,470); ctx.restore();
  ctx.strokeStyle='rgba(231,197,76,.78)'; ctx.lineWidth=3; caminhoArredondado(ctx,28,28,W-56,H-56,34); ctx.stroke();
  ctx.strokeStyle='rgba(231,197,76,.28)'; ctx.lineWidth=1.5; caminhoArredondado(ctx,42,42,W-84,H-84,28); ctx.stroke();
  /* A imagem oficial já presente no app; se não carregar, desenha uma marca IBNM simples. */
  const logo=await LOGO_VERSICULO, lx=(W-252)/2, ly=72;
  ctx.save(); ctx.shadowColor='rgba(0,0,0,.34)'; ctx.shadowBlur=24; ctx.fillStyle='#f7f4e8'; caminhoArredondado(ctx,lx,ly,252,252,22); ctx.fill(); ctx.restore();
  ctx.save(); caminhoArredondado(ctx,lx+8,ly+8,236,236,16); ctx.clip();
  if(logo && logo.naturalWidth) ctx.drawImage(logo,lx+8,ly+8,236,236);
  else { ctx.fillStyle='#0c7044'; ctx.fillRect(lx+8,ly+8,236,236); ctx.fillStyle='#f1d04c'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='bold 100px Georgia,serif'; ctx.fillText('✝',W/2,ly+102); ctx.font='bold 36px '+fonte; ctx.fillText('IBNM',W/2,ly+197); }
  ctx.restore();
  ctx.strokeStyle='#e8ca58'; ctx.lineWidth=3; caminhoArredondado(ctx,lx,ly,252,252,22); ctx.stroke();
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#f2d76e'; ctx.font='700 24px '+fonte;
  ctx.fillText('VERSÍCULO DO MOMENTO',W/2,370);
  ctx.strokeStyle='rgba(242,215,110,.7)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(W/2-95,410); ctx.lineTo(W/2-18,410); ctx.moveTo(W/2+18,410); ctx.lineTo(W/2+95,410); ctx.stroke();
  ctx.fillStyle='#f2d76e'; ctx.beginPath(); ctx.arc(W/2,410,5,0,Math.PI*2); ctx.fill();
  ctx.textAlign='center'; ctx.textBaseline='top'; ctx.fillStyle='#fffdf5'; ctx.font='normal '+tam+'px Georgia, "Times New Roman", serif';
  const alturaLinhaFinal=Math.round(tam*1.42); linhas.forEach((l,i)=>ctx.fillText(l,W/2,textoY+i*alturaLinhaFinal));
  ctx.fillStyle='#f2d76e'; ctx.font='700 32px '+fonte; ctx.textBaseline='top'; refs.forEach((l,i)=>ctx.fillText(l,W/2,refY+i*42));
  ctx.strokeStyle='rgba(242,215,110,.65)'; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(112,linhaRodape); ctx.lineTo(W-112,linhaRodape); ctx.stroke();
  ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#f5e6a8'; ctx.font='700 23px '+fonte; ctx.fillText('MINISTÉRIO DE MÚSICA IBNM',W/2,linhaRodape+48);
  ctx.fillStyle='#b7d3c7'; ctx.font='20px '+fonte; ctx.fillText(CREDITO,W/2,linhaRodape+91);
  ctx.fillStyle='rgba(223,239,231,.72)'; ctx.font='17px '+fonte; ctx.fillText('Compartilhado pelo app Ministério de Música IBNM',W/2,linhaRodape+128);
  return new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error('não foi possível gerar o PNG')),'image/png'));
}
function baixaImagemVersiculo(blob,nome){
  const url=URL.createObjectURL(blob), a=document.createElement('a'); a.href=url; a.download=nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function compartilha(texto,referencia){
  const txt=String(texto||'').trim(), refTxt=String(referencia||'').trim(); if(!txt) return;
  try{ toast('Preparando a imagem do versículo…'); }catch(_){}
  const legenda='“'+txt+'”'+(refTxt?'\n— '+refTxt:'');
  const slug=(refTxt||'versiculo').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'_').replace(/^_|_$/g,'');
  let imagem=null; try{ imagem=await geraArteVersiculo(txt,refTxt); }catch(_){}
  if(imagem && typeof File!=='undefined' && navigator.share){
    const arquivo=new File([imagem],'versiculo_'+(slug||'biblico')+'.png',{type:'image/png'});
    let pode=true; try{ if(navigator.canShare) pode=navigator.canShare({files:[arquivo]}); }catch(_){ pode=false; }
    if(pode){ try{ await navigator.share({files:[arquivo],title:'Versículo do momento — '+(refTxt||'Bíblia'),text:legenda}); toast('Versículo compartilhado como imagem ✓'); return; }
      catch(err){ if(err&&err.name==='AbortError') return; } }
  }
  if(imagem){
    baixaImagemVersiculo(imagem,'versiculo_'+(slug||'biblico')+'.png');
    let copiou=false; try{ if(navigator.clipboard&&navigator.clipboard.writeText){ await navigator.clipboard.writeText(legenda); copiou=true; } }catch(_){}
    toast(copiou?'Imagem salva em Downloads e texto copiado. Anexe a imagem ao compartilhar.':'Imagem salva em Downloads. Anexe-a ao compartilhar.'); return;
  }
  try{ if(navigator.share){ await navigator.share({text:legenda}); toast('Imagem indisponível neste aparelho; versículo compartilhado como texto.'); return; } }catch(err){ if(err&&err.name==='AbortError') return; }
  try{ await navigator.clipboard.writeText(legenda); toast('Não consegui gerar a imagem; texto copiado. 📋'); }catch(_){ prompt('Não consegui gerar a imagem. Copie o versículo:',legenda); }
}
if(typeof window.abrirLinkNotif==='function'){
  const _abrirLinkNotifVerso=window.abrirLinkNotif;
  window.abrirLinkNotif=function(l){ const v=versoPorLink(l); if(v){ popup(v,true); return true; } return _abrirLinkNotifVerso.apply(this,arguments); };
}
if(navigator.serviceWorker) navigator.serviceWorker.addEventListener('message',ev=>{
  const d=ev.data||{}; if(d.tipo==='versiculo_push'&&d.link) window.abrirVersiculoPush(d.link);
});
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') setTimeout(tentarMostrarVersoPendente,500); });

/* ---------- leitura ---------- */
const BB=(()=>{ let o={}; try{ o=JSON.parse(LS.g('ibnm_biblia')||'{}')||{}; }catch(_){} return Object.assign({b:42,c:3,v:0,modo:'livros',fs:18,q:''},o); })();
function salvaPos(){ LS.s('ibnm_biblia',JSON.stringify({b:BB.b,c:BB.c,fs:BB.fs})); }
let _carregando=null;
function carregaTexto(){
  if(window.BIBLIA_TXT) return Promise.resolve();
  if(_carregando) return _carregando;
  _carregando=new Promise((ok,er)=>{ const s=document.createElement('script'); s.src='biblia-texto.js?'+(window.APP_V||''); s.onload=()=>window.BIBLIA_TXT?ok():er(); s.onerror=()=>{ _carregando=null; er(); }; document.head.appendChild(s); });
  return _carregando;
}
function desenha(){
  const box=document.getElementById('bbBox'); if(!box) return;
  const topo='<div class="bb-bar"><button class="bb-b'+(BB.modo==='livros'?' on':'')+'" onclick="bbModo(\'livros\')">📚 Livros</button>'+
    '<button class="bb-b'+(BB.modo==='ler'?' on':'')+'" onclick="bbModo(\'ler\')">📖 '+e(LIV[BB.b][1]+' '+BB.c)+'</button>'+
    '<button class="bb-b'+(BB.modo==='busca'?' on':'')+'" onclick="bbModo(\'busca\')" aria-label="Buscar">🔍</button></div>'+
    '<button class="bb-ver" onclick="bbVersoes()">Versão: <b>'+e(versao().k==='BL'?'Bíblia Livre':versao().k)+'</b> ▾</button>';
  if(BB.modo==='livros'){
    const g=(a,z,t)=>'<h4>'+t+'</h4><div class="bb-livros">'+LIV.slice(a,z).map((l,i)=>'<button class="'+(a+i===BB.b?'on':'')+'" onclick="bbLivro('+(a+i)+')">'+e(l[0])+'</button>').join('')+'</div>';
    box.innerHTML=topo+(BB.selLivro!=null? capsHTML(BB.selLivro) : g(0,39,'Antigo Testamento')+g(39,66,'Novo Testamento'))+rodape();
    return;
  }
  if(BB.modo==='busca'){
    box.innerHTML=topo+'<input id="bbQ" class="bb-q" placeholder="Buscar palavras (ex.: paz, bom pastor)…" value="'+e(BB.q)+'" autocomplete="off"><div id="bbRes" class="bb-res"></div>'+rodape();
    const i=document.getElementById('bbQ'); let t=0; i.oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ BB.q=i.value; busca(); },250); }; setTimeout(()=>i.focus(),50);
    if(BB.q) busca(); return;
  }
  if(!window.BIBLIA_TXT){ box.innerHTML=topo+'<div class="bb-load">⏳ Carregando a Bíblia… (só na 1ª vez)</div>';
    carregaTexto().then(desenha,()=>{ const b=document.getElementById('bbBox'); if(b) b.innerHTML=topo+'<div class="bb-load">Não consegui carregar a Bíblia agora. Verifique a internet e tente de novo.<br><button class="bb-b" onclick="bbModo(\'ler\')">Tentar de novo</button></div>'; }); return; }
  const vs=BIBLIA_TXT[BB.b][BB.c-1]||[];
  const V=versao();
  box.innerHTML=topo+'<h2 class="bb-cap">'+e(LIV[BB.b][0])+' '+BB.c+'</h2>'+
    (V.id?'<a class="bb-ext" href="'+e(urlVer(V,BB.b,BB.c))+'" target="_blank" rel="noopener"><span>Ler '+e(LIV[BB.b][0]+' '+BB.c)+' na <b>'+e(V.k)+'</b> ↗</span><small>abre no Bible.com · abaixo: Bíblia Livre</small></a>':'')+
    '<div class="bb-txt" style="font-size:'+BB.fs+'px">'+vs.map((t,i)=>t?'<p id="bbv'+(i+1)+'" class="'+(BB.v===i+1?'mar':'')+'" onclick="bbVerso('+(i+1)+')"><sup>'+(i+1)+'</sup>'+e(t)+'</p>':'').join('')+'</div>'+
    '<div class="bb-nav"><button onclick="bbPula(-1)" '+(BB.b===0&&BB.c===1?'disabled':'')+'>◀ Anterior</button><span><button onclick="bbFonte(-1)" aria-label="Diminuir letra">A−</button><button onclick="bbFonte(1)" aria-label="Aumentar letra">A+</button></span><button onclick="bbPula(1)" '+(BB.b===65&&BB.c===CAPS[65]?'disabled':'')+'>Próximo ▶</button></div>'+rodape();
  if(BB.v){ const v=BB.v; setTimeout(()=>{ const p=document.getElementById('bbv'+v); if(p) p.scrollIntoView({block:'center'}); },60); }
}
function capsHTML(b){ return '<h4>'+e(LIV[b][0])+' — escolha o capítulo</h4><div class="bb-caps">'+Array.from({length:CAPS[b]},(_,i)=>'<button onclick="bbCap('+b+','+(i+1)+')">'+(i+1)+'</button>').join('')+'</div><button class="bb-b" style="margin-top:10px" onclick="bbLivro(-1)">◀ Todos os livros</button>'; }
function rodape(){ return '<div class="bb-pe">'+CREDITO+'<br><label><input type="checkbox" '+(desligado()?'':'checked')+' onchange="bbVersOn(this.checked)"> Mostrar/receber o <b>Versículo do momento</b> (1 por aviso; horários aleatórios)</label> <br><button type="button" class="bb-agora" onclick="versiculoAgora()">✨ Ver um versículo agora</button></div>'; }
function busca(){
  const r=document.getElementById('bbRes'); if(!r) return; const q=sem(BB.q).trim();
  if(q.length<3){ r.innerHTML='<p class="bb-dica">Digite pelo menos 3 letras.</p>'; return; }
  if(!window.BIBLIA_TXT){ r.innerHTML='<p class="bb-dica">⏳ Carregando a Bíblia…</p>'; carregaTexto().then(busca,()=>{ r.innerHTML='<p class="bb-dica">Sem internet para carregar a Bíblia.</p>'; }); return; }
  const t=q.split(/\s+/).filter(Boolean), out=[]; let tot=0;
  for(let b=0;b<66;b++) for(let c=0;c<BIBLIA_TXT[b].length;c++){ const C=BIBLIA_TXT[b][c]; for(let v=0;v<C.length;v++){ const s=C[v]; if(!s) continue; const n=sem(s); if(t.every(x=>n.includes(x))){ tot++; out.push([b,c+1,v+1,s,n.includes(q)?0:1]); } } }
  out.sort((x,y)=>x[4]-y[4]); out.length=Math.min(out.length,100);
  r.innerHTML='<p class="bb-dica">'+(tot?tot+' versículo(s)'+(tot>100?' — mostrando os 100 primeiros':''):'Nada encontrado.')+'</p>'+
    out.map(([b,c,v,s])=>'<button onclick="bbCap('+b+','+c+','+v+')"><b>'+e(ref(b,c,v))+'</b><span>'+e(s)+'</span></button>').join('');
}
window.bbVersoes=function(){
  document.querySelectorAll('.bbv-bg').forEach(x=>x.remove());
  const at=versao().k, bg=document.createElement('div'); bg.className='vd-bg bbv-bg';
  bg.innerHTML='<div class="vd"><div class="vd-top"><span>📖 Escolha a versão</span><button class="vd-x" aria-label="Fechar">✕</button></div><div class="bbv-l">'+
    VERSOES.map(V=>'<button data-k="'+V.k+'" class="'+(V.k===at?'on':'')+'"><b>'+e(V.k==='BL'?'Bíblia Livre':V.k)+(V.k===at?' ✓':'')+'</b><span>'+e(V.id?V.nm:V.sub)+'</span></button>').join('')+
    '</div><p class="bbv-n">ARA, ARC, A21, NTLH, NVI e NVT têm direitos autorais das editoras, por isso abrem no <b>Bible.com</b> (precisa de internet), no mesmo livro e capítulo. A leitura dentro do app e o versículo do momento usam a Bíblia Livre.</p></div>';
  document.body.appendChild(bg);
  const f=()=>bg.remove(); bg.onclick=ev=>{ if(ev.target===bg) f(); }; bg.querySelector('.vd-x').onclick=f;
  bg.querySelectorAll('[data-k]').forEach(x=>x.onclick=()=>{ LS.s('ibnm_biblia_ver',x.dataset.k); f(); desenha(); try{ toast('Versão: '+(x.dataset.k==='BL'?'Bíblia Livre':x.dataset.k)); }catch(_){} });
};
window.bbModo=m=>{ BB.modo=m; BB.selLivro=null; desenha(); };
window.bbLivro=b=>{ BB.selLivro=b<0?null:b; desenha(); window.scrollTo(0,0); };
window.bbCap=(b,c,v)=>{ BB.b=b; BB.c=c; BB.v=v||0; BB.selLivro=null; BB.modo='ler'; salvaPos(); desenha(); if(!v) window.scrollTo(0,0); };
window.bbPula=d=>{ let b=BB.b,c=BB.c+d; if(c<1){ if(b===0) return; b--; c=CAPS[b]; } else if(c>CAPS[b]){ if(b===65) return; b++; c=1; } bbCap(b,c); };
window.bbFonte=d=>{ BB.fs=Math.max(14,Math.min(30,BB.fs+d*2)); salvaPos(); const t=document.querySelector('.bb-txt'); if(t) t.style.fontSize=BB.fs+'px'; };
window.bbVerso=v=>{ const t=(BIBLIA_TXT[BB.b][BB.c-1]||[])[v-1]; if(!t) return; BB.v=v;
  document.querySelectorAll('.bb-txt p.mar').forEach(p=>p.classList.remove('mar')); const p=document.getElementById('bbv'+v); if(p) p.classList.add('mar');
  compartilha(t,ref(BB.b,BB.c,v)); };
window.bbVersOn=on=>{ LS.s('ibnm_vers_off',on?'':'1'); if(!on) _versosPendentes=[]; if(window.definirPrefPush) window.definirPrefPush('versiculo',!!on); try{ toast(on?'Versículo do momento ligado 📖':'Versículo do momento desligado.'); }catch(_){} };

if(typeof ROTAS!=='undefined'){
  ROTAS.biblia=function(arg){
    if(arg && /^\d+:\d+(:\d+)?$/.test(arg)){ const [b,c,v]=arg.split(':').map(Number); BB.b=b; BB.c=c; BB.v=v||0; BB.modo='ler'; }
    setTimeout(desenha,0);
    if(BB.modo==='ler') carregaTexto().catch(()=>{});
    return '<div class="page bb-page"><div class="page-ttl">📖 Bíblia</div><div class="card" id="bbBox"></div></div>';
  };
}
(function menu(){
  try{ if(typeof MENU==='undefined'||!Array.isArray(MENU)||MENU.some(m=>m.id==='biblia')) return;
    let k=MENU.findIndex(m=>m.id==='ferramentas'); if(k<0) k=MENU.findIndex(m=>m.id==='academia')+1; if(k<=0) k=MENU.length;
    MENU.splice(k,0,{id:'biblia',ic:'📖',nm:'Bíblia'});
    if(typeof _booted!=='undefined' && _booted && typeof montaMenu==='function') montaMenu(); }catch(_){}
})();

const st=document.createElement('style'); st.textContent=`
.vd-bg{position:fixed;inset:0;z-index:9990;background:rgba(5,30,22,.55);display:flex;align-items:center;justify-content:center;padding:18px;animation:vdIn .25s ease-out}
@keyframes vdIn{from{opacity:0}to{opacity:1}}
.vd{width:min(440px,100%);max-height:calc(100dvh - 36px);background:#fff;border-radius:20px;overflow-y:auto;overscroll-behavior:contain;box-shadow:0 18px 50px rgba(0,0,0,.35);animation:vdUp .3s ease-out}
.vd-verso+.vd-verso{border-top:1px solid #e8efeb;margin-top:2px;padding-top:2px}
@keyframes vdUp{from{transform:translateY(24px)}to{transform:none}}
.vd-top{display:flex;align-items:center;justify-content:space-between;background:linear-gradient(135deg,var(--verde-escuro),var(--verde-med));color:#fff;padding:14px 16px;font-weight:900;font-size:15px;letter-spacing:.3px}
.vd-x{border:0;background:rgba(255,255,255,.18);color:#fff;width:32px;height:32px;border-radius:50%;font-weight:900}
.vd-txt{margin:0;padding:20px 20px 6px;font-family:Georgia,'Times New Roman',serif;font-size:19px;line-height:1.55;color:#1d2b25;position:relative}
.vd-txt:before{content:'“';position:absolute;left:6px;top:2px;font-size:44px;color:var(--dourado);line-height:1}
.vd-ref{padding:0 20px 14px;text-align:right;font-weight:900;color:var(--verde-med);font-size:14.5px}
.vd-acts{display:flex;gap:8px;padding:0 16px}
.vd-b{flex:1;height:42px;border-radius:12px;border:1px solid var(--verde-med);background:#f3faf5;color:var(--verde-escuro);font-weight:800;font-size:13px}
.vd-amem{display:block;width:calc(100% - 32px);margin:10px 16px 0;height:46px;border:0;border-radius:12px;background:var(--dourado);color:#3a2f00;font-weight:900;font-size:15px}
.vd-pe{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 16px 14px;font-size:11px;color:#8a9a92}
.vd-pe button{border:0;background:none;color:#8a9a92;text-decoration:underline;font-size:11.5px;padding:4px}
.bb-bar{display:flex;gap:6px;margin-bottom:12px}
.bb-b{flex:1;height:42px;border-radius:12px;border:1px solid var(--verde-med);background:#fff;color:var(--verde-escuro);font-weight:800;font-size:13.5px;padding:0 10px}
.bb-bar .bb-b:last-child{flex:0 0 52px}
.bb-b.on{background:var(--verde-med);color:#fff}
.bb-page h4{margin:12px 0 8px;font-size:12.5px;color:var(--verde-med);text-transform:uppercase;letter-spacing:.7px}
.bb-livros{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px}
.bb-livros button{min-height:40px;border:1px solid #dfe7e3;background:#f8fbf9;border-radius:10px;font-weight:700;font-size:13px;color:var(--verde-escuro);padding:4px 6px}
.bb-livros button.on{border-color:var(--dourado);background:#fff8dc}
.bb-caps{display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:6px}
.bb-caps button{height:46px;border:1px solid #dfe7e3;background:#f8fbf9;border-radius:10px;font-weight:800;font-size:15px;color:var(--verde-escuro)}
.bb-cap{font-family:Georgia,serif;color:var(--verde-escuro);margin:4px 0 10px;font-size:22px}
.bb-txt{font-family:Georgia,'Times New Roman',serif;line-height:1.65;color:#1d2b25}
.bb-txt p{margin:0 0 8px;padding:2px 4px;border-radius:6px;cursor:pointer}
.bb-txt p.mar{background:#fff3c4}
.bb-txt sup{font-family:system-ui,sans-serif;font-size:.6em;font-weight:900;color:var(--verde-med);margin-right:4px}
.bb-nav{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:14px}
.bb-nav button{height:42px;border-radius:12px;border:1px solid #c9ced6;background:#f4f6f7;font-weight:800;color:var(--verde-escuro);padding:0 12px}
.bb-nav button:disabled{opacity:.4}
.bb-nav span{display:flex;gap:4px}
.bb-q{width:100%;box-sizing:border-box;height:44px;border:1px solid #cfdad4;border-radius:12px;padding:0 12px;font-size:15px}
.bb-res{display:flex;flex-direction:column;gap:6px;margin-top:8px}
.bb-res button{display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;border:1px solid #e3ece7;background:#fff;border-radius:12px;padding:9px 11px}
.bb-res b{color:var(--verde-med);font-size:13px}
.bb-res span{font-size:14px;color:#2a3a33;line-height:1.45}
.bb-dica,.bb-load{font-size:13px;color:#789;text-align:center;margin:12px 0}
.bb-pe{margin-top:16px;padding-top:10px;border-top:1px solid #e9efec;font-size:11.5px;color:#8a9a92;text-align:center;line-height:1.7}
.bb-agora{margin-top:8px;border:1px solid var(--verde-med);background:#f3faf5;color:var(--verde-escuro);border-radius:10px;height:38px;padding:0 14px;font-weight:800;font-size:13px}
.bb-ver{display:block;width:100%;margin:-4px 0 12px;height:38px;border:1px dashed #c9d6cf;background:#fafcfb;border-radius:10px;color:#4b5f56;font-size:13px}
.bb-ver b{color:var(--verde-escuro)}
.bb-ext{display:flex;flex-direction:column;align-items:center;gap:2px;margin:0 0 12px;padding:10px;border-radius:12px;background:var(--verde-med);color:#fff!important;text-decoration:none;font-weight:800;font-size:14px}
.bb-ext small{font-weight:600;font-size:11px;opacity:.85}
.bbv-l{display:flex;flex-direction:column;gap:6px;padding:14px 16px 4px}
.bbv-l button{display:flex;flex-direction:column;align-items:flex-start;text-align:left;border:1px solid #dfe7e3;background:#fff;border-radius:12px;padding:9px 12px}
.bbv-l button.on{border-color:var(--dourado);background:#fff8dc}
.bbv-l b{color:var(--verde-escuro);font-size:15px}
.bbv-l span{font-size:12px;color:#6b8378}
.bbv-n{font-size:11.5px;color:#7a8b84;line-height:1.5;padding:6px 16px 16px;margin:0}
`; document.head.appendChild(st);
})();
