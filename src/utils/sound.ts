/** Töne ohne Datei (Web Audio). Ein Kontext pro Seite, das iPhone gibt ihn erst nach einem Antippen frei. */
let ctx: AudioContext | null = null;

export function unlockAudio(): AudioContext | null {
    try {
        ctx ||= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
        if (ctx.state === 'suspended') void ctx.resume();
    } catch { ctx = null; }
    return ctx;
}

export function beep(freq: number, ms: number, type: OscillatorType = 'square'): void {
    const audio = unlockAudio();
    if (!audio) return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime;
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + ms / 1000);
}
