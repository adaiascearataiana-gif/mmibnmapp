/* ============================================================
   MM IBNM — Músicas que já cantamos: filtros (v0.6.0)
   Letra (A–Z), cantor/artista, culto, evento, mês, data e dia;
   ordenar por data ou A–Z; lista agrupada por culto.
============================================================ */
(function(){
'use strict';
const e = s => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sem = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const MESES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const minus=/^(da|de|do|das|dos|e|em|na|no)$/i;
function tit(s){ return String(s||'').trim().toLowerCase().replace(/(^|[\s(\/-])(\S+)/g,(m,a,w)=>a+((a&&minus.test(w))?w:w.charAt(0).toUpperCase()+w.slice(1))).replace(/\bEbd\b/,'EBD').replace(/\bHca\b/,'HCA'); }

/* ---- leitura de cada registro ---- */
function dataDe(m){ const ds=String(m.d||'').match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/g)||[]; const ult=ds[ds.length-1]; if(!ult) return null;
  const p=ult.split('/'); let a=p[2]?+p[2]:new Date().getFullYear(); if(a<100) a+=2000; const d=new Date(a,+p[1]-1,+p[0],12); return isNaN(d)?null:d; }
const fmt = d => d? String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear() : 'Sem data';
const chaveMes = d => d? d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0') : '';
function tituloLimpo(t){ return String(t||'').replace(/^\s*\d+\s*[-–.:]\s*/,'').trim(); }
function letra(m){ const c=sem(tituloLimpo(m.m)).replace(/^[^a-z0-9]+/,'').charAt(0).toUpperCase(); return /[A-Z]/.test(c)?c:'#'; }
function artista(m){ const a=String(m.a||'').trim(); return (!a||/^x+$/i.test(a)||/^-+$/.test(a))? 'Não informado' : a; }
function partes(ev){ const t=String(ev||'').replace(/\n/g,' ').trim(); const m=t.match(/^(.*?)\s*\((.+)\)\s*$/); return m? [m[1].trim(),m[2].trim()] : [t,'']; }
const ehCulto = s => /culto|ebd|escola b/i.test(s);
function culto(m){ const [a,b]=partes(m.e); if(!a&&!b) return 'Não informado'; if(ehCulto(a)) return tit(a); if(ehCulto(b)) return tit(b); return tit(a); }
function evento(m){ const [a,b]=partes(m.e); if(!a&&!b) return 'Não informado';
  if(ehCulto(a)){ if(b) return tit(b); if(/^ebd$|escola b/i.test(a)) return 'Culto regular'; const x=a.replace(/culto\s*(d[aeo]s?\s*)?/i,'').trim(); return /^(noite|manh[aã]|tarde|doutrina|ora[cç][aã]o)$/i.test(x)||!x? 'Culto regular' : tit(x); }
  return b && !ehCulto(b) ? tit(a)+' ('+b+')' : tit(a); }
let CACHE=null, CACHE_REF=null;
function temaDe(tit){
  try{
    const k=sem(tituloLimpo(tit));
    const arr=(typeof DB!=='undefined'&&DB.musicas)||[];
    for(let i=0;i<arr.length;i++){ const t=String(arr[i].tema||'').trim(); if(t && sem(tituloLimpo(arr[i].titulo))===k) return t; }
  }catch(e){}
  return '';
}
function dados(){
  if(CACHE && CACHE_REF===MUSICAS_CANTADAS) return CACHE;
  CACHE_REF=MUSICAS_CANTADAS;
  CACHE=(MUSICAS_CANTADAS||[]).map((m,i)=>{ const dt=dataDe(m); return {m,i,dt,data:fmt(dt),mes:chaveMes(dt),ano:dt?String(dt.getFullYear()):'',letra:letra(m),artista:artista(m),culto:culto(m),evento:evento(m),tema:temaDe(m.m),cantor:String(m.cantor||''),dia:tit(String(m.di||'').replace(/\n/g,' ')),busca:sem([m.m,m.a,m.e,m.d,m.di,m.t,m.cantor].join(' '))}; });
  return CACHE;
}

/* ---- estado dos filtros ---- */
const F={q:'',letra:'',artista:'',culto:'',evento:'',mes:'',ano:'',data:'',dia:'',tema:'',ord:(function(){ try{ return localStorage.getItem('ibnm_ct_ord')||'recentes'; }catch(e){ return 'recentes'; } })()};
function filtrar(){
  const q=sem(F.q).split(/\s+/).filter(Boolean);
  let r=dados().filter(x=>(!F.letra||x.letra===F.letra)&&(!F.artista||x.artista===F.artista)&&(!F.culto||x.culto===F.culto)&&(!F.evento||x.evento===F.evento)&&(!F.mes||x.mes===F.mes)&&(!F.ano||x.ano===F.ano)&&(!F.data||x.data===F.data)&&(!F.dia||x.dia===F.dia)&&(!F.tema||x.tema===F.tema)&&q.every(t=>x.busca.includes(t)));
  const porData=(a,b)=>((b.dt?b.dt.getTime():0)-(a.dt?a.dt.getTime():0))||(a.i-b.i);
  if(F.ord==='recentes') r.sort(porData);
  else if(F.ord==='antigas') r.sort((a,b)=>-porData(a,b));
  else if(F.ord==='az') r.sort((a,b)=>tituloLimpo(a.m.m).localeCompare(tituloLimpo(b.m.m),'pt'));
  else if(F.ord==='mais'){ const cnt={}; dados().forEach(x=>{ const k=sem(tituloLimpo(x.m.m)); cnt[k]=(cnt[k]||0)+1; }); r.sort((a,b)=>(cnt[sem(tituloLimpo(b.m.m))]-cnt[sem(tituloLimpo(a.m.m))])||tituloLimpo(a.m.m).localeCompare(tituloLimpo(b.m.m),'pt')); }
  return r;
}
function opcoes(campo,valorAtual,rotulo,ordenar){
  const cnt={}; dados().forEach(x=>{ const v=x[campo]; if(v) cnt[v]=(cnt[v]||0)+1; });
  let ks=Object.keys(cnt); ks.sort(ordenar||((a,b)=>a.localeCompare(b,'pt')));
  return '<option value="">'+rotulo+'</option>'+ks.map(k=>'<option value="'+e(k)+'" '+(k===valorAtual?'selected':'')+'>'+e(campo==='mes'?nomeMes(k):k)+' ('+cnt[k]+')</option>').join('');
}
function nomeMes(k){ if(!k) return ''; const [a,m]=k.split('-'); return MESES[+m-1]+'/'+a; }
function item(x){
  const m=x.m;
  const idMus=(typeof acharMusicaApp==='function'&&acharMusicaApp(m.m))||(typeof acharCifraApp==='function'&&acharCifraApp(m.m));
  const hinoN=typeof acharHinoApp==='function'&&acharHinoApp(m.m);
  const mm2=idMus?DB.musicas.find(y=>y.id===idMus):null;
  const yt=m.w?'<a class="fc-yt" href="'+e(m.w)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">▶ YouTube</a>':'';
  const badge=(mm2&&mm2.cifra)?'<span class="fc-badge">cifra ✓</span>':(hinoN?'<span class="fc-badge">📖 hino</span>':(mm2?'<span class="fc-badge">sem cifra</span>':''));
  const stBtn='<button type="button" class="fc-stats" data-n="'+e(m.m)+'" onclick="event.stopPropagation();abrirEstatisticasMusica(this.dataset.n)">📊 Estatísticas</button>';
  return '<div class="fc-item" data-n="'+e(m.m)+'" data-a="'+e(m.a||'')+'" onclick="abrirPorTitulo(this.dataset.n,this.dataset.a)" style="cursor:pointer"><div class="fc-main"><div class="fc-t">'+e(m.m)+'</div>'+
    '<div class="fc-a">'+e(x.artista)+(x.cantor?' · 🎤 '+e(x.cantor):'')+(m.t&&!/^x+$/i.test(String(m.t).trim())?' · Tom '+e(m.t):'')+'</div>'+
    (F.ord==='recentes'||F.ord==='antigas'?'':'<div class="fc-meta">'+e(x.data)+' · '+e(x.culto)+(x.evento!=='Culto regular'?' · '+e(x.evento):'')+'</div>')+
    '</div><div class="fc-side">'+badge+yt+stBtn+'</div></div>';
}
function listaHTML(){
  const r=filtrar();
  if(!r.length) return '<div class="empty"><div class="big">🎶</div>Nenhuma música com esses filtros.</div>';
  if(F.ord==='recentes'||F.ord==='antigas'){
    let h='', grupo='';
    r.forEach(x=>{ const g=x.data+'|'+x.m.e; if(g!==grupo){ grupo=g; h+='<div class="ct-grp"><b>📅 '+e(x.data)+'</b>'+(x.dia?' · '+e(x.dia):'')+'<span>'+e(x.culto)+(x.evento!=='Culto regular'?' · '+e(x.evento):'')+'</span></div>'; } h+=item(x); });
    return h;
  }
  return r.map(item).join('');
}
function ativos(){ return ['letra','artista','culto','evento','mes','ano','data','dia','tema'].filter(k=>F[k]).length+(F.q?1:0); }
function atualiza(){
  const l=document.getElementById('fcLista'); if(l) l.innerHTML=listaHTML();
  const c=document.getElementById('ctCont'); if(c) c.textContent=filtrar().length+' de '+dados().length+' registros';
  const b=document.getElementById('ctLimpa'); if(b) b.style.display=ativos()?'':'none';
}
window.ctFiltro=function(k,v){ F[k]=v; if(k==='mes'||k==='ano') F.data=''; if(k==='ord'){ try{ localStorage.setItem('ibnm_ct_ord',v); }catch(e){} } if(['letra','mes','ano','ord'].includes(k)) { go('cantadas'); return; } atualiza(); };
window.ctOrdem=function(){ F.ord=(F.ord==='recentes')?'antigas':'recentes'; try{ localStorage.setItem('ibnm_ct_ord',F.ord); }catch(e){} go('cantadas'); };
window.ctBusca=function(v){ F.q=v; atualiza(); };
window.ctLimpar=function(){ Object.assign(F,{q:'',letra:'',artista:'',culto:'',evento:'',mes:'',ano:'',data:'',dia:'',tema:''}); go('cantadas'); };
/* ---- v178: exporta uma PLANILHA EXCEL formatada (.xlsx): título, cores, bordas, filtros,
        linhas zebradas, link clicável, aba de resumo. Se não conseguir, cai no CSV simples. ---- */
function ctCsvSimples(rows){
  const q=s=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"';
  const lin=['data;dia;evento;musica;artista;cantor;tom;link'];
  rows.forEach(x=>{ const m=x.m; lin.push([x.data,x.dia,x.evento,m.m,x.artista,x.cantor||'',m.t||'',m.w||''].map(q).join(';')); });
  const blob=new Blob(['\ufeff'+lin.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='historico_musicas.csv';
  document.body.appendChild(a); a.click(); a.remove();
  toast('CSV exportado ✓ ('+rows.length+' registros)');
}
function carregaExcelJS(){
  return new Promise((ok,err)=>{
    if(window.ExcelJS) return ok(window.ExcelJS);
    const sc=document.createElement('script'); sc.src='https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    sc.onload=()=>window.ExcelJS?ok(window.ExcelJS):err(new Error('sem ExcelJS')); sc.onerror=()=>err(new Error('falha ao carregar'));
    document.head.appendChild(sc);
  });
}
const X_VERDE='FF0F5132', X_VERDE2='FF1E7A55', X_CLARO='FFEAF4EE', X_ZEBRA='FFF6FAF7', X_BORDA='FFC9D6CF', X_OURO='FFE8B923', X_TXT='FF1F2D27';
function xBorda(cor,est){ const b={style:est||'thin',color:{argb:cor||X_BORDA}}; return {top:b,left:b,bottom:b,right:b}; }
async function ctXLSX(rows){
  const EJ=await carregaExcelJS();
  const wb=new EJ.Workbook(); wb.creator='MM IBNM'; wb.created=new Date();
  const ws=wb.addWorksheet('Histórico',{views:[{state:'frozen',ySplit:4,showGridLines:false}],
    pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9,margins:{left:.4,right:.4,top:.6,bottom:.6,header:.3,footer:.3}}});
  const cols=[['Nº',6],['Data',13],['Dia',14],['Evento',24],['Música',42],['Artista / Grupo',30],['Cantor(a)',22],['Tom',8],['Vídeo',13]];
  ws.columns=cols.map(c=>({width:c[1]}));
  const N=cols.length;
  /* título */
  ws.mergeCells(1,1,1,N); const t=ws.getCell(1,1);
  t.value='🎵  MINISTÉRIO DE MÚSICA IBNM — HISTÓRICO DE MÚSICAS';
  t.font={name:'Calibri',size:18,bold:true,color:{argb:'FFFFFFFF'}}; t.alignment={vertical:'middle',horizontal:'center'};
  t.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_VERDE}}; ws.getRow(1).height=38;
  ws.mergeCells(2,1,2,N); const sub=ws.getCell(2,1);
  const datas=rows.map(x=>x.dt).filter(Boolean).sort((a,b)=>a-b);
  const per=datas.length? fmt(datas[0])+' a '+fmt(datas[datas.length-1]) : '—';
  const hoje=new Date();
  sub.value=rows.length+' registros   •   Período: '+per+'   •   Gerado em '+fmt(hoje)+' às '+String(hoje.getHours()).padStart(2,'0')+':'+String(hoje.getMinutes()).padStart(2,'0');
  sub.font={name:'Calibri',size:11,italic:true,color:{argb:'FF3B4A43'}}; sub.alignment={vertical:'middle',horizontal:'center'};
  sub.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_CLARO}}; ws.getRow(2).height=22;
  ws.mergeCells(3,1,3,N); ws.getCell(3,1).fill={type:'pattern',pattern:'solid',fgColor:{argb:X_OURO}}; ws.getRow(3).height=5;
  /* cabeçalho */
  const hr=ws.getRow(4); hr.height=30;
  cols.forEach((c,i)=>{ const cell=hr.getCell(i+1); cell.value=c[0];
    cell.font={name:'Calibri',size:12,bold:true,color:{argb:'FFFFFFFF'}};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_VERDE2}};
    cell.alignment={vertical:'middle',horizontal:(i===0||i===1||i===2||i===7||i===8)?'center':'left',indent:(i>=3&&i!==7&&i!==8)?1:0};
    cell.border=xBorda('FF0B3D26','thin'); });
  /* linhas */
  let anterior='', faixa=0;
  rows.forEach((x,i)=>{
    const m=x.m; const r=ws.getRow(5+i);
    if(x.data!==anterior){ anterior=x.data; faixa++; }
    const zebra=(faixa%2===0);
    const dt=x.dt? new Date(Date.UTC(x.dt.getFullYear(),x.dt.getMonth(),x.dt.getDate())) : 'Sem data';
    const tom=(m.t&&!/^x+$/i.test(String(m.t).trim()))? String(m.t).trim() : '';
    const vals=[i+1,dt,x.dia||'',x.evento||'',m.m||'',x.artista||'',x.cantor||'',tom,m.w? {text:'▶ Abrir',hyperlink:m.w}:''];
    vals.forEach((v,k)=>{ const c=r.getCell(k+1); c.value=v;
      c.font={name:'Calibri',size:11,color:{argb:X_TXT},bold:(k===4)};
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:zebra?X_ZEBRA:'FFFFFFFF'}};
      c.border=xBorda();
      c.alignment={vertical:'middle',wrapText:true,horizontal:(k===0||k===1||k===2||k===7||k===8)?'center':'left',indent:(k>=3&&k!==7&&k!==8)?1:0};
      if(k===1&&v instanceof Date) c.numFmt='dd/mm/yyyy';
      if(k===0) c.font={name:'Calibri',size:10,color:{argb:'FF7A8A82'}};
      if(k===8&&m.w) c.font={name:'Calibri',size:11,underline:true,bold:true,color:{argb:'FFC0392B'}};
      if(k===7&&tom) c.font={name:'Calibri',size:11,bold:true,color:{argb:X_VERDE}};
    });
    /* nova data = linha mais forte em cima e data destacada */
    const nova=(i===0)||(rows[i-1].data!==x.data);
    if(nova&&i>0){ for(let k=1;k<=N;k++){ const c=r.getCell(k); c.border=Object.assign({},c.border,{top:{style:'medium',color:{argb:X_VERDE2}}}); } }
    if(nova){ const c=r.getCell(2); c.font={name:'Calibri',size:11,bold:true,color:{argb:X_VERDE}}; }
    const ch=Math.max(String(m.m||'').length/40, String(x.artista||'').length/28, String(x.evento||'').length/22, String(x.cantor||'').length/20);
    r.height=Math.max(24, Math.ceil(ch)*17+8);
  });
  const ult=4+rows.length;
  ws.autoFilter={from:{row:4,column:1},to:{row:ult,column:N}};
  ws.pageSetup.printTitlesRow='4:4'; ws.headerFooter={oddFooter:'MM IBNM — Histórico de músicas  &R Página &P de &N'};
  /* rodapé da tabela */
  const fr=ws.getRow(ult+1); ws.mergeCells(ult+1,1,ult+1,N); const fc=fr.getCell(1);
  fc.value='Total: '+rows.length+' músicas registradas'; fc.font={name:'Calibri',size:11,bold:true,color:{argb:'FFFFFFFF'}};
  fc.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_VERDE}}; fc.alignment={vertical:'middle',horizontal:'center'}; fr.height=24;

  /* ---- aba RESUMO ---- */
  const rs=wb.addWorksheet('Resumo',{views:[{showGridLines:false}],pageSetup:{orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9}});
  rs.columns=[{width:3},{width:46},{width:14},{width:3},{width:34},{width:14}];
  rs.mergeCells('A1:F1'); const rt=rs.getCell('A1'); rt.value='📊  RESUMO DO HISTÓRICO'; rt.font={name:'Calibri',size:18,bold:true,color:{argb:'FFFFFFFF'}};
  rt.alignment={vertical:'middle',horizontal:'center'}; rt.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_VERDE}}; rs.getRow(1).height=36;
  rs.mergeCells('A2:F2'); rs.getCell('A2').fill={type:'pattern',pattern:'solid',fgColor:{argb:X_OURO}}; rs.getRow(2).height=5;
  const cont=(f)=>{ const o={}; rows.forEach(x=>{ const k=f(x); if(k) o[k]=(o[k]||0)+1; }); return Object.entries(o).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt')); };
  const mus=cont(x=>tituloLimpo(x.m.m)), art=cont(x=>x.artista!=='Não informado'?x.artista:''), evs=cont(x=>x.evento), datasU=new Set(rows.map(x=>x.data)).size;
  function bloco(row,col,titulo,linhas,cab){
    rs.mergeCells(row,col,row,col+1); const h=rs.getCell(row,col); h.value=titulo;
    h.font={name:'Calibri',size:12,bold:true,color:{argb:'FFFFFFFF'}}; h.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_VERDE2}};
    h.alignment={vertical:'middle',horizontal:'left',indent:1}; h.border=xBorda('FF0B3D26'); rs.getCell(row,col+1).border=xBorda('FF0B3D26'); rs.getRow(row).height=26;
    const sh=rs.getRow(row+1); [cab[0],cab[1]].forEach((v,k)=>{ const c=sh.getCell(col+k); c.value=v; c.font={name:'Calibri',size:10,bold:true,color:{argb:X_VERDE}};
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:X_CLARO}}; c.border=xBorda(); c.alignment={horizontal:k?'center':'left',indent:k?0:1,vertical:'middle'}; });
    linhas.forEach((l,i)=>{ const rw=rs.getRow(row+2+i);
      [l[0],l[1]].forEach((v,k)=>{ const c=rw.getCell(col+k); c.value=v; c.font={name:'Calibri',size:11,bold:k===1,color:{argb:X_TXT}};
        c.fill={type:'pattern',pattern:'solid',fgColor:{argb:i%2?X_ZEBRA:'FFFFFFFF'}}; c.border=xBorda(); c.alignment={vertical:'middle',wrapText:true,horizontal:k?'center':'left',indent:k?0:1}; });
      rw.height=Math.max(rw.height||0,22); });
    return row+2+linhas.length;
  }
  /* indicadores */
  const ind=[['Registros de músicas',rows.length],['Músicas diferentes',mus.length],['Datas de culto/evento',datasU],['Artistas / grupos',art.length]];
  let fim1=bloco(4,2,'INDICADORES',ind,['Item','Valor']);
  let fim2=bloco(4,5,'POR EVENTO',evs.slice(0,12),['Evento','Vezes']);
  let linha=Math.max(fim1,fim2)+1;
  let f3=bloco(linha,2,'🏆 MÚSICAS MAIS CANTADAS (TOP 15)',mus.slice(0,15),['Música','Vezes']);
  let f4=bloco(linha,5,'🎤 ARTISTAS MAIS CANTADOS (TOP 10)',art.slice(0,10),['Artista / grupo','Vezes']);

  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='historico_musicas_'+hoje.getFullYear()+String(hoje.getMonth()+1).padStart(2,'0')+String(hoje.getDate()).padStart(2,'0')+'.xlsx';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
window.__ctXLSX=ctXLSX;
window.ctCSV=async function(){
  let rows=[]; try{ rows=filtrar(); }catch(e){}
  if(!rows.length) return toast('Nada para exportar.');
  try{ toast('Gerando planilha…'); await ctXLSX(rows); toast('Planilha exportada ✓ ('+rows.length+' registros)'); }
  catch(err){ try{ ctCsvSimples(rows); }catch(e){ toast('Erro ao exportar.'); } }
};
window.ctFiltrosAbertos=function(){ const b=document.getElementById('ctMais'); if(!b) return; const ab=b.classList.toggle('show'); localStorage.setItem('ibnm_ct_abertos',ab?'1':''); };

if(typeof ROTAS!=='undefined'){
  ROTAS.cantadas=function(){
    const D=dados();
    const letras=[...new Set(D.map(x=>x.letra))]; const LS='ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
    const datas=[...new Set(D.filter(x=>(!F.mes||x.mes===F.mes)&&(!F.ano||x.ano===F.ano)).map(x=>x.data))].sort((a,b)=>{ const p=s=>s.split('/').reverse().join(''); return p(b).localeCompare(p(a)); });
    const aberto=localStorage.getItem('ibnm_ct_abertos')==='1'||ativos()>0;
    return '<div class="page ct-page"><div class="page-ttl">🎶 Histórico de músicas</div>'+
      '<button id="fcStatsBtn" class="st-btn" onclick="toggleStatsCantadas()">📊 Ver estatísticas</button><div id="fcStats" class="st-wrap" style="display:none"></div>'+
      '<div class="ct-bar"><input class="busca-cant" type="search" placeholder="🔎 Buscar música, artista, culto ou data…" value="'+e(F.q)+'" oninput="ctBusca(this.value)">'+
      '<div class="ct-az"><button class="'+(!F.letra?'on':'')+'" onclick="ctFiltro(\'letra\',\'\')">Todas</button>'+LS.map(l=>'<button class="'+(F.letra===l?'on':'')+(letras.includes(l)?'':' vz')+'" '+(letras.includes(l)?'':'disabled')+' onclick="ctFiltro(\'letra\',\''+l+'\')">'+l+'</button>').join('')+'</div>'+
      '<div class="ct-row"><button class="ct-tg" onclick="ctFiltrosAbertos()">⚙️ Filtros'+(ativos()?' ('+ativos()+')':'')+'</button>'+
      '<button class="ct-ord" onclick="ctOrdem()">'+(F.ord==='recentes'?'⬇ Decrescente':F.ord==='antigas'?'⬆ Crescente':'⇅ Ordem')+'</button>'+
      '<select onchange="ctFiltro(\'ord\',this.value)"><option value="recentes" '+(F.ord==='recentes'?'selected':'')+'>⬇ Decrescente (mais novas)</option><option value="antigas" '+(F.ord==='antigas'?'selected':'')+'>⬆ Crescente (mais antigas)</option><option value="az" '+(F.ord==='az'?'selected':'')+'>🔤 A–Z</option><option value="mais" '+(F.ord==='mais'?'selected':'')+'>🔥 Mais cantadas</option></select>'+
      '<button id="ctLimpa" class="ct-lp" style="'+(ativos()?'':'display:none')+'" onclick="ctLimpar()">✕ Limpar</button>'+
      ((typeof ehAdmin==='function'&&ehAdmin())?'<button class="ct-ord" onclick="ctCSV()">⬇ Planilha</button>':'')+'</div>'+
      '<div id="ctMais" class="ct-mais '+(aberto?'show':'')+'">'+
        '<label>🎤 Cantor / artista<select onchange="ctFiltro(\'artista\',this.value)">'+opcoes('artista',F.artista,'Todos')+'</select></label>'+
        '<label>📅 Ano<select onchange="ctFiltro(\'ano\',this.value)">'+opcoes('ano',F.ano,'Todos',(a,b)=>b.localeCompare(a))+'</select></label>'+
        '<label>⛪ Culto<select onchange="ctFiltro(\'culto\',this.value)">'+opcoes('culto',F.culto,'Todos')+'</select></label>'+
        '<label>🎪 Evento<select onchange="ctFiltro(\'evento\',this.value)">'+opcoes('evento',F.evento,'Todos')+'</select></label>'+
        '<label>📆 Mês<select onchange="ctFiltro(\'mes\',this.value)">'+opcoes('mes',F.mes,'Todos',(a,b)=>b.localeCompare(a))+'</select></label>'+
        '<label>📅 Data<select onchange="ctFiltro(\'data\',this.value)"><option value="">Todas</option>'+datas.map(d=>'<option '+(F.data===d?'selected':'')+'>'+e(d)+'</option>').join('')+'</select></label>'+
        '<label>🗓️ Dia da semana<select onchange="ctFiltro(\'dia\',this.value)">'+opcoes('dia',F.dia,'Todos')+'</select></label>'+
        '<label>🏷️ Coleção / tema<select onchange="ctFiltro(\'tema\',this.value)">'+opcoes('tema',F.tema,'Todas')+'</select></label>'+
      '</div></div>'+
      '<div class="ct-cont" id="ctCont">'+filtrar().length+' de '+D.length+' registros</div>'+
      '<div id="fcLista" class="fc-wrap">'+listaHTML()+'</div></div>';
  };
}
/* as estatísticas antigas continuam usando a lista completa */
window.listaCantadasHTML=listaCantadasHTML=listaHTML;

/* ---- estatísticas: total + do mês (top10) + evolução de6 meses ---- */
window.toggleStatsCantadas=function(){
  const w=document.getElementById('fcStats'); if(!w) return;
  if(w.style.display!=='none' && w.innerHTML){ w.style.display='none'; return; }
  w.style.display='';
  const D=dados(); const hoje=new Date(); const mk=chaveMes(hoje);
  const doMes=D.filter(x=>x.mes===mk);
  const cnt={}; doMes.forEach(x=>{ const k=tituloLimpo(x.m.m); cnt[k]=(cnt[k]||0)+1; });
  const top=Object.entries(cnt).sort((a,b)=>b[1]-a[1]||(a[0].localeCompare(b[0],'pt'))).slice(0,10);
  const meses=[]; for(let k=5;k>=0;k--){ const d=new Date(hoje.getFullYear(),hoje.getMonth()-k,1);
    meses.push({k:chaveMes(d),nome:MESES[d.getMonth()]+'/'+String(d.getFullYear()).slice(2)}); }
  const contM=k=>D.filter(x=>x.mes===k).length;
  const maxM=Math.max(1,...meses.map(m=>contM(m.k)));
  let h='<div class="st-box"><b>📊 Geral: '+D.length+' registro(s) · 📅 de '+MESES[hoje.getMonth()]+': '+doMes.length+'</b>';
  h+= top.length? top.map(([t,n],i)=>'<div class="st-r"><span>'+(i+1)+'. '+e(t)+'</span><b>'+n+'×</b></div>').join('') : '<div class="st-r"><span>Nenhuma música registrada neste mês.</span></div>';
  h+='</div><div class="st-box"><b>📈 Músicas por mês (últimos6)</b>'+meses.map(m=>{ const n=contM(m.k);
    return '<div class="st-bar"><span>'+m.nome+'</span><i style="width:'+Math.round(n/maxM*100)+'%"></i><b>'+n+'</b></div>'; }).join('')+'</div>';
  w.innerHTML=h;
};

/* ---- estatísticas de UMA música: quantas vezes, última vez e a formação (escala) de cada execução ---- */
const COL_FIXAS_EST=/^(data|dia|evento|culto|hor[aá]rio|obs)/i;
window.abrirEstatisticasMusica=function(nomeMusica,hinario){
  try{
    const chave=sem(tituloLimpo(nomeMusica));
    const chaveHin=hinario? sem(hinario) : '';
    const todas=dados().filter(x=>sem(tituloLimpo(x.m.m))===chave && (!chaveHin || sem(x.m.a||'').indexOf(chaveHin)>=0));
    if(!todas.length){ if(typeof toast==='function') toast('Sem histórico para esta música.'); return; }
    const ordenadas=todas.slice().sort((a,b)=>(b.dt?b.dt.getTime():0)-(a.dt?a.dt.getTime():0)||(b.i-a.i));
    const total=ordenadas.length;
    const comData=ordenadas.find(x=>x.dt);
    const linhasHTML=ordenadas.map(x=>{
      const cultoNome=x.culto+(x.evento&&x.evento!=='Culto regular'?' · '+x.evento:'');
      let formacao;
      const achado=x.dt&&(typeof window.__escLinhaPorData==='function')? window.__escLinhaPorData(x.dt) : null;
      if(achado){
        const cols=(achado.colunas||[]).filter(c=>!COL_FIXAS_EST.test(c));
        const cel=achado.linha.celulas||{};
        const partes=cols.map(c=>{ const v=String(cel[c]||'').trim(); return v? '<div class="est-fn"><b>'+e(c)+':</b> '+e(v)+'</div>' : ''; }).filter(Boolean);
        formacao=partes.length? partes.join('') : '<div class="est-vz">Escala encontrada, mas sem equipe preenchida nesta semana.</div>';
      } else {
        formacao='<div class="est-vz">'+(x.dt? 'Sem escala correspondente para esta data.' : 'Data não identificada no histórico.')+'</div>';
      }
      return '<div class="est-oc"><div class="est-oc-h"><b>'+e(x.data)+'</b> · '+e(cultoNome)+'</div>'+formacao+'</div>';
    }).join('');
    const corpo='<div class="est-sum"><div class="est-sum-c"><div class="est-sum-n">'+total+'</div><div class="est-sum-l">vez(es) cantada'+(total>1?'s':'')+'</div></div>'+
      '<div class="est-sum-c"><div class="est-sum-n" style="font-size:20px">'+(comData?e(comData.data):'—')+'</div><div class="est-sum-l">última vez</div></div></div>'+
      '<div class="est-lista">'+linhasHTML+'</div>'+
      '<div class="modal-acts"><button class="btn btn-dark" onclick="fecharModal()">Fechar</button></div>';
    abrirModal('<h3>📊 '+e(tituloLimpo(nomeMusica))+'</h3>'+corpo);
    const mb=document.getElementById('modalBox'); if(mb) mb.classList.add('mx-grande');
  }catch(err){ if(typeof toast==='function') toast('Não foi possível carregar as estatísticas.'); }
};

const css=`
.ct-bar{position:sticky;top:var(--ibnm-topbar,64px);z-index:30;background:var(--cinza,#eef4f1);margin:0 -14px 6px;padding:8px 14px 6px;box-shadow:0 6px 10px -8px rgba(0,0,0,.25)}
.ct-page{display:flex;flex-direction:column;height:calc(100dvh - var(--ibnm-topbar,64px));overflow:hidden}
.ct-page .page-ttl,.ct-page .st-btn,.ct-page .st-wrap,.ct-page .ct-cont{flex:none}
.ct-page .ct-bar{position:static;flex:none}
.ct-page #fcLista{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding-bottom:28px}
.ct-bar .busca-cant{width:100%;margin-bottom:6px}
.ct-az{display:flex;gap:4px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
.ct-az::-webkit-scrollbar{display:none}
.ct-az button{flex:none;min-width:32px;height:32px;border-radius:8px;border:1px solid #cfdad4;background:#fff;font-weight:800;font-size:13px;color:var(--verde-escuro);padding:0 6px}
.ct-az button.on{background:var(--verde-med);border-color:var(--verde-med);color:#fff}
.ct-az button.vz{opacity:.3}
.ct-row{display:flex;gap:6px;margin-top:4px;flex-wrap:wrap}
.ct-ord{height:38px;border-radius:10px;border:1px solid #9ec3b0;background:var(--verde-med,#1d7a56);color:#fff;font-weight:800;font-size:13px;padding:0 10px;flex:none}
.ct-row select,.ct-tg,.ct-lp{height:38px;border-radius:10px;border:1px solid #cfdad4;background:#fff;font-weight:700;font-size:13px;color:var(--verde-escuro);padding:0 10px}
.ct-row select{flex:1;min-width:0}
.ct-lp{color:#b3261e}
.ct-mais{display:none;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.ct-mais.show{display:grid}
.ct-mais label{font-size:11.5px;font-weight:800;color:#5d7c6e;display:flex;flex-direction:column;gap:3px}
.ct-mais select{height:38px;border-radius:10px;border:1px solid #cfdad4;background:#fff;font-size:13px;color:var(--verde-escuro);padding:0 6px;min-width:0}
.ct-cont{font-size:12px;color:#7a8f86;margin:4px 0 8px}
.ct-grp{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;margin:14px 2px 6px;font-size:13.5px;color:var(--verde-escuro)}
.ct-grp span{font-size:12px;color:#6b8378;font-weight:700;background:#e3efe9;border-radius:10px;padding:2px 8px}
.st-wrap .st-box{background:#fff;border:1px solid #dde6e1;border-radius:12px;padding:10px 12px;margin-bottom:10px}
.st-wrap .st-box b{display:block;margin-bottom:6px;color:var(--verde-escuro);font-size:13.5px}
.st-wrap .st-r{display:flex;justify-content:space-between;gap:8px;font-size:13.5px;padding:3px 0;border-bottom:1px dashed #e6eeea;color:#334}
.st-wrap .st-bar{display:flex;align-items:center;gap:8px;font-size:13px;padding:3px 0;color:#334}
.st-wrap .st-bar span{width:74px;flex:none;color:#567}
.st-wrap .st-bar i{display:block;height:12px;background:var(--verde-med);border-radius:6px;min-width:2px}
.st-wrap .st-bar b{width:26px;text-align:right}
.fc-stats{display:block;margin-top:6px;height:28px;border-radius:8px;border:1px solid #cfdad4;background:#fff;font-weight:700;font-size:11.5px;color:var(--verde-escuro);padding:0 8px;white-space:nowrap}
.est-sum{display:flex;gap:10px;margin-bottom:12px}
.est-sum-c{flex:1;background:#eef4f1;border-radius:12px;padding:10px;text-align:center}
.est-sum-n{font-size:26px;font-weight:900;color:var(--verde-escuro,#145c43)}
.est-sum-l{font-size:11.5px;color:#5d7c6e;font-weight:700}
.est-lista{max-height:50vh;overflow-y:auto}
.est-oc{border:1px solid #e3ebe7;border-radius:12px;padding:8px 10px;margin-bottom:8px}
.est-oc-h{font-size:13.5px;color:var(--verde-escuro);margin-bottom:4px}
.est-fn{font-size:12.5px;color:#334;padding:2px 0}
.est-vz{font-size:12.5px;color:#9ab;font-style:italic}
`;
const st=document.createElement('style'); st.id='ibnmCantadas'; st.textContent=css; document.head.appendChild(st);
})();
