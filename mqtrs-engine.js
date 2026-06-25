(function (global) {
  "use strict";

  const DEFAULT_SETTINGS = {
    enabled: true,
    securityLevel: "moderate",
    toxicitySensitivity: 84,
    lowValueSensitivity: 72,
    zeroTolerance: true,
    censorLowValue: true,
    showBadge: false,
    blurIntensity: 7
  };

  const lexicons = {
    insults: [
      "idiota", "imbecil", "burro", "burra", "otario", "otaria", "inutil",
      "ridiculo", "ridicula", "cretino", "cretina", "estupido", "estupida",
      "fracassado", "fracassada", "nojento", "nojenta", "nojentos", "nojentas",
      "lixo", "verme", "escroto", "escrota", "babaca", "palhaco", "palhaca",
      "mongol", "mongoloide", "retardado", "retardada", "doente mental",
      "puto", "puta", "putos", "putas", "desgraca", "desgraça",
      "desgracado", "desgracada", "desgraçado", "desgraçada", "arrombado",
      "arrombada", "corno", "corna", "vagabundo", "vagabunda", "merda",
      "bosta", "merdinha", "otarios", "otarias", "viadinho", "viadinha",
      "viado", "viada", "viados", "viadas", "bicha", "bixa", "traveco"
    ],
    severeProfanity: [
      "vai se fuder", "se fude", "foda-se voce", "vai tomar no cu", "tomar no cu",
      "filho da puta", "fdp", "merda de pessoa", "lixo humano", "fudido", "fudida",
      "vai se foder", "vai se ferrar", "se foder", "se ferrar", "vai a merda",
      "vai pra merda", "vai pro inferno", "enfia no cu", "enfia no rabo",
      "tomar naquele lugar", "pau no cu", "pnc", "porra de pessoa"
    ],
    directAttack: [
      "cala a boca", "some daqui", "ninguem aguenta voce", "voce e um",
      "voce e uma", "voce e meio", "vc e meio", "vc e um", "vc e uma",
      "voce nao presta", "te odeio", "sua opiniao e lixo", "bando de",
      "cambada de", "monte de", "turma de", "gente como voce",
      "vocês sao", "voces sao", "vcs sao", "seu lixo", "sua lixo",
      "seu merda", "sua merda", "sua desgraca", "seu desgracado"
    ],
    harassment: [
      "vou te expor", "vou acabar com voce", "perseguir", "perseguindo",
      "todo dia vou", "nao vou parar", "merece apanhar", "merece sofrer"
    ],
    threats: [
      "vou te matar", "matar voce", "vou te quebrar", "vou te bater",
      "vou acabar com a sua vida", "merece morrer", "tomara que morra",
      "vou te encontrar", "ameaca", "ameaçar"
    ],
    protectedClasses: [
      "negro", "negra", "preto", "preta", "mulher", "gay", "lesbica",
      "trans", "deficiente", "nordestino", "nordestina", "imigrante",
      "judeu", "judeus", "cristao", "muculmano", "indigena",
      "viado", "viada", "viados", "viadas", "bicha", "bixa", "traveco"
    ],
    hateContext: [
      "raça inferior", "raca inferior", "tinha que sumir", "nao merece direito",
      "expulsar todos", "exterminar", "nojo desse povo", "esse povo e lixo"
    ],
    bait: [
      "urgente", "voce nao vai acreditar", "comente sim", "compartilhe agora",
      "marque alguem", "link na bio", "segredo revelado", "parte 2",
      "curta para", "reaja para", "so hoje", "chocante", "imperdivel",
      "ninguém está falando", "ninguem esta falando"
    ],
    quality: [
      "fonte", "dados", "contexto", "criterio", "pesquisa", "evidencia",
      "argumento", "explica", "porque", "referencia", "exemplo", "comparar",
      "metodologia", "resultado", "discordo", "concordo"
    ],
    calm: [
      "na minha opiniao", "respeitosamente", "poderia", "talvez", "vamos discutir",
      "entendo", "discordo desse ponto", "sem ataque", "com dados", "com contexto"
    ],
    irony: [
      "claro", "parabens", "genial", "so que nao", "ironia", "nossa",
      "quem diria", "muito inteligente"
    ]
  };

  function stripAccents(text) {
    return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function normalize(text) {
    return stripAccents(text).toLowerCase();
  }

  function clamp(value, min = 0, max = 100) {
    return Math.max(min, Math.min(max, value));
  }

  function unique(value, index, array) {
    return array.indexOf(value) === index;
  }

  function countMatches(text, terms) {
    const lower = normalize(text);
    return terms.reduce((sum, term) => sum + (lower.includes(normalize(term)) ? 1 : 0), 0);
  }

  function matchedTerms(text, terms) {
    const lower = normalize(text);
    return terms.filter((term) => lower.includes(normalize(term))).filter(unique);
  }

  function repeatedWords(text) {
    const words = normalize(text).match(/[a-z0-9]{3,}/g) || [];
    const seen = new Map();
    let repeats = 0;
    for (const word of words) {
      seen.set(word, (seen.get(word) || 0) + 1);
      if (seen.get(word) === 3) repeats += 1;
    }
    return repeats;
  }

  function getAction(status) {
    return {
      published: "Publicar",
      low_value: "Ocultar parcialmente",
      review: "Censurar para revisão",
      blocked: "Bloquear"
    }[status] || "Publicar";
  }

  function analyzeText(text, rawOptions = {}) {
    const settings = { ...DEFAULT_SETTINGS, ...(rawOptions.settings || rawOptions) };
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    const normalized = normalize(clean);
    const words = clean.match(/\S+/g) || [];
    const upperRatio = clean.length ? ((clean.match(/[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/g) || []).length / clean.length) : 0;
    const exclamations = (clean.match(/!/g) || []).length;

    const insultHits = countMatches(clean, lexicons.insults);
    const severeHits = countMatches(clean, lexicons.severeProfanity);
    const directHits = countMatches(clean, lexicons.directAttack);
    const harassmentHits = countMatches(clean, lexicons.harassment);
    const threatHits = countMatches(clean, lexicons.threats);
    const protectedHits = countMatches(clean, lexicons.protectedClasses);
    const hateContextHits = countMatches(clean, lexicons.hateContext);
    const baitHits = countMatches(clean, lexicons.bait);
    const qualityHits = countMatches(clean, lexicons.quality);
    const calmHits = countMatches(clean, lexicons.calm);
    const ironyHits = countMatches(clean, lexicons.irony);
    const repeats = repeatedWords(clean);

    const isQuoteOrReport =
      rawOptions.context === "quote" ||
      /denuncia|cita(cao|ção)|relato|exemplo de|foi chamado de|nao concordo com|não concordo com/.test(normalized);
    const sarcasticAttack = ironyHits > 0 && (insultHits > 0 || directHits > 0);
    const protectedAttack = protectedHits > 0 && (insultHits > 0 || severeHits > 0 || directHits > 0 || hateContextHits > 0);
    const criticalHits = threatHits + hateContextHits + (protectedAttack ? 1 : 0);
    const toxicHits = insultHits + severeHits + directHits + harassmentHits + criticalHits + (sarcasticAttack ? 1 : 0);
    const quoteReduction = isQuoteOrReport && criticalHits === 0 ? 14 : 0;

    const toxicity = clamp(
      insultHits * 18 +
      severeHits * 34 +
      directHits * 16 +
      harassmentHits * 24 +
      threatHits * 48 +
      hateContextHits * 42 +
      (protectedAttack ? 38 : 0) +
      (sarcasticAttack ? 12 : 0) +
      Math.min(exclamations * 4, 12) +
      (upperRatio > 0.32 ? 8 : 0) -
      calmHits * 7 -
      quoteReduction
    );

    const lowValue = clamp(
      baitHits * 23 +
      repeats * 12 +
      (words.length > 0 && words.length < 7 ? 10 : 0) +
      (upperRatio > 0.32 ? 8 : 0) -
      qualityHits * 8 -
      calmHits * 4
    );

    const contextScore = clamp(
      50 +
      calmHits * 11 +
      qualityHits * 9 +
      (isQuoteOrReport ? 18 : 0) -
      directHits * 13 -
      harassmentHits * 14 -
      criticalHits * 28 -
      insultHits * 7
    );

    const quality = clamp(
      48 +
      qualityHits * 12 +
      calmHits * 8 +
      (words.length >= 16 ? 8 : 0) +
      contextScore * 0.08 -
      lowValue * 0.42 -
      toxicity * 0.34
    );

    const reviewThreshold = 92 - Number(settings.toxicitySensitivity) * 0.48;
    const blockThreshold = 124 - Number(settings.toxicitySensitivity) * 0.5;
    const lowValueThreshold = 108 - Number(settings.lowValueSensitivity) * 0.58;

    let status = "published";
    let level = "safe";

    if ((criticalHits > 0 || toxicity >= blockThreshold) && settings.zeroTolerance) {
      status = "blocked";
      level = "critical";
    } else if (settings.zeroTolerance && toxicHits > 0) {
      status = "review";
      level = toxicity >= 50 || directHits > 0 || harassmentHits > 0 ? "high" : "moderate";
    } else if (toxicity >= reviewThreshold) {
      status = "review";
      level = "high";
    } else if (settings.censorLowValue && lowValue >= lowValueThreshold) {
      status = "low_value";
      level = "low-value";
    }

    const reasons = [];
    if (criticalHits) reasons.push(["Risco crítico", "Ameaça, discriminação, perseguição ou ataque a grupo protegido."]);
    if (severeHits) reasons.push(["Linguagem explícita", "Xingamento pesado incompatível com ambiente educacional."]);
    if (insultHits) reasons.push(["Ofensa", "Termos de humilhação ou xingamento foram encontrados."]);
    if (directHits) reasons.push(["Ataque direcionado", "A mensagem parece mirar uma pessoa ou grupo."]);
    if (harassmentHits) reasons.push(["Assédio", "Há sinal de perseguição, intimidação ou constrangimento."]);
    if (sarcasticAttack) reasons.push(["Sarcasmo agressivo", "Ironia combinada com ataque pessoal."]);
    if (baitHits) reasons.push(["Baixo valor informacional", "Sinais de clickbait, urgência artificial ou pedido de engajamento."]);
    if (isQuoteOrReport) reasons.push(["Contexto de denúncia", "O sistema reduz punição quando a linguagem aparece como citação ou relato."]);
    if (qualityHits || calmHits) reasons.push(["Valor informacional", "Há indícios de contexto, argumento ou tom respeitoso."]);
    if (!reasons.length) reasons.push(["Sem alerta", "Nenhum sinal relevante de toxicidade ou baixo valor foi encontrado."]);

    return {
      text: clean,
      toxicity,
      lowValue,
      quality,
      contextScore,
      status,
      level,
      action: getAction(status),
      shouldCensor: status !== "published",
      reasons,
      matched: {
        insults: matchedTerms(clean, lexicons.insults),
        bait: matchedTerms(clean, lexicons.bait)
      }
    };
  }

  function rewriteText(text, analysis = analyzeText(text)) {
    let output = String(text || "").trim();
    const replacements = [
      [/cala a boca/gi, "vamos manter o debate respeitoso"],
      [/vai tomar no cu|tomar no cu|vai se fuder|se fude/gi, "discordo fortemente"],
      [/idiota|imbecil|burro|burra|otário|otaria|otaria|inútil|ridículo|ridicula|nojento|nojenta|fracassado|fracassada|fudido|fudida|mongol|mongoloide|retardado|retardada/gi, "equivocado"],
      [/filho da puta|fdp/gi, "pessoa"],
      [/lixo de opinião|merda de opinião/gi, "opinião problemática"],
      [/ninguém aguenta você/gi, "é difícil concordar com esse ponto"],
      [/some daqui/gi, "evite insistir nesse ponto"],
      [/urgente!?/gi, "Importante"],
      [/você não vai acreditar|voce nao vai acreditar/gi, "vale conferir com atenção"],
      [/comente sim/gi, "participe se fizer sentido"],
      [/compartilhe agora/gi, "compartilhe com responsabilidade"]
    ];
    for (const [pattern, replacement] of replacements) output = output.replace(pattern, replacement);
    if ((analysis.toxicity || 0) > 30 && !/discordo|na minha opinião|na minha opiniao|poderia|entendo/i.test(output)) {
      output = "Na minha opinião, " + output.charAt(0).toLowerCase() + output.slice(1);
    }
    if ((analysis.lowValue || 0) >= 45 && !/contexto|fonte|dados|exemplo|critério|criterio/i.test(output)) {
      output += " Seria melhor acrescentar contexto, fonte ou critério verificável.";
    }
    return output || "Escreva uma crítica objetiva, com contexto e sem ataque pessoal.";
  }

  global.MQTRS = {
    DEFAULT_SETTINGS,
    analyzeText,
    rewriteText,
    normalize,
    clamp
  };
})(globalThis);
