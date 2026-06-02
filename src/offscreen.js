let audioContext;
let customAudio;
let loopTimer = null;
let activeSettings = null;

const PRESETS = {
  radar: [
    { frequency: 880, start: 0, duration: 0.11 },
    { frequency: 1175, start: 0.16, duration: 0.11 },
    { frequency: 1480, start: 0.32, duration: 0.14 }
  ],
  alarm: [
    { frequency: 440, start: 0, duration: 0.2 },
    { frequency: 660, start: 0.24, duration: 0.2 },
    { frequency: 440, start: 0.48, duration: 0.2 },
    { frequency: 660, start: 0.72, duration: 0.2 }
  ],
  soft: [
    { frequency: 523.25, start: 0, duration: 0.18 },
    { frequency: 659.25, start: 0.22, duration: 0.18 },
    { frequency: 783.99, start: 0.44, duration: 0.28 }
  ]
};

function getAudioContext() {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

function clampVolume(volume) {
  return Math.max(0, Math.min(1, Number(volume) || 0));
}

function stopCustomAudio() {
  if (!customAudio) {
    return;
  }

  customAudio.pause();
  customAudio.currentTime = 0;
  customAudio = null;
}

function stopLoop() {
  if (loopTimer) {
    clearInterval(loopTimer);
    loopTimer = null;
  }
  stopCustomAudio();
}

function playGeneratedPreset(settings) {
  const ctx = getAudioContext();
  const now = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  const pattern = PRESETS[settings.preset] || PRESETS.radar;
  const volume = clampVolume(settings.volume);

  master.gain.setValueAtTime(volume, now);
  master.connect(ctx.destination);

  for (const note of pattern) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const startAt = now + note.start;
    const endAt = startAt + note.duration;

    oscillator.type = settings.preset === "soft" ? "sine" : "square";
    oscillator.frequency.setValueAtTime(note.frequency, startAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.7, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(startAt);
    oscillator.stop(endAt + 0.02);
  }
}

function playCustomSound(settings) {
  stopCustomAudio();
  customAudio = new Audio(settings.customSoundDataUrl);
  customAudio.volume = clampVolume(settings.volume);
  customAudio.play().catch(() => {
    playGeneratedPreset({ ...settings, preset: "radar" });
  });
}

function playOnce(settings) {
  if (settings.preset === "custom" && settings.customSoundDataUrl) {
    playCustomSound(settings);
    return;
  }

  playGeneratedPreset(settings);
}

function playMatchSound(settings) {
  stopLoop();
  activeSettings = settings;
  playOnce(settings);

  if (settings.repeat) {
    loopTimer = setInterval(() => {
      playOnce(activeSettings);
    }, Math.max(1000, Number(settings.repeatIntervalMs) || 3500));
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "offscreen-audio") {
    return false;
  }

  if (message.type === "PLAY_MATCH_SOUND") {
    playMatchSound(message.settings || {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "PLAY_TEST_SOUND") {
    playOnce(message.settings || {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "STOP_MATCH_SOUND") {
    stopLoop();
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
