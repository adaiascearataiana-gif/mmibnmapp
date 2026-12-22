/* ============================================================
   v181 — 📄 PDF DE TODAS AS MÚSICAS (somente ADM)
   Músicas → "📄 PDF de todas as músicas".
   - Busca TODAS as músicas direto no Supabase (tabela musicas, em páginas de 1000).
   - Capa com a logo do ministério: "MÚSICAS MMIBNM".
   - Sumário em ordem alfabética (com número da página e link) das músicas COM letra.
   - Sumário separado só com os títulos das músicas SEM letra.
   - Em seguida, todas as letras em ordem alfabética.
   ============================================================ */
(function(){
  'use strict';
  var A4W=210, A4H=297, ML=20, MR=20, MT=22, MB=20;
  var VERDE=[15,81,50], VERDE_ESC=[11,61,38], OURO=[232,185,35], CINZA=[110,122,116], TXT=[31,45,39];

  function sem(s){ return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  /* só caracteres que as fontes padrão do PDF conseguem desenhar */
  function limpa(s){
    s=String(s==null?'':s).normalize('NFC').replace(/\r\n?/g,'\n').replace(/\t/g,'    ').replace(/\u00a0/g,' ')
      .replace(/[\u2018\u2019\u201B]/g,"'").replace(/[\u201C\u201D\u201E]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\u2026/g,'...')
      .replace(/[\u200B-\u200F\uFE0F\u2060]/g,'');
    var o=''; for(var i=0;i<s.length;i++){ var c=s.charCodeAt(i); if(c===10||(c>=32&&c<=126)||(c>=160&&c<=255)) o+=s[i]; else if(c===0x2022) o+='-'; }
    return o;
  }
  function chaveOrdem(t){ var k=sem(t); return k; }
  function inicial(t){ var k=sem(t).charAt(0).toUpperCase(); return /[A-Z]/.test(k)? k : '#'; }
  function temLetra(m){ return !!String(m.letra||'').replace(/\s+/g,'').length; }
  function temCifra(m){ return !!String(m.cifra||'').replace(/<[^>]+>/g,'').replace(/\s+/g,'').length; }

  /* ---------------- dados: TUDO do Supabase ---------------- */
  async function carregaMusicas(prog){
    var todas=[], de=0, passo=1000, erro=null;
    try{
      for(;;){
        var r=await sb.from('musicas').select('id,titulo,artista,letra,cifra').order('titulo',{ascending:true}).range(de,de+passo-1);
        if(r.error) throw r.error;
        var d=r.data||[]; todas=todas.concat(d); prog&&prog('Buscando no Supabase… '+todas.length+' músicas');
        if(d.length<passo) break; de+=passo;
      }
    }catch(e){ erro=e; }
    if(erro || !todas.length){
      /* sem conexão: usa o que o app já tem no aparelho */
      var loc=(window.DB&&DB.musicas)||[]; if(!todas.length) todas=loc.slice();
      return {lista:todas, aviso: erro? 'Não consegui falar com o Supabase ('+(erro.message||erro)+'); usei as músicas guardadas no aparelho.':''};
    }
    /* complementa com músicas que só existem no aparelho (ainda não sincronizadas) */
    try{ var ids={}; todas.forEach(function(m){ ids[m.id]=1; });
      ((window.DB&&DB.musicas)||[]).forEach(function(m){ if(m&&m.id&&!ids[m.id]) todas.push(m); }); }catch(e){}
    return {lista:todas, aviso:''};
  }

  function carregaScript(src,teste){
    return new Promise(function(ok,err){
      if(teste()) return ok();
      var s=document.createElement('script'); s.src=src; s.onload=function(){ teste()?ok():err(new Error('lib')); }; s.onerror=function(){ err(new Error('falha ao baixar biblioteca do PDF (precisa de internet)')); };
      document.head.appendChild(s);
    });
  }
  function logoDataURL(){
    return fetch('icon-512.png').then(function(r){ return r.blob(); }).then(function(b){ return new Promise(function(ok){ var f=new FileReader(); f.onload=function(){ ok(f.result); }; f.readAsDataURL(b); }); }).catch(function(){ return null; });
  }

  /* ---------------- layout do sumário (igual nas duas passagens) ---------------- */
  var LH_TOC=6.2, LETRA_H=11;
  function paginaToc(itens,altUtil){
    var pgs=[], atual=[], usado=0;
    itens.forEach(function(it){
      var h= it.tipo==='letra'? LETRA_H : LH_TOC;
      if(usado+h>altUtil){ pgs.push(atual); atual=[]; usado=0; }
      /* letra nunca fica sozinha no fim da página */
      atual.push(it); usado+=h;
    });
    if(atual.length) pgs.push(atual);
    /* se a última linha de uma página é uma letra, empurra para a próxima */
    for(var i=0;i<pgs.length-1;i++){ var p=pgs[i]; if(p.length&&p[p.length-1].tipo==='letra'){ pgs[i+1].unshift(p.pop()); } }
    return pgs;
  }
  function itensToc(musicas,comPagina){
    var out=[], ult='';
    musicas.forEach(function(m){ var l=inicial(m.titulo); if(l!==ult){ ult=l; out.push({tipo:'letra',l:l}); } out.push({tipo:'m',m:m}); });
    return out;
  }

  /* ---------------- altura de uma música ---------------- */
  var LH=5.1, FS=11;
  function linhasDaMusica(doc,m,larg){
    doc.setFont('helvetica','normal'); doc.setFontSize(FS);
    var linhas=[]; limpa(m.letra).replace(/\s+$/,'').split('\n').forEach(function(l){
      if(!l.trim()){ linhas.push(''); return; }
      doc.splitTextToSize(l.replace(/\s+$/,''),larg).forEach(function(x){ linhas.push(x); });
    });
    /* tira linhas em branco repetidas */
    var o=[]; linhas.forEach(function(l){ if(l===''&&o.length&&o[o.length-1]==='') return; o.push(l); });
    while(o.length&&o[0]==='') o.shift();
    return o;
  }
  var CAB_H=14;   /* título + artista + filete */

  /* ---------------- montagem ---------------- */
  async function monta(com, sem_, logo, prog){
    var JS=window.jspdf.jsPDF, larg=A4W-ML-MR, altBase=A4H-MT-MB;
    var hoje=new Date(), dataTxt=('0'+hoje.getDate()).slice(-2)+'/'+('0'+(hoje.getMonth()+1)).slice(-2)+'/'+hoje.getFullYear();
    var tocItens=itensToc(com), altToc=A4H-MT-MB-16;
    var pgToc=paginaToc(tocItens,altToc);
    var semItens=itensToc(sem_), pgSem=sem_.length? paginaToc(semItens,altToc) : [];
    var primeiraMusica=1+pgToc.length+pgSem.length+1;     /* capa + sumários + 1 */

    /* ---- passagem 1: descobre a página de cada música (sem desenhar) ---- */
    function fluxo(doc,desenha){
      var pag=primeiraMusica, y=MT, pagina={}; if(desenha){ doc.setPage(pag); }
      function nova(){ pag++; y=MT; if(desenha){ doc.addPage(); } }
      com.forEach(function(m,i){
        var ls=linhasDaMusica(doc,m,larg), alt=CAB_H+ls.length*LH, resta=A4H-MB-y;
        if(i>0){
          if(alt<=altBase){ if(alt>resta) nova(); else y+=4; }             /* cabe numa página: não parte */
          else { if(resta<CAB_H+LH*8) nova(); else y+=4; }                  /* longa: começa se couberem 8 linhas */
        }
        pagina[m.id]=pag;
        if(desenha){
          doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(VERDE[0],VERDE[1],VERDE[2]);
          var tl=doc.splitTextToSize(limpa(m.titulo),larg); doc.text(tl[0]+(tl.length>1?'...':''),ML,y+6);
          var yy=y+6;
          if(m.artista){ doc.setFont('helvetica','italic'); doc.setFontSize(10); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]); doc.text(limpa(m.artista),ML,y+11); yy=y+11; }
          doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(.6); doc.line(ML,yy+2.2,ML+larg,yy+2.2);
          try{ doc.outline.add(null,limpa(m.titulo),{pageNumber:pag}); }catch(e){}
        }
        y+=CAB_H;
        doc.setFont('helvetica','normal'); doc.setFontSize(FS); doc.setTextColor(TXT[0],TXT[1],TXT[2]);
        ls.forEach(function(l){
          if(y+LH>A4H-MB){ nova(); if(desenha){ doc.setFont('helvetica','normal'); doc.setFontSize(FS); doc.setTextColor(TXT[0],TXT[1],TXT[2]); } }
          if(desenha&&l) doc.text(l,ML,y+3.6);
          y+=LH;
        });
      });
      return {paginas:pagina,total:pag};
    }
    var seco=new JS({unit:'mm',format:'a4'});
    var r1=fluxo(seco,false);
    prog&&prog('Montando o PDF…');

    /* ---- passagem 2: desenha de verdade ---- */
    var doc=new JS({unit:'mm',format:'a4',compress:true});
    doc.setProperties({title:'MÚSICAS MMIBNM',author:'Ministério de Música IBNM',subject:'Letras das músicas do ministério'});

    /* capa */
    doc.setFillColor(VERDE_ESC[0],VERDE_ESC[1],VERDE_ESC[2]); doc.rect(0,0,A4W,A4H,'F');
    doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(1.2); doc.rect(10,10,A4W-20,A4H-20);
    doc.setLineWidth(.35); doc.rect(13,13,A4W-26,A4H-26);
    if(logo){ try{ doc.addImage(logo,'PNG',(A4W-100)/2,38,100,100); }catch(e){} }
    doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(44); doc.text('MÚSICAS',A4W/2,168,{align:'center'});
    doc.setTextColor(OURO[0],OURO[1],OURO[2]); doc.setFontSize(54); doc.text('MMIBNM',A4W/2,190,{align:'center'});
    doc.setDrawColor(OURO[0],OURO[1],OURO[2]); doc.setLineWidth(.8); doc.line(A4W/2-30,200,A4W/2+30,200);
    doc.setTextColor(255,255,255); doc.setFont('helvetica','normal'); doc.setFontSize(15); doc.text('Ministério de Música IBNM',A4W/2,212,{align:'center'});
    doc.setFontSize(11); doc.setTextColor(200,220,208);
    doc.text(com.length+' músicas com letra'+(sem_.length?'  •  '+sem_.length+' sem letra':''),A4W/2,224,{align:'center'});
    doc.text('Gerado em '+dataTxt,A4W/2,231,{align:'center'});

    /* sumários */
    function desenhaToc(paginas,titulo,comNum){
      paginas.forEach(function(pg,pi){
        doc.addPage();
        doc.setFillColor(VERDE[0],VERDE[1],VERDE[2]); doc.rect(0,0,A4W,22,'F');
        doc.setFillColor(OURO[0],OURO[1],OURO[2]); doc.rect(0,22,A4W,1.6,'F');
        doc.setTextColor(255,255,255); doc.setFont('helvetica','bold'); doc.setFontSize(18);
        doc.text(titulo+(paginas.length>1?'  ('+(pi+1)+'/'+paginas.length+')':''),ML,14.5);
        var y=MT+8;
        pg.forEach(function(it){
          if(it.tipo==='letra'){
            doc.setFillColor(234,244,238); doc.rect(ML,y,larg,8,'F');
            doc.setFillColor(VERDE[0],VERDE[1],VERDE[2]); doc.rect(ML,y,1.6,8,'F');
            doc.setTextColor(VERDE[0],VERDE[1],VERDE[2]); doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.text(it.l,ML+5,y+5.7);
            y+=LETRA_H; return;
          }
          var m=it.m, t=limpa(m.titulo), ar=m.artista? limpa(m.artista).replace(/\s+/g,' ').trim() : '';
          var apos=ar? ' ('+ar+')' : '';
          var maxW=larg-(comNum?18:(temCifra(m)?24:2));
          doc.setFontSize(10.5);
          function wN(x){ doc.setFont('helvetica','normal'); return doc.getTextWidth(x); }
          function wB(x){ doc.setFont('helvetica','bold'); return doc.getTextWidth(x); }
          /* se não couber, encurta primeiro o título; depois o artista */
          var t0=t;
          while(wN(t)+wB(apos)>maxW && t.length>12) t=t.slice(0,-2);
          if(t!==t0) t=t.replace(/\s+$/,'')+'...';
          while(wN(t)+wB(apos)>maxW && apos.length>8) apos=apos.slice(0,-5).replace(/\s+$/,'')+'...)';
          doc.setFont('helvetica','normal'); doc.setTextColor(TXT[0],TXT[1],TXT[2]); doc.text(t,ML+3,y+4.3);
          var wt=wN(t);
          if(apos){ doc.setFont('helvetica','bold'); doc.text(apos,ML+3+wt,y+4.3); wt+=wB(apos); }
          if(comNum){
            var n=String(r1.paginas[m.id]); doc.setFont('helvetica','bold'); var wn=doc.getTextWidth(n);
            doc.setFont('helvetica','normal'); doc.setTextColor(150,160,155); var x0=ML+3+wt+2, x1=ML+larg-wn-3; if(x1>x0){ var pts=Math.floor((x1-x0)/doc.getTextWidth('.')); doc.text(new Array(Math.max(pts,0)+1).join('.'),x0,y+4.3); }
            doc.setTextColor(VERDE[0],VERDE[1],VERDE[2]); doc.setFont('helvetica','bold'); doc.text(n,ML+larg,y+4.3,{align:'right'});
            try{ doc.link(ML,y,larg,LH_TOC,{pageNumber:r1.paginas[m.id]}); }catch(e){}
          }else if(temCifra(m)){
            doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]); doc.text('(tem cifra)',ML+larg,y+4.3,{align:'right'});
          }
          y+=LH_TOC;
        });
      });
    }
    desenhaToc(pgToc,'Sumário',true);
    if(sem_.length) desenhaToc(pgSem,'Sumário - músicas sem letra',false);
    try{ doc.outline.add(null,'Capa',{pageNumber:1}); doc.outline.add(null,'Sumário',{pageNumber:2}); }catch(e){}

    /* letras */
    doc.addPage(); fluxo(doc,true);

    /* rodapé (menos na capa) */
    var tot=doc.getNumberOfPages();
    for(var p=2;p<=tot;p++){
      doc.setPage(p); doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(CINZA[0],CINZA[1],CINZA[2]);
      doc.setDrawColor(210,220,214); doc.setLineWidth(.2); doc.line(ML,A4H-14,A4W-MR,A4H-14);
      doc.text('MÚSICAS MMIBNM',ML,A4H-9.5); doc.text(String(p),A4W-MR,A4H-9.5,{align:'right'});
    }
    return doc;
  }
  var larg=A4W-ML-MR;

  /* ---------------- ação do botão ---------------- */
  window.pdfMusicasGerar=async function(){
    if(typeof ehAdmin==='function' && !ehAdmin()) return;
    function tela(t,sub){ abrirModal('<h3>📄 PDF de todas as músicas</h3><div style="padding:16px 4px;text-align:center;color:#334"><div style="font-size:15px;font-weight:700">'+t+'</div>'+(sub?'<div style="font-size:12.5px;color:#667;margin-top:8px">'+sub+'</div>':'')+'</div>'); }
    try{
      tela('⏳ Buscando as músicas no Supabase…','Isso pode levar alguns segundos.');
      var prog=function(t){ tela('⏳ '+t); };
      var r=await carregaMusicas(prog);
      var todas=r.lista.filter(function(m){ return m&&String(m.titulo||'').trim(); });
      if(!todas.length){ tela('Nenhuma música encontrada.'); return; }
      /* remove duplicatas exatas (mesmo id) e ordena A–Z */
      var vistos={}; todas=todas.filter(function(m){ if(vistos[m.id]) return false; vistos[m.id]=1; return true; });
      var ord=function(a,b){ var x=chaveOrdem(a.titulo), y=chaveOrdem(b.titulo); return x<y?-1:x>y?1:0; };
      var com=todas.filter(temLetra).sort(ord), sem_=todas.filter(function(m){ return !temLetra(m); }).sort(ord);
      tela('⏳ Preparando o PDF…','Baixando a biblioteca de PDF (precisa de internet).');
      await carregaScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',function(){ return window.jspdf&&window.jspdf.jsPDF; });
      var logo=await logoDataURL();
      await new Promise(function(ok){ setTimeout(ok,50); });
      tela('⏳ Montando o PDF…',com.length+' músicas com letra · '+sem_.length+' sem letra');
      await new Promise(function(ok){ setTimeout(ok,50); });
      var doc=await monta(com,sem_,logo,prog);
      var d=new Date(); var nome='MUSICAS_MMIBNM_'+d.getFullYear()+('0'+(d.getMonth()+1)).slice(-2)+('0'+d.getDate()).slice(-2)+'.pdf';
      var blob=doc.output('blob'); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(a.href); },8000);
      abrirModal('<h3>✅ PDF gerado</h3><div style="padding:8px 2px;color:#334;line-height:1.6"><b>'+nome+'</b><br>'+com.length+' músicas com letra no sumário<br>'+sem_.length+' músicas sem letra (sumário separado)<br>'+doc.getNumberOfPages()+' páginas'+(r.aviso?'<br><span style="color:#a33">⚠️ '+r.aviso+'</span>':'')+'<br><small>O arquivo foi baixado no aparelho.</small></div><div class="modal-acts"><button class="btn btn-primary" onclick="fecharModal()">Fechar</button></div>');
    }catch(e){
      abrirModal('<h3>Não consegui gerar o PDF</h3><div style="padding:8px 2px;color:#a33">'+String(e&&e.message||e)+'</div><div class="modal-acts"><button class="btn btn-dark" onclick="fecharModal()">Fechar</button><button class="btn btn-primary" onclick="pdfMusicasGerar()">Tentar de novo</button></div>');
    }
  };
  window.__pdfMusicasMonta=monta;   /* para testes */

  /* ---------------- botão na página Músicas (só ADM) ---------------- */
  function liga(){
    if(typeof ROTAS==='undefined' || !ROTAS.musicas || ROTAS.musicas.__pdfm) return;
    var o=ROTAS.musicas;
    var w=function(){
      var h=o.apply(this,arguments);
      try{
        if(typeof ehAdmin==='function' && ehAdmin() && typeof h==='string' && h.indexOf('id="listaMusicas"')>-1 && h.indexOf('pdfMusicasGerar')<0){
          h=h.replace('<div id="listaMusicas">','<button class="mini-btn" style="margin:0 0 12px 6px;background:#8a2d2d" onclick="pdfMusicasGerar()">📄 PDF de todas as músicas</button>\n    <div id="listaMusicas">');
        }
      }catch(e){}
      return h;
    };
    w.__pdfm=1; ROTAS.musicas=w;
  }
  liga();
})();
