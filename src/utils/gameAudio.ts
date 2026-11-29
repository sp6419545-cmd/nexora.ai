// Synthesized Web Audio sound effects, sports-car engine loop & arcade music for NEXORA Gaming Zone

const MUTE_STORAGE_KEY = 'nexora_game_audio_muted';
const MUSIC_STORAGE_KEY = 'nexora_racing_music_enabled';
const VOLUME_STORAGE_KEY = 'nexora_game_audio_volume';
const SILENCER_STORAGE_KEY = 'nexora_racing_silencer';

let sharedAudioCtx: AudioContext | null = null;
let racingMusicTimer: number | null = null;
let racingMusicStep = 0;

// Continuous procedural sports-car engine oscillator graph
interface EngineAudioNodes {
  oscPrimary: OscillatorNode;
  oscSub: OscillatorNode;
  filter: BiquadFilterNode;
  masterGain: GainNode;
}
let engineNodes: EngineAudioNodes | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isGameAudioMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setGameAudioMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage quota
  }
  if (muted) {
    stopRacingMusic();
    stopRacingEngineAudio();
  }
}

export function getGameAudioVolume(): number {
  if (typeof window === 'undefined') return 0.75;
  try {
    const raw = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
    if (Number.isFinite(raw)) return Math.max(0, Math.min(1, raw));
  } catch {}
  return 0.75;
}

export function setGameAudioVolume(volume: number): number {
  const clamped = Math.max(0, Math.min(1, Number(volume) || 0));
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {}
  }
  if (clamped <= 0.01) {
    stopRacingEngineAudio();
  }
  return clamped;
}

export function isRacingMusicEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = localStorage.getItem(MUSIC_STORAGE_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setRacingMusicEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MUSIC_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {}
  if (!enabled) {
    stopRacingMusic();
  }
}

export function isRacingSilencerEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SILENCER_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setRacingSilencerEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SILENCER_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {}
}

function playTone(
  freq: number,
  durationSec: number,
  options?: {
    type?: OscillatorType;
    gain?: number;
    endFreq?: number;
    delaySec?: number;
    ignoreMute?: boolean;
  }
): void {
  if (!options?.ignoreMute && isGameAudioMuted()) return;
  const masterVol = getGameAudioVolume();
  if (masterVol <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startAt = ctx.currentTime + (options?.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = options?.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, startAt);
    if (options?.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, options.endFreq),
        startAt + durationSec
      );
    }
    const peakGain = (options?.gain ?? 0.08) * masterVol;
    gainNode.gain.setValueAtTime(0.0001, startAt);
    gainNode.gain.linearRampToValueAtTime(peakGain, startAt + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.02);
  } catch {
    // ignore audio hardware errors
  }
}

export function playHomeWinSound(): void {
  playTone(523.25, 0.14, { type: 'triangle', gain: 0.08, delaySec: 0 });
  playTone(659.25, 0.14, { type: 'triangle', gain: 0.08, delaySec: 0.1 });
  playTone(783.99, 0.18, { type: 'triangle', gain: 0.09, delaySec: 0.2 });
  playTone(1046.5, 0.28, { type: 'sine', gain: 0.1, delaySec: 0.32 });
}

export function playCarromStrikeSound(power = 0.6): void {
  const clamped = Math.max(0.2, Math.min(1, power));
  playTone(180 + clamped * 140, 0.08, {
    type: 'triangle',
    gain: 0.04 + clamped * 0.06,
    endFreq: 90,
  });
}

export function playCarromPocketSound(isQueen = false): void {
  if (isQueen) {
    playHomeWinSound();
    return;
  }
  playTone(420, 0.09, { type: 'sine', gain: 0.08, endFreq: 660, delaySec: 0 });
  playTone(660, 0.14, { type: 'triangle', gain: 0.07, endFreq: 880, delaySec: 0.06 });
}

export function playChessMoveSound(isCapture = false): void {
  if (isCapture) {
    playTone(300, 0.09, { type: 'triangle', gain: 0.08, endFreq: 140 });
  } else {
    playTone(230, 0.06, { type: 'sine', gain: 0.06, endFreq: 160 });
  }
}

// 2D Car Racing Sound Effects & Procedural Sports-Car Engine Loop
export function updateRacingEngineAudio(params: {
  speedNormalized: number; // 0..1
  nitroActive: boolean;
  silencerEnabled: boolean;
  muted: boolean;
}): void {
  const masterVol = getGameAudioVolume();
  if (params.muted || masterVol <= 0.01) {
    stopRacingEngineAudio();
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (!engineNodes) {
      const oscPrimary = ctx.createOscillator();
      const oscSub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const masterGain = ctx.createGain();

      oscPrimary.type = 'sawtooth';
      oscSub.type = 'triangle';
      filter.type = 'lowpass';

      masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
      oscPrimary.connect(filter);
      oscSub.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      oscPrimary.start();
      oscSub.start();
      engineNodes = { oscPrimary, oscSub, filter, masterGain };
    }

    const spd = Math.max(0, Math.min(1.2, params.speedNormalized));
    const baseHz = params.nitroActive ? 102 + spd * 115 : 58 + spd * 88;
    const now = ctx.currentTime;

    engineNodes.oscPrimary.frequency.setTargetAtTime(baseHz, now, 0.06);
    engineNodes.oscSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.06);
    engineNodes.filter.frequency.setTargetAtTime(
      params.silencerEnabled ? 220 + spd * 160 : params.nitroActive ? 880 : 420 + spd * 340,
      now,
      0.08
    );

    const targetGain =
      (params.silencerEnabled ? 0.014 : params.nitroActive ? 0.042 : 0.026) * masterVol;
    engineNodes.masterGain.gain.setTargetAtTime(targetGain, now, 0.08);
  } catch {
    // ignore hardware limits
  }
}

export function stopRacingEngineAudio(): void {
  if (!engineNodes) return;
  try {
    engineNodes.oscPrimary.stop();
    engineNodes.oscSub.stop();
    engineNodes.oscPrimary.disconnect();
    engineNodes.oscSub.disconnect();
    engineNodes.filter.disconnect();
    engineNodes.masterGain.disconnect();
  } catch {}
  engineNodes = null;
}

export function playRaceCountdownBeep(finalGo = false): void {
  if (finalGo) {
    playTone(880, 0.26, { type: 'triangle', gain: 0.09, endFreq: 1120 });
  } else {
    playTone(440, 0.12, { type: 'sine', gain: 0.07 });
  }
}

export function playRaceCoinSound(): void {
  playTone(880, 0.07, { type: 'sine', gain: 0.06, endFreq: 1320 });
}

export function playRaceCheckpointSound(): void {
  playTone(587.33, 0.09, { type: 'triangle', gain: 0.06, delaySec: 0 });
  playTone(880, 0.14, { type: 'triangle', gain: 0.07, delaySec: 0.07 });
}

export function playRaceTurboSound(): void {
  playTone(360, 0.14, { type: 'sawtooth', gain: 0.045, endFreq: 960, delaySec: 0 });
  playTone(640, 0.18, { type: 'triangle', gain: 0.06, endFreq: 1280, delaySec: 0.07 });
}

export function playRaceBrakeSound(): void {
  playTone(260, 0.08, { type: 'triangle', gain: 0.025, endFreq: 150 });
}

export function playRaceCrashSound(): void {
  playTone(220, 0.15, { type: 'sawtooth', gain: 0.06, endFreq: 72, delaySec: 0 });
  playTone(140, 0.18, { type: 'square', gain: 0.045, endFreq: 55, delaySec: 0.06 });
}

export function playRaceFinishSound(isWinner = false): void {
  if (isWinner) {
    playHomeWinSound();
    return;
  }
  playTone(440, 0.12, { type: 'triangle', gain: 0.07, delaySec: 0 });
  playTone(554.37, 0.18, { type: 'triangle', gain: 0.07, delaySec: 0.11 });
}

// Endless Runner Sound Effects
export function playRunnerJumpSound(isDouble = false): void {
  playTone(isDouble ? 420 : 310, 0.11, {
    type: 'sine',
    gain: 0.065,
    endFreq: isDouble ? 760 : 580,
  });
}

export function playRunnerSlideSound(): void {
  playTone(210, 0.09, { type: 'triangle', gain: 0.045, endFreq: 120 });
}

export function playRunnerCoinSound(): void {
  playTone(987.77, 0.065, { type: 'sine', gain: 0.055, endFreq: 1480 });
}

export function playRunnerPowerupSound(): void {
  playTone(523.25, 0.09, { type: 'triangle', gain: 0.07, delaySec: 0 });
  playTone(659.25, 0.09, { type: 'triangle', gain: 0.07, delaySec: 0.06 });
  playTone(1046.5, 0.16, { type: 'sine', gain: 0.08, delaySec: 0.12 });
}

export function playRunnerGameOverSound(): void {
  playTone(300, 0.14, { type: 'sawtooth', gain: 0.055, endFreq: 180, delaySec: 0 });
  playTone(180, 0.24, { type: 'triangle', gain: 0.06, endFreq: 85, delaySec: 0.11 });
}

const BASS_PATTERN = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];
const LEAD_PATTERN = [440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25];

export function startRacingMusic(): void {
  if (typeof window === 'undefined') return;
  if (isGameAudioMuted() || !isRacingMusicEnabled()) return;
  if (racingMusicTimer !== null) return;

  racingMusicTimer = window.setInterval(() => {
    if (isGameAudioMuted() || !isRacingMusicEnabled()) {
      stopRacingMusic();
      return;
    }
    const idx = racingMusicStep % BASS_PATTERN.length;
    const bassFreq = BASS_PATTERN[idx];
    const leadFreq = LEAD_PATTERN[idx];
    playTone(bassFreq, 0.14, { type: 'triangle', gain: 0.025, ignoreMute: true });
    if (leadFreq > 0) {
      playTone(leadFreq, 0.11, { type: 'sine', gain: 0.02, ignoreMute: true });
    }
    racingMusicStep += 1;
  }, 190);
}

export function stopRacingMusic(): void {
  if (racingMusicTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(racingMusicTimer);
    racingMusicTimer = null;
  }
  racingMusicStep = 0;
}

// 3D Mini Football Sound Effects
export function playFootballKickSound(power = 0.6): void {
  const clamped = Math.max(0.2, Math.min(1, power));
  playTone(135 + clamped * 55, 0.085, {
    type: 'triangle',
    gain: 0.065 + clamped * 0.055,
    endFreq: 52,
  });
  playTone(280 + clamped * 110, 0.05, {
    type: 'sine',
    gain: 0.04,
    endFreq: 95,
  });
}

export function playFootballPassSound(): void {
  playTone(190, 0.065, { type: 'sine', gain: 0.06, endFreq: 85 });
}

export function playFootballPostHitSound(): void {
  playTone(740, 0.22, { type: 'triangle', gain: 0.095, endFreq: 690, delaySec: 0 });
  playTone(1110, 0.18, { type: 'sine', gain: 0.055, endFreq: 1020, delaySec: 0.01 });
}

export function playFootballNetSwishSound(): void {
  playTone(320, 0.1, { type: 'triangle', gain: 0.045, endFreq: 160, delaySec: 0 });
  playTone(220, 0.12, { type: 'sine', gain: 0.04, endFreq: 110, delaySec: 0.04 });
}

export function playFootballSlideSound(): void {
  playTone(165, 0.14, { type: 'sawtooth', gain: 0.032, endFreq: 75 });
}

export function playFootballWhistleSound(type: 'kickoff' | 'fulltime' = 'kickoff'): void {
  if (type === 'kickoff') {
    playTone(2350, 0.22, { type: 'sine', gain: 0.05, endFreq: 2480, delaySec: 0 });
    playTone(2420, 0.09, { type: 'triangle', gain: 0.025, endFreq: 2300, delaySec: 0.04 });
    return;
  }
  playTone(2350, 0.14, { type: 'sine', gain: 0.05, endFreq: 2450, delaySec: 0 });
  playTone(2350, 0.14, { type: 'sine', gain: 0.05, endFreq: 2450, delaySec: 0.19 });
  playTone(2420, 0.34, { type: 'sine', gain: 0.06, endFreq: 2560, delaySec: 0.38 });
}

export function playFootballGoalCheerSound(): void {
  playTone(523.25, 0.13, { type: 'triangle', gain: 0.085, delaySec: 0 });
  playTone(659.25, 0.13, { type: 'triangle', gain: 0.085, delaySec: 0.09 });
  playTone(783.99, 0.16, { type: 'triangle', gain: 0.09, delaySec: 0.18 });
  playTone(1046.5, 0.34, { type: 'sine', gain: 0.1, delaySec: 0.28 });
  // Stadium crowd swell undertone
  playTone(196, 0.5, { type: 'sawtooth', gain: 0.024, endFreq: 246.94, delaySec: 0.05 });
  playTone(293.66, 0.55, { type: 'triangle', gain: 0.028, endFreq: 392, delaySec: 0.08 });
}

