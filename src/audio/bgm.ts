let audio: HTMLAudioElement | null = null;
let _muted = false;
let _volume = 0.3;
let _initialized = false;
let _loadAttempted = false;
let _loadSucceeded = false;

const STORAGE_KEY = "laundry-bgm-muted";
const VOLUME_KEY = "laundry-bgm-volume";

function getStoredMute(): boolean {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === null ? false : v === "1";
  } catch {
    return false;
  }
}

function setStoredMute(m: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, m ? "1" : "0");
  } catch {}
}

function getStoredVolume(): number {
  try {
    const v = localStorage.getItem(VOLUME_KEY);
    if (v === null) return 0.3;
    const n = parseFloat(v);
    return isNaN(n) ? 0.3 : Math.max(0, Math.min(1, n));
  } catch {
    return 0.3;
  }
}

function setStoredVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {}
}

function ensureAudio(): HTMLAudioElement | null {
  if (audio) return audio;
  if (_loadAttempted && !_loadSucceeded) return null;

  try {
    const el = new Audio("/audio/bgm.mp3");
    el.loop = true;
    el.preload = "auto";
    el.volume = _volume;
    el.addEventListener("canplaythrough", () => {
      _loadSucceeded = true;
      if (!_muted) {
        el.play().catch(() => {});
      }
    }, { once: true });
    el.addEventListener("error", () => {
      _loadSucceeded = false;
    }, { once: true });
    audio = el;
    _loadAttempted = true;
    return el;
  } catch {
    _loadAttempted = true;
    return null;
  }
}

export function initBGM() {
  if (_initialized) return;
  _initialized = true;
  _muted = getStoredMute();
  _volume = getStoredVolume();

  const el = ensureAudio();
  if (el) {
    el.volume = _volume;
    el.muted = _muted;
  }
}

export function toggleBGM(): boolean {
  initBGM();
  _muted = !_muted;
  setStoredMute(_muted);
  const el = ensureAudio();
  if (el) {
    el.muted = _muted;
    if (!_muted && _loadSucceeded) {
      el.play().catch(() => {});
    }
  }
  return _muted;
}

export function isBGMMuted(): boolean {
  return _muted;
}

export function isBGMLoaded(): boolean {
  return _loadSucceeded;
}

export function setBGMVolume(v: number) {
  _volume = Math.max(0, Math.min(1, v));
  setStoredVolume(_volume);
  if (audio) {
    audio.volume = _volume;
  }
}

export function getBGMVolume(): number {
  return _volume;
}

export function tryAutoplayAfterInteraction() {
  if (_muted) return;
  const el = ensureAudio();
  if (el && _loadSucceeded) {
    el.play().catch(() => {});
  }
}
