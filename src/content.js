const STRONG_MATCH_TEXT_PATTERNS = [
  /\bmatch\s+found\b/i,
  /\bgame\s+found\b/i,
  /\bmatch\s+ready\b/i,
  /\bmatch\s+is\s+ready\b/i,
  /\bconfirm\s+your\s+match\b/i,
  /\bматч\s+найден\b/i
];

const NEARBY_MATCH_TEXT_PATTERNS = [
  /\baccept\s+(match|game)?\b/i,
  /\bready\s+up\b/i,
  /\bexpires\s+in\b/i,
  /\bпринять\s+(матч|игру)?\b/i,
  /\bготов\b/i
];

const ACCEPT_BUTTON_PATTERNS = [
  /^accept$/i,
  /^accept\s+match$/i,
  /^ready$/i,
  /^ready\s+up$/i,
  /^принять$/i,
  /^готов$/i
];

const FACEIT_READY_SELECTORS = [
  'div[role="dialog"] div[class*="ConfirmationStyledContainer"] button',
  'div[role="dialog"] button[translate-once="ACCEPT"]:not([disabled])',
  'div[role="dialog"] button[ng-click="close()"][translate-once="ACCEPT"]:not([disabled])',
  'div[role="dialog"] button[ng-click="vm.checkInMatch.checkingIn()"]:not([disabled])',
  '.modal-dialog__header__title[translate-once="MATCH-READY"]',
  'h3[translate-once="MATCH-READY"]',
  'h5[translate-once="MATCH-READY"]',
  '.FuseModalPortal button',
  '#parasite-modal-container button'
];

const SETTINGS_DEFAULTS = {
  enabled: true,
  blinkTitle: true,
  muteFaceitAudio: false
};

let settings = { ...SETTINGS_DEFAULTS };
let hasActiveMatch = false;
let lastTriggerAt = 0;
let scanTimer = null;
let titleTimer = null;
let originalTitle = document.title;
let mutedMedia = [];
let lastUrl = location.href;

function visible(element) {
  if (!element || !(element instanceof HTMLElement)) {
    return false;
  }

  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return rect.width > 0 &&
    rect.height > 0 &&
    style.visibility !== "hidden" &&
    style.display !== "none" &&
    Number(style.opacity) !== 0;
}

function compactText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function textMatches(value, patterns) {
  const text = compactText(value);
  return text.length > 0 && patterns.some((pattern) => pattern.test(text));
}

function findBySelectors(selectors) {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (visible(element)) {
      return element;
    }
  }

  return null;
}

function findAcceptButton() {
  const selected = findBySelectors(FACEIT_READY_SELECTORS);
  if (selected && selected.matches("button, [role='button'], a")) {
    const selectedText = compactText(selected.innerText || selected.textContent || selected.getAttribute("aria-label"));
    if (!selectedText || textMatches(selectedText, ACCEPT_BUTTON_PATTERNS)) {
      return selected;
    }
  }

  const candidates = document.querySelectorAll("button, [role='button'], a");
  for (const element of candidates) {
    if (!visible(element)) {
      continue;
    }

    const text = compactText(element.innerText || element.textContent || element.getAttribute("aria-label"));
    if (textMatches(text, ACCEPT_BUTTON_PATTERNS)) {
      return element;
    }
  }

  return null;
}

function findTextContainer(patterns) {
  const candidates = document.querySelectorAll("[role='dialog'], [aria-modal='true'], main, section, div");
  for (const element of candidates) {
    if (!visible(element)) {
      continue;
    }

    const text = compactText(element.innerText || element.textContent);
    if (text.length > 2500) {
      continue;
    }

    if (textMatches(text, patterns)) {
      return element;
    }
  }

  return null;
}

function matchFoundNow() {
  const faceitReadyElement = findBySelectors(FACEIT_READY_SELECTORS);
  const faceitReadyContainer = faceitReadyElement &&
    faceitReadyElement.closest("[role='dialog'], .FuseModalPortal, .modal-dialog, #parasite-modal-container");

  if (faceitReadyContainer) {
    const text = compactText(faceitReadyContainer.innerText || faceitReadyContainer.textContent);
    if (textMatches(text, STRONG_MATCH_TEXT_PATTERNS) || textMatches(text, NEARBY_MATCH_TEXT_PATTERNS)) {
      return true;
    }
  }

  const acceptButton = findAcceptButton();
  const strongContainer = findTextContainer(STRONG_MATCH_TEXT_PATTERNS);

  if (strongContainer) {
    return true;
  }

  if (!acceptButton) {
    return false;
  }

  const nearbyContainer = acceptButton.closest("[role='dialog'], [aria-modal='true'], section, main, div");
  const nearbyText = compactText(nearbyContainer && (nearbyContainer.innerText || nearbyContainer.textContent));
  return textMatches(nearbyText, NEARBY_MATCH_TEXT_PATTERNS);
}

function startTitleBlink() {
  if (!settings.blinkTitle || titleTimer) {
    return;
  }

  originalTitle = document.title;
  let flip = false;
  titleTimer = setInterval(() => {
    document.title = flip ? originalTitle : "MATCH FOUND - FACEIT";
    flip = !flip;
  }, 900);
}

function stopTitleBlink() {
  if (titleTimer) {
    clearInterval(titleTimer);
    titleTimer = null;
  }

  if (originalTitle) {
    document.title = originalTitle;
  }
}

function muteFaceitAudio() {
  if (!settings.muteFaceitAudio) {
    return;
  }

  mutedMedia = [];
  document.querySelectorAll("audio, video").forEach((media) => {
    if (!(media instanceof HTMLMediaElement)) {
      return;
    }

    mutedMedia.push({
      media,
      muted: media.muted,
      volume: media.volume
    });
    media.muted = true;
    media.volume = 0;
  });
}

function restoreFaceitAudio() {
  for (const item of mutedMedia) {
    if (!item.media.isConnected) {
      continue;
    }

    item.media.muted = item.muted;
    item.media.volume = item.volume;
  }
  mutedMedia = [];
}

function triggerMatchFound() {
  const now = Date.now();
  if (hasActiveMatch || now - lastTriggerAt < 3000) {
    return;
  }

  hasActiveMatch = true;
  lastTriggerAt = now;
  startTitleBlink();
  muteFaceitAudio();
  chrome.runtime.sendMessage({ type: "MATCH_FOUND" });
}

function clearMatchFound() {
  if (!hasActiveMatch) {
    return;
  }

  hasActiveMatch = false;
  stopTitleBlink();
  restoreFaceitAudio();
  chrome.runtime.sendMessage({ type: "MATCH_CLEARED" });
}

function scan() {
  if (!settings.enabled) {
    clearMatchFound();
    return;
  }

  if (location.href !== lastUrl) {
    lastUrl = location.href;
    clearMatchFound();
  }

  if (matchFoundNow()) {
    triggerMatchFound();
  } else {
    clearMatchFound();
  }
}

function scheduleScan() {
  if (scanTimer) {
    return;
  }

  scanTimer = setTimeout(() => {
    scanTimer = null;
    scan();
  }, 250);
}

async function loadSettings() {
  const saved = await chrome.storage.local.get(SETTINGS_DEFAULTS);
  settings = { ...SETTINGS_DEFAULTS, ...saved };
}

loadSettings().then(scan);

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }

  for (const [key, change] of Object.entries(changes)) {
    settings[key] = change.newValue;
  }
  scheduleScan();
});

const observer = new MutationObserver(scheduleScan);
observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ["class", "style", "aria-hidden", "aria-label"]
});

setInterval(scheduleScan, 2500);
window.addEventListener("focus", scheduleScan);
window.addEventListener("pageshow", scheduleScan);
