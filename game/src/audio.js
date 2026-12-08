// Every sound is synthesised with WebAudio — a thump, a whistle, a crowd swell —
// so the game ships no audio files and makes no network request.
export function createAudio() {
  const audio = {
    context: null,
    muted: false,
    /** Create the context on the first user gesture (browsers demand one). */
    unlock() {
      if (audio.context) {
        if (audio.context.state === 'suspended') void audio.context.resume();
        return;
      }
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      audio.context = new Ctor();
    },
    toggleMute() {
      audio.muted = !audio.muted;
      return audio.muted;
    },
  };

  function tone(freqStart, freqEnd, seconds, type, gainValue, when = 0) {
    if (!audio.context || audio.muted) return;
    const now = audio.context.currentTime + when;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + seconds);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(audio.context.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, gainValue, filterFreq, when = 0) {
    if (!audio.context || audio.muted) return;
    const now = audio.context.currentTime + when;
    const length = Math.floor(audio.context.sampleRate * seconds);
    const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = audio.context.createBufferSource();
    source.buffer = buffer;
    const filter = audio.context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const gain = audio.context.createGain();
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain).connect(audio.context.destination);
    source.start(now);
  }

  audio.kick = () => tone(150, 55, 0.12, 'sine', 0.5);
  audio.pass = () => tone(320, 190, 0.07, 'triangle', 0.25);
  audio.click = () => tone(660, 660, 0.05, 'square', 0.12);
  audio.whistle = (blasts = 1) => {
    for (let i = 0; i < blasts; i += 1) tone(2350, 2250, 0.32, 'square', 0.16, i * 0.42);
  };
  audio.goal = () => {
    tone(523, 523, 0.16, 'triangle', 0.3);
    tone(659, 659, 0.16, 'triangle', 0.3, 0.14);
    tone(784, 784, 0.34, 'triangle', 0.3, 0.28);
    noise(1.6, 0.4, 900);
  };
  audio.save = () => {
    noise(0.4, 0.3, 1400);
    tone(440, 330, 0.18, 'triangle', 0.2);
  };
  return audio;
}
