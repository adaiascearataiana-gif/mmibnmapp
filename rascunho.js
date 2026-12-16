/* ============================================================
   v175 — NADA SE PERDE NO SEGUNDO PLANO
   O Android pode encerrar o app quando ele fica minutos em segundo
   plano. Este módulo:
   1) guarda o que você está editando (cifra, letra, hino) a cada
      toque e na hora em que o app sai da tela;
   2) devolve o rascunho (e reabre o editor) quando o app voltar;
   3) impede que o próprio app se recarregue (atualização de versão)
      enquanto há edição, modal aberto, campo em foco ou áudio tocando.
   ============================================================ */
(function(){
  'use strict';
  var KEY='ibnm_rasc_v1', MAXD=20, VALE=14*24*3600*1000;
  var tocado={};          /* ctx -> true: houve digitação nesta sessão */
  var edAtual=null;       /* id da música aberta no editor de cifra */
  var tmr=null;

  function ler(){ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } }
  function gravar(o){
    try{
      var ks=Object.keys(o), agora=Date.now();
      ks.forEach(function(k){ if(!o[k]||agora-(o[k].t||0)>VALE) delete o[k]; });
      ks=Object.keys(o).sort(function(a,b){ return (o[b].t||0)-(o[a].t||0); });
      ks.slice(MAXD).forEach(function(k){ delete o[k]; });
      localStorage.setItem(KEY,JSON.stringify(o));
    }catch(e){}
  }
  function limpa(ctx){ var o=ler(); if(o[ctx]){ delete o[ctx]; gravar(o); } delete tocado[ctx]; }
  function el(id){ return document.getElementById(id); }

  function ctxHino(){
    try{ var r=window.hinoAtual&&window.hinoAtual(); if(r&&r.h) return 'hx|'+(r.harpa||'cc')+'|'+r.h.n; }catch(e){}
    return null;
  }
  function ctxEd(){ return (edAtual && el('edCifra')) ? 'ed|'+edAtual : null; }

  /* ---------- captura ---------- */
  function captura(){
    var o=ler(), mudou=false, agora=Date.now();
    var ce=ctxEd();
    if(ce && tocado[ce]){
      var f={};
      ['edCifra'].forEach(function(i){ if(el(i)) f[i]=el(i).innerHTML; });
      ['edLetra','edTit','edArt','edYt','edTema'].forEach(function(i){ if(el(i)) f[i]=el(i).value; });
      o[ce]={t:agora,open:true,f:f}; mudou=true;
    }
    var ch=el('hxTxt')? ctxHino():null;
    if(ch && tocado[ch]){
      var g={hxTxt:el('hxTxt').value};
      if(el('hccTit')) g.hccTit=el('hccTit').value;
      o[ch]={t:agora,open:true,f:g}; mudou=true;
    }
    /* editor aberto mas já sem digitação nova: só confirma que segue aberto */
    if(mudou) gravar(o);
  }
  function agenda(){ clearTimeout(tmr); tmr=setTimeout(captura,350); }

  document.addEventListener('input',function(ev){
    var t=ev.target; if(!t||!t.id) return;
    if(/^(edCifra|edLetra|edTit|edArt|edYt|edTema)$/.test(t.id)){ var c=ctxEd(); if(c){ tocado[c]=true; agenda(); } }
    else if(t.id==='hxTxt'||t.id==='hccTit'){ var h=ctxHino(); if(h){ tocado[h]=true; agenda(); } }
  },true);

  /* ao sair da tela / fechar: grava na hora; marca se o editor estava aberto */
  function aoSair(){
    try{ captura(); }catch(e){}
    try{
      var o=ler(), ce=ctxEd(), ch=el('hxTxt')?ctxHino():null, mud=false;
      Object.keys(o).forEach(function(k){
        var aberto=(k===ce)||(k===ch);
        if(o[k].open!==aberto){ o[k].open=aberto; mud=true; }
      });
      if(mud) gravar(o);
    }catch(e){}
    try{ if(window.__salvaSess) window.__salvaSess(); }catch(e){}
  }
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden') aoSair(); });
  window.addEventListener('pagehide',aoSair);
  window.addEventListener('beforeunload',aoSair);
  /* rede de segurança: a cada 15 s enquanto há editor aberto */
  setInterval(function(){ if(el('edCifra')||el('hxTxt')) captura(); },15000);

  /* ---------- restaurar: editor de cifra ---------- */
  function aplicaEd(d){
    var f=d.f||{}, n=0;
    if(f.edCifra!=null && el('edCifra') && el('edCifra').innerHTML!==f.edCifra){ el('edCifra').innerHTML=f.edCifra; n++; }
    ['edLetra','edTit','edArt','edYt','edTema'].forEach(function(i){
      if(f[i]!=null && el(i) && el(i).value!==f[i]){ el(i).value=f[i]; n++; }
    });
    try{ if(typeof edInit==='function') edInit(); }catch(e){}
    try{ if(typeof atualizaTom==='function') atualizaTom(); }catch(e){}
    return n;
  }
  function envolve(nome,fn){
    var o=window[nome]; if(typeof o!=='function'||o.__rasc) return;
    var w=fn(o); w.__rasc=1; window[nome]=w;
  }
  /* o editor pode abrir por vários caminhos (inclusive a restauração da tela):
     por isso observamos o DOM em vez de embrulhar a função */
  function idDoEditor(){
    try{ var st=window.__navStack? window.__navStack():[]; var t=st[st.length-1]||''; if(/^ed\|/.test(t)) return t.split('|')[1]; }catch(e){}
    return edAtual;
  }
  var obs=0;
  function vigia(){
    if(obs) return; obs=1;
    var rodando=false;
    function checa(){
      if(rodando) return; rodando=true;
      try{
        var e=el('edCifra');
        if(!e){ return; }
        if(e.dataset.rasc) return;
        e.dataset.rasc='1';
        var id=idDoEditor(); if(!id) return;
        edAtual=id;
        var c='ed|'+id, d=ler()[c];
        if(d && aplicaEd(d)){ tocado[c]=true;
          try{ toast('📝 Rascunho não salvo recuperado. Confira e toque em Salvar.'); }catch(x){} }
      }catch(x){} finally{ rodando=false; }
    }
    try{ new MutationObserver(checa).observe(document.body,{childList:true,subtree:true}); }catch(x){}
    checa();
  }
  if(document.body) vigia(); else document.addEventListener('DOMContentLoaded',vigia);
  envolve('salvarCifra',function(orig){ return async function(id){
    var r=await orig.apply(this,arguments);
    try{ limpa('ed|'+id); }catch(e){}
    return r;
  }; });

  /* ---------- restaurar: editor de hino ---------- */
  envolve('editarHinoTexto',function(orig){ return function(prefill,aviso){
    var c=ctxHino(), d=c?ler()[c]:null;
    if(d && d.f && typeof d.f.hxTxt==='string' && typeof prefill!=='string'){
      var r=orig.call(this,d.f.hxTxt,'📝 Rascunho não salvo recuperado — confira e toque em Salvar.');
      try{ if(d.f.hccTit!=null && el('hccTit')) el('hccTit').value=d.f.hccTit; }catch(e){}
      tocado[c]=true; return r;
    }
    return orig.apply(this,arguments);
  }; });
  envolve('salvarHinoTexto',function(orig){ return async function(){
    var c=ctxHino();
    var r=await orig.apply(this,arguments);
    try{ if(c) limpa(c); }catch(e){}
    return r;
  }; });
  /* "Cancelar" explícito descarta o rascunho; fechar tocando fora ou voltando NÃO */
  document.addEventListener('click',function(ev){
    try{
      var b=ev.target.closest&&ev.target.closest('.modal-acts button'); if(!b||!el('hxTxt')) return;
      if(/cancelar/i.test(b.textContent||'')){ var c=ctxHino(); if(c) limpa(c); }
    }catch(e){}
  },true);

  /* ---------- reabrir o editor depois que o Android matou o app ---------- */
  function reabre(){
    var o=ler(), tent=0;
    var pend=Object.keys(o).filter(function(k){ return o[k].open && Date.now()-o[k].t<24*3600*1000; })
      .sort(function(a,b){ return o[b].t-o[a].t; })[0];
    if(!pend) return;
    var iv=setInterval(function(){
      tent++; if(tent>60){ clearInterval(iv); return; }
      try{
        var sh=el('appShell'); if(!sh||sh.classList.contains('hidden')) return;
        if(typeof usuarioAtual==='function' && !usuarioAtual()) return;
        if(tent<8) return;                      /* dá tempo à restauração da tela */
        clearInterval(iv);
        var p=pend.split('|');
        if(p[0]==='ed'){
          if(!el('edCifra') && typeof window.editorCifra==='function') window.editorCifra(p[1]);
        }else if(p[0]==='hx'){
          if(el('hxTxt')) return;
          var cur=window.hinoAtual&&window.hinoAtual();
          if(!(cur&&cur.h&&String(cur.h.n)===p[2]&&(cur.harpa||'cc')===p[1])){
            if(p[1]==='hr'&&window.harpaAbrir) window.harpaAbrir(+p[2]);
            else if(p[1]==='cc'&&window.cantorAbrir) window.cantorAbrir(+p[2]);
            else return;
          }
          setTimeout(function(){ try{ window.editarHinoTexto(); }catch(e){} },700);
        }
      }catch(e){}
    },500);
  }
  if(document.readyState==='complete') reabre(); else window.addEventListener('load',reabre);

  /* ---------- NUNCA recarregar o app no meio de uma edição ---------- */
  window.__podeRecarregar=function(){
    try{
      if(el('edCifra')||el('hxTxt')) return false;
      if(document.querySelector('.modal-bg.show')) return false;
      var a=document.activeElement;
      if(a && (a.isContentEditable || /^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName))) return false;
      var m=document.querySelectorAll('audio,video');
      for(var i=0;i<m.length;i++){ if(!m[i].paused && !m[i].ended) return false; }
      var o=ler(), agora=Date.now();
      for(var k in tocado){ if(tocado[k] && o[k] && agora-o[k].t<30*60*1000) return false; }
    }catch(e){}
    return true;
  };
})();
