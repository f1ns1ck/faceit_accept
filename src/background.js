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

const OFFSCREEN_URL = "src/offscreen.html";

async function getSettings() {
  const saved = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...saved };
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen) {
    return false;
  }

  const url = chrome.runtime.getURL(OFFSCREEN_URL);
  if (chrome.runtime.getContexts) {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [url]
    });

    if (contexts.length > 0) {
      return true;
    }
  }

  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play a custom FACEIT match-found sound even when the tab is not focused."
    });
  } catch (error) {
    if (!String(error).includes("Only a single offscreen document")) {
      throw error;
    }
  }

  return true;
}

async function sendAudioMessage(message) {
  const hasOffscreen = await ensureOffscreenDocument();
  if (!hasOffscreen) {
    return;
  }

  await chrome.runtime.sendMessage({
    target: "offscreen-audio",
    ...message
  });
}

async function notifyMatchFound() {
  const settings = await getSettings();
  if (!settings.notifications) {
    return;
  }

  await chrome.notifications.create(`faceit-match-${Date.now()}`, {
    type: "basic",
    iconUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAAXNSR0IArs4c6QAAAKFJREFUeF7t1bENgDAQBEE3+N+GmTjAhgSxEgU2LcGrWZvvzjrnzvQe8BAgQIAAAQIECBAgQIAAAQIECBD4GgMtWqf3U5X2gXkJEGHmuZ0rQIQIAVKAAClAgBQgQAoQIAUIkAIECAECpAABUoAAKUCAFCAgq7Ezdve7AOMcY4zvZR9kDEYQIECAAAECBAgQIECAAAECBAgQ+Ba4AFyfH/qqnRxlAAAAAElFTkSuQmCC",
    title: "FACEIT match found",
    message: "Time to accept the match."
  });
}

chrome.runtime.onInstalled.addListener(async () => {
  const saved = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  await chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...saved });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") {
    return false;
  }

  if (message.type === "MATCH_FOUND") {
    (async () => {
      const settings = await getSettings();
      if (!settings.enabled) {
        sendResponse({ ok: true, skipped: true });
        return;
      }

      await sendAudioMessage({ type: "PLAY_MATCH_SOUND", settings });
      await notifyMatchFound();
      sendResponse({ ok: true });
    })().catch((error) => {
      sendResponse({ ok: false, error: String(error) });
    });
    return true;
  }

  if (message.type === "MATCH_CLEARED") {
    sendAudioMessage({ type: "STOP_MATCH_SOUND" }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "TEST_SOUND") {
    (async () => {
      const settings = await getSettings();
      await sendAudioMessage({ type: "PLAY_TEST_SOUND", settings });
      sendResponse({ ok: true });
    })().catch((error) => {
      sendResponse({ ok: false, error: String(error) });
    });
    return true;
  }

  return false;
});
