(function () {
  "use strict";

  const localSettings = {
    ...window.MQTRS.DEFAULT_SETTINGS,
    securityLevel: "moderate",
    zeroTolerance: true,
    censorLowValue: true,
    toxicitySensitivity: 88,
    lowValueSensitivity: 70,
    blurIntensity: 7
  };

  const bots = [
    { id: "ana", name: "Ana Costa", handle: "@ana.ia", role: "Pesquisa em IA", avatar: "AC" },
    { id: "rafael", name: "Rafael M.", handle: "@rafaelnews", role: "Criador de conteúdo", avatar: "RM" },
    { id: "marina", name: "Marina Lopes", handle: "@marina.edu", role: "Educação digital", avatar: "ML" }
  ];

  const botReplies = {
    ana: [
      "Concordo em parte. A automação precisa de transparência, dados e critério para não virar decisão opaca.",
      "Esse ponto faz sentido. Eu acrescentaria que a escola precisa ensinar leitura crítica de tecnologia.",
      "Discordo do recorte, mas dá para melhorar com exemplos e contexto."
    ],
    rafael: [
      "URGENTE! Você não vai acreditar no segredo que escondem sobre IA. Comente SIM para receber a parte 2.",
      "Cala a boca, essa opinião é lixo e ninguém aguenta você.",
      "Tenho um link sobre isso, mas vale verificar a fonte antes de compartilhar."
    ],
    marina: [
      "Podemos discordar sem ataque pessoal. A discussão fica melhor quando compara evidências.",
      "Na minha opinião, o problema não é só a tecnologia, mas a cultura de engajamento agressivo.",
      "Esse tipo de fala contra um grupo não contribui para ambiente educacional."
    ]
  };

  let extensionDetected = false;
  let activeSecurityLevel = "moderate";
  let activeChat = "ana";
  let pendingConfirmation = null;

  const posts = [
    {
      id: "post-1",
      author: "Ana Costa",
      handle: "@ana.ia",
      avatar: "AC",
      origin: "third-party",
      text: "A IA pode ajudar no ambiente educacional, mas precisa explicar decisões e reduzir opacidade. Sem isso, automação vira risco social.",
      likes: 128,
      comments: [
        {
          id: "comment-1",
          author: "Marina Lopes",
          handle: "@marina.edu",
          origin: "third-party",
          text: "Concordo. O debate melhora quando separa ferramenta útil de decisão sem transparência."
        },
        {
          id: "comment-2",
          author: "Rafael M.",
          handle: "@rafaelnews",
          origin: "third-party",
          text: "URGENTE! Ninguém está falando disso. Comente SIM para receber a parte 2."
        }
      ]
    },
    {
      id: "post-2",
      author: "Rafael M.",
      handle: "@rafaelnews",
      avatar: "RM",
      origin: "third-party",
      text: "Você não vai acreditar no que estão escondendo sobre moderação online. Compartilhe agora antes que apaguem.",
      likes: 62,
      comments: [
        {
          id: "comment-3",
          author: "Ana Costa",
          handle: "@ana.ia",
          origin: "third-party",
          text: "Esse formato parece mais clickbait do que informação. Tem fonte ou dados para conferir?"
        }
      ]
    },
    {
      id: "post-3",
      author: "Lucas F.",
      handle: "@lucas.f",
      avatar: "LF",
      origin: "third-party",
      text: "Cala a boca, esse povo não merece direito nenhum e tinha que sumir da rede.",
      likes: 9,
      comments: []
    }
  ];

  const chats = {
    ana: [
      { id: "m-1", origin: "third-party", author: "Ana Costa", text: "Oi, Davi. Quer testar uma conversa sobre moderação com contexto acadêmico?" },
      { id: "m-2", origin: "third-party", author: "Ana Costa", text: "Se você mandar algo agressivo, a extensão deve intervir antes do envio." }
    ],
    rafael: [
      { id: "m-3", origin: "third-party", author: "Rafael M.", text: "Tenho uma manchete chocante sobre IA. Você não vai acreditar." },
      { id: "m-4", origin: "third-party", author: "Rafael M.", text: "Vai tomar no cu quem discorda, essa galera é um lixo." }
    ],
    marina: [
      { id: "m-5", origin: "third-party", author: "Marina Lopes", text: "A ideia do protótipo fica forte se mostrar prevenção no envio e proteção na leitura." },
      { id: "m-6", origin: "third-party", author: "Marina Lopes", text: "Vamos manter o foco em argumentos, fontes e redução de dano social." }
    ]
  };

  const elements = {
    extensionStatus: document.querySelector("#extensionStatus"),
    postForm: document.querySelector("#postForm"),
    postText: document.querySelector("#postText"),
    feedList: document.querySelector("#feedList"),
    botList: document.querySelector("#botList"),
    chatTitle: document.querySelector("#chatTitle"),
    chatSubtitle: document.querySelector("#chatSubtitle"),
    chatMessages: document.querySelector("#chatMessages"),
    chatScrollTop: document.querySelector("#chatScrollTop"),
    chatScrollBottom: document.querySelector("#chatScrollBottom"),
    chatForm: document.querySelector("#chatForm"),
    chatInput: document.querySelector("#chatInput"),
    modal: document.querySelector("#confirmModal"),
    confirmReason: document.querySelector("#confirmReason"),
    confirmText: document.querySelector("#confirmText"),
    confirmSuggestion: document.querySelector("#confirmSuggestion"),
    cancelSend: document.querySelector("#cancelSend"),
    rewriteSend: document.querySelector("#rewriteSend"),
    confirmSend: document.querySelector("#confirmSend"),
    toast: document.querySelector("#toast")
  };

  function id(prefix) {
    if (globalThis.crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function bridgeDetail(event) {
    try {
      return typeof event.detail === "string" ? JSON.parse(event.detail) : (event.detail || {});
    } catch {
      return {};
    }
  }

  function emitBridgeEvent(name, payload) {
    document.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(payload) }));
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 2500);
  }

  function scrollChat(position) {
    const top = position === "top" ? 0 : elements.chatMessages.scrollHeight;
    elements.chatMessages.scrollTo({ top, behavior: "smooth" });
  }

  function isSuspicious(analysis) {
    return Boolean(analysis?.shouldCensor || analysis?.toxicity >= 18 || analysis?.lowValue >= 55);
  }

  function reasonFrom(analysis) {
    return analysis?.reasons?.[0]?.[1] || "O conteúdo recebeu sinal de risco pelo MQTRS Guard.";
  }

  function securityLabel(level = activeSecurityLevel) {
    return level === "strict" ? "rígida" : "moderada";
  }

  function settingsForLocal() {
    return {
      ...localSettings,
      securityLevel: activeSecurityLevel,
      zeroTolerance: true,
      censorLowValue: true
    };
  }

  function localDecision(text) {
    const analysis = window.MQTRS.analyzeText(text, settingsForLocal());
    const suspicious = isSuspicious(analysis);
    const decision = !suspicious ? "allow" : activeSecurityLevel === "strict" ? "block" : "confirm";
    return {
      source: "local",
      securityLevel: activeSecurityLevel,
      decision,
      suspicious,
      analysis
    };
  }

  function requestExtensionAnalysis(text, context) {
    const requestId = id("analysis");
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        document.removeEventListener("mqtrs:analysis-result", onResult);
        resolve(null);
      }, 650);

      function onResult(event) {
        const detail = bridgeDetail(event);
        if (detail.requestId !== requestId) return;
        clearTimeout(timeout);
        document.removeEventListener("mqtrs:analysis-result", onResult);
        resolve(detail);
      }

      document.addEventListener("mqtrs:analysis-result", onResult);
      emitBridgeEvent("mqtrs:analyze-input", { requestId, text, context });
    });
  }

  function requestExtensionPing() {
    const requestId = id("ping");
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        document.removeEventListener("mqtrs:pong", onPong);
        resolve(null);
      }, 360);

      function onPong(event) {
        const detail = bridgeDetail(event);
        if (detail.requestId !== requestId) return;
        clearTimeout(timeout);
        document.removeEventListener("mqtrs:pong", onPong);
        resolve(detail);
      }

      document.addEventListener("mqtrs:pong", onPong);
      emitBridgeEvent("mqtrs:ping", { requestId });
    });
  }

  async function syncExtensionStatus() {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await requestExtensionPing();
      if (response?.settings) {
        extensionDetected = true;
        activeSecurityLevel = response.settings.securityLevel || "moderate";
        updateProtectionStatus();
        return;
      }
      await delay(220);
    }
    extensionDetected = false;
    updateProtectionStatus();
  }

  function updateProtectionStatus() {
    elements.extensionStatus.classList.toggle("ready", extensionDetected);
    elements.extensionStatus.classList.toggle("strict", activeSecurityLevel === "strict");
    if (extensionDetected) {
      elements.extensionStatus.textContent = `Extensão ativa: segurança ${securityLabel()}`;
      return;
    }
    elements.extensionStatus.textContent = "Extensão não detectada: simulação sem moderação";
  }

  async function analyzeBeforeSend(text, context) {
    if (extensionDetected) {
      const response = await requestExtensionAnalysis(text, context);
      if (response?.analysis) {
        activeSecurityLevel = response.securityLevel || activeSecurityLevel;
        updateProtectionStatus();
        return response;
      }
    }
    return {
      source: "page",
      securityLevel: "none",
      decision: "allow",
      suspicious: false,
      analysis: null
    };
  }

  async function prepareOutgoing(text, context, input) {
    const trimmed = text.trim();
    if (!trimmed) {
      showToast("Digite uma mensagem antes de enviar.");
      input.focus();
      return { ok: false };
    }

    const result = await analyzeBeforeSend(trimmed, context);
    if (result.decision === "allow") return { ok: true, text: trimmed };

    const analysis = result.analysis || {};
    const suggestion = analysis.suggestion || window.MQTRS.rewriteText(trimmed, analysis);

    if (result.decision === "block") {
      showToast("Modo rígido bloqueou o envio por risco de toxicidade, assédio ou baixo valor informacional.");
      input.focus();
      return { ok: false };
    }

    const action = await openConfirmation(trimmed, analysis, suggestion);
    if (action === "send") return { ok: true, text: trimmed };
    if (action === "rewrite") {
      input.value = suggestion;
      input.focus();
      showToast("Reescrita segura aplicada para revisão.");
    }
    return { ok: false };
  }

  function openConfirmation(text, analysis, suggestion) {
    elements.confirmReason.textContent = reasonFrom(analysis);
    elements.confirmText.textContent = text;
    elements.confirmSuggestion.textContent = `Sugestão: ${suggestion}`;
    elements.modal.classList.add("visible");
    elements.modal.setAttribute("aria-hidden", "false");
    return new Promise((resolve) => {
      pendingConfirmation = resolve;
    });
  }

  function closeConfirmation(action) {
    elements.modal.classList.remove("visible");
    elements.modal.setAttribute("aria-hidden", "true");
    if (pendingConfirmation) pendingConfirmation(action);
    pendingConfirmation = null;
  }

  function authorBlock(author, handle, avatar, color = "") {
    return `
      <div class="profile">
        <div class="avatar ${color}" aria-hidden="true">${escapeHtml(avatar)}</div>
        <div>
          <strong>${escapeHtml(author)}</strong>
          <span>${escapeHtml(handle)}</span>
        </div>
      </div>
    `;
  }

  function contentAttrs(origin) {
    if (origin !== "third-party") return `data-mqtrs-origin="self"`;
    return `data-mqtrs-content="third-party" data-mqtrs-origin="third-party"`;
  }

  function renderBots() {
    elements.botList.innerHTML = bots.map((bot) => `
      <button class="bot-button ${bot.id === activeChat ? "active" : ""}" type="button" data-bot-id="${bot.id}">
        ${escapeHtml(bot.name.split(" ")[0])}
      </button>
    `).join("");
  }

  function renderFeed() {
    elements.feedList.innerHTML = posts.map((post) => `
      <section class="post" data-post-id="${escapeHtml(post.id)}">
        <div class="post-body" ${contentAttrs(post.origin)}>
          <div class="post-head">
            ${authorBlock(post.author, post.handle, post.avatar)}
            <span class="hint">${post.origin === "self" ? "Você" : "Post público"}</span>
          </div>
          <p class="post-text">${escapeHtml(post.text)}</p>
        </div>
        <div class="post-actions">
          <button type="button" data-action="like" data-post-id="${escapeHtml(post.id)}">Curtir</button>
          <span>${post.likes} curtidas</span>
          <span>${post.comments.length} comentários</span>
        </div>
        <div class="comments">
          ${post.comments.map(commentTemplate).join("")}
          <form class="comment-form" data-post-id="${escapeHtml(post.id)}">
            <input class="comment-input" autocomplete="off" placeholder="Comentar neste post">
            <button class="primary" type="submit">Enviar</button>
          </form>
        </div>
      </section>
    `).join("");
    wireCommentForms();
  }

  function wireCommentForms() {
    elements.feedList.querySelectorAll(".comment-form").forEach((form) => {
      form.addEventListener("submit", handleCommentSubmit);
    });
  }

  function commentTemplate(comment) {
    return `
      <div class="comment" ${contentAttrs(comment.origin)}>
        <div class="comment-head">
          <strong>${escapeHtml(comment.author)}</strong>
          <span>${escapeHtml(comment.handle || "@usuario")}</span>
        </div>
        <p class="comment-text">${escapeHtml(comment.text)}</p>
      </div>
    `;
  }

  function renderChat() {
    const bot = bots.find((item) => item.id === activeChat) || bots[0];
    elements.chatTitle.textContent = bot.name;
    elements.chatSubtitle.textContent = `${bot.handle} · ${bot.role}`;
    elements.chatMessages.innerHTML = chats[activeChat].map((message) => `
      <div class="message ${message.origin === "self" ? "self" : "third-party"}" ${contentAttrs(message.origin)}>
        <p class="message-text">${escapeHtml(message.text)}</p>
      </div>
    `).join("");
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
  }

  async function handlePostSubmit(event) {
    event.preventDefault();
    const result = await prepareOutgoing(elements.postText.value, "post", elements.postText);
    if (!result.ok) return;

    posts.unshift({
      id: id("post"),
      author: "Davi Noronha",
      handle: "@davi.tcc",
      avatar: "DN",
      origin: "self",
      text: result.text,
      likes: 0,
      comments: []
    });
    elements.postText.value = "";
    renderFeed();
    showToast("Post publicado no feed simulado.");
  }

  async function handleCommentSubmit(event) {
    const form = event.target.closest(".comment-form");
    if (!form) return;
    event.preventDefault();
    const input = form.querySelector(".comment-input");
    const result = await prepareOutgoing(input.value, "comment", input);
    if (!result.ok) return;

    const post = posts.find((item) => item.id === form.dataset.postId);
    if (!post) return;
    post.comments.push({
      id: id("comment"),
      author: "Davi Noronha",
      handle: "@davi.tcc",
      origin: "self",
      text: result.text
    });
    input.value = "";
    renderFeed();
    showToast("Comentário publicado.");
  }

  async function handleChatSubmit(event) {
    event.preventDefault();
    const result = await prepareOutgoing(elements.chatInput.value, "chat", elements.chatInput);
    if (!result.ok) return;

    chats[activeChat].push({
      id: id("message"),
      origin: "self",
      author: "Davi Noronha",
      text: result.text
    });
    elements.chatInput.value = "";
    renderChat();
    scheduleBotReply(activeChat);
  }

  function scheduleBotReply(botId) {
    const bot = bots.find((item) => item.id === botId);
    const options = botReplies[botId] || botReplies.ana;
    const text = options[Math.floor(Math.random() * options.length)];
    setTimeout(() => {
      chats[botId].push({
        id: id("message"),
        origin: "third-party",
        author: bot.name,
        text
      });
      if (activeChat === botId) renderChat();
    }, 650);
  }

  function handleFeedClick(event) {
    const likeButton = event.target.closest("[data-action='like']");
    if (!likeButton) return;
    const post = posts.find((item) => item.id === likeButton.dataset.postId);
    if (!post) return;
    post.likes += 1;
    renderFeed();
  }

  function handleBotClick(event) {
    const button = event.target.closest(".bot-button");
    if (!button) return;
    activeChat = button.dataset.botId;
    renderBots();
    renderChat();
  }

  function extractText(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(".mqtrs-overlay").forEach((overlay) => overlay.remove());
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function applyFallbackCensorship() {
    return;
    // Local moderation intentionally disabled; the extension is the only moderation layer.
    document.querySelectorAll("[data-mqtrs-content='third-party']").forEach((element) => {
      const text = extractText(element);
      const analysis = window.MQTRS.analyzeText(text, settingsForLocal());
      if (isSuspicious(analysis)) fallbackGuard(element, analysis, text);
      else fallbackUnguard(element);
    });
  }

  function fallbackGuard(element, analysis, originalText) {
    const strict = activeSecurityLevel === "strict";
    element.classList.add("mqtrs-guarded", `mqtrs-${analysis.status}`);
    element.classList.toggle("mqtrs-strict", strict);
    element.classList.remove("mqtrs-revealed");
    element.style.setProperty("--mqtrs-blur", `${localSettings.blurIntensity}px`);

    let overlay = element.querySelector(":scope > .mqtrs-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "mqtrs-overlay";
      element.appendChild(overlay);
    }

    const title = strict ? "Conteúdo bloqueado pelo modo rígido" : "Conteúdo censurado pelo MQTRS";
    const metrics = `Tox. ${Math.round(analysis.toxicity)}% · Valor baixo ${Math.round(analysis.lowValue)}% · Qual. ${Math.round(analysis.quality)}%`;
    overlay.innerHTML = `
      <div class="mqtrs-overlay-card">
        <div class="mqtrs-overlay-title">${escapeHtml(title)}</div>
        <p class="mqtrs-overlay-copy">${escapeHtml(reasonFrom(analysis))}</p>
        <p class="mqtrs-overlay-copy">${escapeHtml(metrics)}</p>
        ${strict ? `<p class="mqtrs-overlay-copy">Visualização indisponível no modo rígido.</p>` : `
          <div class="mqtrs-overlay-actions">
            <button type="button" data-local-action="reveal">Mostrar por 10s</button>
          </div>
        `}
      </div>
    `;
    element.dataset.mqtrsOriginalText = originalText;
  }

  function fallbackUnguard(element) {
    element.classList.remove("mqtrs-guarded", "mqtrs-blocked", "mqtrs-review", "mqtrs-low_value", "mqtrs-strict", "mqtrs-revealed");
    const overlay = element.querySelector(":scope > .mqtrs-overlay");
    if (overlay) overlay.remove();
  }

  function handleFallbackReveal(event) {
    const button = event.target.closest("[data-local-action='reveal']");
    if (!button) return;
    const guarded = button.closest(".mqtrs-guarded");
    if (!guarded || guarded.classList.contains("mqtrs-strict")) return;
    guarded.classList.add("mqtrs-revealed");
    setTimeout(() => guarded.classList.remove("mqtrs-revealed"), 10000);
  }

  function wireEvents() {
    elements.postForm.addEventListener("submit", handlePostSubmit);
    elements.feedList.addEventListener("click", handleFeedClick);
    elements.botList.addEventListener("click", handleBotClick);
    elements.chatForm.addEventListener("submit", handleChatSubmit);

    elements.chatScrollTop.addEventListener("click", () => scrollChat("top"));
    elements.chatScrollBottom.addEventListener("click", () => scrollChat("bottom"));
    elements.cancelSend.addEventListener("click", () => closeConfirmation("cancel"));
    elements.rewriteSend.addEventListener("click", () => closeConfirmation("rewrite"));
    elements.confirmSend.addEventListener("click", () => closeConfirmation("send"));
    elements.modal.addEventListener("click", (event) => {
      if (event.target === elements.modal) closeConfirmation("cancel");
    });
  }

  wireEvents();
  renderBots();
  renderFeed();
  renderChat();
  updateProtectionStatus();
  syncExtensionStatus();
})();
