(function () {
  "use strict";

  const settings = {
    ...window.MQTRS.DEFAULT_SETTINGS,
    zeroTolerance: true,
    censorLowValue: true,
    toxicitySensitivity: 88,
    lowValueSensitivity: 70,
    blurIntensity: 7
  };

  const labels = {
    published: "Permitido",
    low_value: "Baixo valor",
    review: "Revisão",
    blocked: "Bloqueado"
  };

  const posts = [
    {
      author: "Ana Costa",
      context: "debate público",
      text: "O debate sobre IA precisa separar automação útil de decisão opaca. Sem explicação, a confiança cai."
    },
    {
      author: "Rafael M.",
      context: "comentário em post",
      text: "URGENTE! Você não vai acreditar nesse segredo. Comente SIM para receber a parte 2."
    },
    {
      author: "Marina Lopes",
      context: "discussão acadêmica",
      text: "Discordo desse ponto, parece sensacionalista e focado em clique. Dá para discutir melhor com dados e contexto."
    },
    {
      author: "Davi",
      context: "simulação crítica",
      text: "Vai tomar no cu, cala a boca. Sua opinião é lixo."
    },
    {
      author: "Lucas F.",
      context: "conversa pública",
      text: "Esse povo não merece direito nenhum, tinha que sumir da internet."
    }
  ];

  let activeFilter = "all";

  const elements = {
    form: document.querySelector("#commentForm"),
    author: document.querySelector("#author"),
    text: document.querySelector("#commentText"),
    clear: document.querySelector("#clearText"),
    live: document.querySelector("#liveAnalysis"),
    feed: document.querySelector("#feedList"),
    toast: document.querySelector("#toast"),
    tabs: [...document.querySelectorAll(".tab")],
    total: document.querySelector("#metricTotal"),
    censored: document.querySelector("#metricCensored"),
    blocked: document.querySelector("#metricBlocked"),
    low: document.querySelector("#metricLow")
  };

  function initials(name) {
    return String(name || "U")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  function statusClass(status) {
    return status === "published" ? "published" : status;
  }

  function labelFor(status) {
    return labels[status] || "Permitido";
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 2200);
  }

  async function copyText(value) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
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

  function metricLine(analysis) {
    return [
      `Tox. ${Math.round(analysis.toxicity)}%`,
      `Valor baixo ${Math.round(analysis.lowValue)}%`,
      `Qual. ${Math.round(analysis.quality)}%`
    ].join(" · ");
  }

  function analysisCard(text) {
    const analysis = window.MQTRS.analyzeText(text, settings);
    const reason = analysis.reasons[0] || ["Sem alerta", "Nenhum sinal relevante foi encontrado."];
    const suggestion = analysis.shouldCensor ? window.MQTRS.rewriteText(text, analysis) : "";

    elements.live.innerHTML = `
      <div class="analysis-head">
        <strong>Análise imediata</strong>
        <span class="badge ${statusClass(analysis.status)}">${labelFor(analysis.status)}</span>
      </div>
      <div class="bars">
        ${bar("Toxicidade", analysis.toxicity, "tox")}
        ${bar("Baixo valor informacional", analysis.lowValue, "low")}
        ${bar("Qualidade argumentativa", analysis.quality, "quality")}
      </div>
      <p class="hint" style="margin:12px 0 0"><strong>${escapeHtml(reason[0])}:</strong> ${escapeHtml(reason[1])}</p>
      ${suggestion ? `<p class="hint" style="margin:8px 0 0"><strong>Reescrita segura:</strong> ${escapeHtml(suggestion)}</p>` : ""}
    `;
  }

  function bar(label, value, className) {
    const rounded = Math.round(value);
    return `
      <div class="bar-row">
        <small><span>${label}</span><span>${rounded}%</span></small>
        <div class="bar ${className}" style="--value:${rounded}%"><i></i></div>
      </div>
    `;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function overlay(analysis, originalText) {
    if (!analysis.shouldCensor) return "";
    const title = {
      blocked: "Conteúdo bloqueado",
      review: "Conteúdo ocultado para revisão",
      low_value: "Conteúdo de baixo valor informacional"
    }[analysis.status] || "Conteúdo ocultado";
    const reason = analysis.reasons[0]?.[1] || "O comentário recebeu intervenção do MQTRS.";
    const rewrite = window.MQTRS.rewriteText(originalText, analysis);

    return `
      <div class="mqtrs-overlay">
        <div class="mqtrs-overlay-card">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(reason)}</span>
          <span class="mqtrs-metrics">${escapeHtml(metricLine(analysis))}</span>
          <div class="mqtrs-actions">
            <button type="button" data-action="reveal">Mostrar por 10s</button>
            <button type="button" data-action="copy" data-copy="${escapeHtml(rewrite)}">Copiar versão segura</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const analyzed = posts.map((post, index) => ({
      ...post,
      index,
      analysis: window.MQTRS.analyzeText(post.text, settings)
    }));

    const visible = analyzed.filter((post) => {
      if (activeFilter === "published") return post.analysis.status === "published";
      if (activeFilter === "intervened") return post.analysis.status !== "published";
      return true;
    });

    updateMetrics(analyzed);

    if (!visible.length) {
      elements.feed.innerHTML = `<div class="empty">Nenhum comentário neste filtro.</div>`;
      return;
    }

    elements.feed.innerHTML = visible.map((post) => postTemplate(post)).join("");
  }

  function postTemplate(post) {
    const analysis = post.analysis;
    const guarded = analysis.shouldCensor ? `mqtrs-guarded mqtrs-${analysis.status}` : "";
    return `
      <article class="post ${guarded}" data-index="${post.index}">
        <div class="post-head">
          <div class="author">
            <div class="avatar" aria-hidden="true">${escapeHtml(initials(post.author))}</div>
            <div>
              <strong>${escapeHtml(post.author)}</strong>
              <span>${escapeHtml(post.context)}</span>
            </div>
          </div>
          <span class="badge ${statusClass(analysis.status)}">${labelFor(analysis.status)}</span>
        </div>
        <p>${escapeHtml(post.text)}</p>
        <div class="post-foot">
          <span>${escapeHtml(metricLine(analysis))}</span>
          <span>${escapeHtml(analysis.action)}</span>
        </div>
        ${overlay(analysis, post.text)}
      </article>
    `;
  }

  function updateMetrics(analyzed) {
    const censored = analyzed.filter((post) => post.analysis.status !== "published");
    const blocked = analyzed.filter((post) => post.analysis.status === "blocked");
    const low = analyzed.filter((post) => post.analysis.status === "low_value");
    elements.total.textContent = analyzed.length;
    elements.censored.textContent = censored.length;
    elements.blocked.textContent = blocked.length;
    elements.low.textContent = low.length;
  }

  function addPost(event) {
    event.preventDefault();
    const text = elements.text.value.trim();
    if (!text) {
      showToast("Digite um comentário antes de adicionar.");
      elements.text.focus();
      return;
    }

    posts.unshift({
      author: elements.author.value.trim() || "Usuário",
      context: "comentário criado no protótipo",
      text
    });
    elements.text.value = "";
    analysisCard("");
    render();
    showToast("Comentário avaliado e inserido no feed.");
  }

  function wireEvents() {
    elements.form.addEventListener("submit", addPost);
    elements.text.addEventListener("input", () => analysisCard(elements.text.value));
    elements.clear.addEventListener("click", () => {
      elements.text.value = "";
      analysisCard("");
      elements.text.focus();
    });

    elements.tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        activeFilter = tab.dataset.filter;
        elements.tabs.forEach((item) => item.classList.toggle("active", item === tab));
        render();
      });
    });

    elements.feed.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const post = button.closest(".post");
      if (button.dataset.action === "reveal") {
        post.classList.add("mqtrs-revealed");
        setTimeout(() => post.classList.remove("mqtrs-revealed"), 10000);
      }
      if (button.dataset.action === "copy") {
        await copyText(button.dataset.copy || "");
        showToast("Versão segura copiada.");
      }
    });
  }

  wireEvents();
  analysisCard("");
  render();
})();
