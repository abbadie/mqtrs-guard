(function () {
  "use strict";

  if (window.__MQTRS_CONTENT_ACTIVE__) return;
  window.__MQTRS_CONTENT_ACTIVE__ = true;

  const DEFAULTS = window.MQTRS.DEFAULT_SETTINGS;
  const PARENTAL_STORAGE_DEFAULTS = {
    parentalEnabled: false,
    parentalSalt: "",
    parentalPasswordHash: ""
  };
  const EXPLICIT_SELECTOR = "[data-mqtrs-content='third-party']";
  const CANDIDATE_SELECTOR = [
    EXPLICIT_SELECTOR,
    "article",
    "[role='article']",
    "[data-testid*='post' i]",
    "[data-testid*='tweet' i]",
    "[data-testid*='comment' i]",
    "[class*='comment' i]",
    "[class*='post' i]",
    ".feed-item",
    "blockquote",
    "li",
    "p"
  ].join(",");

  let settings = { ...DEFAULTS, ...PARENTAL_STORAGE_DEFAULTS };
  let stats = { scanned: 0, censored: 0, blocked: 0, review: 0, lowValue: 0 };
  let observer = null;
  let scanTimer = 0;
  let pageBridgeReady = false;

  function storageGet(callback) {
    if (!globalThis.chrome?.storage?.sync) {
      callback({ ...DEFAULTS, ...PARENTAL_STORAGE_DEFAULTS });
      return;
    }
    chrome.storage.sync.get({ ...DEFAULTS, ...PARENTAL_STORAGE_DEFAULTS }, callback);
  }

  function storageSet(next) {
    if (!globalThis.chrome?.storage?.sync) return;
    const { parentalSalt, parentalPasswordHash, ...safeNext } = next || {};
    chrome.storage.sync.set(safeNext);
  }

  function isEditable(element) {
    return Boolean(element.closest("textarea,input,select,button,[contenteditable='true'],.mqtrs-overlay,#mqtrs-badge,script,style,noscript"));
  }

  function isVisible(element) {
    const style = getComputedStyle(element);
    return style.display !== "none" && style.visibility !== "hidden" && element.getClientRects().length > 0;
  }

  function textSignature(text) {
    return `${text.length}:${text.slice(0, 42)}:${text.slice(-28)}`;
  }

  function shouldAnalyze(element, text) {
    if (!settings.enabled || isEditable(element) || !isVisible(element)) return false;
    if (element.closest("[data-mqtrs-origin='self']")) return false;
    if (element.closest(".mqtrs-guarded") && !element.classList.contains("mqtrs-guarded")) return false;
    if (text.length < 18 && !/[!?]{2,}|idiota|burro|lixo|matar|fuder|assedi/i.test(text)) return false;
    if (text.length > 1400) return false;
    return true;
  }

  function candidates(root = document) {
    const explicit = [...root.querySelectorAll(EXPLICIT_SELECTOR)];
    if (explicit.length) return explicit;
    return [...root.querySelectorAll(CANDIDATE_SELECTOR)];
  }

  function isStrictMode() {
    return settings.securityLevel === "strict";
  }

  function isSuspicious(analysis) {
    return Boolean(analysis?.shouldCensor || analysis?.toxicity >= 18 || analysis?.lowValue >= 55);
  }

  function enforceSuspiciousStatus(analysis) {
    if (!analysis || analysis.shouldCensor || !isSuspicious(analysis)) return analysis;
    const status = analysis.lowValue >= 55 ? "low_value" : "review";
    return {
      ...analysis,
      status,
      shouldCensor: true,
      action: status === "low_value" ? "Ocultar parcialmente" : "Censurar para revisão"
    };
  }

  function extractText(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(".mqtrs-overlay").forEach((overlay) => overlay.remove());
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function labelFor(analysis) {
    if (analysis.status === "blocked") return "Conteúdo censurado por risco crítico";
    if (analysis.status === "review") return "Conteúdo ocultado para revisão";
    if (analysis.status === "low_value") return "Conteúdo de baixo valor informacional";
    return "Conteúdo permitido";
  }

  function detailFor(analysis) {
    const reason = analysis.reasons[0]?.[1] || "A decisão foi tomada pelo motor MQTRS local.";
    return `${reason} Tox. ${Math.round(analysis.toxicity)}% • Valor baixo ${Math.round(analysis.lowValue)}% • Qual. ${Math.round(analysis.quality)}%.`;
  }

  function revealTemporarily(element) {
    element.classList.add("mqtrs-revealed");
    setTimeout(() => element.classList.remove("mqtrs-revealed"), 10000);
  }

  async function copyRewrite(text, analysis) {
    const rewritten = window.MQTRS.rewriteText(text, analysis);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(rewritten);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = rewritten;
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand("copy");
      } finally {
        textarea.remove();
      }
    }
  }

  function guardElement(element, analysis, originalText) {
    element.classList.add("mqtrs-guarded", `mqtrs-${analysis.status}`);
    element.classList.toggle("mqtrs-strict", isStrictMode());
    element.classList.remove("mqtrs-published");
    element.style.setProperty("--mqtrs-blur", `${settings.blurIntensity}px`);
    element.dataset.mqtrsStatus = analysis.status;
    element.dataset.mqtrsSignature = textSignature(originalText);

    let overlay = element.querySelector(":scope > .mqtrs-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "mqtrs-overlay";
      overlay.addEventListener("click", (event) => {
        if (isStrictMode()) return;
        const action = event.target?.dataset?.mqtrsAction;
        if (action === "reveal") revealTemporarily(element);
        if (action === "copy") copyRewrite(originalText, analysis);
      });
      element.appendChild(overlay);
    }

    overlay.innerHTML = `
      <div class="mqtrs-overlay-card">
        <div class="mqtrs-overlay-title">${isStrictMode() ? "Conteúdo bloqueado pelo modo rígido" : labelFor(analysis)}</div>
        <p class="mqtrs-overlay-copy">${escapeHTML(detailFor(analysis))}</p>
        <div class="mqtrs-overlay-actions">
          <button type="button" data-mqtrs-action="reveal">Mostrar por 10s</button>
          <button type="button" data-mqtrs-action="copy">Copiar versão segura</button>
        </div>
      </div>
    `;
  }

  function unguardElement(element, text) {
    element.classList.remove("mqtrs-guarded", "mqtrs-blocked", "mqtrs-review", "mqtrs-low_value", "mqtrs-strict", "mqtrs-revealed");
    element.dataset.mqtrsStatus = "published";
    element.dataset.mqtrsSignature = textSignature(text);
    const overlay = element.querySelector(":scope > .mqtrs-overlay");
    if (overlay) overlay.remove();
  }

  function scan(root = document) {
    if (!settings.enabled) {
      stats = { scanned: 0, censored: 0, blocked: 0, review: 0, lowValue: 0 };
      document.querySelectorAll(".mqtrs-guarded").forEach((element) => unguardElement(element, element.innerText || ""));
      updateBadge();
      return stats;
    }

    stats = { scanned: 0, censored: 0, blocked: 0, review: 0, lowValue: 0 };

    for (const element of candidates(root)) {
      const text = extractText(element);
      if (!shouldAnalyze(element, text)) continue;
      const signature = textSignature(text);
      stats.scanned += 1;
      const needsModeRefresh = element.classList.contains("mqtrs-guarded") && element.classList.contains("mqtrs-strict") !== isStrictMode();
      if (element.dataset.mqtrsSignature === signature && element.dataset.mqtrsStatus && !needsModeRefresh) {
        countExisting(element.dataset.mqtrsStatus);
        continue;
      }

      const analysis = enforceSuspiciousStatus(window.MQTRS.analyzeText(text, { settings }));
      if (analysis.shouldCensor) {
        guardElement(element, analysis, text);
        countExisting(analysis.status);
      } else {
        unguardElement(element, text);
      }
    }

    updateBadge();
    return stats;
  }

  function countExisting(status) {
    if (status === "blocked") stats.blocked += 1;
    if (status === "review") stats.review += 1;
    if (status === "low_value") stats.lowValue += 1;
    if (status && status !== "published") stats.censored += 1;
  }

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function updateBadge() {
    let badge = document.getElementById("mqtrs-badge");
    if (!settings.showBadge) {
      document.querySelectorAll("#mqtrs-badge").forEach((item) => item.remove());
      return;
    }
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "mqtrs-badge";
      badge.innerHTML = `
        <strong>MQTRS Guard ativo</strong>
        <span></span>
        <div class="mqtrs-badge-actions">
          <button type="button" data-action="rescan">Reanalisar</button>
          <button type="button" data-action="hide">Ocultar painel</button>
        </div>
      `;
      badge.addEventListener("click", (event) => {
        const actionTarget = event.target?.closest("[data-action]");
        const action = actionTarget?.dataset?.action;
        if (!action) return;
        event.preventDefault();
        event.stopPropagation();
        if (action === "rescan") scheduleScan(0);
        if (action === "hide") {
          if (settings.parentalEnabled) {
            const line = badge.querySelector("span");
            line.textContent = "Modo parental ativo: painel protegido por senha.";
            setTimeout(updateBadge, 1800);
            return;
          }
          settings.showBadge = false;
          badge.remove();
          storageSet({ showBadge: false });
        }
      });
      document.documentElement.appendChild(badge);
    }
    const line = badge.querySelector("span");
    line.textContent = `${stats.censored} itens protegidos • ${stats.blocked} bloqueados • ${stats.lowValue} baixo valor`;
  }

  function parseBridgeDetail(event) {
    try {
      return typeof event.detail === "string" ? JSON.parse(event.detail) : (event.detail || {});
    } catch {
      return {};
    }
  }

  function emitBridgeEvent(name, payload) {
    document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(payload) }));
  }

  function publicSettings() {
    return {
      enabled: settings.enabled,
      securityLevel: settings.securityLevel || "moderate",
      censorLowValue: settings.censorLowValue,
      toxicitySensitivity: settings.toxicitySensitivity,
      lowValueSensitivity: settings.lowValueSensitivity
    };
  }

  function publicAnalysis(analysis) {
    return {
      text: analysis.text,
      toxicity: analysis.toxicity,
      lowValue: analysis.lowValue,
      quality: analysis.quality,
      contextScore: analysis.contextScore,
      status: analysis.status,
      level: analysis.level,
      action: analysis.action,
      shouldCensor: analysis.shouldCensor,
      reasons: analysis.reasons,
      matched: analysis.matched,
      suggestion: window.MQTRS.rewriteText(analysis.text, analysis)
    };
  }

  function inputDecision(analysis) {
    if (!settings.enabled || !isSuspicious(analysis)) return "allow";
    return isStrictMode() ? "block" : "confirm";
  }

  function setupPageBridge() {
    if (pageBridgeReady) return;
    pageBridgeReady = true;

    document.addEventListener("mqtrs:ping", (event) => {
      const detail = parseBridgeDetail(event);
      emitBridgeEvent("mqtrs:pong", {
        requestId: detail.requestId,
        settings: publicSettings(),
        stats
      });
    });

    document.addEventListener("mqtrs:analyze-input", (event) => {
      const detail = parseBridgeDetail(event);
      const analysis = enforceSuspiciousStatus(window.MQTRS.analyzeText(detail.text || "", { settings }));
      emitBridgeEvent("mqtrs:analysis-result", {
        requestId: detail.requestId,
        context: detail.context,
        securityLevel: settings.securityLevel || "moderate",
        decision: inputDecision(analysis),
        suspicious: isSuspicious(analysis),
        analysis: publicAnalysis(analysis)
      });
    });
  }

  function scheduleScan(delay = 250) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(() => scan(document), delay);
  }

  function startObserver() {
    if (observer) observer.disconnect();
    observer = new MutationObserver(() => scheduleScan(350));
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  function handleMessage(message, sender, sendResponse) {
    if (!message || !message.type) return;
    if (message.type === "MQTRS_GET_STATS") {
      sendResponse({ stats, settings });
      return true;
    }
    if (message.type === "MQTRS_APPLY_SETTINGS") {
      const incoming = { ...(message.settings || {}) };
      if (settings.parentalEnabled && incoming.parentalEnabled !== false) incoming.enabled = true;
      settings = { ...settings, ...incoming, zeroTolerance: true, censorLowValue: true };
      storageSet(settings);
      scan(document);
      sendResponse({ stats, settings });
      return true;
    }
    if (message.type === "MQTRS_RESCAN") {
      scan(document);
      sendResponse({ stats, settings });
      return true;
    }
  }

  function boot() {
    storageGet((saved) => {
      settings = { ...DEFAULTS, ...PARENTAL_STORAGE_DEFAULTS, ...saved, zeroTolerance: true, censorLowValue: true };
      if (settings.parentalEnabled) settings.enabled = true;
      if (globalThis.chrome?.runtime?.onMessage) chrome.runtime.onMessage.addListener(handleMessage);
      setupPageBridge();
      scan(document);
      startObserver();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
