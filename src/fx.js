// Sounds are generated in the browser, so no audio files are downloaded.
let ctx;
export const soundOn = () => localStorage.getItem('sound') !== 'off';
export async function play(kind = 'tap') {
  if (!soundOn()) return;
  ctx ||= new AudioContext(); await ctx.resume();
  const notes = { tap: [520], pop: [660, 880], win: [523, 659, 784, 1047], lose: [300, 200] }[kind];
  notes.forEach((hz, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.08;
    o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.35, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
    o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.16);
  });
}
export function speak(text) {
  const voice = speechSynthesis.getVoices().find(v => v.localService); // on-device voices only
  if (!voice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.voice = voice; speechSynthesis.speak(u);
}
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 50; i++) {
    const e = document.createElement('i');
    e.className = 'confetti'; e.textContent = ['✨', '💛', '🎉', '⭐', '💜'][i % 5];
    e.style.left = Math.random() * 100 + 'vw'; e.style.animationDelay = Math.random() + 's';
    document.body.append(e); setTimeout(() => e.remove(), 3500);
  }
}
