// Sons da bateria sintetizados na hora (Web Audio), sem arquivos de áudio.
export function criarSons() {
  let ctx, saida, ruido;

  function iniciar() {
    if (ctx) return ctx.resume();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // toca mesmo no modo silencioso
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    saida = ctx.createDynamicsCompressor();
    saida.connect(ctx.destination);
    ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx.resume();
  }

  function envelope(t, vol, dur) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.001), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(saida);
    return g;
  }

  function tom(t, f0, f1, dur, vol, tipo = 'sine') {
    const o = ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    o.connect(envelope(t, vol, dur));
    o.start(t); o.stop(t + dur + 0.05);
  }

  function chiado(t, filtro, freq, dur, vol, q = 0.7) {
    const s = ctx.createBufferSource();
    s.buffer = ruido;
    const f = ctx.createBiquadFilter();
    f.type = filtro; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); f.connect(envelope(t, vol, dur));
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  const kit = {
    bumbo: (t, v) => tom(t, 160, 45, 0.45, v),
    caixa: (t, v) => { chiado(t, 'highpass', 1500, 0.2, v * 0.8); tom(t, 230, 170, 0.12, v * 0.5, 'triangle'); },
    chimbal: (t, v) => chiado(t, 'highpass', 7500, 0.06, v * 0.6),
    tom1: (t, v) => tom(t, 260, 190, 0.35, v),
    tom2: (t, v) => tom(t, 190, 135, 0.4, v),
    surdo: (t, v) => tom(t, 120, 75, 0.6, v),
    prato: (t, v) => chiado(t, 'highpass', 5000, 1.5, v * 0.55),
    conducao: (t, v) => { chiado(t, 'bandpass', 8000, 0.8, v * 0.35, 1.2); tom(t, 5200, 5000, 0.4, v * 0.04, 'square'); },
    clique: (t, v) => tom(t, 1500, 1400, 0.03, v * 0.4, 'square'),
  };

  return {
    iniciar,
    get contexto() { return ctx; },
    tocar(nome, vol = 1, quando) {
      if (!ctx || !kit[nome]) return false;
      kit[nome](quando ?? ctx.currentTime, vol);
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
