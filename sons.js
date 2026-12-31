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

// Banco metálico (6 ondas quadradas em frequências não harmônicas): base dos pratos e do chimbal.
function metal(ctx, dest, t, dur, vol, corte, tipo = 'highpass', afinacao = 1) {
  const g = envelope(ctx, dest, t, vol, dur);
  const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 10000 * afinacao; f1.Q.value = 0.5;
  const f2 = ctx.createBiquadFilter(); f2.type = tipo; f2.frequency.value = corte;
  f1.connect(f2); f2.connect(g);
  for (const f of [205.3, 304.4, 369.6, 522.7, 540, 800]) {
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * 1.73 * afinacao;
    const og = ctx.createGain(); og.gain.value = 0.18;
    o.connect(og); og.connect(f1); o.start(t); o.stop(t + dur + 0.02);
  }
}

// [duração, receita]
const KIT = {
  bumbo: [0.6, (c, d, n, t) => {
    tom(c, d, t, 150, 48, 0.5, 1);
    tom(c, d, t, 80, 45, 0.35, 0.5, 'triangle');
    chiado(c, d, n, t, 'highpass', 2500, 0.012, 0.5); // batida do pedal
  }],
  caixa: [0.35, (c, d, n, t) => {
    tom(c, d, t, 200, 175, 0.12, 0.6, 'triangle');
    tom(c, d, t, 330, 300, 0.07, 0.3, 'triangle');
    chiado(c, d, n, t, 'bandpass', 3500, 0.26, 0.9, 0.8); // esteira
    chiado(c, d, n, t, 'highpass', 6000, 0.12, 0.4);
  }],
  chimbal: [0.12, (c, d, n, t) => { metal(c, d, t, 0.07, 0.9, 7000); chiado(c, d, n, t, 'highpass', 9000, 0.04, 0.25); }],
  tom1: [0.5, (c, d, n, t) => { tom(c, d, t, 240, 175, 0.42, 1); tom(c, d, t, 360, 270, 0.15, 0.25); chiado(c, d, n, t, 'bandpass', 2000, 0.02, 0.3); }],
  tom2: [0.55, (c, d, n, t) => { tom(c, d, t, 175, 128, 0.48, 1); tom(c, d, t, 262, 195, 0.15, 0.25); chiado(c, d, n, t, 'bandpass', 1800, 0.02, 0.3); }],
  surdo: [0.8, (c, d, n, t) => { tom(c, d, t, 110, 72, 0.7, 1); tom(c, d, t, 165, 110, 0.2, 0.25); chiado(c, d, n, t, 'bandpass', 1500, 0.025, 0.3); }],
  prato: [2.2, (c, d, n, t) => { metal(c, d, t, 2.0, 0.8, 4500, 'highpass', 0.9); chiado(c, d, n, t, 'highpass', 5000, 1.8, 0.35); }],
  conducao: [1.4, (c, d, n, t) => { metal(c, d, t, 1.2, 0.6, 6000, 'bandpass', 1.1); tom(c, d, t, 1050, 1040, 0.6, 0.06, 'triangle'); }],
  clique: [0.05, (c, d, n, t) => tom(c, d, t, 1500, 1400, 0.03, 0.4, 'square')],
};

const NIVEL = { bumbo: 0.95, caixa: 0.9, chimbal: 0.55, tom1: 0.85, tom2: 0.85, surdo: 0.9, prato: 0.65, conducao: 0.5, clique: 0.6 };

export function criarSons() {
  let ctx, saida, ruido;
  const prontos = {};

  async function gravar(nome) {
    const [dur, receita] = KIT[nome];
    const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    receita(off, off.destination, ruidoBuffer(off), 0);
    const b = await off.startRendering(), d = b.getChannelData(0);
    // normaliza: nenhum som estoura e cada peça fica no volume certo da mistura
    let pico = 0; for (const v of d) pico = Math.max(pico, Math.abs(v));
    const k = pico > 0 ? (NIVEL[nome] ?? 0.8) / pico : 1;
    for (let i = 0; i < d.length; i++) d[i] *= k;
    prontos[nome] = b;
  }

  function iniciar() {
    if (ctx) return ctx.resume();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // toca mesmo no modo silencioso
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    saida = ctx.createDynamicsCompressor();
    saida.connect(ctx.destination);
    // ambiente de sala: um pouco de reverberação curta, só no sinal "molhado"
    const sala = ctx.createConvolver(), molhado = ctx.createGain();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    sala.buffer = ir; molhado.gain.value = 0.12;
    saida.connect(sala); sala.connect(molhado); molhado.connect(ctx.destination);
    ruido = ruidoBuffer(ctx);
    Object.keys(KIT).forEach((n) => gravar(n).catch(() => {}));
    return ctx.resume();
  }

  return {
    iniciar,
    get contexto() { return ctx; },
    get prontos() { return Object.keys(prontos).length; },
    pico(nome) { const b = prontos[nome]; if (!b) return null; let m = 0; for (const v of b.getChannelData(0)) m = Math.max(m, Math.abs(v)); return m; },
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
  let bpm = 90, timer = null, proximo = 0, tempo = 0, inicio = 0;
  function agendar() {
    const ctx = sons.contexto;
    while (proximo < ctx.currentTime + 0.1) {
      sons.tocar('clique', tempo % 4 === 0 ? 1 : 0.6, proximo);
      proximo += 60 / bpm; tempo++;
    }
  }
  return {
    get bpm() { return bpm; },
    set bpm(v) {
      bpm = Math.min(240, Math.max(40, v));
      if (timer) { inicio = proximo; tempo = 0; } // recomeça a contagem no próximo clique
    },
    get inicio() { return inicio; },
    get ligado() { return timer !== null; },
    alternar() {
      if (timer) { clearInterval(timer); timer = null; return false; }
      proximo = inicio = sons.contexto.currentTime + 0.05; tempo = 0;
      timer = setInterval(agendar, 25); agendar();
      return true;
    },
  };
}
