/* ============================================================
   v179 — 🌐 BUSCAR MÚSICA ONLINE (somente ADM)
   Na página Músicas: digite uma palavra-chave (ex.: "Ele é exaltado"),
   toque em "🌐 Buscar online", escolha a música na lista e a letra
   é puxada da internet para o app (nova música ou atualizar a existente).
   Fontes: Vagalume (principal) e lyrics.ovh (reserva).
   ============================================================ */
(function(){
  'use strict';
  var R=[];            /* resultados da última busca */
  var ATUAL=null;      /* música escolhida (para a tela de confirmação) */
  var seq=0;

  function esc2(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function sem(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }

  function buscaJSON(url,ms){
    var ctl=('AbortController' in window)? new AbortController():null;
    var t=setTimeout(function(){ try{ ctl&&ctl.abort(); }catch(e){} },ms||12000);
    return fetch(url,ctl?{signal:ctl.signal}:{}).then(function(r){ clearTimeout(t); if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); },
      function(e){ clearTimeout(t); throw e; });
  }

  /* ---------------- busca de títulos ---------------- */
  function vagalumeBusca(q){
    var u1='https://api.vagalume.com.br/search.artmus?limit=12&q='+encodeURIComponent(q);
    var u2='https://api.vagalume.com.br/search.excerpt?limit=12&q='+encodeURIComponent(q);
    function lista(j){ var d=(j&&j.response&&j.response.docs)||[]; return d.filter(function(x){ return x&&x.title&&x.band; })
      .map(function(x){ return {src:'vagalume',id:x.id,title:x.title,artist:x.band,url:x.url}; }); }
    return Promise.all([buscaJSON(u1).then(lista,function(){ return []; }), buscaJSON(u2).then(lista,function(){ return []; })])
      .then(function(a){ return a[0].concat(a[1]); });
  }
  function ovhBusca(q){
    return buscaJSON('https://api.lyrics.ovh/suggest/'+encodeURIComponent(q)).then(function(j){
      return ((j&&j.data)||[]).map(function(x){ return {src:'ovh',title:x.title,artist:(x.artist&&x.artist.name)||''}; });
    });
  }
  function buscaTodas(q){
    var falhas=0;
    var p=[vagalumeBusca(q).catch(function(){ falhas++; return []; }), ovhBusca(q).catch(function(){ falhas++; return []; })];
    return Promise.all(p).then(function(a){
      var vistos={}, out=[];
      a[0].concat(a[1]).forEach(function(x){ var k=sem(x.title)+'|'+sem(x.artist); if(vistos[k]) return; vistos[k]=1; out.push(x); });
      return {itens:out,falhas:falhas};
    });
  }

  /* ---------------- busca da letra ---------------- */
  function limpaLetra(t){
    t=String(t||'').replace(/\r\n?/g,'\n').replace(/^\s*Paroles de la chanson[^\n]*\n+/i,'').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
    return t;
  }
  function letraVagalume(x){
    var u= x.id? 'https://api.vagalume.com.br/search.php?musid='+encodeURIComponent(x.id)
              : 'https://api.vagalume.com.br/search.php?art='+encodeURIComponent(x.artist)+'&mus='+encodeURIComponent(x.title);
    return buscaJSON(u,15000).then(function(j){ var m=j&&j.mus&&j.mus[0]; if(!m||!m.text) throw new Error('sem letra'); return limpaLetra(m.text); });
  }
  function letraOvh(x){
    return buscaJSON('https://api.lyrics.ovh/v1/'+encodeURIComponent(x.artist)+'/'+encodeURIComponent(x.title),15000)
      .then(function(j){ if(!j||!j.lyrics) throw new Error('sem letra'); return limpaLetra(j.lyrics); });
  }
  function buscaLetra(x){
    var prim= x.src==='vagalume'? letraVagalume : letraOvh;
    var seg = x.src==='vagalume'? letraOvh : letraVagalume;
    return prim(x).catch(function(){ return seg({src:x.src==='vagalume'?'ovh':'vagalume',title:x.title,artist:x.artist}); });
  }

  /* ---------------- telas ---------------- */
  function termoAtual(){ var i=document.getElementById('buscaMusica'); return i? i.value.trim() : ''; }

  window.buscaOnlineAbrir=function(){
    if(typeof ehAdmin==='function' && !ehAdmin()) return;
    var t=termoAtual();
    abrirModal('<h3>🌐 Buscar música online</h3>'+
      '<div class="field"><label>Palavra-chave (título, trecho ou artista)</label>'+
      '<input id="boQ" value="'+esc2(t)+'" placeholder="Ex.: Ele é exaltado" onkeydown="if(event.key===\'Enter\') buscaOnlineIr()"></div>'+
      '<button class="btn btn-primary" style="width:100%" onclick="buscaOnlineIr()">🔎 Buscar na internet</button>'+
      '<div id="boRes" style="margin-top:12px;max-height:50vh;overflow:auto"></div>'+
      '<div class="modal-acts"><button class="btn btn-dark" onclick="fecharModal()">Fechar</button></div>');
    if(t) setTimeout(buscaOnlineIr,50);
  };

  window.buscaOnlineIr=function(){
    var q=(document.getElementById('boQ')||{}).value; q=(q||'').trim();
    var box=document.getElementById('boRes'); if(!box) return;
    if(q.length<2){ box.innerHTML='<div style="color:#a33">Digite pelo menos 2 letras.</div>'; return; }
    if(navigator.onLine===false){ box.innerHTML='<div style="color:#a33">Você está sem internet.</div>'; return; }
    var meu=++seq;
    box.innerHTML='<div style="padding:14px;text-align:center;color:#556">⏳ Procurando "'+esc2(q)+'"…</div>';
    buscaTodas(q).then(function(r){
      if(meu!==seq) return;
      R=r.itens;
      var google='https://www.google.com/search?q='+encodeURIComponent('letra '+q);
      var manual='<div style="margin-top:12px;font-size:13px;color:#556">Não achou? <a href="'+google+'" target="_blank" rel="noopener">Procurar no Google ↗</a> e depois colar a letra em <b>Adicionar música</b>.</div>';
      if(!R.length){
        box.innerHTML='<div style="padding:10px 0;color:#445">'+(r.falhas>=2? '⚠️ Não consegui falar com os sites de letras agora (sem conexão ou site fora do ar). Tente de novo em instantes.' : 'Nenhuma música encontrada para "'+esc2(q)+'". Tente outras palavras (ex.: só o título).')+'</div>'+manual;
        return;
      }
      box.innerHTML=R.map(function(x,i){
        var ja=achaExistente(x.title);
        return '<div class="info-row" style="cursor:pointer;align-items:center;gap:8px" onclick="buscaOnlineEscolher('+i+')">'+
          '<div style="flex:1;min-width:0"><div style="font-weight:800;color:var(--verde-escuro)">'+esc2(x.title)+'</div>'+
          '<div style="font-size:13px;color:#667">'+esc2(x.artist)+(ja?' · <b style="color:#1a7a4c">já está no app</b>':'')+'</div></div>'+
          '<button class="mini-btn" type="button">Puxar letra</button></div>';
      }).join('')+manual;
    });
  };

  function achaExistente(titulo){
    try{ var k=sem(titulo).replace(/^\d+\s+/,''); return (DB.musicas||[]).find(function(m){ return sem(m.titulo).replace(/^\d+\s+/,'')===k; })||null; }catch(e){ return null; }
  }

  window.buscaOnlineEscolher=function(i){
    var x=R[i]; if(!x) return;
    var box=document.getElementById('boRes');
    if(box) box.innerHTML='<div style="padding:18px;text-align:center;color:#556">⏳ Puxando a letra de<br><b>'+esc2(x.title)+'</b>…</div>';
    buscaLetra(x).then(function(txt){
      ATUAL={x:x,letra:txt};
      var ex=achaExistente(x.title);
      var temLetra=ex&&String(ex.letra||'').trim();
      abrirModal('<h3>📝 Conferir letra</h3>'+
        '<div class="field"><label>Título</label><input id="boTit" value="'+esc2(x.title)+'"></div>'+
        '<div class="field"><label>Artista</label><input id="boArt" value="'+esc2(x.artist)+'"></div>'+
        '<div class="field"><label>Letra (pode corrigir antes de salvar)</label><textarea id="boLetra" rows="12" style="width:100%;font-size:15px;line-height:1.5">'+esc2(txt)+'</textarea></div>'+
        (ex? '<div style="font-size:13px;color:#445;margin-bottom:8px">Já existe no app: <b>'+esc2(ex.titulo)+'</b>'+(temLetra?' (já tem letra — será substituída).':' (sem letra ainda).')+'</div>':'')+
        '<div class="modal-acts" style="flex-wrap:wrap">'+
        '<button class="btn btn-dark" onclick="buscaOnlineAbrir()">← Voltar</button>'+
        (ex? '<button class="btn btn-primary" onclick="buscaOnlineSalvar(\''+ex.id+'\')">✅ Colocar em “'+esc2(ex.titulo).slice(0,28)+'”</button>'+
             '<button class="btn btn-dark" onclick="buscaOnlineSalvar(\'\')">➕ Criar outra</button>'
           : '<button class="btn btn-primary" onclick="buscaOnlineSalvar(\'\')">✅ Adicionar ao app</button>')+
        '</div>');
    },function(){
      var q=encodeURIComponent('letra '+x.title+' '+x.artist);
      if(box) box.innerHTML='<div style="padding:10px 0;color:#a33">⚠️ Não consegui puxar a letra de “'+esc2(x.title)+'” agora.</div>'+
        '<button class="mini-btn" onclick="buscaOnlineIr()">← Voltar à lista</button> '+
        '<a class="mini-btn sec" style="display:inline-block;text-decoration:none" href="https://www.google.com/search?q='+q+'" target="_blank" rel="noopener">Procurar no Google ↗</a>';
    });
  };

  window.buscaOnlineSalvar=function(idExistente){
    try{
      var letra=(document.getElementById('boLetra')||{}).value||''; letra=letra.replace(/\r\n?/g,'\n').trim();
      var tit=((document.getElementById('boTit')||{}).value||'').trim(), art=((document.getElementById('boArt')||{}).value||'').trim();
      if(!letra) return toast('A letra está vazia.');
      var m=null;
      if(idExistente){ m=DB.musicas.find(function(y){ return y.id===idExistente; }); if(m){ m.letra=letra; if(!m.artista&&art) m.artista=art; } }
      if(!m){
        if(!tit) return toast('Informe o título.');
        m={id:uid(),titulo:tit,artista:art,cifra:'',letra:letra,youtube:'',audios:[],publicada:false,criado:new Date().toISOString()};
        DB.musicas.push(m);
      }
      saveDB(); fecharModal();
      var semCifra=!String(m.cifra||'').replace(/<[^>]+>/g,'').trim();
      toast((idExistente? '✅ Letra colocada em “'+m.titulo+'”.' : '✅ Música adicionada com a letra!')+(semCifra?' Agora a cifra 🎸':''));
      /* sem cifra: vai direto ao assistente de cifra (link do Cifra Club + "Colar cifra copiada").
         A cifra colada entra no padrão do app: fonte monoespaçada, acordes em negrito e coloridos. */
      abrirMusica(m.id,semCifra?'cifra':'letra');
    }catch(e){ toast('Erro ao salvar a letra.'); }
  };

  /* ---------------- botão na página Músicas (só ADM) ---------------- */
  function liga(){
    if(typeof ROTAS==='undefined' || !ROTAS.musicas || ROTAS.musicas.__bo) return;
    var o=ROTAS.musicas;
    var w=function(){
      var h=o.apply(this,arguments);
      try{
        if(typeof ehAdmin==='function' && ehAdmin() && typeof h==='string' && h.indexOf('id="listaMusicas"')>-1 && h.indexOf('buscaOnlineAbrir')<0){
          h=h.replace('<div id="listaMusicas">','<button class="mini-btn" style="margin:0 0 12px;background:#1b6ca8" onclick="buscaOnlineAbrir()">🌐 Buscar online</button>\n    <div id="listaMusicas">');
        }
      }catch(e){}
      return h;
    };
    w.__bo=1; ROTAS.musicas=w;
  }
  liga();
})();
