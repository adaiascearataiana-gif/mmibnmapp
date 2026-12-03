/* ============================================================
   DSP core: FFT, detecção de tom (chroma + Krumhansl-Schmuckler)
   e mudança de tom (phase vocoder + resample).
   Código puro (sem APIs de navegador) para rodar tanto no
   Web Worker do app quanto em testes no Node.
============================================================ */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DSP = factory();
})(typeof self !== 'undefined' ? self : this, function(){
'use strict';

/* ---------- FFT radix-2 iterativa (in-place) ---------- */
function fft(re, im){
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++){
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j){
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1){
    const ang = -2 * Math.PI / len;
    const wr0 = Math.cos(ang), wi0 = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len){
      let curR = 1, curI = 0;
      for (let j = 0; j < half; j++){
        const ur = re[i + j], ui = im[i + j];
        const tr = re[i + j + half] * curR - im[i + j + half] * curI;
        const ti = re[i + j + half] * curI + im[i + j + half] * curR;
        re[i + j] = ur + tr; im[i + j] = ui + ti;
        re[i + j + half] = ur - tr; im[i + j + half] = ui - ti;
        const nr = curR * wr0 - curI * wi0;
        const ni = curR * wi0 + curI * wr0;
        curR = nr; curI = ni;
      }
    }
  }
}
function ifft(re, im){
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  for (let i = 0; i < n; i++){ re[i] = re[i] / n; im[i] = -im[i] / n; }
}
function nextPow2(x){ let p = 1; while (p < x) p <<= 1; return p; }

function hannWindow(N){
  const w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
  return w;
}

/* ---------- downsample simples (média de blocos) ---------- */
function downsample(samples, srIn, srOut){
  if (srOut >= srIn) return { samples, sr: srIn };
  const ratio = srIn / srOut;
  const outLen = Math.floor(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++){
    const start = Math.floor(i * ratio), end = Math.floor((i + 1) * ratio);
    let sum = 0, cnt = 0;
    for (let k = start; k < end && k < samples.length; k++){ sum += samples[k]; cnt++; }
    out[i] = cnt ? sum / cnt : 0;
  }
  return { samples: out, sr: srOut };
}

/* ---------- detecção de tom (chroma + Krumhansl-Schmuckler) ---------- */
const NOTA_SH = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const NOTA_PT = {C:'Dó','C#':'Dó#',D:'Ré','D#':'Ré#',E:'Mi',F:'Fá','F#':'Fá#',G:'Sol','G#':'Sol#',A:'Lá','A#':'Lá#',B:'Si'};
const NOTA_PT_B = {C:'Dó',Db:'Réb',D:'Ré',Eb:'Mib',E:'Mi',F:'Fá',Gb:'Solb',G:'Sol',Ab:'Láb',A:'Lá',Bb:'Sib',B:'Si'};
const KS_MAJOR = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
const KS_MINOR = [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];

function chromaDeAmostras(samples, sr, opts){
  opts = opts || {};
  const frameSize = opts.frameSize || 4096;
  const hop = opts.hop || Math.floor(frameSize / 2);
  const fMin = opts.fMin || 55;    /* ~A1 */
  const fMax = opts.fMax || 2000;  /* ~B6 */
  const win = hannWindow(frameSize);
  const chroma = new Float64Array(12);
  const re = new Float32Array(frameSize);
  const im = new Float32Array(frameSize);
  const maxLen = Math.min(samples.length, opts.maxSamples || samples.length);
  let frames = 0;
  for (let pos = 0; pos + frameSize <= maxLen; pos += hop){
    for (let i = 0; i < frameSize; i++){ re[i] = samples[pos + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const half = frameSize / 2;
    for (let k = 1; k < half; k++){
      const freq = k * sr / frameSize;
      if (freq < fMin || freq > fMax) continue;
      const mag = Math.sqrt(re[k]*re[k] + im[k]*im[k]);
      const midi = 69 + 12 * Math.log2(freq / 440);
      const pc = ((Math.round(midi) % 12) + 12) % 12;
      chroma[pc] += mag;
    }
    frames++;
  }
  return { chroma, frames };
}

function correl(a, b){
  const n = a.length;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++){ ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++){
    const xa = a[i] - ma, xb = b[i] - mb;
    num += xa * xb; da += xa * xa; db += xb * xb;
  }
  const den = Math.sqrt(da * db);
  return den ? num / den : 0;
}
function rotate(arr, n){
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[(i - n + arr.length * 2) % arr.length];
  return out;
}

function detectarTomDeChroma(chroma){
  const candidatos = [];
  for (let tonica = 0; tonica < 12; tonica++){
    const perfilMaior = rotate(KS_MAJOR, tonica);
    const perfilMenor = rotate(KS_MINOR, tonica);
    candidatos.push({ tonica, modo: 'maior', score: correl(chroma, perfilMaior) });
    candidatos.push({ tonica, modo: 'menor', score: correl(chroma, perfilMenor) });
  }
  candidatos.sort((a, b) => b.score - a.score);
  const top = candidatos[0], segundo = candidatos[1];
  const confianca = Math.max(0, Math.min(1, (top.score - segundo.score) / (Math.abs(top.score) + 1e-6) + 0.35));
  return { melhor: top, segundo, candidatos, confianca };
}

function nomeNota(pc, bemol){
  const sh = NOTA_SH[pc];
  if (!bemol) return sh;
  const FL = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  return FL[pc];
}
function formatarTom(pc, modo, usarBemol){
  const letra = nomeNota(pc, usarBemol);
  const pt = usarBemol ? (NOTA_PT_B[letra] || letra) : (NOTA_PT[letra] || letra);
  return {
    letra: letra + (modo === 'menor' ? 'm' : ''),
    pt: pt + (modo === 'menor' ? ' menor' : ' maior')
  };
}

/* API principal de detecção: recebe PCM mono + sampleRate, devolve estimativa */
function detectarTom(samplesIn, srIn){
  const dsOpts = downsample(samplesIn, srIn, 11025);
  const samples = dsOpts.samples, sr = dsOpts.sr;
  const cap = Math.min(samples.length, sr * 90); /* no máx. 90s analisados */
  const { chroma } = chromaDeAmostras(samples, sr, { frameSize: 4096, hop: 2048, maxSamples: cap });
  let soma = 0; for (let i = 0; i < 12; i++) soma += chroma[i];
  if (soma <= 0) return null;
  const norm = Array.from(chroma, v => v / soma);
  const { melhor, segundo, confianca } = detectarTomDeChroma(norm);
  const bemolKeys = new Set([5,10,3,8,1]); /* F, Bb, Eb, Ab, Db tendem a ser grafadas com bemol */
  const usarBemol = bemolKeys.has(melhor.tonica);
  const nomeMelhor = formatarTom(melhor.tonica, melhor.modo, usarBemol);
  const nomeAlt = formatarTom(segundo.tonica, segundo.modo, usarBemol);
  return {
    tonica: melhor.tonica, modo: melhor.modo,
    nome: nomeMelhor, alternativa: nomeAlt,
    confianca: Math.round(confianca * 100)
  };
}

/* ---------- Phase vocoder: time-stretch preservando o tom ---------- */
function phaseVocoderStretch(samples, stretch, frameSize, analysisHop){
  frameSize = frameSize || 2048;
  analysisHop = analysisHop || frameSize / 4;
  const synthHop = Math.round(analysisHop * stretch);
  const win = hannWindow(frameSize);
  const numFrames = Math.max(1, Math.floor((samples.length - frameSize) / analysisHop));
  const outLen = Math.ceil(numFrames * synthHop) + frameSize + 1;
  const out = new Float32Array(outLen);
  const wsum = new Float32Array(outLen);

  const half = frameSize / 2;
  let lastPhase = new Float32Array(half + 1);
  let sumPhase = new Float32Array(half + 1);
  const re = new Float32Array(frameSize), im = new Float32Array(frameSize);
  const omega = new Float32Array(half + 1);
  for (let k = 0; k <= half; k++) omega[k] = 2 * Math.PI * k * analysisHop / frameSize;

  let synthPos = 0;
  for (let frame = 0; frame < numFrames; frame++){
    const analysisPos = frame * analysisHop;
    for (let i = 0; i < frameSize; i++){
      const s = analysisPos + i < samples.length ? samples[analysisPos + i] : 0;
      re[i] = s * win[i]; im[i] = 0;
    }
    fft(re, im);
    const mag = new Float32Array(half + 1), ph = new Float32Array(half + 1);
    for (let k = 0; k <= half; k++){
      mag[k] = Math.sqrt(re[k]*re[k] + im[k]*im[k]);
      ph[k] = Math.atan2(im[k], re[k]);
    }
    if (frame === 0){
      sumPhase = ph.slice();
    } else {
      for (let k = 0; k <= half; k++){
        let delta = ph[k] - lastPhase[k] - omega[k];
        delta = delta - 2 * Math.PI * Math.round(delta / (2 * Math.PI));
        const trueFreq = omega[k] + delta;
        sumPhase[k] += trueFreq * (synthHop / analysisHop);
      }
    }
    lastPhase = ph;
    const re2 = new Float32Array(frameSize), im2 = new Float32Array(frameSize);
    for (let k = 0; k <= half; k++){
      re2[k] = mag[k] * Math.cos(sumPhase[k]);
      im2[k] = mag[k] * Math.sin(sumPhase[k]);
      if (k > 0 && k < half){
        re2[frameSize - k] = re2[k];
        im2[frameSize - k] = -im2[k];
      }
    }
    ifft(re2, im2);
    for (let i = 0; i < frameSize; i++){
      const idx = synthPos + i;
      if (idx < outLen){ out[idx] += re2[i] * win[i]; wsum[idx] += win[i] * win[i]; }
    }
    synthPos += synthHop;
  }
  /* v147: o limite antigo (wsum>1e-8) era baixo demais — nas bordas do
     overlap-add (começo/fim do áudio, onde as janelas ainda não se somam por
     completo) o wsum fica bem pequeno porém acima de 1e-8, e dividir por um
     número tão perto de zero "explodia" a amostra (valores >100x o normal),
     virando um estouro/distorção audível bem no início/fim do áudio salvo.
     Agora só normaliza onde já existe sobreposição significativa de janelas
     (pelo menos 5% da energia de uma janela cheia); fora disso, silencia em
     vez de amplificar um resto de sinal quase nulo. */
  let wsumMax = 0;
  for (let i = 0; i < outLen; i++) if (wsum[i] > wsumMax) wsumMax = wsum[i];
  const pisoWsum = wsumMax * 0.2;
  /* usar um piso (em vez de zerar de corte seco) evita um "clique" audível na
     transição entre a borda silenciosa e o trecho com sobreposição plena —
     a própria janela de Hann já vai a zero suavemente nas pontas, então
     dividir por um piso em vez de cortar preserva esse fade natural. */
  for (let i = 0; i < outLen; i++) out[i] = out[i] / Math.max(wsum[i], pisoWsum);
  const finalLen = Math.round(samples.length * stretch);
  return out.slice(0, finalLen);
}

/* resample linear simples (muda a duração, o que — após o time-stretch —
   produz a mudança de tom final sem alterar a duração original) */
function resampleLinear(samples, ratio /* >1 encolhe (agudiza), <1 estica (grava) */, targetLen){
  const outLen = targetLen != null ? targetLen : Math.round(samples.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++){
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos), i1 = Math.min(i0 + 1, samples.length - 1);
    const frac = srcPos - i0;
    const s0 = samples[i0] || 0, s1 = samples[i1] || 0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/* API principal: desloca o tom em `semitons` (pode ser fracionário),
   mantendo a duração original. */
function mudarTom(samples, semitons, frameSize, analysisHop){
  if (!semitons) return samples;
  const ratio = Math.pow(2, semitons / 12); /* >1 sobe o tom */
  const stretched = phaseVocoderStretch(samples, ratio, frameSize, analysisHop);
  return resampleLinear(stretched, ratio, samples.length);
}


/* ============================================================
   v162 — MOTOR NOVO DE MUDANÇA DE TOM (áudio liso, sem picote)
   Antes: o tom era trocado em TEMPO REAL, enquanto o áudio tocava. O celular
   precisa calcular uma FFT grande a cada 512 amostras, tudo dentro de um
   intervalo de ~2,7 ms por bloco de áudio; quando o celular não dá conta,
   o som "pica". E o phase vocoder simples (sem trava de fase) soa metálico e
   com o volume oscilando.
   Agora: o áudio inteiro é preparado ANTES de tocar (num Web Worker) e depois
   toca como um arquivo normal — nunca trava. O cálculo usa:
     • phase vocoder com TRAVA DE FASE (Laroche & Dolson) em janela de 4096;
     • passo de síntese fixo (soma de janelas exata, sem oscilação de volume);
     • reamostragem com filtro sinc/Kaiser (sem serrilhado);
     • limitador suave (sem estouro seco no fim da escala);
     • fluxo contínuo: memória baixa mesmo em músicas longas;
     • os 2 canais (L/R) num único FFT: metade do custo, estéreo preservado.
============================================================ */
function fftInPlace(re, im, N, cosT, sinT, rev){
  for (let i = 0; i < N; i++){ const j = rev[i]; if (i < j){ let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  /* 1º estágio (len 2) sem multiplicação */
  for (let i = 0; i < N; i += 2){ const a = re[i], b = re[i + 1], c = im[i], d = im[i + 1]; re[i] = a + b; re[i + 1] = a - b; im[i] = c + d; im[i + 1] = c - d; }
  for (let len = 4; len <= N; len <<= 1){
    const half = len >> 1, step = N / len;
    if (half <= 32){
      for (let j = 0, k = 0; j < half; j++, k += step){
        const wr = cosT[k], wi = sinT[k];
        for (let a = j; a < N; a += len){
          const b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    } else {
      for (let i = 0; i < N; i += len){
        for (let j = 0, k = 0; j < half; j++, k += step){
          const wr = cosT[k], wi = sinT[k];
          const a = i + j, b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}
function planoFFT(N){
  const cosT = new Float64Array(N / 2), sinT = new Float64Array(N / 2), rev = new Uint32Array(N);
  for (let k = 0; k < N / 2; k++){ cosT[k] = Math.cos(2 * Math.PI * k / N); sinT[k] = -Math.sin(2 * Math.PI * k / N); }
  const bits = Math.round(Math.log2(N));
  for (let i = 0; i < N; i++){ let r = 0, x = i; for (let b = 0; b < bits; b++){ r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
  return { N, cosT, sinT, rev };
}
function bessel0(x){ let s = 1, t = 1; for (let k = 1; k < 40; k++){ t *= (x / (2 * k)) * (x / (2 * k)); s += t; if (t < 1e-12 * s) break; } return s; }

/* tabela de reamostragem (sinc com janela Kaiser), com filtro anti-serrilhado quando o áudio é "encurtado" */
function tabelaReamostra(passo){
  const P = 1024, T = 10;
  const fc = Math.min(1, 1 / passo);              /* corte relativo ao Nyquist */
  const meia = Math.ceil(T / fc);                 /* meia-largura em amostras */
  const taps = 2 * meia;
  const tab = new Float32Array(P * taps);
  const beta = 8.0, i0b = bessel0(beta);
  for (let ph = 0; ph < P; ph++){
    const frac = ph / P; let soma = 0;
    for (let t = 0; t < taps; t++){
      const x = (t - meia + 1) - frac;            /* distância da amostra t até a posição desejada */
      const u = x / meia;
      let w = 0; if (Math.abs(u) < 1) w = bessel0(beta * Math.sqrt(1 - u * u)) / i0b;
      const a = Math.PI * fc * x;
      const sinc = Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a;
      const v = fc * sinc * w; tab[ph * taps + t] = v; soma += v;
    }
    for (let t = 0; t < taps; t++) tab[ph * taps + t] /= soma;
  }
  return { tab, P, taps, meia };
}

/* limitador suave: só age perto do fundo da escala (evita "estouro" seco) */
function suave(x){ const a = x < 0 ? -x : x; if (a <= 0.92) return x; const y = 0.92 + 0.08 * Math.tanh((a - 0.92) / 0.08); return x < 0 ? -y : y; }

/* canais: array de Float32Array (1 ou 2). sink(blocosPorCanal, n) recebe a saída em blocos. */
function mudarTomHQCore(canais, sr, semitons, sink, onProgress){
  const nCh = canais.length, len = canais[0].length;
  const razao = Math.pow(2, semitons / 12);
  const N = sr >= 32000 ? 4096 : 2048, Hs = N >> 2;
  const Ha = Math.max(1, Math.round(Hs / razao));
  const s = Hs / Ha;                               /* fator real de esticamento (tom final = s; erro < 1 centésimo) */
  const plano = planoFFT(N), H = N >> 1;
  const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const offA = Math.round(3 * Ha - (N / 2) * (1 / s - 1));
  const R = tabelaReamostra(s), meia = R.meia, taps = R.taps;

  const re = new Float64Array(N), im = new Float64Array(N);
  /* espectros de cada canal: atual (X) e anterior (X/Y), só metade positiva */
  const Xr = [], Xi = [], Pxr = [], Pxi = [], Pyr = [], Pyi = [], Yr = [], Yi = [], acc = [];
  for (let c = 0; c < nCh; c++){
    Xr.push(new Float64Array(H + 1)); Xi.push(new Float64Array(H + 1));
    Pxr.push(new Float64Array(H + 1)); Pxi.push(new Float64Array(H + 1));
    Pyr.push(new Float64Array(H + 1)); Pyi.push(new Float64Array(H + 1));
    Yr.push(new Float64Array(H + 1)); Yi.push(new Float64Array(H + 1));
    acc.push(new Float64Array(N + Hs));
  }
  const mag2 = new Float64Array(H + 1), peaks = new Int32Array(H + 1);
  const cap = Hs * 4 + 2 * taps + 64;
  const sb = []; for (let c = 0; c < nCh; c++) sb.push(new Float32Array(cap));
  let sbBase = -(meia + 1), sbLen = meia + 1;     /* sb[0] = estendido na posição sbBase; zeros antes do início */
  let proxSaida = 0;                              /* próximo índice de saída j */
  const bloco = []; for (let c = 0; c < nCh; c++) bloco.push(new Float32Array(Hs * 2 + 8));
  const wr2pi = 2 * Math.PI, norm = 1 / 1.5 / N;
  const totalEst = len * s + meia + 4;
  const F = Math.ceil(totalEst / Hs) + 4;

  for (let f = 0; f < F; f++){
    const pos = f * Ha - offA;
    /* --- análise (2 canais num único FFT complexo) --- */
    for (let i = 0; i < N; i++){
      const p = pos + i; const w = win[i];
      re[i] = (p >= 0 && p < len) ? canais[0][p] * w : 0;
      im[i] = (nCh > 1 && p >= 0 && p < len) ? canais[1][p] * w : 0;
    }
    fftInPlace(re, im, N, plano.cosT, plano.sinT, plano.rev);
    if (nCh === 1){ for (let k = 0; k <= H; k++){ Xr[0][k] = re[k]; Xi[0][k] = im[k]; } }
    else {
      for (let k = 0; k <= H; k++){
        const k2 = (N - k) & (N - 1);
        Xr[0][k] = 0.5 * (re[k] + re[k2]); Xi[0][k] = 0.5 * (im[k] - im[k2]);
        Xr[1][k] = 0.5 * (im[k] + im[k2]); Xi[1][k] = -0.5 * (re[k] - re[k2]);
      }
    }
    /* --- processamento espectral com trava de fase (por canal) --- */
    for (let c = 0; c < nCh; c++){
      const xr = Xr[c], xi = Xi[c], yr = Yr[c], yi = Yi[c];
      for (let k = 0; k <= H; k++) mag2[k] = xr[k] * xr[k] + xi[k] * xi[k];
      let np = 0;
      for (let k = 2; k < H - 1; k++){
        const m = mag2[k];
        if (m > mag2[k - 1] && m > mag2[k - 2] && m >= mag2[k + 1] && m >= mag2[k + 2] && m > 1e-12) peaks[np++] = k;
      }
      yr.fill(0); yi.fill(0);
      if (f === 0){
        for (let k = 1; k < H; k++){ yr[k] = xr[k]; yi[k] = xi[k]; }
      } else if (np > 0){
        const pxr = Pxr[c], pxi = Pxi[c], pyr = Pyr[c], pyi = Pyi[c];
        for (let q = 0; q < np; q++){
          const p = peaks[q];
          const lo = q === 0 ? 1 : ((peaks[q - 1] + p) >> 1) + 1;
          const hi = q === np - 1 ? H - 1 : (p + peaks[q + 1]) >> 1;
          const phi = Math.atan2(xi[p], xr[p]), phiPrev = Math.atan2(pxi[p], pxr[p]);
          const psiPrev = Math.atan2(pyi[p], pyr[p]);
          let d = phi - phiPrev - wr2pi * p * Ha / N;
          d -= wr2pi * Math.round(d / wr2pi);
          const psi = psiPrev + (wr2pi * p * Ha / N + d) * s;
          const th = psi - phi, cr = Math.cos(th), ci = Math.sin(th);
          for (let k = lo; k <= hi; k++){ yr[k] = xr[k] * cr - xi[k] * ci; yi[k] = xr[k] * ci + xi[k] * cr; }
        }
      }
      Pxr[c].set(xr); Pxi[c].set(xi); Pyr[c].set(yr); Pyi[c].set(yi);
    }
    /* --- síntese (IFFT com os 2 canais juntos) --- */
    re.fill(0); im.fill(0);
    if (nCh === 1){ for (let k = 1; k < H; k++){ re[k] = Yr[0][k]; im[k] = Yi[0][k]; re[N - k] = Yr[0][k]; im[N - k] = -Yi[0][k]; } }
    else {
      for (let k = 1; k < H; k++){
        const lr = Yr[0][k], li = Yi[0][k], rr = Yr[1][k], ri = Yi[1][k];
        re[k] = lr - ri; im[k] = li + rr;                 /* Z = L + iR */
        re[N - k] = lr + ri; im[N - k] = -li + rr;        /* conj(L) + i conj(R) */
      }
    }
    /* IFFT via conjugação */
    for (let i = 0; i < N; i++) im[i] = -im[i];
    fftInPlace(re, im, N, plano.cosT, plano.sinT, plano.rev);
    for (let i = 0; i < N; i++){
      const w = win[i] * norm;
      acc[0][i] += re[i] * w;
      if (nCh > 1) acc[1][i] += -im[i] * w;
    }
    /* acc[0..Hs) está pronto: índice esticado (f-3)*Hs .. */
    if (f >= 3){
      if (sbLen + Hs > cap){
        const manter = Math.max(0, Math.floor(proxSaida * s) - meia - 2 - sbBase);
        for (let c = 0; c < nCh; c++) sb[c].copyWithin(0, manter, sbLen);
        sbBase += manter; sbLen -= manter;
      }
      for (let c = 0; c < nCh; c++){ const a = acc[c], b = sb[c]; for (let i = 0; i < Hs; i++) b[sbLen + i] = a[i]; }
      sbLen += Hs;
      /* produz saídas enquanto houver amostras suficientes */
      let n = 0;
      while (proxSaida < len){
        const p = proxSaida * s; const i0 = Math.floor(p);
        if (i0 + meia + 1 >= sbBase + sbLen) break;
        const ph = Math.min(R.P - 1, Math.round((p - i0) * R.P) | 0);
        const ini = i0 - meia + 1 - sbBase, off = ph * taps;
        for (let c = 0; c < nCh; c++){
          const b = sb[c]; let sum = 0;
          for (let t = 0; t < taps; t++) sum += b[ini + t] * R.tab[off + t];
          bloco[c][n] = suave(sum);
        }
        n++; proxSaida++;
        if (n >= bloco[0].length){ sink(bloco, n); n = 0; }
      }
      if (n) sink(bloco, n);
    }
    /* desliza acc */
    for (let c = 0; c < nCh; c++){ const a = acc[c]; a.copyWithin(0, Hs, N + Hs); a.fill(0, N); }
    if (onProgress && (f & 15) === 0) onProgress(Math.min(1, f / F));
    if (proxSaida >= len) break;
  }
  /* se faltou algo no final (arredondamentos), completa com silêncio */
  if (proxSaida < len){
    const resto = len - proxSaida; const z = new Float32Array(Math.min(resto, 8192));
    const blocos = []; for (let c = 0; c < nCh; c++) blocos.push(z);
    let r = resto; while (r > 0){ const n = Math.min(r, z.length); sink(blocos, n); r -= n; }
  }
  if (onProgress) onProgress(1);
}

function mudarTomHQ(canais, sr, semitons, onProgress){
  const len = canais[0].length, nCh = canais.length;
  if (!semitons) return canais.map(c => c.slice());
  const saida = []; for (let c = 0; c < nCh; c++) saida.push(new Float32Array(len));
  let pos = 0;
  mudarTomHQCore(canais, sr, semitons, function(b, n){ for (let c = 0; c < nCh; c++) saida[c].set(b[c].subarray(0, n), pos); pos += n; }, onProgress);
  return saida;
}

/* devolve os canais já com o tom alterado (mesma duração) */
function mudarTomHQ(canais, sr, semitons, onProgress){
  const len = canais[0].length, nCh = canais.length;
  if (!semitons) return canais.map(c => c.slice());
  const saida = []; for (let c = 0; c < nCh; c++) saida.push(new Float32Array(len));
  let pos = 0;
  mudarTomHQCore(canais, sr, semitons, function(b, n){ for (let c = 0; c < nCh; c++) saida[c].set(b[c].subarray(0, n), pos); pos += n; }, onProgress);
  return saida;
}

/* devolve direto um WAV 16-bit (1 ou 2 canais), sem guardar cópias em float */
function mudarTomWAV(canais, sr, semitons, onProgress){
  const nCh = canais.length, len = canais[0].length;
  const buffer = new ArrayBuffer(44 + len * nCh * 2), view = new DataView(buffer);
  writeString(view, 0, 'RIFF'); view.setUint32(4, 36 + len * nCh * 2, true);
  writeString(view, 8, 'WAVE'); writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, nCh, true);
  view.setUint32(24, sr, true); view.setUint32(28, sr * nCh * 2, true);
  view.setUint16(32, nCh * 2, true); view.setUint16(34, 16, true);
  writeString(view, 36, 'data'); view.setUint32(40, len * nCh * 2, true);
  let pos = 0;
  const grava = function(b, n){
    for (let i = 0; i < n; i++){
      for (let c = 0; c < nCh; c++){
        let v = b[c][i]; v = v > 1 ? 1 : (v < -1 ? -1 : v);
        view.setInt16(44 + ((pos + i) * nCh + c) * 2, Math.round(v < 0 ? v * 32768 : v * 32767), true);
      }
    }
    pos += n;
  };
  if (!semitons){
    const blk = []; for (let c = 0; c < nCh; c++) blk.push(new Float32Array(8192));
    for (let p = 0; p < len; p += 8192){ const n = Math.min(8192, len - p); for (let c = 0; c < nCh; c++) for (let i = 0; i < n; i++) blk[c][i] = suave(canais[c][p + i]); grava(blk, n); }
  } else mudarTomHQCore(canais, sr, semitons, grava, onProgress);
  return buffer;
}

/* ---------- WAV encode (PCM 16-bit) ---------- */
function floatTo16BitPCM(view, offset, input){
  for (let i = 0; i < input.length; i++, offset += 2){
    let s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
}
function writeString(view, offset, str){
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}
function encodeWAV(samples, sr){
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);
  floatTo16BitPCM(view, 44, samples);
  return buffer;
}

return {
  fft, ifft, nextPow2, hannWindow, downsample,
  chromaDeAmostras, detectarTomDeChroma, detectarTom, formatarTom, nomeNota,
  phaseVocoderStretch, resampleLinear, mudarTom,
  mudarTomHQ, mudarTomHQCore, mudarTomWAV,
  encodeWAV,
  NOTA_SH, NOTA_PT, NOTA_PT_B, KS_MAJOR, KS_MINOR
};
});
