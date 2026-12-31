// Sons da bateria sintetizados (Web Audio), sem arquivos de áudio.
// Na abertura cada som é gravado uma vez num buffer: na batida só se toca o buffer pronto,
// o caminho mais rápido do Web Audio (menos atraso que montar o som na hora).

function ruidoBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function envelope(ctx, dest, t, vol, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.001), t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(dest);
  return g;
}

function tom(ctx, dest, t, f0, f1, dur, vol, tipo = 'sine') {
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
  o.connect(envelope(ctx, dest, t, vol, dur));
  o.start(t); o.stop(t + dur + 0.02);
}

function chiado(ctx, dest, ruido, t, filtro, freq, dur, vol, q = 0.7) {
  const s = ctx.createBufferSource();
  s.buffer = ruido;
  const f = ctx.createBiquadFilter();
  f.type = filtro; f.frequency.value = freq; f.Q.value = q;
  s.connect(f); f.connect(envelope(ctx, dest, t, vol, dur));
  s.start(t); s.stop(t + dur + 0.02);
}

// [duração, receita]
const KIT = {
  bumbo: [0.5, (c, d, n, t) => { tom(c, d, t, 170, 45, 0.45, 1); chiado(c, d, n, t, 'lowpass', 3000, 0.01, 0.4); }],
  caixa: [0.3, (c, d, n, t) => { chiado(c, d, n, t, 'highpass', 1500, 0.22, 0.8); tom(c, d, t, 240, 170, 0.12, 0.55, 'triangle'); }],
  chimbal: [0.1, (c, d, n, t) => chiado(c, d, n, t, 'highpass', 7500, 0.07, 0.6)],
  tom1: [0.45, (c, d, n, t) => tom(c, d, t, 260, 190, 0.38, 1)],
  tom2: [0.5, (c, d, n, t) => tom(c, d, t, 190, 135, 0.45, 1)],
  surdo: [0.7, (c, d, n, t) => tom(c, d, t, 120, 75, 0.65, 1)],
  prato: [1.6, (c, d, n, t) => chiado(c, d, n, t, 'highpass', 5000, 1.5, 0.55)],
  conducao: [0.9, (c, d, n, t) => { chiado(c, d, n, t, 'bandpass', 8000, 0.8, 0.4, 1.2); tom(c, d, t, 5200, 5000, 0.4, 0.04, 'square'); }],
  clique: [0.05, (c, d, n, t) => tom(c, d, t, 1500, 1400, 0.03, 0.4, 'square')],
};

export function criarSons() {
  let ctx, saida, ruido;
  const prontos = {};

  async function gravar(nome) {
    const [dur, receita] = KIT[nome];
    const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    receita(off, off.destination, ruidoBuffer(off), 0);
    prontos[nome] = await off.startRendering();
  }

  function iniciar() {
    if (ctx) return ctx.resume();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // toca mesmo no modo silencioso
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    saida = ctx.createDynamicsCompressor();
    saida.connect(ctx.destination);
    ruido = ruidoBuffer(ctx);
    Object.keys(KIT).forEach((n) => gravar(n).catch(() => {}));
    return ctx.resume();
  }

  return {
    iniciar,
    get contexto() { return ctx; },
    get prontos() { return Object.keys(prontos).length; },
    tocar(nome, vol = 1, quando) {
      if (!ctx || !KIT[nome]) return false;
      const t = quando ?? ctx.currentTime;
      if (prontos[nome]) {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = prontos[nome]; g.gain.value = vol;
        s.connect(g); g.connect(saida); s.start(t);
      } else {
        const g = ctx.createGain(); g.gain.value = vol; g.connect(saida);
        KIT[nome][1](ctx, g, ruido, t);
      }
      return true;
    },
  };
}

// Metrônomo agendado no relógio do áudio (não atrasa com a câmera).
export function criarMetronomo(sons) {
  let bpm = 90, timer = null, proximo = 0, tempo = 0;
  function agendar() {
    const ctx = sons.contexto;
    while (proximo < ctx.currentTime + 0.1) {
      sons.tocar('clique', tempo % 4 === 0 ? 1 : 0.6, proximo);
      proximo += 60 / bpm; tempo++;
    }
  }
  return {
    get bpm() { return bpm; },
    set bpm(v) { bpm = Math.min(240, Math.max(40, v)); },
    get ligado() { return timer !== null; },
    alternar() {
      if (timer) { clearInterval(timer); timer = null; return false; }
      proximo = sons.contexto.currentTime + 0.05; tempo = 0;
      timer = setInterval(agendar, 25); agendar();
      return true;
    },
  };
}
