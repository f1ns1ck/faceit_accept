const DEFAULT_SETTINGS = {
  enabled: true,
  preset: "radar",
  volume: 0.85,
  repeat: true,
  repeatIntervalMs: 3500,
  notifications: true,
  blinkTitle: true,
  muteFaceitAudio: false,
  customSoundDataUrl: "",
  customSoundName: ""
};

const els = {
  enabled: document.querySelector("#enabled"),
  preset: document.querySelector("#preset"),
  pickCustomSound: document.querySelector("#pickCustomSound"),
  clearCustomSound: document.querySelector("#clearCustomSound"),
  customSound: document.querySelector("#customSound"),
  customName: document.querySelector("#customName"),
  volume: document.querySelector("#volume"),
  volumeValue: document.querySelector("#volumeValue"),
  repeat: document.querySelector("#repeat"),
  repeatInterval: document.querySelector("#repeatInterval"),
  notifications: document.querySelector("#notifications"),
  blinkTitle: document.querySelector("#blinkTitle"),
  muteFaceitAudio: document.querySelector("#muteFaceitAudio"),
  testSound: document.querySelector("#testSound"),
  status: document.querySelector("#status")
};

let statusTimer = null;
let currentSettings = { ...DEFAULT_SETTINGS };

function setStatus(text) {
  els.status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    els.status.textContent = "";
  }, 1800);
}

function setVolumeLabel(value) {
  els.volumeValue.textContent = `${value}%`;
}

async function save(patch) {
  try {
    await chrome.storage.local.set(patch);
    currentSettings = { ...currentSettings, ...patch };
    setStatus("Сохранено");
  } catch (error) {
    setStatus("Не сохранилось");
    throw error;
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function load() {
  currentSettings = {
    ...DEFAULT_SETTINGS,
    ...(await chrome.storage.local.get(DEFAULT_SETTINGS))
  };

  els.enabled.checked = currentSettings.enabled;
  els.preset.value = currentSettings.preset;
  els.volume.value = Math.round(currentSettings.volume * 100);
  setVolumeLabel(els.volume.value);
  els.repeat.checked = currentSettings.repeat;
  els.repeatInterval.value = Math.round(currentSettings.repeatIntervalMs / 1000);
  els.notifications.checked = currentSettings.notifications;
  els.blinkTitle.checked = currentSettings.blinkTitle;
  els.muteFaceitAudio.checked = currentSettings.muteFaceitAudio;
  els.customName.textContent = currentSettings.customSoundName
    ? `Сохранен: ${currentSettings.customSoundName}`
    : "Кастомный звук не сохранен";
  els.clearCustomSound.disabled = !currentSettings.customSoundDataUrl;
}

els.enabled.addEventListener("change", () => save({ enabled: els.enabled.checked }));
els.preset.addEventListener("change", async () => {
  if (els.preset.value === "custom" && !currentSettings.customSoundDataUrl) {
    els.preset.value = currentSettings.preset === "custom" ? "radar" : currentSettings.preset;
    setStatus("Сначала выбери файл");
    return;
  }

  await save({ preset: els.preset.value });
});
els.volume.addEventListener("input", () => setVolumeLabel(els.volume.value));
els.volume.addEventListener("change", () => save({ volume: Number(els.volume.value) / 100 }));
els.repeat.addEventListener("change", () => save({ repeat: els.repeat.checked }));
els.notifications.addEventListener("change", () => save({ notifications: els.notifications.checked }));
els.blinkTitle.addEventListener("change", () => save({ blinkTitle: els.blinkTitle.checked }));
els.muteFaceitAudio.addEventListener("change", () => save({ muteFaceitAudio: els.muteFaceitAudio.checked }));

els.repeatInterval.addEventListener("change", () => {
  const seconds = Math.max(1, Math.min(20, Number(els.repeatInterval.value) || 4));
  els.repeatInterval.value = seconds;
  save({ repeatIntervalMs: seconds * 1000 });
});

els.pickCustomSound.addEventListener("click", () => {
  els.customSound.click();
});

els.clearCustomSound.addEventListener("click", async () => {
  await save({
    preset: currentSettings.preset === "custom" ? "radar" : currentSettings.preset,
    customSoundDataUrl: "",
    customSoundName: ""
  });
  els.preset.value = currentSettings.preset;
  els.customSound.value = "";
  els.customName.textContent = "Кастомный звук не сохранен";
  els.clearCustomSound.disabled = true;
});

els.customSound.addEventListener("change", async () => {
  const file = els.customSound.files && els.customSound.files[0];
  if (!file) {
    return;
  }

  if (!file.type.startsWith("audio/")) {
    setStatus("Нужен аудиофайл");
    return;
  }

  try {
    const dataUrl = await readFileAsDataUrl(file);
    await save({
      preset: "custom",
      customSoundDataUrl: dataUrl,
      customSoundName: file.name
    });
    els.preset.value = "custom";
    els.customName.textContent = `Сохранен: ${file.name}`;
    els.clearCustomSound.disabled = false;
  } catch (error) {
    setStatus("Файл не принят");
  }
});

els.testSound.addEventListener("click", async () => {
  try {
    setStatus("Играю...");
    const response = await chrome.runtime.sendMessage({ type: "TEST_SOUND" });
    if (!response || !response.ok) {
      setStatus("Не вышло");
    }
  } catch (error) {
    setStatus("Не вышло");
  }
});

load().catch(() => setStatus("Ошибка загрузки"));
