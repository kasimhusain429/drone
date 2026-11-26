/**
 * Procedural Web Audio flight soundscape, LiDAR sonar pulse & tactile UI synthesizer.
 * Muted by default and activated only on explicit user interaction.
 */
class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private oscLow: OscillatorNode | null = null;
  private oscHarm: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private enabled = false;

  private ensure() {
    if (this.ctx || typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 180;
    filter.Q.value = 1.6;

    const oscLow = ctx.createOscillator();
    oscLow.type = "triangle";
    oscLow.frequency.value = 82;

    const oscHarm = ctx.createOscillator();
    oscHarm.type = "sine";
    oscHarm.frequency.value = 164;

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.28;

    oscLow.connect(filter);
    oscHarm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    oscLow.start();
    oscHarm.start();

    this.ctx = ctx;
    this.master = master;
    this.oscLow = oscLow;
    this.oscHarm = oscHarm;
    this.filter = filter;
  }

  public isEnabled() {
    return this.enabled;
  }

  public enable() {
    if (this.enabled) return true;
    return this.toggle();
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensure();
      if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
      this.playTick("layer");
      window.dispatchEvent(new CustomEvent("flight-audio", { detail: true }));
    } else {
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      window.dispatchEvent(new CustomEvent("flight-audio", { detail: false }));
    }
    return this.enabled;
  }

  public update(speed: number, launched: boolean, stageVisible: boolean) {
    if (!this.ctx || !this.master || !this.oscLow || !this.oscHarm || !this.filter) return;
    const now = this.ctx.currentTime;
    const active = this.enabled && launched && stageVisible && !document.hidden;
    const targetGain = active ? 0.032 + Math.min(0.032, speed * 0.0012) : 0;
    this.master.gain.setTargetAtTime(targetGain, now, 0.14);

    if (active) {
      const pitch = 82 + Math.min(34, speed * 1.1);
      this.oscLow.frequency.setTargetAtTime(pitch, now, 0.12);
      this.oscHarm.frequency.setTargetAtTime(pitch * 2.02, now, 0.12);
      this.filter.frequency.setTargetAtTime(175 + Math.min(280, speed * 8), now, 0.12);
    }
  }

  public playTick(kind: "layer" | "pin" | "iris" | "ping" = "pin") {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    if (kind === "ping") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.38);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
      return;
    }
    if (kind === "layer") {
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.045);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    } else if (kind === "iris") {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    } else {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.03);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    }
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }
}

export const flightAudio = new FlightAudioEngine();

export function updateFlightAudio(speed: number, launched: boolean, stageVisible: boolean) {
  flightAudio.update(speed, launched, stageVisible);
}
