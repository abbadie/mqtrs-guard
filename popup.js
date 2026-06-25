(function () {
  "use strict";

  const DEFAULTS = window.MQTRS.DEFAULT_SETTINGS;
  const PARENTAL_DEFAULTS = {
    parentalEnabled: false,
    parentalSalt: "",
    parentalPasswordHash: ""
  };

  const controls = {
    enabled: document.querySelector("#enabled"),
    showBadge: document.querySelector("#showBadge"),
    toxicitySensitivity: document.querySelector("#toxicitySensitivity"),
    lowValueSensitivity: document.querySelector("#lowValueSensitivity"),
    blurIntensity: document.querySelector("#blurIntensity")
  };

  const parentalControls = {
    state: document.querySelector("#parentalState"),
    setup: document.querySelector("#parentalSetup"),
    unlock: document.querySelector("#parentalUnlock"),
    password: document.querySelector("#parentalPassword"),
    confirm: document.querySelector("#parentalConfirm"),
    unlockPassword: document.querySelector("#parentalUnlockPassword"),
    activate: document.querySelector("#activateParental"),
    unlockButton: document.querySelector("#unlockParental"),
    disable: document.querySelector("#disableParental")
  };

  const modeButtons = [...document.querySelectorAll(".mode-button")];
  const modePill = document.querySelector("#modePill");

  const outputs = {
    toxicitySensitivity: document.querySelector("#toxicityOut"),
    lowValueSensitivity: document.querySelector("#lowValueOut"),
    blurIntensity: document.querySelector("#blurOut")
  };

  const stats = {
    scanned: document.querySelector("#scanned"),
    censored: document.querySelector("#censored"),
    blocked: document.querySelector("#blocked"),
    lowValue: document.querySelector("#lowValue")
  };

  const status = document.querySelector("#status");
  const rescanButton = document.querySelector("#rescan");
  const resetButton = document.querySelector("#reset");

  let securityLevel = "moderate";
  let saveTimer = 0;
  let currentSettings = { ...DEFAULTS };
  let parentalState = {
    enabled: false,
    unlocked: true,
    salt: "",
    hash: ""
  };

  function setStatus(message) {
    status.textContent = message || "";
  }

  function isParentalLocked() {
    return parentalState.enabled && !parentalState.unlocked;
  }

  function updateModeButtons() {
    modeButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.mode === securityLevel);
    });
    modePill.textContent = securityLevel === "strict" ? "Rígida" : "Moderada";
    modePill.classList.toggle("strict", securityLevel === "strict");
  }

  function getSettingsFromUi() {
    return {
      enabled: parentalState.enabled ? true : controls.enabled.checked,
      securityLevel,
      zeroTolerance: true,
      censorLowValue: true,
      showBadge: controls.showBadge.checked,
      toxicitySensitivity: Number(controls.toxicitySensitivity.value),
      lowValueSensitivity: Number(controls.lowValueSensitivity.value),
      blurIntensity: Number(controls.blurIntensity.value)
    };
  }

  function applySettingsToUi(settings) {
    currentSettings = { ...DEFAULTS, ...settings, zeroTolerance: true, censorLowValue: true };
    securityLevel = currentSettings.securityLevel || "moderate";
    controls.enabled.checked = Boolean(currentSettings.enabled);
    controls.showBadge.checked = Boolean(currentSettings.showBadge);
    controls.toxicitySensitivity.value = Number(currentSettings.toxicitySensitivity);
    controls.lowValueSensitivity.value = Number(currentSettings.lowValueSensitivity);
    controls.blurIntensity.value = Number(currentSettings.blurIntensity);
    updateOutputs();
    updateModeButtons();
  }

  function updateOutputs() {
    outputs.toxicitySensitivity.textContent = controls.toxicitySensitivity.value;
    outputs.lowValueSensitivity.textContent = controls.lowValueSensitivity.value;
    outputs.blurIntensity.textContent = `${controls.blurIntensity.value}px`;
  }

  function updateControlLock() {
    const locked = isParentalLocked();
    Object.values(controls).forEach((control) => {
      control.disabled = locked;
    });
    if (parentalState.enabled) {
      controls.enabled.checked = true;
      controls.enabled.disabled = true;
    }
    modeButtons.forEach((button) => {
      button.disabled = locked;
    });
    resetButton.disabled = locked;
    parentalControls.disable.disabled = parentalState.enabled && !parentalState.unlocked;
  }

  function updateParentalUi() {
    const locked = isParentalLocked();
    parentalControls.setup.hidden = parentalState.enabled;
    parentalControls.unlock.hidden = !parentalState.enabled;
    parentalControls.state.classList.toggle("locked", locked);
    parentalControls.state.classList.toggle("ready", parentalState.enabled && parentalState.unlocked);

    if (!parentalState.enabled) {
      parentalControls.state.textContent = "Inativo";
    } else if (locked) {
      parentalControls.state.textContent = "Bloqueado";
    } else {
      parentalControls.state.textContent = "Liberado";
    }

    updateControlLock();
  }

  function requireUnlock() {
    if (!isParentalLocked()) return false;
    applySettingsToUi(currentSettings);
    updateParentalUi();
    setStatus("Modo parental ativo. Informe a senha para alterar a extensão.");
    return true;
  }

  function storageGet() {
    return new Promise((resolve) => {
      if (!globalThis.chrome?.storage?.sync) {
        resolve({ ...DEFAULTS, ...PARENTAL_DEFAULTS });
        return;
      }
      chrome.storage.sync.get({ ...DEFAULTS, ...PARENTAL_DEFAULTS }, resolve);
    });
  }

  function storageSet(settings) {
    return new Promise((resolve) => {
      if (!globalThis.chrome?.storage?.sync) {
        resolve();
        return;
      }
      chrome.storage.sync.set(settings, resolve);
    });
  }

  async function activeTab() {
    if (!globalThis.chrome?.tabs?.query) return null;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  async function sendToActiveTab(message) {
    try {
      const tab = await activeTab();
      if (!tab?.id) return null;
      return await chrome.tabs.sendMessage(tab.id, message);
    } catch {
      setStatus("Abra ou recarregue uma página compatível para ativar a proteção.");
      return null;
    }
  }

  async function applyToActiveTab(next) {
    const response = await sendToActiveTab({ type: "MQTRS_APPLY_SETTINGS", settings: next });
    if (response?.stats) setStats(response.stats);
    return response;
  }

  async function saveAndApply() {
    if (requireUnlock()) return;
    const next = getSettingsFromUi();
    currentSettings = { ...currentSettings, ...next };
    await storageSet(next);
    await applyToActiveTab({ ...next, parentalEnabled: true });
    setStatus(`Segurança ${securityLevel === "strict" ? "rígida" : "moderada"} aplicada.`);
  }

  function scheduleSave() {
    if (requireUnlock()) return;
    updateOutputs();
    updateModeButtons();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveAndApply, 180);
  }

  function setStats(next = {}) {
    stats.scanned.textContent = next.scanned || 0;
    stats.censored.textContent = next.censored || 0;
    stats.blocked.textContent = next.blocked || 0;
    stats.lowValue.textContent = next.lowValue || 0;
  }

  async function refreshStats() {
    const response = await sendToActiveTab({ type: "MQTRS_GET_STATS" });
    if (response?.stats) setStats(response.stats);
    if (response?.settings?.securityLevel) {
      securityLevel = response.settings.securityLevel;
      currentSettings.securityLevel = securityLevel;
      updateModeButtons();
    }
  }

  function randomSalt() {
    if (globalThis.crypto?.getRandomValues) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
    }
    return `${Date.now()}-${Math.random()}`;
  }

  async function hashPassword(password, salt) {
    const input = `${salt}:${password}`;
    if (globalThis.crypto?.subtle && globalThis.TextEncoder) {
      const data = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest("SHA-256", data);
      return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
    }

    let hash = 2166136261;
    for (let index = 0; index < input.length; index += 1) {
      hash ^= input.charCodeAt(index);
      hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return `fallback-${hash >>> 0}`;
  }

  function clearParentalInputs() {
    parentalControls.password.value = "";
    parentalControls.confirm.value = "";
    parentalControls.unlockPassword.value = "";
  }

  async function activateParentalMode() {
    const password = parentalControls.password.value.trim();
    const confirmation = parentalControls.confirm.value.trim();

    if (password.length < 4) {
      setStatus("Crie uma senha com pelo menos 4 caracteres.");
      parentalControls.password.focus();
      return;
    }

    if (password !== confirmation) {
      setStatus("As senhas informadas não conferem.");
      parentalControls.confirm.focus();
      return;
    }

    const salt = randomSalt();
    const passwordHash = await hashPassword(password, salt);
    controls.enabled.checked = true;
    const next = { ...getSettingsFromUi(), enabled: true };

    parentalState = {
      enabled: true,
      unlocked: false,
      salt,
      hash: passwordHash
    };
    currentSettings = { ...currentSettings, ...next };

    await storageSet({
      ...next,
      parentalEnabled: true,
      parentalSalt: salt,
      parentalPasswordHash: passwordHash
    });
    await applyToActiveTab(next);
    clearParentalInputs();
    updateParentalUi();
    setStatus("Modo parental ativado. Ajustes bloqueados por senha.");
  }

  async function unlockParentalMode() {
    if (!parentalState.enabled) return;
    const password = parentalControls.unlockPassword.value.trim();
    if (!password) {
      setStatus("Informe a senha do responsável.");
      parentalControls.unlockPassword.focus();
      return;
    }

    const passwordHash = await hashPassword(password, parentalState.salt);
    if (passwordHash !== parentalState.hash) {
      setStatus("Senha incorreta. A extensão continua bloqueada.");
      parentalControls.unlockPassword.select();
      return;
    }

    parentalState.unlocked = true;
    clearParentalInputs();
    updateParentalUi();
    setStatus("Ajustes liberados até fechar este painel.");
  }

  async function disableParentalMode() {
    if (requireUnlock()) return;
    parentalState = {
      enabled: false,
      unlocked: true,
      salt: "",
      hash: ""
    };
    await storageSet({
      parentalEnabled: false,
      parentalSalt: "",
      parentalPasswordHash: ""
    });
    await applyToActiveTab({ ...getSettingsFromUi(), parentalEnabled: false });
    clearParentalInputs();
    updateParentalUi();
    setStatus("Modo parental desativado.");
  }

  async function init() {
    const saved = await storageGet();
    parentalState = {
      enabled: Boolean(saved.parentalEnabled && saved.parentalPasswordHash && saved.parentalSalt),
      unlocked: !(saved.parentalEnabled && saved.parentalPasswordHash && saved.parentalSalt),
      salt: saved.parentalSalt || "",
      hash: saved.parentalPasswordHash || ""
    };

    const next = { ...DEFAULTS, ...saved, zeroTolerance: true, censorLowValue: true };
    if (parentalState.enabled && !next.enabled) {
      next.enabled = true;
      await storageSet({ enabled: true });
    }
    applySettingsToUi(next);
    updateParentalUi();

    Object.values(controls).forEach((control) => {
      control.addEventListener("change", scheduleSave);
      control.addEventListener("input", scheduleSave);
    });

    modeButtons.forEach((button) => {
      button.addEventListener("click", () => {
        if (requireUnlock()) return;
        securityLevel = button.dataset.mode;
        scheduleSave();
      });
    });

    parentalControls.activate.addEventListener("click", activateParentalMode);
    parentalControls.unlockButton.addEventListener("click", unlockParentalMode);
    parentalControls.disable.addEventListener("click", disableParentalMode);
    parentalControls.unlockPassword.addEventListener("keydown", (event) => {
      if (event.key === "Enter") unlockParentalMode();
    });

    rescanButton.addEventListener("click", async () => {
      setStatus("Reanalisando a página atual...");
      const response = await sendToActiveTab({ type: "MQTRS_RESCAN" });
      if (response?.stats) setStats(response.stats);
      setStatus("Página reanalisada.");
    });

    resetButton.addEventListener("click", async () => {
      if (requireUnlock()) return;
      applySettingsToUi({ ...DEFAULTS, securityLevel: "moderate", zeroTolerance: true, censorLowValue: true });
      updateParentalUi();
      await saveAndApply();
      setStatus("Padrão restaurado.");
    });

    await refreshStats();
  }

  init();
})();
