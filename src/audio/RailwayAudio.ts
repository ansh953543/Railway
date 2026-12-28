import { LocomotiveModel, WeatherMode } from '../types/railway';

export class RailwayAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorOsc2: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private muted = false;
  private initialized = false;
  private lastClackTime = 0;
  private lastBrakePercent = 0;
  private hornActive = false;
  private hornOscs: OscillatorNode[] = [];
  private hornGain: GainNode | null = null;

  public unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      // Continuous traction motor hum / diesel idle
      this.motorGain = this.ctx.createGain();
      this.motorGain.gain.value = 0;
      const motorFilter = this.ctx.createBiquadFilter();
      motorFilter.type = 'lowpass';
      motorFilter.frequency.value = 420;
      this.motorGain.connect(motorFilter);
      motorFilter.connect(this.masterGain);

      this.motorOsc = this.ctx.createOscillator();
      this.motorOsc.type = 'sawtooth';
      this.motorOsc.frequency.value = 55;
      this.motorOsc.connect(this.motorGain);
      this.motorOsc.start();

      this.motorOsc2 = this.ctx.createOscillator();
      this.motorOsc2.type = 'triangle';
      this.motorOsc2.frequency.value = 110;
      this.motorOsc2.connect(this.motorGain);
      this.motorOsc2.start();

      // Continuous filtered white noise for rain ambiance
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      this.rainSource = this.ctx.createBufferSource();
      this.rainSource.buffer = noiseBuffer;
      this.rainSource.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1100;
      rainFilter.Q.value = 0.7;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;

      this.rainSource.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      this.rainSource.start();

      this.initialized = true;
    } catch {
      // Gracefully disable audio if browser blocks AudioContext
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateContinuous(
    speedKmh: number,
    throttleNotch: number,
    brakePercent: number,
    locoModel: LocomotiveModel,
    weather: WeatherMode
  ) {
    if (!this.initialized || !this.ctx || !this.motorGain || !this.motorOsc || !this.motorOsc2 || !this.rainGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const absSpeed = Math.abs(speedKmh);

    // Traction motor / diesel sound
    const isDiesel = locoModel === 'WDP-4D';
    const baseFreq = isDiesel ? 36 + throttleNotch * 8 + absSpeed * 0.25 : 75 + absSpeed * 2.1 + throttleNotch * 10;
    this.motorOsc.frequency.setTargetAtTime(baseFreq, now, 0.1);
    this.motorOsc2.frequency.setTargetAtTime(isDiesel ? baseFreq * 1.5 : baseFreq * 2.02, now, 0.1);
    const targetMotorGain = Math.min(0.16, 0.02 + (throttleNotch / 8) * 0.08 + Math.min(1, absSpeed / 120) * 0.06);
    this.motorGain.gain.setTargetAtTime(targetMotorGain, now, 0.15);

    // Rain bed
    const targetRain = weather === 'storm' ? 0.18 : weather === 'rain' ? 0.11 : 0;
    this.rainGain.gain.setTargetAtTime(targetRain, now, 0.4);

    // Rail joint clack-clack
    if (absSpeed > 4) {
      const intervalSec = Math.max(0.18, Math.min(1.6, 12.5 / absSpeed));
      if (now - this.lastClackTime > intervalSec) {
        this.playClack(Math.min(1, absSpeed / 90));
        this.lastClackTime = now;
      }
    }

    // Air brake hiss on significant change
    if (Math.abs(brakePercent - this.lastBrakePercent) > 16) {
      this.playBrakeHiss(Math.abs(brakePercent - this.lastBrakePercent) / 100);
      this.lastBrakePercent = brakePercent;
    }
  }

  private playClack(intensity: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const playHit = (offset: number, freq: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.045);
      gain.gain.setValueAtTime(0.08 * intensity, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    };
    playHit(0, 145);
    playHit(0.075, 130);
  }

  private playBrakeHiss(strength: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const dur = 0.25 + strength * 0.25;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.07 * Math.min(1, strength + 0.2), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public startHorn(model: LocomotiveModel = 'WAP-7') {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.hornActive) return;
    this.hornActive = true;
    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.06);
    gain.connect(this.masterGain);
    this.hornGain = gain;

    // Authentic Indian Railways twin-tone chord
    const freqs =
      model === 'WDP-4D'
        ? [210, 265, 315]
        : model === 'VB-200'
        ? [370, 466]
        : [277, 349, 415];

    this.hornOscs = freqs.map((f) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      osc.connect(filter);
      filter.connect(gain);
      osc.start(now);
      return osc;
    });
  }

  public stopHorn() {
    if (!this.ctx || !this.hornActive) return;
    this.hornActive = false;
    const now = this.ctx.currentTime;
    if (this.hornGain) {
      this.hornGain.gain.cancelScheduledValues(now);
      this.hornGain.gain.setTargetAtTime(0.001, now, 0.06);
    }
    const oscs = this.hornOscs;
    this.hornOscs = [];
    window.setTimeout(() => {
      oscs.forEach((o) => {
        try {
          o.stop();
          o.disconnect();
        } catch {
          // ignore already stopped
        }
      });
    }, 220);
  }

  public playHornBlast(model: LocomotiveModel = 'WAP-7', durationMs = 680) {
    this.startHorn(model);
    window.setTimeout(() => this.stopHorn(), durationMs);
  }

  public playGuardWhistle() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2480, now);
    lfo.frequency.value = 28;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.05);
    gain.gain.setValueAtTime(0.18, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.75);
    lfo.stop(now + 0.75);
  }

  public playStationAnnouncement(text: string) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    // Iconic 4-note Indian Railways station chime (E4 - G#4 - B4 - E5)
    const notes = [330, 415, 494, 659];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && !this.muted) {
      window.setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'en-IN';
          utter.rate = 0.94;
          utter.volume = 0.75;
          window.speechSynthesis.speak(utter);
        } catch {
          // Speech synthesis optional
        }
      }, 950);
    }
  }

  public playClick() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, now);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public dispose() {
    this.stopHorn();
    try {
      this.motorOsc?.stop();
      this.motorOsc2?.stop();
      this.rainSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
