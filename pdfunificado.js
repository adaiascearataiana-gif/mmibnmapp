/* ============================================================
   v184 — PDF UNIFICADO: LETRAS + CIFRAS · MUSICAS IBNM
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
  var VERDE=[15,81,50], VERDE_ESC=[11,61,38], OURO=[232,185,35], CINZA=[110,122,116], TXT=[31,45,39], ACORDE=[168,53,10];
  var FS=9.5, LH=4.35, COLS=80;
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
  function quebraPar(c,l){
    var out=[]; c=c||''; l=l||''; var n=Math.max(c.length,l.length); while(c.length<n)c+=' '; while(l.length<n)l+=' ';
    while(n>COLS){
      var b=COLS,sp=l.lastIndexOf(' ',COLS); if(sp>COLS*.55)b=sp+1;
      while(b>1&&c.charAt(b-1)!==' '&&c.charAt(b)!==' '&&c.charAt(b)!=='')b--; if(b<2)b=COLS;
      var c1=c.slice(0,b).replace(/\s+$/,''),l1=l.slice(0,b).replace(/\s+$/,'');
      if(c1.trim())out.push({t:'c',s:c1}); if(l1.trim()||!c1.trim())out.push({t:'l',s:l1});
      c=c.slice(b);l=l.slice(b);var ec=c.trim()?(c.match(/^\s*/)||[''])[0].length:1e9,el=l.trim()?(l.match(/^\s*/)||[''])[0].length:1e9,k=Math.min(ec,el);if(k>1e8)k=0;c=c.slice(k);l=l.slice(k);
      n=Math.max(c.length,l.length);while(c.length<n)c+=' ';while(l.length<n)l+=' ';
    }
    if(c.trim())out.push({t:'c',s:c.replace(/\s+$/,'')}); if(l.trim()||!c.trim())out.push({t:'l',s:l.replace(/\s+$/,'')}); return out;
  }
  function quebraSimples(s,tipo){
    var out=[];s=String(s||'');if(s.length<=COLS)return [{t:tipo,s:s.replace(/\s+$/,'')}];
    while(s.length>COLS){var b=s.lastIndexOf(' ',COLS);if(b<COLS*.5)b=COLS;out.push({t:tipo,s:s.slice(0,b).replace(/\s+$/,'')});s=s.slice(b).replace(/^\s+/,'    ');if(!s.trim())return out;}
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
  function musicaParaLinhas(m){
    var cifraTxt=htmlParaTexto(m&&m.cifra||''),letraTxt=htmlParaTexto(m&&m.letra||'');
    var cifraRows=textoParaLinhas(cifraTxt),letraRows=letraParaLinhas(letraTxt);
    var temCifra=temLinha(cifraRows,'c'),visC=textoVisivel(cifraRows),temLetra=!!String(letraTxt||'').trim()||!!visC.trim();
    var rows=[];
    if(temCifra){
      rows=cifraRows.slice();
      if(String(letraTxt||'').trim()&&!visC.trim()) rows=rows.concat([{t:'b',s:''},{t:'lab',s:'LETRA'}],letraRows);
      else if(String(letraTxt||'').trim()&&visC.trim()&&similaridade(letraTxt,visC)<0.56) rows=rows.concat([{t:'b',s:''},{t:'lab',s:'LETRA COMPLETA'}],letraRows);
    }else if(String(letraTxt||'').trim()) rows=letraRows;
    else rows=cifraRows;
    rows=colapsaBrancos(rows);
    if(!temCifra&&temLinha(rows,'l'))temLetra=true;
    return {linhas:rows,temLetra:temLetra,temCifra:temCifra};
  }
  function hinoParaLinhas(h,ed){
    if(ed&&typeof ed.__texto==='string'&&ed.__texto.trim()){
      var lt=textoParaLinhas(ed.__texto);return {linhas:lt,temCifra:temLinha(lt,'c'),temLetra:temLinha(lt,'l')};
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
    out=colapsaBrancos(out);return {linhas:out,temCifra:temCifra,temLetra:temLinha(out,'l')};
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
      mus.forEach(function(m){if(!m||!String(m.titulo||'').trim())return;var r=musicaParaLinhas(m),it={id:'m'+m.id,titulo:limpa(m.titulo).replace(/\s+/g,' ').trim(),sub:m.artista?limpa(m.artista).replace(/\s+/g,' ').trim():'',linhas:r.linhas,temLetra:r.temLetra,temCifra:r.temCifra,ord:sem(m.titulo)};
        (it.temLetra||it.temCifra?cm:sm).push(it);});
      cm.sort(ordA);sm.sort(ordA);secoes.push({chave:'musicas',nome:'MÚSICAS',tipo:'alfa',com:cm,sem:sm});
    }
    if(incluiHinos){
      var cc=[],sc=[];(window.HINOS||[]).slice().sort(function(a,b){return a.n-b.n;}).forEach(function(h){var r=hinoParaLinhas(h,edC[h.n]),it={id:'c'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:[h.tom?'Tom: '+h.tom:'',h.ritmo||''].filter(Boolean).join('   -   '),cred:(h.creditos||[]).map(limpa),linhas:r.linhas,temLetra:r.temLetra,temCifra:r.temCifra};(it.temLetra||it.temCifra?cc:sc).push(it);});
      secoes.push({chave:'cantor',nome:'CANTOR CRISTÃO',tipo:'num',com:cc,sem:sc});
      var ch=[],sh=[],titulos={};try{if(window.hccTodos)window.hccTodos().forEach(function(h){titulos[h.n]=h;});}catch(e){}
      var ns={};Object.keys(titulos).forEach(function(n){ns[n]=1;});Object.keys(hccRows).forEach(function(n){ns[n]=1;});
      Object.keys(ns).map(Number).sort(function(a,b){return a-b;}).forEach(function(n){var r=hccRows[n]||{},t0=titulos[n]||{},ln=textoParaLinhas(r.texto||''),temC=temLinha(ln,'c'),temL=temLinha(ln,'l'),tom=r.tom||'';
        if(!tom&&r.texto){try{tom=(window.detectarTom&&window.detectarTom(r.texto))||'';}catch(e){}}
        var it={id:'h'+n,num:n,titulo:limpa(r.titulo||t0.titulo||('Hino '+n)).trim(),sub:tom?'Tom: '+tom:'',linhas:ln,temLetra:temL,temCifra:temC};(temL||temC?ch:sh).push(it);});
      secoes.push({chave:'hcc',nome:'HCC',nomeLongo:'HINÁRIO PARA O CULTO CRISTÃO (HCC)',tipo:'num',com:ch,sem:sh});
      var ch2=[],sh2=[];(window.HARPA||[]).slice().sort(function(a,b){return a.n-b.n;}).forEach(function(h){var r=hinoParaLinhas(h,edH[h.n]),it={id:'r'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:h.tom?'Tom: '+h.tom:'',linhas:r.linhas,temLetra:r.temLetra,temCifra:r.temCifra};(it.temLetra||it.temCifra?ch2:sh2).push(it);});
      secoes.push({chave:'harpa',nome:'HARPA CRISTÃ',tipo:'num',com:ch2,sem:sh2});
    }
    return {secoes:secoes,avisos:avisos,modo:modo};
  }

  /* Sumários e planejamento de páginas */
  var LH_TOC=6.0, LETRA_H=9, CAB_SECAO_H=10, ALT_TOC=A4H-MT-MB-16;
  function paginaToc(itens){var pgs=[],at=[],usado=0;itens.forEach(function(it){var h=it.tipo==='letra'?LETRA_H:it.tipo==='secao'?CAB_SECAO_H:LH_TOC;if(usado+h>ALT_TOC){pgs.push(at);at=[];usado=0;}at.push(it);usado+=h;});if(at.length)pgs.push(at);for(var i=0;i<pgs.length-1;i++){var p=pgs[i];while(p.length&&(p[p.length-1].tipo==='letra'||p[p.length-1].tipo==='secao'))pgs[i+1].unshift(p.pop());}return pgs;}
  function itensToc(lista,tipo){var out=[],ult='';lista.forEach(function(m){if(tipo==='alfa'){var l=inicial(m.titulo);if(l!==ult){ult=l;out.push({tipo:'letra',l:l});}}out.push({tipo:'m',m:m});});return out;}
  function itensAnexo(secoes){
    var out=[];secoes.forEach(function(s){if(!s.sem.length)return;out.push({tipo:'secao',sec:s});
      if(s.tipo==='alfa'){var ult='';s.sem.forEach(function(m){var l=inicial(m.titulo);if(l!==ult){ult=l;out.push({tipo:'letra',l:l,cor:CORES_SEC[s.chave]});}out.push({tipo:'m',m:m,sec:s});});}
      else s.sem.slice().sort(function(a,b){return a.num-b.num;}).forEach(function(m){out.push({tipo:'m',m:m,sec:s});});
    });return out;
  }
  function altCab(m){return 11+(m.sub?5:0)+((m.cred&&m.cred.length)?m.cred.length*3.6+1:0)+3;}
  function alturaLinha(l){return l.t==='lab'?LH+0.8:l.t==='b'?2.6:LH;}
  function alturaLinhas(ls){return (ls||[]).reduce(function(a,l){return a+alturaLinha(l);},0);}
  function layoutSecao(lista){
    var pag=1,y=TOPO_CONTEUDO,rel={},altPagina=FIM_CONTEUDO-TOPO_CONTEUDO;
    lista.forEach(function(m,i){var ls=m.linhas||[],alt=altCab(m)+alturaLinhas(ls),resta=FIM_CONTEUDO-y;
      if(i>0){if(alt<=altPagina){if(alt>resta){pag++;y=TOPO_CONTEUDO;}else y+=4;}else if(resta<altCab(m)+LH*7){pag++;y=TOPO_CONTEUDO;}else y+=4;}
      rel[m.id]=pag;y+=altCab(m);ls.forEach(function(l){var h=alturaLinha(l);if(y+h>FIM_CONTEUDO){pag++;y=TOPO_CONTEUDO;}y+=h;});
    });return {rel:rel,total:lista.length?pag:0};
  }
  function statusItem(m){return m.temLetra&&m.temCifra?'LETRA + CIFRA':m.temLetra?'SÓ LETRA':'SÓ CIFRA';}

  /* Desenho do PDF */
  async function monta(dados,logo,prog,modo){
    modo=modo||dados.modo||'tudo';var JS=window.jspdf.jsPDF,secoes=dados.secoes,hoje=new Date();
    var dataTxt=('0'+hoje.getDate()).slice(-2)+'/'+('0'+(hoje.getMonth()+1)).slice(-2)+'/'+hoje.getFullYear();
    var totalCom=0,totalSem=0,totalAmbos=0,totalLetra=0,totalCifra=0;
    secoes.forEach(function(s){totalCom+=s.com.length;totalSem+=s.sem.length;s.com.forEach(function(m){if(m.temLetra&&m.temCifra)totalAmbos++;else if(m.temLetra)totalLetra++;else if(m.temCifra)totalCifra++;});
      s.pgToc=paginaToc(itensToc(s.com,s.tipo));if(!s.pgToc.length)s.pgToc=[[{tipo:'vazio',sec:s}]];s.lay=layoutSecao(s.com);});
    var listaAnexo=itensAnexo(secoes),pgAnexo=paginaToc(listaAnexo);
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
    function desenhaToc(paginas,titulo,s){
      var cor=CORES_SEC[s.chave],numeric=s.tipo==='num';
      paginas.forEach(function(pg,pi){nova(s.nome);cabecalho(titulo+(paginas.length>1?'  ('+(pi+1)+'/'+paginas.length+')':''),cor);var yy=MT+8;
        pg.forEach(function(it){
          if(it.tipo==='letra'){doc.setFillColor(234,244,238);doc.rect(ML,yy,LARG,8,'F');doc.setFillColor(cor[0],cor[1],cor[2]);doc.rect(ML,yy,1.6,8,'F');doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(it.l,ML+5,yy+5.7);yy+=LETRA_H;return;}
          if(it.tipo==='vazio'){doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.setFont('helvetica','italic');doc.setFontSize(10.5);doc.text('Nenhum registro com letra ou cifra nesta seção.',ML+3,yy+5);if(pAnexoIni)doc.text('Consulte o Anexo na página '+pAnexoIni+'.',ML+3,yy+11);yy+=14;return;}
          var m=it.m,t=limpa(m.titulo),sub=!numeric&&m.sub?' ('+limpa(m.sub)+')':'';var x0=ML+3,maxW=LARG-31;
          if(numeric){doc.setFont('helvetica','bold');doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFontSize(10.5);doc.text(String(m.num),ML+11,yy+4.3,{align:'right'});x0=ML+14;maxW-=11;}
          function wN(x){doc.setFont('helvetica','normal');return doc.getTextWidth(x);}function wB(x){doc.setFont('helvetica','bold');return doc.getTextWidth(x);}
          var t0=t;while(wN(t)+wB(sub)>maxW&&t.length>12)t=t.slice(0,-2);if(t!==t0)t=t.replace(/\s+$/,'')+'...';while(wN(t)+wB(sub)>maxW&&sub.length>8)sub=sub.slice(0,-5).replace(/\s+$/,'')+'...)';
          doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.text(t,x0,yy+4.3);var wt=wN(t);if(sub){doc.setFont('helvetica','bold');doc.text(sub,x0+wt,yy+4.3);wt+=wB(sub);}
          var target=s.pConteudo?s.pConteudo-1+s.lay.rel[m.id]:null;if(target){var pn=String(target);doc.setFont('helvetica','bold');doc.setFontSize(9.5);var wn=doc.getTextWidth(pn);doc.setFont('helvetica','normal');doc.setTextColor(150,160,155);var xa=x0+wt+2,xb=ML+LARG-wn-3;if(xb>xa){var pts=Math.floor((xb-xa)/doc.getTextWidth('.'));doc.text(new Array(Math.max(pts,0)+1).join('.'),xa,yy+4.3);}doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFont('helvetica','bold');doc.text(pn,ML+LARG,yy+4.3,{align:'right'});try{doc.link(ML,yy,LARG,LH_TOC,{pageNumber:target});}catch(e){}}
          yy+=LH_TOC;
        });
      });
    }
    var raizSec={};try{doc.outline.add(null,'Capa',{pageNumber:1});doc.outline.add(null,'Sumário geral',{pageNumber:2});}catch(e){}
    secoes.forEach(function(s){try{raizSec[s.chave]=doc.outline.add(null,limpa(s.nome),{pageNumber:s.pTocIni});}catch(e){}desenhaToc(s.pgToc,s.nome+' — SUMÁRIO',s);});

    /* Sumário do Anexo: itens sem letra e sem cifra, dentro de cada seção na ordem original */
    if(pgAnexo.length){
      pgAnexo.forEach(function(pg,pi){nova('ANEXO');cabecalho('ANEXO — SEM LETRA E SEM CIFRA'+(pgAnexo.length>1?'  ('+(pi+1)+'/'+pgAnexo.length+')':''),[98,105,102]);var yy=MT+8;
        pg.forEach(function(it){
          if(it.tipo==='secao'){var s=it.sec,c=CORES_SEC[s.chave];doc.setFillColor(c[0],c[1],c[2]);doc.roundedRect(ML,yy,LARG,8,1.2,1.2,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(10.5);doc.text(limpa(s.nomeLongo||s.nome),ML+4,yy+5.7);yy+=CAB_SECAO_H;return;}
          if(it.tipo==='letra'){var cc=it.cor||VERDE;doc.setFillColor(241,243,241);doc.rect(ML+3,yy,LARG-3,7,'F');doc.setTextColor(cc[0],cc[1],cc[2]);doc.setFont('helvetica','bold');doc.setFontSize(10.5);doc.text(it.l,ML+7,yy+5);yy+=7.5;return;}
          var m=it.m,s2=it.sec,numeric=s2.tipo==='num',xx=ML+5;doc.setFontSize(9.5);doc.setFont('helvetica','normal');doc.setTextColor(TXT[0],TXT[1],TXT[2]);
          var prefix=numeric?(String(m.num).padStart(3,'0')+'  ·  '):'';doc.setFont('helvetica','bold');doc.text(prefix,xx,yy+4.2);xx+=doc.getTextWidth(prefix);doc.setFont('helvetica','normal');var title=limpa(m.titulo);doc.text(title,xx,yy+4.2);yy+=LH_TOC;
        });
      });
    }

    /* Conteúdo: acordes acima das sílabas quando existentes; letra separada abaixo quando os campos não vierem alinhados */
    var feitas=0;var totalConteudo=totalCom;
    for(var si=0;si<secoes.length;si++){
      var s=secoes[si],cor=CORES_SEC[s.chave],numeric=s.tipo==='num';if(!s.com.length)continue;
      var currentPage=0,yy=0;
      function novaConteudo(){var pg=nova(s.nome);currentPage=pg;cabecalho(s.nome,cor);yy=TOPO_CONTEUDO;return pg;}
      novaConteudo();
      for(var i=0;i<s.com.length;i++){
        var m=s.com[i],ls=m.linhas||[],alt=altCab(m)+alturaLinhas(ls),resta=FIM_CONTEUDO-yy,cap=FIM_CONTEUDO-TOPO_CONTEUDO;
        if(i>0){if(alt<=cap){if(alt>resta){novaConteudo();}else yy+=4;}else if(resta<altCab(m)+LH*7){novaConteudo();}else yy+=4;}
        var xT=ML;if(numeric){doc.setFillColor(cor[0],cor[1],cor[2]);doc.roundedRect(ML,yy,16,9,1.5,1.5,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(String(m.num).length>3?10:12);doc.text(String(m.num),ML+8,yy+6.3,{align:'center'});xT=ML+19;}
        var badge=statusItem(m),badgeW=badge==='LETRA + CIFRA'?34:25,fsT=15,tt=limpa(m.titulo),maxTitle=LARG-(xT-ML)-badgeW-5;doc.setFont('helvetica','bold');
        for(;fsT>10;fsT-=1){doc.setFontSize(fsT);if(doc.getTextWidth(tt)<=maxTitle)break;}doc.setFontSize(fsT);while(doc.getTextWidth(tt)>maxTitle&&tt.length>8)tt=tt.slice(0,-2);if(tt!==m.titulo)tt=tt.replace(/\s+$/,'')+'...';
        doc.setTextColor(cor[0],cor[1],cor[2]);doc.text(tt,xT,yy+6.4);
        var bc=m.temLetra&&m.temCifra?[231,243,234]:m.temLetra?[242,244,241]:[255,244,229];var tc=m.temLetra&&m.temCifra?VERDE_ESC:m.temLetra?CINZA:ACORDE;
        doc.setFillColor(bc[0],bc[1],bc[2]);doc.roundedRect(A4W-MR-badgeW,yy+1,badgeW,6.5,1.5,1.5,'F');doc.setFont('helvetica','bold');doc.setFontSize(6.8);doc.setTextColor(tc[0],tc[1],tc[2]);doc.text(badge,A4W-MR-badgeW/2,yy+5.3,{align:'center'});
        var yc=yy+11;
        if(m.sub){doc.setFont('helvetica','italic');doc.setFontSize(9);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);doc.text(limpa(m.sub),ML,yc+2.5);yc+=5;}
        if(m.cred&&m.cred.length){doc.setFont('helvetica','normal');doc.setFontSize(7.8);doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);m.cred.forEach(function(c){doc.text(limpa(c),ML,yc+2.2);yc+=3.6;});yc+=1;}
        doc.setDrawColor(OURO[0],OURO[1],OURO[2]);doc.setLineWidth(.6);doc.line(ML,yc+1,ML+LARG,yc+1);
        try{doc.outline.add(raizSec[s.chave],(numeric?m.num+' - ':'')+limpa(m.titulo),{pageNumber:currentPage});}catch(e){}
        yy+=altCab(m);var modoFonte='';
        for(var k=0;k<ls.length;k++){
          var l=ls[k],h=alturaLinha(l);if(yy+h>FIM_CONTEUDO){novaConteudo();modoFonte='';}
          if(l.t!=='b'&&l.s){
            if(l.t==='c'){if(modoFonte!=='c'){doc.setFont('courier','bold');doc.setTextColor(ACORDE[0],ACORDE[1],ACORDE[2]);doc.setFontSize(FS);modoFonte='c';}}
            else if(l.t==='lab'){doc.setFont('helvetica','bold');doc.setTextColor(cor[0],cor[1],cor[2]);doc.setFontSize(8.8);modoFonte='lab';}
            else {if(modoFonte!=='l'){doc.setFont('courier','normal');doc.setTextColor(TXT[0],TXT[1],TXT[2]);doc.setFontSize(FS);modoFonte='l';}}
            doc.text(limpa(l.s),ML,yy+3.35);
          }
          yy+=h;
        }
        feitas++;if(feitas%30===0){prog('Montando conteúdo… '+feitas+' de '+totalConteudo);await pausa();}
      }
    }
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
  window.__pdfUnificado={coletar:coletar,monta:monta,paraLinhas:musicaParaLinhas,textoParaLinhas:textoParaLinhas,hinoParaLinhas:hinoParaLinhas,itensAnexo:itensAnexo};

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
