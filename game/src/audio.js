// Synthesized sound effects: every sound is built from oscillators and
// filtered noise at run time, so the game ships no audio files and loads
// nothing over the network. The context starts on the first user gesture.
export function createAudio() {
  let context = null;
  let master = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(start, end, duration, type, volume) {
    if (!ensure()) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, end), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, lowpass) {
    if (!ensure()) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    unlock() {
      ensure();
    },
    shoot() {
      tone(880, 220, 0.09, 'square', 0.12);
    },
    explode(big) {
      noise(big ? 0.45 : 0.22, big ? 0.5 : 0.3, big ? 900 : 1600);
      tone(big ? 160 : 110, 40, big ? 0.4 : 0.25, 'sine', 0.35);
    },
    hit() {
      tone(220, 55, 0.3, 'sawtooth', 0.4);
      noise(0.2, 0.35, 700);
    },
    power() {
      tone(523, 523, 0.09, 'sine', 0.25);
      setTimeout(() => tone(659, 659, 0.09, 'sine', 0.25), 70);
      setTimeout(() => tone(784, 784, 0.14, 'sine', 0.25), 140);
    },
    wave() {
      tone(392, 784, 0.18, 'triangle', 0.25);
    },
    over() {
      tone(392, 392, 0.16, 'triangle', 0.25);
      setTimeout(() => tone(311, 311, 0.16, 'triangle', 0.25), 160);
      setTimeout(() => tone(233, 110, 0.4, 'triangle', 0.25), 320);
    },
  };
}
