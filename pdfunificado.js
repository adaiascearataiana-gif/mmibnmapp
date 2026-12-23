/* ============================================================
   v185 — PDF UNIFICADO: LETRAS + CIFRAS · MUSICAS IBNM
   Músicas → PDF completo / só músicas / seção de hinos.
   Seções, nesta ordem: MÚSICAS (A–Z), CANTOR CRISTÃO, HCC, HARPA CRISTÃ.
   Regra editorial: letra E/OU cifra -> sumário principal; sem ambos -> Anexo,
   preservando ordem alfabética/numerada. Dados e correções vêm do Supabase
   conectado e das bases locais do app. Uso: somente ADM, como os PDFs v183.
   ============================================================ */
(function(){
  'use strict';
  var A4W=210, A4H=297, ML=18, MR=18, MT=22, MB=20;
  var LARG=A4W-ML-MR, TOPO_CONTEUDO=MT+8, FIM_CONTEUDO=A4H-MB;
  var COL_GAP=8, COL_W=(LARG-COL_GAP)/2, COLS_COL=40, ROW_GAP=5, CONT_H=9;
  var VERDE=[15,81,50], VERDE_ESC=[11,61,38], OURO=[232,185,35], CINZA=[110,122,116], TXT=[31,45,39], ACORDE=[168,53,10];
  var FS=8.4, LH=3.9, COLS=80;
  var CORES_SEC={ musicas:[15,81,50], cantor:[26,95,122], hcc:[122,78,26], harpa:[110,40,90] };

  function sem(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  function limpa(s){
    s=String(s==null?'':s).normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/\u00a0/g,' ')
      .replace(/[\u2018\u2019\u201B]/g,"'").replace(/[\u201C\u201D\u201E]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\u2026/g,'...')
      .replace(/\u266F/g,'#').replace(/\u266D/g,'b').replace(/[\u200B-\u200F\uFE0F\u2060]/g,'');
    var o=''; for(var i=0;i<s.length;i++){ var c=s.charCodeAt(i); if(c===10||(c>=32&&c<=126)||(c>=160&&c<=255)) o+=s[i]; else if(c===0x2022) o+='-'; }
    return o;
  }
  function inicial(t){ var k=sem(t).charAt(0).toUpperCase(); return /[A-Z]/.test(k)?k:'#'; }
  function escHtml(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;').replace(/'/g,'&#39;'); }
  function pausa(){ return new Promise(function(ok){ setTimeout(ok,0); }); }
  function colapsaBrancos(out){
    var r=[]; (out||[]).forEach(function(x){ if(x.t==='b'&&r.length&&r[r.length-1].t==='b') return; r.push(x); });
    while(r.length&&r[0].t==='b') r.shift(); while(r.length&&r[r.length-1].t==='b') r.pop(); return r;
  }

  /* Acordes e linhas */
  var RX_ACORDE=/^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|o|\u00b0|\u00ba|\+|-|\d+|[#b]\d*|\([^)]*\))*(?:\/[A-G][#b]?)?$/;
  function ehAcorde(t){ return RX_ACORDE.test(t); }
  function ehLinhaAcordes(l){
    var t=String(l||'').trim(); if(!t) return false;
    try{ if(window.__ehLinhaDeAcordes) return !!window.__ehLinhaDeAcordes(l); }catch(e){}
    var toks=t.split(/\s+/).filter(function(x){ return x && !/^[|\-\u2013x\d]+x?$/i.test(x); }); if(!toks.length) return false;
    return toks.every(function(x){ return ehAcorde(x.replace(/^[(|]+|[)|]+$/g,'')); });
  }
  /* [D]A [A/C#]Ti -> acorde fica acima da sílaba correspondente */
  function inlineParaPar(linha){
    var re=/\[([^\]]*)\]/g,m,lyr='',chr='',ult=0,partes=[],s=String(linha||'');
    while((m=re.exec(s))){
      var tx=s.slice(ult,m.index); ult=m.index+m[0].length;
      if(ehAcorde(m[1].trim())){ partes.push({tx:tx}); partes.push({ac:m[1].trim()}); }
      else partes.push({tx:tx+'['+m[1]+']'});
    }
    partes.push({tx:s.slice(ult)});
    var achou=false;
    partes.forEach(function(p){
      if(p.tx!=null){ lyr+=p.tx; while(chr.length<lyr.length) chr+=' '; }
      else { achou=true; if(chr.length&&chr.charAt(chr.length-1)!==' ') chr+=' '; while(chr.length<lyr.length) chr+=' '; var at=chr.length; chr+=p.ac; while(lyr.length<at) lyr+=' '; }
    });
    if(!achou) return {c:'',l:s};
    var n=Math.max(chr.length,lyr.length); while(chr.length<n) chr+=' '; while(lyr.length<n) lyr+=' ';
    return {c:chr.replace(/\s+$/,''),l:lyr.replace(/\s+$/,'')};
  }
  function quebraPar(c,l,maxCols){
    var limite=maxCols||COLS,out=[]; c=c||''; l=l||''; var n=Math.max(c.length,l.length); while(c.length<n)c+=' '; while(l.length<n)l+=' ';
    while(n>limite){
      var b=limite,sp=l.lastIndexOf(' ',limite); if(sp>limite*.55)b=sp+1;
      while(b>1&&c.charAt(b-1)!==' '&&c.charAt(b)!==' '&&c.charAt(b)!=='')b--; if(b<2)b=limite;
      var c1=c.slice(0,b).replace(/\s+$/,''),l1=l.slice(0,b).replace(/\s+$/,'');
      if(c1.trim())out.push({t:'c',s:c1}); if(l1.trim()||!c1.trim())out.push({t:'l',s:l1});
      c=c.slice(b);l=l.slice(b);var ec=c.trim()?(c.match(/^\s*/)||[''])[0].length:1e9,el=l.trim()?(l.match(/^\s*/)||[''])[0].length:1e9,k=Math.min(ec,el);if(k>1e8)k=0;c=c.slice(k);l=l.slice(k);
      n=Math.max(c.length,l.length);while(c.length<n)c+=' ';while(l.length<n)l+=' ';
    }
    if(c.trim())out.push({t:'c',s:c.replace(/\s+$/,'')}); if(l.trim()||!c.trim())out.push({t:'l',s:l.replace(/\s+$/,'')}); return out;
  }
  function quebraSimples(s,tipo,maxCols){
    var limite=maxCols||COLS,out=[];s=String(s||'');if(s.length<=limite)return [{t:tipo,s:s.replace(/\s+$/,'')}];
    while(s.length>limite){var b=s.lastIndexOf(' ',limite);if(b<limite*.5)b=limite;out.push({t:tipo,s:s.slice(0,b).replace(/\s+$/,'')});s=s.slice(b).replace(/^\s+/,'    ');if(!s.trim())return out;}
    out.push({t:tipo,s:s.replace(/\s+$/,'')});return out;
  }
  function textoParaLinhas(txt){
    var L=limpa(txt).replace(/[ \t]+$/gm,'').split('\n'),out=[];
    for(var i=0;i<L.length;i++){
      var l=L[i]; if(!l.trim()){out.push({t:'b',s:''});continue;}
      if(/^\s*\[[^\]]+\]\s*$/.test(l)&&!ehAcorde(l.trim().slice(1,-1).trim())){out.push({t:'lab',s:l.trim().slice(1,-1).trim().toUpperCase()});continue;}
      if(/\[[^\]]*\]/.test(l)&&(l.match(/\[([^\]]*)\]/g)||[]).some(function(x){return ehAcorde(x.slice(1,-1).trim());})){
        var p=inlineParaPar(l);quebraPar(p.c,p.l).forEach(function(x){out.push(x);});continue;
      }
      if(ehLinhaAcordes(l)){
        var nx=L[i+1];if(nx!=null&&nx.trim()&&!ehLinhaAcordes(nx)&&!/^\s*\[[^\]]+\]\s*$/.test(nx)){quebraPar(l.replace(/\s+$/,''),nx.replace(/\s+$/,'')).forEach(function(x){out.push(x);});i++;continue;}
        quebraSimples(l,'c').forEach(function(x){out.push(x);});continue;
      }
      quebraSimples(l,'l').forEach(function(x){out.push(x);});
    }
    return colapsaBrancos(out);
  }
  function htmlParaTexto(h){
    var s=String(h||'').replace(/<\s*br\s*\/?>/gi,'\n').replace(/<\/(div|p|li|h[1-6]|tr|section)>/gi,'\n').replace(/<[^>]+>/g,'');
    return s.replace(/&nbsp;|&#160;/gi,' ').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&amp;/gi,'&')
      .replace(/&#(\d+);/g,function(_,n){return String.fromCharCode(+n);}).replace(/&#x([0-9a-f]+);/gi,function(_,n){return String.fromCharCode(parseInt(n,16));});
  }
  function letraParaLinhas(txt){
    var s=limpa(htmlParaTexto(txt)).replace(/[ \t]+$/gm,''); if(!s.trim())return [];
    var out=[];s.split('\n').forEach(function(l){
      if(!l.trim()){out.push({t:'b',s:''});return;}
      if(/^\s*\[[^\]]+\]\s*$/.test(l)){out.push({t:'lab',s:l.trim().slice(1,-1).trim().toUpperCase()});return;}
      quebraSimples(l.replace(/\s+$/,''),'l').forEach(function(x){out.push(x);});
    });return colapsaBrancos(out);
  }
  function temLinha(rows,t){return (rows||[]).some(function(x){return x.t===t&&String(x.s||'').trim();});}
  function textoVisivel(rows){return (rows||[]).filter(function(x){return x.t==='l'&&String(x.s||'').trim();}).map(function(x){return x.s.trim();}).join(' ');}
  function palavrasNormalizadas(s){return sem(s).split(/\s+/).filter(Boolean);}
  function similaridade(a,b){
    var A=palavrasNormalizadas(a),B=palavrasNormalizadas(b);if(!A.length||!B.length)return 0;
    var sa={},sb={},inter=0;A.forEach(function(x){sa[x]=1;});B.forEach(function(x){sb[x]=1;});Object.keys(sa).forEach(function(x){if(sb[x])inter++;});
    return inter/Math.max(Object.keys(sa).length,Object.keys(sb).length);
  }
  function extraiLetra(rows){return colapsaBrancos((rows||[]).filter(function(x){return x.t==='l'||x.t==='lab'||x.t==='b';}).map(function(x){return {t:x.t,s:x.s||''};}));}
  function reflowRows(rows,limite){
    var out=[];for(var i=0;i<(rows||[]).length;i++){
      var r=rows[i],nx=rows[i+1];
      if(r.t==='c'&&nx&&nx.t==='l'){quebraPar(r.s||'',nx.s||'',limite).forEach(function(x){out.push(x);});i++;}
      else if(r.t==='c'||r.t==='l')quebraSimples(r.s||'',r.t,limite).forEach(function(x){out.push(x);});
      else out.push({t:r.t,s:r.s||''});
    }
    return colapsaBrancos(out);
  }
  function musicaParaLinhas(m){
    var cifraTxt=htmlParaTexto(m&&m.cifra||''),letraTxt=htmlParaTexto(m&&m.letra||'');
    var cifraRows=textoParaLinhas(cifraTxt),letraRows=letraParaLinhas(letraTxt),embedded=extraiLetra(cifraRows);
    var temCifra=temLinha(cifraRows,'c'),temLetra=temLinha(letraRows,'l')||temLinha(embedded,'l');
    var score=temCifra?cifraRows:(temLinha(letraRows,'l')?letraRows:cifraRows);
    var letra=temLinha(letraRows,'l')?letraRows:embedded;
    return {linhas:colapsaBrancos(score),letraLinhas:letra,temLetra:temLetra,temCifra:temCifra};
  }
  function hinoParaLinhas(h,ed){
    if(ed&&typeof ed.__texto==='string'&&ed.__texto.trim()){
      var lt=textoParaLinhas(ed.__texto);return {linhas:lt,letraLinhas:extraiLetra(lt),temCifra:temLinha(lt,'c'),temLetra:temLinha(lt,'l')};
    }
    var out=[],numEstrofe=0,temCifra=false;
    (h.partes||[]).forEach(function(p,pi){
      var tipo=String(p.tipo||'estrofe').toLowerCase(),rot;
      if(tipo==='coro'||tipo==='refrao'||tipo==='refrão')rot='CORO';else if(tipo==='estrofe'||tipo==='verso'){numEstrofe++;rot=numEstrofe+'. ESTROFE';}else rot=tipo.toUpperCase();
      if(out.length)out.push({t:'b',s:''});out.push({t:'lab',s:rot});
      (p.linhas||[]).forEach(function(raw,li){var k=pi+'-'+li,v=(ed&&Object.prototype.hasOwnProperty.call(ed,k))?ed[k]:raw;v=limpa(v);var par=inlineParaPar(v);
        if(par.c){temCifra=true;quebraPar(par.c,par.l).forEach(function(x){out.push(x);});}
        else quebraSimples(par.l.replace(/\s+$/,''),'l').forEach(function(x){out.push(x);});
      });
    });
    out=colapsaBrancos(out);return {linhas:out,letraLinhas:extraiLetra(out),temCifra:temCifra,temLetra:temLinha(out,'l')};
  }

  /* Leitura dos dados, respeitando as correções já publicadas */
  function carregaScript(src,teste){return new Promise(function(ok,err){if(teste())return ok();var s=document.createElement('script');s.src=src;s.onload=function(){teste()?ok():err(new Error('lib'));};s.onerror=function(){err(new Error('falha ao baixar '+src.split('/').pop()+' (precisa de internet)'));};document.head.appendChild(s);});}
  function logoDataURL(){return fetch('icon-512.png').then(function(r){return r.blob();}).then(function(b){return new Promise(function(ok){var f=new FileReader();f.onload=function(){ok(f.result);};f.readAsDataURL(b);});}).catch(function(){return null;});}
  async function todasMusicas(prog){
    var todas=[],de=0,passo=1000;
    for(;;){var r=await sb.from('musicas').select('id,titulo,artista,letra,cifra').order('titulo',{ascending:true}).range(de,de+passo-1);if(r.error)throw r.error;var d=r.data||[];todas=todas.concat(d);prog('Músicas: '+todas.length);if(d.length<passo)break;de+=passo;}
    return todas;
  }
  async function tabela(nome,cols){var r=await sb.from(nome).select(cols);if(r.error)throw r.error;return r.data||[];}
  function lsJSON(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}}
  async function coletar(prog,modo){
    modo=modo||'tudo';var avisos=[],secoes=[],incluiMus=modo!=='hinos',incluiHinos=modo!=='musicas',mus=[];
    if(incluiMus){
      try{mus=await todasMusicas(prog);}catch(e){avisos.push('Músicas: usei as do aparelho ('+(e.message||e)+')');mus=((window.DB&&DB.musicas)||[]).slice();}
      try{var ids={};mus.forEach(function(m){ids[m.id]=1;});((window.DB&&DB.musicas)||[]).forEach(function(m){if(m&&m.id&&!ids[m.id])mus.push(m);});}catch(e){}
    }
    var edC={},edH={},hccRows={};
    if(incluiHinos){
      prog('Buscando correções dos hinos…');
      try{(await tabela('cantor_edits','num,linhas')).forEach(function(r){if(r.linhas&&typeof r.linhas==='object')edC[+r.num]=r.linhas;});}catch(e){edC=lsJSON('ibnm_cc_ed')||{};avisos.push('Correções do Cantor: usei as do aparelho');}
      try{(await tabela('harpa_edits','num,linhas')).forEach(function(r){if(r.linhas&&typeof r.linhas==='object')edH[+r.num]=r.linhas;});}catch(e){edH=lsJSON('ibnm_hr_ed')||{};avisos.push('Correções da Harpa: usei as do aparelho');}
      try{(await tabela('hcc_hinos','*')).forEach(function(r){hccRows[+r.num]=r;});}catch(e){hccRows=lsJSON('ibnm_hcc')||{};avisos.push('HCC: usei o do aparelho');}
      if(!window.HINOS)await carregaScript('hinos.js',function(){return !!window.HINOS;});
      if(!window.HARPA)await carregaScript('harpa_data.js',function(){return !!window.HARPA;});
    }
    var ordA=function(a,b){return a.ord<b.ord?-1:a.ord>b.ord?1:0;};
    if(incluiMus){
      var cm=[],sm=[];
      mus.forEach(function(m){if(!m||!String(m.titulo||'').trim())return;var r=musicaParaLinhas(m),it={id:'m'+m.id,titulo:limpa(m.titulo).replace(/\s+/g,' ').trim(),sub:m.artista?limpa(m.artista).replace(/\s+/g,' ').trim():'',linhas:r.linhas,letraLinhas:r.letraLinhas,temLetra:r.temLetra,temCifra:r.temCifra,ord:sem(m.titulo)};
        (it.temLetra||it.temCifra?cm:sm).push(it);});
      cm.sort(ordA);sm.sort(ordA);secoes.push({chave:'musicas',nome:'MÚSICAS',tipo:'alfa',com:cm,sem:sm});
    }
    if(incluiHinos){
      var cc=[],sc=[];(window.HINOS||[]).slice().sort(function(a,b){return a.n-b.n;}).forEach(function(h){var r=hinoParaLinhas(h,edC[h.n]),it={id:'c'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:[h.tom?'Tom: '+h.tom:'',h.ritmo||''].filter(Boolean).join('   -   '),cred:(h.creditos||[]).map(limpa),linhas:r.linhas,letraLinhas:r.letraLinhas,temLetra:r.temLetra,temCifra:r.temCifra};(it.temLetra||it.temCifra?cc:sc).push(it);});
      secoes.push({chave:'cantor',nome:'CANTOR CRISTÃO',tipo:'num',com:cc,sem:sc});
      var ch=[],sh=[],titulos={};try{if(window.hccTodos)window.hccTodos().forEach(function(h){titulos[h.n]=h;});}catch(e){}
      var ns={};Object.keys(titulos).forEach(function(n){ns[n]=1;});Object.keys(hccRows).forEach(function(n){ns[n]=1;});
      Object.keys(ns).map(Number).sort(function(a,b){return a-b;}).forEach(function(n){var r=hccRows[n]||{},t0=titulos[n]||{},ln=textoParaLinhas(r.texto||''),temC=temLinha(ln,'c'),temL=temLinha(ln,'l'),tom=r.tom||'';
        if(!tom&&r.texto){try{tom=(window.detectarTom&&window.detectarTom(r.texto))||'';}catch(e){}}
        var it={id:'h'+n,num:n,titulo:limpa(r.titulo||t0.titulo||('Hino '+n)).trim(),sub:tom?'Tom: '+tom:'',linhas:ln,letraLinhas:extraiLetra(ln),temLetra:temL,temCifra:temC};(temL||temC?ch:sh).push(it);});
      secoes.push({chave:'hcc',nome:'HCC',nomeLongo:'HINÁRIO PARA O CULTO CRISTÃO (HCC)',tipo:'num',com:ch,sem:sh});
      var ch2=[],sh2=[];(window.HARPA||[]).slice().sort(function(a,b){return a.n-b.n;}).forEach(function(h){var r=hinoParaLinhas(h,edH[h.n]),it={id:'r'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:h.tom?'Tom: '+h.tom:'',linhas:r.linhas,letraLinhas:r.letraLinhas,temLetra:r.temLetra,temCifra:r.temCifra};(it.temLetra||it.temCifra?ch2:sh2).push(it);});
      secoes.push({chave:'harpa',nome:'HARPA CRISTÃ',tipo:'num',com:ch2,sem:sh2});
    }
    return {secoes:secoes,avisos:avisos,modo:modo};
  }

  /* Sumários em 2 colunas (numéricos/anexo) ou 3 (músicas A–Z). */
  var LH_TOC=6.0, LETRA_H=9, CAB_SECAO_H=10, VAZIO_H=18;
  var TOC_TOP=MT+8, TOC_GAP=6, ALT_TOC=FIM_CONTEUDO-TOC_TOP;
  var TOC_COLS_ALPHA=3, TOC_COLS_NUM=2, CORPO_H=FIM_CONTEUDO-TOPO_CONTEUDO;
  function alturaItemToc(it){return it.tipo==='letra'?LETRA_H:it.tipo==='secao'?CAB_SECAO_H:it.tipo==='vazio'?VAZIO_H:it.tocSub?10:LH_TOC;}
  function paginaToc(itens,numCols){
    var n=Math.max(1,numCols||TOC_COLS_NUM),pages=[],cols=[],col=0,used=0,current;
    function novaLinhaColunas(){cols=[];for(var j=0;j<n;j++)cols.push([]);col=0;used=0;current=cols[0];}
    function fechaPagina(){if(cols.some(function(c){return c.length;}))pages.push({cols:cols});novaLinhaColunas();}
    function proximaColuna(){if(col<n-1){col++;used=0;current=cols[col];}else fechaPagina();}
    novaLinhaColunas();
    for(var i=0;i<itens.length;i++){
      var it=itens[i],h=alturaItemToc(it),nh=0;
      if((it.tipo==='letra'||it.tipo==='secao')&&itens[i+1])nh=alturaItemToc(itens[i+1]);
      if(current.length&&nh&&used+h+nh>ALT_TOC)proximaColuna();
      if(current.length&&used+h>ALT_TOC)proximaColuna();
      current.push(it);used+=h;
    }
    if(cols.some(function(c){return c.length;}))pages.push({cols:cols});return pages;
  }
  function itensToc(lista,tipo){var out=[],ult='';lista.forEach(function(m){if(tipo==='alfa'){var l=inicial(m.titulo);if(l!==ult){ult=l;out.push({tipo:'letra',l:l});}}out.push({tipo:'m',m:m,tocSub:tipo==='alfa'&&!!m.sub});});return out;}
  function itensAnexo(secoes){
    var out=[];secoes.forEach(function(s){if(!s.sem.length)return;out.push({tipo:'secao',sec:s});
      if(s.tipo==='alfa'){var ult='';s.sem.forEach(function(m){var l=inicial(m.titulo);if(l!==ult){ult=l;out.push({tipo:'letra',l:l,cor:CORES_SEC[s.chave]});}out.push({tipo:'m',m:m,sec:s});});}
      else s.sem.slice().sort(function(a,b){return a.num-b.num;}).forEach(function(m){out.push({tipo:'m',m:m,sec:s});});
    });return out;
  }
  function alturaLinha(l){return l.t==='lab'?LH+0.7:l.t==='b'?2.2:LH;}
  function alturaLinhas(ls){return (ls||[]).reduce(function(a,l){return a+alturaLinha(l);},0);}
  function alturaCab(m){var n=(m.cred||[]).length;return 12+(m.sub?4.2:0)+(n?1+(n-1)*3.4:0);}
  var ALT_LETRA=13.5;
  function reflowItem(m){
    var score=reflowRows(m.linhas||[],COLS_COL),letter=reflowRows(m.letraLinhas||[],COLS_COL);
    if(!letter.length&&m.temLetra)letter=extraiLetra(m.linhas||[]);
    var hasPair=!!(m.temCifra&&m.temLetra&&temLinha(letter,'l'));
    return {m:m,score:score,letter:letter,scoreHead:alturaCab(m),letterHead:ALT_LETRA,
      scoreH:alturaCab(m)+alturaLinhas(score),letterH:ALT_LETRA+alturaLinhas(letter),hasPair:hasPair};
  }
  /* Fluxo vertical numa coluna; ao terminar a primeira, continua na segunda e então na página seguinte. */
  function planejaFluxo(rows,startPage,startCol,headH){
    var chunks=[],page=startPage,col=startCol,first=true,hh=headH,y=TOPO_CONTEUDO+hh;
    var chunk={page:page,col:col,first:first,headH:hh,rows:[]};
    (rows||[]).forEach(function(r){var h=alturaLinha(r);
      if(y+h>FIM_CONTEUDO){chunks.push(chunk);col++;if(col>1){page++;col=0;}first=false;hh=CONT_H;y=TOPO_CONTEUDO+hh;chunk={page:page,col:col,first:first,headH:hh,rows:[]};}
      chunk.rows.push(r);y+=h;
    });
    chunks.push(chunk);return {chunks:chunks,endPage:page,endCol:col,endY:y};
  }
  function layoutSecao(lista){
    var rel={},ops=[],page=1,y0=TOPO_CONTEUDO,y1=TOPO_CONTEUDO,used=false,last=0;
    function novaPagina(){page++;y0=y1=TOPO_CONTEUDO;used=false;}
    function mark(id){rel[id]=page;last=Math.max(last,page);}
    lista.forEach(function(m){
      var it=reflowItem(m),has=it.hasPair;
      if(has&&it.scoreH<=CORPO_H){
        if(it.letterH<=CORPO_H){
          var y=Math.max(y0,y1),h=Math.max(it.scoreH,it.letterH);if(y+h>FIM_CONTEUDO){novaPagina();y=TOPO_CONTEUDO;}
          mark(m.id);ops.push({tipo:'par',page:page,y:y,item:it});y0=y1=y+h+ROW_GAP;used=true;return;
        }
        if(used)novaPagina();mark(m.id);
        var lf=planejaFluxo(it.letter,page,1,it.letterHead);
        ops.push({tipo:'par_letra_longa',page:page,y:TOPO_CONTEUDO,item:it,letraFlow:lf});
        last=Math.max(last,lf.endPage);page=lf.endPage+1;y0=y1=TOPO_CONTEUDO;used=false;return;
      }
      if(has){
        if(used)novaPagina();mark(m.id);
        var sf=planejaFluxo(it.score,page,0,it.scoreHead),lf2=planejaFluxo(it.letter,sf.endPage+1,0,it.letterHead);
        ops.push({tipo:'par_longo',page:page,item:it,cifraFlow:sf,letraFlow:lf2});
        last=Math.max(last,lf2.endPage);page=lf2.endPage+1;y0=y1=TOPO_CONTEUDO;used=false;return;
      }
      var somenteLetra=!!(m.temLetra&&!m.temCifra),rows=somenteLetra&&it.letter.length?it.letter:it.score;
      var head=somenteLetra?it.letterHead:it.scoreHead,hSolo=head+alturaLinhas(rows);
      if(hSolo<=CORPO_H){
        var col=y0<=y1?0:1,ySolo=col===0?y0:y1;
        if(ySolo+hSolo>FIM_CONTEUDO){var outra=1-col,yOutra=outra===0?y0:y1;if(yOutra+hSolo<=FIM_CONTEUDO){col=outra;ySolo=yOutra;}else{if(used)novaPagina();col=0;ySolo=TOPO_CONTEUDO;}}
        mark(m.id);ops.push({tipo:'solo',page:page,col:col,y:ySolo,item:it,rows:rows,head:head,somenteLetra:somenteLetra});
        if(col===0)y0=ySolo+hSolo+ROW_GAP;else y1=ySolo+hSolo+ROW_GAP;used=true;return;
      }
      if(used)novaPagina();mark(m.id);var fl=planejaFluxo(rows,page,0,head);
      ops.push({tipo:'solo_longo',page:page,item:it,flow:fl,rows:rows,head:head,somenteLetra:somenteLetra});
      last=Math.max(last,fl.endPage);page=fl.endPage+1;y0=y1=TOPO_CONTEUDO;used=false;
    });
    return {rel:rel,total:last,ops:ops};
  }
  function statusItem(m){return m.temLetra&&m.temCifra?'LETRA + CIFRA':m.temLetra?'SÓ LETRA':'SÓ CIFRA';}

  /* Desenho do PDF */
  async function monta(dados,logo,prog,modo){
    modo=modo||dados.modo||'tudo';var JS=window.jspdf.jsPDF,secoes=dados.secoes,hoje=new Date();
    var dataTxt=('0'+hoje.getDate()).slice(-2)+'/'+('0'+(hoje.getMonth()+1)).slice(-2)+'/'+hoje.getFullYear();
    var totalCom=0,totalSem=0,totalAmbos=0,totalLetra=0,totalCifra=0;
    secoes.forEach(function(s){totalCom+=s.com.length;totalSem+=s.sem.length;s.com.forEach(function(m){if(m.temLetra&&m.temCifra)totalAmbos++;else if(m.temLetra)totalLetra++;else if(m.temCifra)totalCifra++;});
      var ncols=s.tipo==='alfa'?TOC_COLS_ALPHA:TOC_COLS_NUM;s.pgToc=paginaToc(itensToc(s.com,s.tipo),ncols);if(!s.pgToc.length)s.pgToc=paginaToc([{tipo:'vazio',sec:s}],ncols);s.lay=layoutSecao(s.com);});
    var listaAnexo=itensAnexo(secoes),pgAnexo=paginaToc(listaAnexo,TOC_COLS_NUM);
    var p=2;secoes.forEach(function(s){s.pTocIni=p+1;p+=s.pgToc.length;});
    var pAnexoIni=pgAnexo.length?p+1:null;p+=pgAnexo.length;
    secoes.forEach(function(s){s.pConteudo=s.lay.total?p+1:null;p+=s.lay.total;});
    var planoTotal=p;
    var doc=new JS({unit:'mm',format:'a4',compress:true});
    doc.setProperties({title:'MUSICAS IBNM — Letras e cifras',author:'Ministério de Música IBNM',subject:'Músicas, Cantor Cristão, HCC e Harpa Cristã'});
    var pagSec={};
    function cabecalho(titulo,cor){doc.setFillColor(cor[0],cor[1],cor[2]);doc.rect(0,0,A4W,22,'F');doc.setFillColor(OURO[0],OURO[1],OURO[2]);doc.rect(0,22,A4W,1.6,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text(limpa(titulo),ML,14.5);}
    function nova(sec){doc.addPage();var n=doc.getNumberOfPages();pagSec[n]=sec||'';return n;}
    function rodape(){var n=doc.getNumberOfPages();for(var q=2;q<=n;q++){doc.setPage(q);doc.setFont('helvetica','normal');doc.setFontSize(8.3);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.setDrawColor(210,220,214);doc.setLineWidth(.2);doc.line(ML,A4H-14,A4W-MR,A4H-14);doc.text('MUSICAS IBNM'+(pagSec[q]?'  -  '+limpa(pagSec[q]):''),ML,A4H-9.5);doc.text(String(q),A4W-MR,A4H-9.5,{align:'right'});}}

    /* Capa — o título permanece separado exatamente como solicitado */
    doc.setFillColor(VERDE_ESC[0],VERDE_ESC[1],VERDE_ESC[2]);doc.rect(0,0,A4W,A4H,'F');doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(1.2);doc.rect(10,10,A4W-20,A4H-20);doc.setLineWidth(.35);doc.rect(13,13,A4W-26,A4H-26);
    if(logo){try{doc.addImage(logo,'PNG',(A4W-100)/2,38,100,100);}catch(e){}}
    doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(42);doc.text('MUSICAS',A4W/2,168,{align:'center'});
    doc.setTextColor(OURO[0],OURO[1],OURO[2]);doc.setFontSize(54);doc.text('IBNM',A4W/2,190,{align:'center'});
    doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(.8);doc.line(A4W/2-30,200,A4W/2+30,200);
    doc.setTextColor(255,255,255);doc.setFont('helvetica','normal');doc.setFontSize(14);doc.text('Ministério de Música IBNM',A4W/2,212,{align:'center'});
    doc.setFontSize(10.5);doc.setTextColor(200,220,208);doc.text(secoes.map(function(s){return s.nome;}).join('  ·  '),A4W/2,224,{align:'center'});
    doc.setFontSize(9.5);doc.text(totalCom+' no sumário principal  ·  '+totalSem+' no anexo',A4W/2,232,{align:'center'});doc.text('Gerado em '+dataTxt,A4W/2,239,{align:'center'});

    /* Sumário geral */
    nova('');cabecalho('SUMÁRIO GERAL',VERDE);var y=MT+14;
    secoes.forEach(function(s){var cor=CORES_SEC[s.chave];doc.setFillColor(cor[0],cor[1],cor[2]);doc.roundedRect(ML,y,LARG,34,2,2,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(14);doc.text(limpa(s.nomeLongo||s.nome),ML+6,y+9.5);
      doc.setFont('helvetica','normal');doc.setFontSize(9.3);doc.text(s.com.length+' no sumário principal  ·  '+s.sem.length+' no anexo',ML+6,y+17);
      doc.setFontSize(8.8);var linha='Sumário: pág. '+s.pTocIni+(s.pConteudo?'   ·   Conteúdo: pág. '+s.pConteudo:'   ·   Sem letra/cifra cadastrado');
      if(s.sem.length&&pAnexoIni)linha+='   ·   Anexo: pág. '+pAnexoIni;doc.text(limpa(linha),ML+6,y+25);
      try{doc.link(ML,y,LARG,34,{pageNumber:s.pTocIni});}catch(e){}y+=40;});
    doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.setFont('helvetica','italic');doc.setFontSize(9);doc.text('Padrão: letra e/ou cifra no sumário principal; sem os dois, no Anexo.',ML,Math.min(y+1,A4H-MB-3));pagSec[2]='';

    /* Sumários principais */
    function textoAjustado(txt,maxW,font,style,size){
      doc.setFont(font,style);doc.setFontSize(size);var t=limpa(txt||'');if(doc.getTextWidth(t)<=maxW)return t;
      while(t.length>3&&doc.getTextWidth(t+'...')>maxW)t=t.slice(0,-1);return t.replace(/\s+$/,'')+'...';
    }
    function desenhaToc(paginas,titulo,s){
      var cor=CORES_SEC[s.chave],numeric=s.tipo==='num';
      paginas.forEach(function(pg,pi){
        nova(s.nome);cabecalho(titulo+(paginas.length>1?'  ('+(pi+1)+'/'+paginas.length+')':''),cor);
        var cols=pg.cols||[],n=cols.length||1,cw=(LARG-TOC_GAP*(n-1))/n;
        cols.forEach(function(lista,ci){var x=ML+ci*(cw+TOC_GAP),yy=TOC_TOP;
          lista.forEach(function(it){var h=alturaItemToc(it);
            if(it.tipo==='letra'){
              doc.setFillColor(234,244,238);doc.rect(x,yy,cw,8,'F');doc.setFillColor(cor[0],cor[1],cor[2]);doc.rect(x,yy,1.6,8,'F');
              doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFont('helvetica','bold');doc.setFontSize(10.5);doc.text(it.l,x+5,yy+5.7);yy+=h;return;
            }
            if(it.tipo==='vazio'){
              doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.setFont('helvetica','italic');doc.setFontSize(8.5);
              doc.text(textoAjustado('Nenhum registro com letra ou cifra nesta seção.',cw-6,'helvetica','italic',8.5),x+3,yy+5);
              if(pAnexoIni)doc.text(textoAjustado('Consulte o Anexo na página '+pAnexoIni+'.',cw-6,'helvetica','italic',8.5),x+3,yy+11);yy+=h;return;
            }
            var m=it.m,x0=x+(numeric?13:3),right=x+cw-2,target=s.pConteudo&&s.lay.rel[m.id]?s.pConteudo-1+s.lay.rel[m.id]:null;
            var pn=target?String(target):'',size=numeric?8.8:8.4,base=yy+(it.tocSub?3.2:4.3),reserve=pn?11:2;
            if(numeric){doc.setFont('helvetica','bold');doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFontSize(8.8);doc.text(String(m.num),x+9,yy+4.3,{align:'right'});}
            doc.setFont('helvetica','normal');doc.setFontSize(size);var maxW=Math.max(8,right-x0-reserve);
            var title=textoAjustado(m.titulo,maxW,'helvetica','normal',size);doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.text(title,x0,base);
            var wTitle=doc.getTextWidth(title);
            if(pn){
              doc.setFont('helvetica','bold');doc.setFontSize(8.4);var pnW=doc.getTextWidth(pn),pageLeft=right-pnW;
              doc.setFont('helvetica','normal');doc.setFontSize(6.7);doc.setTextColor(150,160,155);var dx=x0+wTitle+1.2,dots=Math.max(0,Math.min(42,Math.floor((pageLeft-dx-1)/doc.getTextWidth('.'))));if(dots)doc.text(new Array(dots+1).join('.'),dx,base);
              doc.setFont('helvetica','bold');doc.setFontSize(8.4);doc.setTextColor(cor[0],cor[1],cor[2]);doc.text(pn,right,base,{align:'right'});
              try{doc.link(x,yy,cw,h,{pageNumber:target});}catch(e){}
            }
            if(it.tocSub&&m.sub){doc.setFont('helvetica','italic');doc.setFontSize(7.1);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.text(textoAjustado(m.sub,cw-6,'helvetica','italic',7.1),x0,yy+7.2);}
            yy+=h;
          });
        });
      });
    }
    var raizSec={};try{doc.outline.add(null,'Capa',{pageNumber:1});doc.outline.add(null,'Sumário geral',{pageNumber:2});}catch(e){}
    secoes.forEach(function(s){try{raizSec[s.chave]=doc.outline.add(null,limpa(s.nome),{pageNumber:s.pTocIni});}catch(e){}desenhaToc(s.pgToc,s.nome+' — SUMÁRIO',s);});

    /* Sumário do Anexo: itens sem letra e sem cifra, em 2 colunas. */
    if(pgAnexo.length){
      pgAnexo.forEach(function(pg,pi){
        nova('ANEXO');cabecalho('ANEXO — SEM LETRA E SEM CIFRA'+(pgAnexo.length>1?'  ('+(pi+1)+'/'+pgAnexo.length+')':''),[98,105,102]);
        var cols=pg.cols||[],n=cols.length||TOC_COLS_NUM,cw=(LARG-TOC_GAP*(n-1))/n;
        cols.forEach(function(lista,ci){var x=ML+ci*(cw+TOC_GAP),yy=TOC_TOP;
          lista.forEach(function(it){var h=alturaItemToc(it);
            if(it.tipo==='secao'){
              var sc=CORES_SEC[it.sec.chave];doc.setFillColor(sc[0],sc[1],sc[2]);doc.roundedRect(x,yy,cw,8,1.2,1.2,'F');
              doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(8.6);doc.text(textoAjustado(it.sec.nomeLongo||it.sec.nome,cw-8,'helvetica','bold',8.6),x+4,yy+5.7);yy+=h;return;
            }
            if(it.tipo==='letra'){
              var cc=it.cor||VERDE;doc.setFillColor(241,243,241);doc.rect(x+2,yy,cw-2,7,'F');doc.setTextColor(cc[0],cc[1],cc[2]);
              doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text(it.l,x+6,yy+5);yy+=7.5;return;
            }
            var m=it.m,numeric=it.sec&&it.sec.tipo==='num',xx=x+4;doc.setFontSize(8.4);doc.setFont('helvetica','normal');doc.setTextColor(TXT[0],TXT[1],TXT[2]);
            if(numeric){var prefix=String(m.num).padStart(3,'0')+' · ';doc.setFont('helvetica','bold');doc.text(prefix,xx,yy+4.2);xx+=doc.getTextWidth(prefix);}
            doc.setFont('helvetica','normal');var tx=textoAjustado(m.titulo,x+cw-xx-4,'helvetica','normal',8.4);doc.text(tx,xx,yy+4.2);yy+=h;
          });
        });
      });
    }

    /* Conteúdo: cifra em duas colunas; a letra acompanha na coluna ao lado,
       e passa à página seguinte quando a cifra precisa das duas colunas. */
    function xDaColuna(col){return col===0?ML:ML+COL_W+COL_GAP;}
    function desenhaLinhas(ls,x,y,cor){
      var modo='';(ls||[]).forEach(function(l){var h=alturaLinha(l);
        if(l.t!=='b'&&l.s){
          if(l.t==='c'){if(modo!=='c'){doc.setFont('courier','bold');doc.setTextColor(ACORDE[0],ACORDE[1],ACORDE[2]);doc.setFontSize(FS);modo='c';}}
          else if(l.t==='lab'){doc.setFont('helvetica','bold');doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFontSize(8.8);modo='lab';}
          else{if(modo!=='l'){doc.setFont('courier','normal');doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.setFontSize(FS);modo='l';}}
          doc.text(limpa(l.s),x,y+3.35);
        }
        y+=h;
      });return y;
    }
    function tituloItem(m){return (m.num?m.num+' - ':'')+limpa(m.titulo);}
    function desenhaCabItem(m,x,y,w,cor,tipo){
      if(tipo==='letra'){
        doc.setFont('helvetica','bold');doc.setFontSize(9.1);doc.setTextColor(cor[0],cor[1],cor[2]);doc.text('LETRA',x,y+4.0);
        doc.setFont('helvetica','normal');doc.setFontSize(8.2);doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.text(textoAjustado(tituloItem(m),w,'helvetica','normal',8.2),x,y+8.4);
        doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(.45);doc.line(x,y+ALT_LETRA-1,x+w,y+ALT_LETRA-1);return;
      }
      if(tipo==='continua'||tipo==='continua_letra'){
        var tx=(tipo==='continua_letra'?'LETRA — ':'CONTINUAÇÃO — ')+limpa(m.titulo);
        doc.setFont('helvetica','bold');doc.setFontSize(8.1);doc.setTextColor(cor[0],cor[1],cor[2]);doc.text(textoAjustado(tx,w,'helvetica','bold',8.1),x,y+4.2);
        doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(.35);doc.line(x,y+CONT_H-1,x+w,y+CONT_H-1);return;
      }
      var badge=m.temLetra&&m.temCifra?'LETRA + CIFRA':m.temLetra?'SÓ LETRA':'SÓ CIFRA',bW=badge==='LETRA + CIFRA'?24:19;
      doc.setFont('helvetica','bold');doc.setFontSize(5.9);doc.setTextColor(cor[0],cor[1],cor[2]);doc.text(badge,x+w-1,y+3.2,{align:'right'});
      doc.setFont('helvetica','bold');doc.setFontSize(10.6);doc.setTextColor(cor[0],cor[1],cor[2]);
      doc.text(textoAjustado(tituloItem(m),Math.max(10,w-bW-2),'helvetica','bold',10.6),x,y+4.4);
      var yy=y+8.3;
      if(m.sub){doc.setFont('helvetica','italic');doc.setFontSize(7.8);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.text(textoAjustado(m.sub,w,'helvetica','italic',7.8),x,yy);yy+=4.2;}
      (m.cred||[]).forEach(function(c){doc.setFont('helvetica','normal');doc.setFontSize(7.2);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.text(textoAjustado(c,w,'helvetica','normal',7.2),x,yy);yy+=3.4;});
      doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(.45);doc.line(x,y+alturaCab(m)-1,x+w,y+alturaCab(m)-1);
    }
    /* Reserve todas as páginas na ordem calculada, para os números do sumário coincidirem. */
    secoes.forEach(function(s){if(!s.lay.total)return;s.pagConteudo={};var cor=CORES_SEC[s.chave];
      for(var pg=1;pg<=s.lay.total;pg++){var real=nova(s.nome);s.pagConteudo[pg]=real;cabecalho(s.nome,cor);}
    });
    var feitas=0;
    for(var si=0;si<secoes.length;si++){
      var s=secoes[si];if(!s.lay.total)continue;var cor=CORES_SEC[s.chave],numeric=s.tipo==='num';
      function desenhaFlow(flow,item,tipo){
        for(var ci=0;ci<flow.chunks.length;ci++){var ch=flow.chunks[ci];doc.setPage(s.pagConteudo[ch.page]);var x=xDaColuna(ch.col),y=TOPO_CONTEUDO;
          if(ch.first)desenhaCabItem(item.m,x,y,COL_W,cor,tipo==='letra'?'letra':'score');
          else desenhaCabItem(item.m,x,y,COL_W,cor,tipo==='letra'?'continua_letra':'continua');
          desenhaLinhas(ch.rows,x,y+ch.headH,cor);
        }
      }
      for(var oi=0;oi<s.lay.ops.length;oi++){
        var op=s.lay.ops[oi],it=op.item,m=it.m;
        if(op.tipo==='par'){
          doc.setPage(s.pagConteudo[op.page]);var x0=xDaColuna(0),x1=xDaColuna(1);
          desenhaCabItem(m,x0,op.y,COL_W,cor,'score');desenhaLinhas(it.score,x0,op.y+it.scoreHead,cor);
          desenhaCabItem(m,x1,op.y,COL_W,cor,'letra');desenhaLinhas(it.letter,x1,op.y+it.letterHead,cor);
        }else if(op.tipo==='par_letra_longa'){
          doc.setPage(s.pagConteudo[op.page]);var xL=xDaColuna(0);desenhaCabItem(m,xL,op.y,COL_W,cor,'score');desenhaLinhas(it.score,xL,op.y+it.scoreHead,cor);
          desenhaFlow(op.letraFlow,it,'letra');
        }else if(op.tipo==='par_longo'){
          desenhaFlow(op.cifraFlow,it,'score');desenhaFlow(op.letraFlow,it,'letra');
        }else if(op.tipo==='solo'){
          doc.setPage(s.pagConteudo[op.page]);var x=xDaColuna(op.col),kind=op.somenteLetra?'letra':'score';
          desenhaCabItem(m,x,op.y,COL_W,cor,kind);desenhaLinhas(op.rows,x,op.y+op.head,cor);
        }else if(op.tipo==='solo_longo'){
          desenhaFlow(op.flow,it,op.somenteLetra?'letra':'score');
        }
        var target=s.pagConteudo[s.lay.rel[m.id]];
        try{if(raizSec[s.chave])doc.outline.add(raizSec[s.chave],(numeric?m.num+' - ':'')+limpa(m.titulo),{pageNumber:target});}catch(e){}
        feitas++;if(feitas%30===0){prog('Montando conteúdo… '+feitas+' de '+totalCom);await pausa();}
      }
    }
    if(feitas<totalCom&&totalCom)prog('Montando conteúdo… '+feitas+' de '+totalCom);
    rodape();return {doc:doc,totalPag:doc.getNumberOfPages(),planoTotal:planoTotal,stats:{com:totalCom,sem:totalSem,ambos:totalAmbos,letra:totalLetra,cifra:totalCifra},anexo:listaAnexo.length};
  }

  /* Download */
  var NOMES_MODO={tudo:'PDF COMPLETO — MÚSICAS + HINOS',musicas:'PDF SÓ MÚSICAS',hinos:'PDF DA SEÇÃO DE HINOS'};
  window.pdfUnificadoGerar=async function(modo){
    modo=modo||'tudo';if(['tudo','musicas','hinos'].indexOf(modo)<0)modo='tudo';if(typeof ehAdmin==='function'&&!ehAdmin())return;
    function tela(t,sub){abrirModal('<h3>📚 '+NOMES_MODO[modo]+'</h3><div style="padding:16px 4px;text-align:center;color:#334"><div style="font-size:15px;font-weight:700">'+t+'</div>'+(sub?'<div style="font-size:12.5px;color:#667;margin-top:8px">'+sub+'</div>':'')+'</div>');}
    try{
      tela('⏳ Buscando conteúdo no Supabase…',modo==='musicas'?'Músicas do ministério, em ordem alfabética.':modo==='hinos'?'Cantor Cristão, HCC e Harpa, em seções próprias.':'Músicas, Cantor Cristão, HCC e Harpa.');
      var prog=function(t){tela('⏳ '+t,'Pode levar de 1 a 3 minutos. Não feche o app.');};
      var dados=await coletar(prog,modo);if(!dados.secoes.length){tela('Nenhuma seção encontrada.');return;}
      var total=dados.secoes.reduce(function(n,s){return n+s.com.length+s.sem.length;},0);if(!total){tela('Nenhuma música ou hino encontrado.');return;}
      tela('⏳ Preparando o PDF…','Carregando a biblioteca de PDF (precisa de internet).');
      await carregaScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',function(){return window.jspdf&&window.jspdf.jsPDF;});
      var logo=await logoDataURL();await pausa();var r=await monta(dados,logo,prog,modo);tela('⏳ Finalizando o arquivo…','Quase pronto.');await pausa();
      var d=new Date(),stamp=d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2),suf=modo==='tudo'?'COMPLETO':modo==='musicas'?'MUSICAS':'HINOS';
      var nome='MUSICAS_IBNM_'+suf+'_'+stamp+'.pdf',blob=r.doc.output('blob'),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nome;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href);},15000);
      var linha=dados.secoes.map(function(s){return '<b>'+limpa(s.nomeLongo||s.nome)+'</b>: '+s.com.length+' no sumário principal · '+s.sem.length+' no anexo';}).join('<br>');
      var stats=r.stats.ambos+' com letra e cifra · '+r.stats.letra+' só letra · '+r.stats.cifra+' só cifra · '+r.stats.sem+' sem ambos (Anexo)';
      abrirModal('<h3>✅ PDF gerado</h3><div style="padding:8px 2px;color:#334;line-height:1.7"><b>'+nome+'</b><br>'+linha+'<br>'+stats+'<br>'+r.totalPag+' páginas · '+(blob.size/1048576).toFixed(1)+' MB'+(dados.avisos.length?'<br><span style="color:#a33">⚠️ '+dados.avisos.map(escHtml).join('<br>⚠️ ')+'</span>':'')+'<br><small>O arquivo foi baixado no aparelho.</small></div><div class="modal-acts"><button class="btn btn-primary" onclick="fecharModal()">Fechar</button></div>');
    }catch(e){abrirModal('<h3>Não consegui gerar o PDF</h3><div style="padding:8px 2px;color:#a33">'+escHtml(String(e&&e.message||e))+'</div><div class="modal-acts"><button class="btn btn-dark" onclick="fecharModal()">Fechar</button><button class="btn btn-primary" onclick="pdfUnificadoGerar(\''+modo+'\')">Tentar de novo</button></div>');}
  };
  /* nomes antigos preservados como aliases, caso algum atalho/chamada ainda os use */
  window.pdfMusicasGerar=function(){return window.pdfUnificadoGerar('musicas');};
  window.pdfCifrasGerar=function(){return window.pdfUnificadoGerar('tudo');};
  window.__pdfUnificado={coletar:coletar,monta:monta,paraLinhas:musicaParaLinhas,textoParaLinhas:textoParaLinhas,hinoParaLinhas:hinoParaLinhas,itensAnexo:itensAnexo,paginaToc:paginaToc,layoutSecao:layoutSecao};

  /* Botões no caminho Músicas. As opções mantêm as seções e a ordem do PDF. */
  function liga(){
    if(typeof ROTAS==='undefined'||!ROTAS.musicas||ROTAS.musicas.__pdfUnificado)return;var o=ROTAS.musicas;
    var w=function(){var h=o.apply(this,arguments);try{
      if(typeof ehAdmin==='function'&&ehAdmin()&&typeof h==='string'&&h.indexOf('id="listaMusicas"')>-1&&h.indexOf('pdfUnificadoGerar')<0){
        var botoes='<div class="pdf-ibnm-actions" style="display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px 6px">'+
          '<button class="mini-btn" style="flex:1 1 170px;margin:0;background:#0f5132" onclick="pdfUnificadoGerar(\'tudo\')">📘 PDF COMPLETO</button>'+
          '<button class="mini-btn" style="flex:1 1 170px;margin:0;background:#7a4e1a" onclick="pdfUnificadoGerar(\'hinos\')">📖 PDF SEÇÃO DE HINOS</button>'+
          '<button class="mini-btn" style="flex:1 1 170px;margin:0;background:#345b72" onclick="pdfUnificadoGerar(\'musicas\')">🎵 PDF SÓ MÚSICAS</button></div>\n    ';
        h=h.replace('<div id="listaMusicas">',botoes+'<div id="listaMusicas">');
      }
    }catch(e){}return h;};w.__pdfUnificado=1;ROTAS.musicas=w;
  }
  liga();
})();
