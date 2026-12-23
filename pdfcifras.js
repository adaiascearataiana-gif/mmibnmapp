/* ============================================================
   v183 — 🎸 PDF DE TODAS AS CIFRAS (somente ADM)
   Músicas → "🎸 PDF de todas as cifras".
   Um único PDF, em seções:  MÚSICAS (A–Z) · CANTOR CRISTÃO (por número) ·
   HCC (por número) · HARPA CRISTÃ (por número).
   - Tudo do Supabase: musicas, cantor_edits, harpa_edits, hcc_hinos
     (+ os hinos de fábrica que já vêm no app), com as correções dos ADMs.
   - Capa com a logo, sumário geral, e em cada seção: sumário das que TÊM cifra
     (com página e link) + sumário separado das que NÃO têm cifra.
   - Cifra em fonte monoespaçada, acordes em negrito e coloridos, acima da sílaba.
   ============================================================ */
(function(){
  'use strict';
  var A4W=210, A4H=297, ML=18, MR=18, MT=22, MB=20;
  var LARG=A4W-ML-MR;
  var VERDE=[15,81,50], VERDE_ESC=[11,61,38], OURO=[232,185,35], CINZA=[110,122,116], TXT=[31,45,39], ACORDE=[168,53,10];
  var FS=10, LH=4.4, COLS=80;            /* Courier 10pt ≈ 2.12 mm por caractere */
  var CORES_SEC={ 'musicas':[15,81,50], 'cantor':[26,95,122], 'hcc':[122,78,26], 'harpa':[110,40,90] };

  function sem(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  function limpa(s){
    s=String(s==null?'':s).normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/\u00a0/g,' ')
      .replace(/[\u2018\u2019\u201B]/g,"'").replace(/[\u201C\u201D\u201E]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\u2026/g,'...')
      .replace(/\u266F/g,'#').replace(/\u266D/g,'b').replace(/[\u200B-\u200F\uFE0F\u2060]/g,'');
    var o=''; for(var i=0;i<s.length;i++){ var c=s.charCodeAt(i); if(c===10||(c>=32&&c<=126)||(c>=160&&c<=255)) o+=s[i]; else if(c===0x2022||c===0xB0) o+=(c===0xB0?'\u00b0':'-'); }
    return o;
  }
  function inicial(t){ var k=sem(t).charAt(0).toUpperCase(); return /[A-Z]/.test(k)? k : '#'; }
  function pausa(){ return new Promise(function(ok){ setTimeout(ok,0); }); }

  /* ---------------- acordes ---------------- */
  var RX_ACORDE=/^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|o|\u00b0|\u00ba|\+|-|\d+|[#b]\d*|\([^)]*\))*(?:\/[A-G][#b]?)?$/;
  function ehAcorde(t){ return RX_ACORDE.test(t); }
  function ehLinhaAcordes(l){
    var t=String(l||'').trim(); if(!t) return false;
    try{ if(window.__ehLinhaDeAcordes) return !!window.__ehLinhaDeAcordes(l); }catch(e){}
    var toks=t.split(/\s+/).filter(function(x){ return x && !/^[|\-\u2013x\d]+x?$/i.test(x); }); if(!toks.length) return false;
    return toks.every(function(x){ return ehAcorde(x.replace(/^[(|]+|[)|]+$/g,'')); });
  }

  /* [D]A [A/C#]Ti  →  { c:'D    A/C#', l:'A Ti,' } (acorde acima da sílaba) */
  function inlineParaPar(linha){
    var re=/\[([^\]]*)\]/g, m, pos=0, lyr='', chr='', achou=false, ult=0, mm;
    var s=String(linha||'');
    var partes=[]; var i=0;
    while((m=re.exec(s))){
      var tok=m[1].trim();
      var tx=s.slice(ult,m.index); ult=m.index+m[0].length;
      if(ehAcorde(tok)){ achou=true; partes.push({tx:tx}); partes.push({ac:tok}); }
      else { partes.push({tx:tx+'['+m[1]+']'}); }
    }
    partes.push({tx:s.slice(ult)});
    if(!achou) return {c:'',l:s};
    partes.forEach(function(p){
      if(p.tx!=null){ lyr+=p.tx; while(chr.length<lyr.length) chr+=' '; }
      else { if(chr.length>lyr.length && chr.length>0){ /* acordes colados: separa por 1 espaço */ }
        if(chr.length && chr.charAt(chr.length-1)!==' ') chr+=' ';
        while(chr.length<lyr.length) chr+=' ';
        var at=chr.length; chr+=p.ac;
        while(lyr.length<at) lyr+=' ';
      }
    });
    var n=Math.max(chr.length,lyr.length);
    while(chr.length<n) chr+=' '; while(lyr.length<n) lyr+=' ';
    return {c:chr.replace(/\s+$/,''), l:lyr.replace(/\s+$/,'')};
  }

  /* quebra um par (acordes/letra) em linhas de até COLS, sem cortar acorde nem palavra */
  function quebraPar(c,l){
    var out=[]; c=c||''; l=l||'';
    var n=Math.max(c.length,l.length); while(c.length<n) c+=' '; while(l.length<n) l+=' ';
    while(n>COLS){
      var b=COLS;
      var sp=l.lastIndexOf(' ',COLS); if(sp>COLS*0.55) b=sp+1;
      /* não corta no meio de um acorde */
      while(b>1 && c.charAt(b-1)!==' ' && c.charAt(b)!==' ' && c.charAt(b)!=='') b--;
      if(b<2) b=COLS;
      var c1=c.slice(0,b).replace(/\s+$/,''), l1=l.slice(0,b).replace(/\s+$/,'');
      if(c1.trim()) out.push({t:'c',s:c1}); if(l1.trim()||!c1.trim()) out.push({t:'l',s:l1});
      c=c.slice(b); l=l.slice(b);
      var ec=c.trim()? (c.match(/^\s*/)||[''])[0].length : 1e9, el=l.trim()? (l.match(/^\s*/)||[''])[0].length : 1e9, k=Math.min(ec,el); if(k>1e8) k=0;
      c=c.slice(k); l=l.slice(k);
      n=Math.max(c.length,l.length); while(c.length<n) c+=' '; while(l.length<n) l+=' ';
    }
    if(c.trim()) out.push({t:'c',s:c.replace(/\s+$/,'')});
    if(l.trim()||!c.trim()) out.push({t:'l',s:l.replace(/\s+$/,'')});
    return out;
  }
  function quebraSimples(s,tipo){
    var out=[]; s=String(s);
    if(s.length<=COLS) return [{t:tipo,s:s.replace(/\s+$/,'')}];
    while(s.length>COLS){
      var b=s.lastIndexOf(' ',COLS); if(b<COLS*0.5) b=COLS;
      out.push({t:tipo,s:s.slice(0,b).replace(/\s+$/,'')}); s=s.slice(b).replace(/^\s+/,'    ');
      if(s.trim()==='') return out;
    }
    out.push({t:tipo,s:s.replace(/\s+$/,'')}); return out;
  }

  /* texto "cifra" (músicas/HCC) → linhas [{t:'c'|'l'|'lab'|'b'}] */
  function textoParaLinhas(txt){
    var L=limpa(txt).replace(/[ \t]+$/gm,'').split('\n'), out=[];
    for(var i=0;i<L.length;i++){
      var l=L[i];
      if(!l.trim()){ out.push({t:'b',s:''}); continue; }
      if(/^\s*\[[^\]]+\]\s*$/.test(l) && !ehAcorde(l.trim().slice(1,-1).trim())){ out.push({t:'lab',s:l.trim()}); continue; }
      if(/\[[^\]]*\]/.test(l) && /\[([^\]]*)\]/.test(l) && (l.match(/\[([^\]]*)\]/g)||[]).some(function(x){ return ehAcorde(x.slice(1,-1).trim()); })){
        var p=inlineParaPar(l); quebraPar(p.c,p.l).forEach(function(x){ out.push(x); }); continue;
      }
      if(ehLinhaAcordes(l)){
        var nx=L[i+1];
        if(nx!=null && nx.trim() && !ehLinhaAcordes(nx) && !/^\s*\[[^\]]+\]\s*$/.test(nx)){
          quebraPar(l.replace(/\s+$/,''),nx.replace(/\s+$/,'')).forEach(function(x){ out.push(x); }); i++; continue;
        }
        quebraSimples(l,'c').forEach(function(x){ out.push(x); }); continue;
      }
      quebraSimples(l,'l').forEach(function(x){ out.push(x); });
    }
    while(out.length&&out[0].t==='b') out.shift(); while(out.length&&out[out.length-1].t==='b') out.pop();
    var o2=[]; out.forEach(function(x){ if(x.t==='b'&&o2.length&&o2[o2.length-1].t==='b') return; o2.push(x); });
    return o2;
  }
  function htmlParaTexto(h){
    return String(h||'').replace(/<\s*br\s*\/?>/gi,'\n').replace(/<\/(div|p|li|h[1-6]|tr)>/gi,'\n').replace(/<[^>]+>/g,'')
      .replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  }
  /* hino do Cantor/Harpa (partes + correções) → linhas */
  function hinoParaLinhas(h,ed){
    /* hino reescrito por um ADM no editor de texto (acordes em cima da letra): vale esse texto */
    if(ed && typeof ed.__texto==='string' && ed.__texto.trim()){
      var lt=textoParaLinhas(ed.__texto);
      return {linhas:lt,temAcorde:lt.some(function(x){ return x.t==='c'; })};
    }
    var out=[], numEstrofe=0, temAcorde=false;
    (h.partes||[]).forEach(function(p,pi){
      var tipo=String(p.tipo||'estrofe').toLowerCase(), rot;
      if(tipo==='coro'||tipo==='refrao'||tipo==='refrão') rot='CORO'; else if(tipo==='estrofe'||tipo==='verso'){ numEstrofe++; rot=numEstrofe+'.'; } else rot=tipo.toUpperCase();
      if(out.length) out.push({t:'b',s:''});
      out.push({t:'lab',s:rot});
      (p.linhas||[]).forEach(function(raw,li){
        var k=pi+'-'+li, v=(ed&&Object.prototype.hasOwnProperty.call(ed,k))? ed[k] : raw;
        v=limpa(v);
        var par=inlineParaPar(v);
        if(par.c){ temAcorde=true; quebraPar(par.c,par.l).forEach(function(x){ out.push(x); }); }
        else quebraSimples(par.l.replace(/\s+$/,''),'l').forEach(function(x){ out.push(x); });
      });
    });
    return {linhas:out,temAcorde:temAcorde};
  }

  /* ---------------- dados ---------------- */
  function carregaScript(src,teste){
    return new Promise(function(ok,err){
      if(teste()) return ok();
      var s=document.createElement('script'); s.src=src; s.onload=function(){ teste()?ok():err(new Error('lib')); }; s.onerror=function(){ err(new Error('falha ao baixar '+src.split('/').pop()+' (precisa de internet)')); };
      document.head.appendChild(s);
    });
  }
  function logoDataURL(){
    return fetch('icon-512.png').then(function(r){ return r.blob(); }).then(function(b){ return new Promise(function(ok){ var f=new FileReader(); f.onload=function(){ ok(f.result); }; f.readAsDataURL(b); }); }).catch(function(){ return null; });
  }
  async function todasMusicas(prog){
    var todas=[], de=0, passo=1000;
    for(;;){
      var r=await sb.from('musicas').select('id,titulo,artista,cifra').order('titulo',{ascending:true}).range(de,de+passo-1);
      if(r.error) throw r.error;
      var d=r.data||[]; todas=todas.concat(d); prog('Músicas: '+todas.length);
      if(d.length<passo) break; de+=passo;
    }
    return todas;
  }
  async function tabela(nome,cols){
    var r=await sb.from(nome).select(cols); if(r.error) throw r.error; return r.data||[];
  }
  function lsJSON(k){ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } }

  async function coletar(prog){
    var avisos=[];
    /* músicas */
    var mus=[];
    try{ mus=await todasMusicas(prog); }catch(e){ avisos.push('Músicas: usei as do aparelho ('+(e.message||e)+')'); mus=((window.DB&&DB.musicas)||[]).slice(); }
    try{ var ids={}; mus.forEach(function(m){ ids[m.id]=1; }); ((window.DB&&DB.musicas)||[]).forEach(function(m){ if(m&&m.id&&!ids[m.id]) mus.push(m); }); }catch(e){}
    /* correções dos ADMs */
    prog('Buscando correções dos hinos…');
    var edC={}, edH={}, hccRows={};
    try{ (await tabela('cantor_edits','num,linhas')).forEach(function(r){ if(r.linhas&&typeof r.linhas==='object') edC[+r.num]=r.linhas; }); }
    catch(e){ edC=lsJSON('ibnm_cc_ed')||{}; avisos.push('Correções do Cantor: usei as do aparelho'); }
    try{ (await tabela('harpa_edits','num,linhas')).forEach(function(r){ if(r.linhas&&typeof r.linhas==='object') edH[+r.num]=r.linhas; }); }
    catch(e){ edH=lsJSON('ibnm_hr_ed')||{}; avisos.push('Correções da Harpa: usei as do aparelho'); }
    try{ (await tabela('hcc_hinos','*')).forEach(function(r){ hccRows[+r.num]=r; }); }
    catch(e){ hccRows=lsJSON('ibnm_hcc')||{}; avisos.push('HCC: usei o do aparelho'); }
    /* hinos de fábrica */
    if(!window.HINOS) await carregaScript('hinos.js',function(){ return !!window.HINOS; });
    if(!window.HARPA) await carregaScript('harpa_data.js',function(){ return !!window.HARPA; });

    /* ---- monta as seções ---- */
    var secoes=[];
    /* MÚSICAS */
    var cm=[], sm=[];
    mus.forEach(function(m){
      if(!m||!String(m.titulo||'').trim()) return;
      var ln=textoParaLinhas(htmlParaTexto(m.cifra));
      var it={id:'m'+m.id,titulo:limpa(m.titulo).replace(/\s+/g,' ').trim(),sub:m.artista? limpa(m.artista).replace(/\s+/g,' ').trim():'',linhas:ln,ord:sem(m.titulo)};
      (ln.some(function(x){ return x.t==='c'; })? cm : sm).push(it);
    });
    var ordA=function(a,b){ return a.ord<b.ord?-1:a.ord>b.ord?1:0; }; cm.sort(ordA); sm.sort(ordA);
    secoes.push({chave:'musicas',nome:'MÚSICAS',tipo:'alfa',com:cm,sem:sm});
    /* CANTOR */
    var cc=[], sc=[];
    (window.HINOS||[]).slice().sort(function(a,b){ return a.n-b.n; }).forEach(function(h){
      var r=hinoParaLinhas(h,edC[h.n]);
      var it={id:'c'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:[h.tom?'Tom: '+h.tom:'',h.ritmo||''].filter(Boolean).join('   -   '),cred:(h.creditos||[]).map(limpa),linhas:r.linhas};
      (r.temAcorde? cc : sc).push(it);
    });
    secoes.push({chave:'cantor',nome:'CANTOR CRISTÃO',tipo:'num',com:cc,sem:sc});
    /* HCC */
    var ch=[], sh=[], titulos={};
    try{ if(window.hccTodos) window.hccTodos().forEach(function(h){ titulos[h.n]=h; }); }catch(e){}
    var ns={}; Object.keys(titulos).forEach(function(n){ ns[n]=1; }); Object.keys(hccRows).forEach(function(n){ ns[n]=1; });
    Object.keys(ns).map(Number).sort(function(a,b){ return a-b; }).forEach(function(n){
      var r=hccRows[n]||{}, t0=titulos[n]||{};
      var ln=textoParaLinhas(r.texto||'');
      var tem=ln.some(function(x){ return x.t==='c'; });   /* só conta se tiver acordes */
      var tom=r.tom||''; if(!tom&&r.texto){ try{ tom=(window.detectarTom&&window.detectarTom(r.texto))||''; }catch(e){} }
      var it={id:'h'+n,num:n,titulo:limpa(r.titulo||t0.titulo||('Hino '+n)).trim(),sub:tom?'Tom: '+tom:'',linhas:ln};
      (tem? ch : sh).push(it);
    });
    secoes.push({chave:'hcc',nome:'HCC',nomeLongo:'HINÁRIO PARA O CULTO CRISTÃO (HCC)',tipo:'num',com:ch,sem:sh});
    /* HARPA */
    var ch2=[], sh2=[];
    (window.HARPA||[]).slice().sort(function(a,b){ return a.n-b.n; }).forEach(function(h){
      var r=hinoParaLinhas(h,edH[h.n]);
      var it={id:'r'+h.n,num:h.n,titulo:limpa(h.titulo).trim(),sub:h.tom?'Tom: '+h.tom:'',linhas:r.linhas};
      (r.temAcorde? ch2 : sh2).push(it);
    });
    secoes.push({chave:'harpa',nome:'HARPA CRISTÃ',tipo:'num',com:ch2,sem:sh2});
    return {secoes:secoes,avisos:avisos};
  }

  /* ---------------- layout ---------------- */
  var LH_TOC=6.0, LETRA_H=11, ALT_TOC=A4H-MT-MB-16;
  function paginaToc(itens){
    var pgs=[], at=[], usado=0;
    itens.forEach(function(it){
      var h= it.tipo==='letra'? LETRA_H : LH_TOC;
      if(usado+h>ALT_TOC){ pgs.push(at); at=[]; usado=0; }
      at.push(it); usado+=h;
    });
    if(at.length) pgs.push(at);
    for(var i=0;i<pgs.length-1;i++){ var p=pgs[i]; if(p.length&&p[p.length-1].tipo==='letra') pgs[i+1].unshift(p.pop()); }
    return pgs;
  }
  function itensToc(lista,tipo){
    var out=[], ult='';
    lista.forEach(function(m){
      if(tipo==='alfa'){ var l=inicial(m.titulo); if(l!==ult){ ult=l; out.push({tipo:'letra',l:l}); } }
      out.push({tipo:'m',m:m});
    });
    return out;
  }
  function altCab(m){ return 11 + (m.sub?5:0) + ((m.cred&&m.cred.length)? m.cred.length*3.6+1 : 0) + 3; }
  function layoutSecao(lista){
    var altUtil=A4H-MT-MB, pag=1, y=MT, rel={};
    lista.forEach(function(m,i){
      var ls=m.linhas, alt=altCab(m)+ls.length*LH, resta=A4H-MB-y;
      if(i>0){
        if(alt<=altUtil){ if(alt>resta){ pag++; y=MT; } else y+=5; }
        else { if(resta<altCab(m)+LH*10){ pag++; y=MT; } else y+=5; }
      }
      rel[m.id]=pag; y+=altCab(m);
      ls.forEach(function(l){ if(y+LH>A4H-MB){ pag++; y=MT; } y+=(l.t==='lab'?LH+0.8:LH); });
    });
    return {rel:rel,total:lista.length? pag : 0};
  }

  /* ---------------- desenho ---------------- */
  async function monta(dados,logo,prog){
    var JS=window.jspdf.jsPDF, secoes=dados.secoes, hoje=new Date();
    var dataTxt=('0'+hoje.getDate()).slice(-2)+'/'+('0'+(hoje.getMonth()+1)).slice(-2)+'/'+hoje.getFullYear();

    /* plano de páginas */
    var plano=[], p=1;     /* capa = 1 */
    var geralPaginas=1; p+=geralPaginas;
    secoes.forEach(function(s){
      s.pgToc=paginaToc(itensToc(s.com,s.tipo)); s.pgSem=s.sem.length? paginaToc(itensToc(s.sem,s.tipo)) : [];
      s.lay=layoutSecao(s.com);
      s.pTocIni=p+1; p+=s.pgToc.length;
      s.pSemIni=p+1; p+=s.pgSem.length;
      s.pConteudo=p+1; p+=s.lay.total;
      s.pIni=s.pTocIni;
    });
    var totalPag=p;

    var doc=new JS({unit:'mm',format:'a4',compress:true});
    doc.setProperties({title:'CIFRAS IBNM',author:'Ministério de Música IBNM',subject:'Cifras das músicas e hinos do ministério'});
    var pagSec={}; var nPag=1;
    function nova(sec){ doc.addPage(); nPag++; pagSec[nPag]=sec||''; }

    /* capa */
    doc.setFillColor(VERDE_ESC[0],VERDE_ESC[1],VERDE_ESC[2]); doc.rect(0,0,A4W,A4H,'F');
    doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(1.2); doc.rect(10,10,A4W-20,A4H-20); doc.setLineWidth(.35); doc.rect(13,13,A4W-26,A4H-26);
    if(logo){ try{ doc.addImage(logo,'PNG',(A4W-100)/2,38,100,100); }catch(e){} }
    doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(46); doc.text('CIFRAS',A4W/2,168,{align:'center'});
    doc.setTextColor(OURO[0],OURO[1],OURO[2]); doc.setFontSize(54); doc.text('IBNM',A4W/2,190,{align:'center'});
    doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(.8); doc.line(A4W/2-30,200,A4W/2+30,200);
    doc.setTextColor(255,255,255); doc.setFont('helvetica','normal'); doc.setFontSize(15); doc.text('Ministério de Música IBNM',A4W/2,212,{align:'center'});
    doc.setFontSize(10.5); doc.setTextColor(200,220,208);
    doc.text('Músicas  -  Cantor Cristão  -  HCC  -  Harpa Cristã',A4W/2,224,{align:'center'});
    doc.text('Gerado em '+dataTxt,A4W/2,231,{align:'center'});

    /* sumário geral */
    nova('');
    doc.setFillColor(VERDE[0],VERDE[1],VERDE[2]); doc.rect(0,0,A4W,22,'F'); doc.setFillColor(OURO[0],OURO[1],OURO[2]); doc.rect(0,22,A4W,1.6,'F');
    doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(18); doc.text('Sumário geral',ML,14.5);
    var y=MT+14;
    secoes.forEach(function(s){
      var cor=CORES_SEC[s.chave];
      doc.setFillColor(cor[0],cor[1],cor[2]); doc.roundedRect(ML,y,LARG,30,2,2,'F');
      doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.text(s.nomeLongo||s.nome,ML+6,y+10);
      doc.setFont('helvetica','normal'); doc.setFontSize(10.5);
      doc.text(s.com.length+' com cifra'+(s.sem.length?'   -   '+s.sem.length+' sem cifra':''),ML+6,y+17);
      doc.setFontSize(10); doc.text('Sumário: pág. '+s.pTocIni+(s.pgSem.length?'   -   Sem cifra: pág. '+s.pSemIni:'')+(s.lay.total?'   -   Cifras: pág. '+s.pConteudo:''),ML+6,y+24);
      try{ doc.link(ML,y,LARG,30,{pageNumber:s.pTocIni}); }catch(e){}
      y+=36;
    });
    pagSec[2]='';

    /* sumários + conteúdo de cada seção */
    var outRaiz=null; try{ doc.outline.add(null,'Capa',{pageNumber:1}); doc.outline.add(null,'Sumário geral',{pageNumber:2}); }catch(e){}
    function cabecalho(titulo,cor){
      doc.setFillColor(cor[0],cor[1],cor[2]); doc.rect(0,0,A4W,22,'F'); doc.setFillColor(OURO[0],OURO[1],OURO[2]); doc.rect(0,22,A4W,1.6,'F');
      doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.text(titulo,ML,14.5);
    }
    function desenhaToc(paginas,titulo,s,comNum){
      var cor=CORES_SEC[s.chave], numeric=(s.tipo==='num');
      paginas.forEach(function(pg,pi){
        nova(s.nome);
        cabecalho(titulo+(paginas.length>1?'  ('+(pi+1)+'/'+paginas.length+')':''),cor);
        var y=MT+8;
        pg.forEach(function(it){
          if(it.tipo==='letra'){
            doc.setFillColor(234,244,238); doc.rect(ML,y,LARG,8,'F'); doc.setFillColor(cor[0],cor[1],cor[2]); doc.rect(ML,y,1.6,8,'F');
            doc.setTextColor(cor[0],cor[1],cor[2]); doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.text(it.l,ML+5,y+5.7); y+=LETRA_H; return;
          }
          var m=it.m, t=m.titulo, ar=(!numeric&&m.sub)? ' ('+m.sub+')' : '';
          var x0=ML+3, maxW=LARG-(comNum?18:3);
          doc.setFontSize(10.5);
          if(numeric){ doc.setFont('helvetica','bold'); doc.setTextColor(cor[0],cor[1],cor[2]); doc.text(String(m.num),ML+11,y+4.3,{align:'right'}); x0=ML+14; maxW-=11; }
          function wN(x){ doc.setFont('helvetica','normal'); return doc.getTextWidth(x); }
          function wB(x){ doc.setFont('helvetica','bold'); return doc.getTextWidth(x); }
          var t0=t; while(wN(t)+wB(ar)>maxW && t.length>12) t=t.slice(0,-2);
          if(t!==t0) t=t.replace(/\s+$/,'')+'...';
          while(wN(t)+wB(ar)>maxW && ar.length>8) ar=ar.slice(0,-5).replace(/\s+$/,'')+'...)';
          doc.setFont('helvetica','normal'); doc.setTextColor(TXT[0],TXT[1],TXT[2]); doc.text(t,x0,y+4.3); var wt=wN(t);
          if(ar){ doc.setFont('helvetica','bold'); doc.text(ar,x0+wt,y+4.3); wt+=wB(ar); }
          if(comNum){
            var pn=String(s.pConteudo-1+s.lay.rel[m.id]); doc.setFont('helvetica','bold'); var wn=doc.getTextWidth(pn);
            doc.setFont('helvetica','normal'); doc.setTextColor(150,160,155); var xa=x0+wt+2, xb=ML+LARG-wn-3;
            if(xb>xa){ var pts=Math.floor((xb-xa)/doc.getTextWidth('.')); doc.text(new Array(Math.max(pts,0)+1).join('.'),xa,y+4.3); }
            doc.setTextColor(cor[0],cor[1],cor[2]); doc.setFont('helvetica','bold'); doc.text(pn,ML+LARG,y+4.3,{align:'right'});
            try{ doc.link(ML,y,LARG,LH_TOC,{pageNumber:s.pConteudo-1+s.lay.rel[m.id]}); }catch(e){}
          }
          y+=LH_TOC;
        });
      });
    }
    var feitas=0, totalHin=0; secoes.forEach(function(s){ totalHin+=s.com.length; });
    for(var si=0;si<secoes.length;si++){
      var s=secoes[si], cor=CORES_SEC[s.chave], num=(s.tipo==='num');
      var raiz=null; try{ raiz=doc.outline.add(null,s.nome,{pageNumber:s.pTocIni}); }catch(e){}
      desenhaToc(s.pgToc,s.nome+' - Sumário',s,true);
      if(s.sem.length) desenhaToc(s.pgSem,s.nome+' - Sem cifra',s,false);
      if(!s.com.length) continue;
      /* conteúdo */
      nova(s.nome);
      var pag=1, yy=MT; /* já estamos na 1ª página do conteúdo */
      var altUtil=A4H-MT-MB;
      function reponto(){ doc.setFont('courier','normal'); doc.setFontSize(FS); doc.setTextColor(TXT[0],TXT[1],TXT[2]); }
      for(var i=0;i<s.com.length;i++){
        var m=s.com[i], ls=m.linhas, alt=altCab(m)+ls.length*LH, resta=A4H-MB-yy;
        if(i>0){
          if(alt<=altUtil){ if(alt>resta){ nova(s.nome); pag++; yy=MT; } else yy+=5; }
          else { if(resta<altCab(m)+LH*10){ nova(s.nome); pag++; yy=MT; } else yy+=5; }
        }
        /* cabeçalho da cifra */
        var xT=ML;
        if(num){ doc.setFillColor(cor[0],cor[1],cor[2]); doc.roundedRect(ML,yy,16,9,1.5,1.5,'F'); doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(String(m.num).length>3?10:12); doc.text(String(m.num),ML+8,yy+6.3,{align:'center'}); xT=ML+19; }
        var fsT=15, tt=m.titulo; doc.setFont('helvetica','bold');
        for(;fsT>10;fsT-=1){ doc.setFontSize(fsT); if(doc.getTextWidth(tt)<=LARG-(xT-ML)) break; }
        doc.setFontSize(fsT); while(doc.getTextWidth(tt)>LARG-(xT-ML) && tt.length>8) tt=tt.slice(0,-2);
        if(tt!==m.titulo) tt=tt.replace(/\s+$/,'')+'...';
        doc.setTextColor(cor[0],cor[1],cor[2]); doc.text(tt,xT,yy+6.4);
        var yc=yy+11;
        if(m.sub){ doc.setFont('helvetica','italic'); doc.setFontSize(9.5); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]); doc.text(m.sub,ML,yc+2.5); yc+=5; }
        if(m.cred&&m.cred.length){ doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]); m.cred.forEach(function(c){ doc.text(c,ML,yc+2.2); yc+=3.6; }); yc+=1; }
        doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(.6); doc.line(ML,yc+1,ML+LARG,yc+1);
        try{ doc.outline.add(raiz,(num?m.num+' - ':'')+m.titulo,{pageNumber:nPag}); }catch(e){}
        yy+=altCab(m);
        reponto();
        var modo='';   /* evita trocar a fonte a cada linha */
        for(var k=0;k<ls.length;k++){
          var l=ls[k], h=(l.t==='lab'? LH+0.8 : LH);
          if(yy+LH>A4H-MB){ nova(s.nome); pag++; yy=MT; modo=''; }
          if(l.t!=='b' && l.s){
            if(l.t==='c'){ if(modo!=='c'){ doc.setFont('courier','bold'); doc.setTextColor(ACORDE[0],ACORDE[1],ACORDE[2]); doc.setFontSize(FS); modo='c'; } }
            else if(l.t==='lab'){ doc.setFont('helvetica','bold'); doc.setTextColor(cor[0],cor[1],cor[2]); doc.setFontSize(9); modo='lab'; }
            else { if(modo!=='l'){ doc.setFont('courier','normal'); doc.setTextColor(TXT[0],TXT[1],TXT[2]); doc.setFontSize(FS); modo='l'; } }
            doc.text(l.s,ML,yy+3.4);
          }
          yy+=h;
        }
        feitas++;
        if(i%25===0){ prog('Desenhando cifras… '+feitas+' de '+totalHin); await pausa(); }
      }
    }

    /* rodapé */
    var tot=doc.getNumberOfPages();
    for(var q=2;q<=tot;q++){
      doc.setPage(q); doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);
      doc.setDrawColor(210,220,214); doc.setLineWidth(.2); doc.line(ML,A4H-14,A4W-MR,A4H-14);
      doc.text('CIFRAS IBNM'+(pagSec[q]?'  -  '+pagSec[q]:''),ML,A4H-9.5); doc.text(String(q),A4W-MR,A4H-9.5,{align:'right'});
    }
    return {doc:doc,totalPag:tot,planoTotal:totalPag};
  }

  /* ---------------- ação do botão ---------------- */
  window.pdfCifrasGerar=async function(){
    if(typeof ehAdmin==='function' && !ehAdmin()) return;
    function tela(t,sub){ abrirModal('<h3>🎸 PDF de todas as cifras</h3><div style="padding:16px 4px;text-align:center;color:#334"><div style="font-size:15px;font-weight:700">'+t+'</div>'+(sub?'<div style="font-size:12.5px;color:#667;margin-top:8px">'+sub+'</div>':'')+'</div>'); }
    try{
      tela('⏳ Buscando tudo no Supabase…','Músicas, Cantor Cristão, HCC e Harpa.');
      var prog=function(t){ tela('⏳ '+t,'Pode levar de 1 a 3 minutos. Não feche o app.'); };
      var dados=await coletar(prog);
      tela('⏳ Preparando o PDF…','Baixando a biblioteca de PDF (precisa de internet).');
      await carregaScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',function(){ return window.jspdf&&window.jspdf.jsPDF; });
      var logo=await logoDataURL(); await pausa();
      var r=await monta(dados,logo,prog);
      tela('⏳ Finalizando o arquivo…','Quase pronto.'); await pausa();
      var d=new Date(); var nome='CIFRAS_IBNM_'+d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2)+'.pdf';
      var blob=r.doc.output('blob'); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); },15000);
      var res=dados.secoes.map(function(s){ return '<b>'+(s.nomeLongo?'HCC':s.nome)+'</b>: '+s.com.length+' com cifra'+(s.sem.length?' · '+s.sem.length+' sem':''); }).join('<br>');
      abrirModal('<h3>✅ PDF gerado</h3><div style="padding:8px 2px;color:#334;line-height:1.7"><b>'+nome+'</b><br>'+res+'<br>'+r.totalPag+' páginas · '+(blob.size/1048576).toFixed(1)+' MB'+(dados.avisos.length?'<br><span style="color:#a33">⚠️ '+dados.avisos.join('<br>⚠️ ')+'</span>':'')+'<br><small>O arquivo foi baixado no aparelho.</small></div><div class="modal-acts"><button class="btn btn-primary" onclick="fecharModal()">Fechar</button></div>');
    }catch(e){
      abrirModal('<h3>Não consegui gerar o PDF</h3><div style="padding:8px 2px;color:#a33">'+String(e&&e.message||e)+'</div><div class="modal-acts"><button class="btn btn-dark" onclick="fecharModal()">Fechar</button><button class="btn btn-primary" onclick="pdfCifrasGerar()">Tentar de novo</button></div>');
    }
  };
  window.__pdfCifras={coletar:coletar,monta:monta,textoParaLinhas:textoParaLinhas,inlineParaPar:inlineParaPar};

  /* ---------------- botão na página Músicas (só ADM) ---------------- */
  function liga(){
    if(typeof ROTAS==='undefined' || !ROTAS.musicas || ROTAS.musicas.__pdfc) return;
    var o=ROTAS.musicas;
    var w=function(){
      var h=o.apply(this,arguments);
      try{
        if(typeof ehAdmin==='function' && ehAdmin() && typeof h==='string' && h.indexOf('id="listaMusicas"')>-1 && h.indexOf('pdfCifrasGerar')<0){
          h=h.replace('<div id="listaMusicas">','<button class="mini-btn" style="margin:0 0 12px 6px;background:#7a4e1a" onclick="pdfCifrasGerar()">🎸 PDF de todas as cifras</button>\n    <div id="listaMusicas">');
        }
      }catch(e){}
      return h;
    };
    w.__pdfc=1; ROTAS.musicas=w;
  }
  liga();
})();
