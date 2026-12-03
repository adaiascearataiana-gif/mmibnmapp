/* ============================================================
   Web Worker: roda a detecção/alteração de tom fora da thread
   principal, para não travar a tela enquanto processa.
   v162: a troca de tom usa o motor novo (DSP.mudarTomWAV): phase vocoder
   com trava de fase, estéreo e fluxo contínuo. Envia o andamento em
   mensagens {prog:true, rid, p} (as telas antigas ignoram essas mensagens).
============================================================ */
importScripts('dsp_core.js');

function andamento(id){
  let ult = -1;
  return function(p){ const q = Math.floor(p * 50); if (q !== ult){ ult = q; self.postMessage({ prog:true, rid:id, p:p }); } };
}

self.onmessage = function(e){
  const data = e.data || {};
  const id = data.id, cmd = data.cmd, sr = data.sr;
  try{
    if (cmd === 'detectar'){
      const samples = new Float32Array(data.samples);
      const resultado = DSP.detectarTom(samples, sr);
      self.postMessage({ id, ok:true, resultado });
    } else if (cmd === 'transpor'){
      /* áudio mono (ferramenta "Detectar e alterar o tom") */
      const samples = new Float32Array(data.samples);
      const wav = DSP.mudarTomWAV([samples], sr, data.semitons || 0, andamento(id));
      self.postMessage({ id, ok:true, wav, sr }, [wav]);
    } else if (cmd === 'transporCanais'){
      /* áudio estéreo (player: "Tocar em") — canais = [ArrayBuffer L, ArrayBuffer R] */
      const canais = (data.canais || []).map(b => new Float32Array(b));
      if (!canais.length) throw new Error('Áudio vazio.');
      const wav = DSP.mudarTomWAV(canais, sr, data.semitons || 0, andamento(id));
      self.postMessage({ id, ok:true, wav, sr }, [wav]);
    } else {
      self.postMessage({ id, ok:false, erro:'Comando desconhecido: '+cmd });
    }
  } catch(err){
    self.postMessage({ id, ok:false, erro:(err && err.message) || String(err) });
  }
};
