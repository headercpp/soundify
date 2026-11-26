// Som sutil de UI sintetizado via Web Audio API — nenhum arquivo, nenhuma rede.
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); }
    catch { return null; }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/**
 * Tick clean: dois tons quase-harmônicos tocados juntos rapidamente,
 * attack imediato e decay suave. Volume bem baixo pra não irritar.
 */
export function playTick() {
  const c = getCtx(); if (!c) return;
  const now = c.currentTime;

  const master = c.createGain();
  master.gain.setValueAtTime(0, now);
  master.gain.linearRampToValueAtTime(0.012, now + 0.04); // attack lento, quase imperceptível
  master.gain.exponentialRampToValueAtTime(0.0001, now + 0.6); // decay longo e suave
  master.connect(c.destination);

  // Lowpass pra tirar qualquer agudeza — só a base quente passa
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 500;
  lp.Q.value = 0.5;
  lp.connect(master);

  // Duas sines bem graves em oitava (soa como um sopro/respiração)
  [110, 220].forEach((freq, i) => {
    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = i === 0 ? 1 : 0.35;
    osc.connect(g).connect(lp);
    osc.start(now);
    osc.stop(now + 0.65);
  });
}
