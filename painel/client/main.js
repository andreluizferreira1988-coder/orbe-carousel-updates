"use strict";
var cs = new CSInterface();
// Variantes do pack: "oficial" | "teste" | "betatester" (trial de 90 dias).
// A variante empacotada e trocada no empacotamento, junto do bundle/titulo
// no manifest. Mas ela NAO e a unica fonte: atualizador antigo (<=0.51)
// gravava os arquivos oficiais por cima de qualquer variante. Por isso a
// variante efetiva e detectada da instalacao (pasta da extensao, que o
// atualizador nao renomeia, e bundle no manifest): mesmo com main.js/
// manifest oficiais gravados por cima, TESTE/BETATESTER continuam sendo
// eles mesmos ao reabrir, com trial e storage proprios.
var VARIANTE_EMPACOTADA = "oficial";
/* Defesa: CSInterface antiga devolve URI crua; normaliza em todo uso FS. */
/* getSystemPath do CEP devolve URI (file:///C:/...%20...), nao caminho
   de sistema: a CSInterface oficial da Adobe normaliza com decodeURI +
   strip do file:/// no Windows (file:// no Mac). A enxuta daqui devolvia
   cru e todo uso em FS (ffmpeg, updater, manifest) mirava pasta
   inexistente. Decode seguro: URI invalida nao derruba o painel.
   Caminho ja normalizado (sem esquema file:) passa intacto, sem decode,
   p/ nao corromper pasta com % literal no nome. */
function normalizarCaminhoSistema(bruto) {
    var caminho = String(bruto == null ? "" : bruto);
    if (!/^file:/i.test(caminho)) return caminho;
    caminho = caminho.replace(/^file:/i, "").replace(/\\/g, "/");
    if (/^\/\/localhost(?=\/|$)/i.test(caminho))
        caminho = caminho.replace(/^\/\/localhost/i, "");
    else if (/^\/\/\//.test(caminho))
        caminho = caminho.replace(/^\/+/, "/");
    try { caminho = decodeURIComponent(caminho); }
    catch (e) {
        try { caminho = decodeURI(caminho); } catch (e2) { /* mantem cru */ }
    }
    caminho = caminho.replace(/^\/+([A-Za-z]:\/)/, "$1");
    return caminho;
}
function detectarVariante() {
  try {
    var ext = "";
    try { ext = normalizarCaminhoSistema(cs.getSystemPath(SystemPath.EXTENSION) || ""); } catch (eP) {}
    var pasta = ext.replace(/\\/g, "/").replace(/\/+$/, "").split("/").pop() || "";
    if (/\.betatester$/i.test(pasta) || /betatester$/i.test(pasta)) return "betatester";
    if (/\.teste$/i.test(pasta) || /teste$/i.test(pasta)) return "teste";
    var fs = (typeof nodeRequire === "function") ? nodeRequire("fs") : null;
    var path = (typeof nodeRequire === "function") ? nodeRequire("path") : null;
    if (fs && path && ext) {
      var manifest = fs.readFileSync(path.join(ext, "CSXS", "manifest.xml"), "utf8");
      var m = manifest.match(/ExtensionBundleId="com\.andreferreira\.carrosselae(\.teste|\.betatester)?"/);
      if (m) return m[1] ? m[1].slice(1) : "oficial";
    }
  } catch (e) {}
  return VARIANTE_EMPACOTADA;
}
var VARIANTE = detectarVariante();
// PENDENCIA: link de contato ainda nao passado pelo Andre. Placeholder
// configuravel: preencher aqui (so link/botao, nunca numero) antes de
// distribuir a variante betatester.
var LINK_CONTATO = "";
var TRIAL_DIAS = 90;
// Defesa p/ instalacao antiga atualizada pelo canal: o atualizador das
// versoes anteriores nao baixava o CSInterface.js, entao o metodo de
// abrir link pode faltar no cs mesmo com o main.js novo. Completa aqui.
if (cs && typeof cs.openURLInDefaultBrowser !== "function" &&
    typeof window !== "undefined") {
  cs.openURLInDefaultBrowser = function (url) {
    if (!url || !/^https?:\/\//i.test(String(url))) return false;
    try {
      if (window.cep && window.cep.util &&
          typeof window.cep.util.openURLInDefaultBrowser === "function") {
        var res = window.cep.util.openURLInDefaultBrowser(String(url));
        return !(res && res.err);
      }
    } catch (e) { return false; }
    if (window.__adobe_cep__ &&
        typeof window.__adobe_cep__.openURLInDefaultBrowser === "function") {
      window.__adobe_cep__.openURLInDefaultBrowser(String(url));
      return true;
    }
    return false;
  };
}
// Unico caminho de link externo do painel (contato e chave): nunca finge
// que abriu. Link vazio/invalido/falha viram mensagem clara com codigo,
// sem mostrar numero nem o endereco do contato na tela.
function abrirLinkExterno(url, rotulo) {
  var alvo = String(url || "").trim();
  if (!alvo) {
    status("Canal de contato ainda nao configurado nesta versao. " +
           "Assim que o link for configurado, este botao abre a conversa.",
           "erro", "CONTATO_NAO_CONFIGURADO");
    registrar("link", (rotulo || "contato") + " sem link configurado");
    return false;
  }
  if (!/^https:\/\//i.test(alvo)) {
    status("O link de " + (rotulo || "contato") + " esta invalido nesta versao.",
           "erro", "LINK_INVALIDO");
    return false;
  }
  try {
    if (cs && typeof cs.openURLInDefaultBrowser === "function" &&
        cs.openURLInDefaultBrowser(alvo) !== false) return true;
  } catch (eLink) {}
  try {
    if (typeof window !== "undefined" && window.open &&
        window.open(alvo, "_blank")) return true;
  } catch (eJanela) {}
  status("Nao consegui abrir o link de " + (rotulo || "contato") +
         " no navegador. Tente de novo; se persistir, copie o diagnostico.",
         "erro", "LINK_NAO_ABRIU");
  registrar("link", (rotulo || "contato") + " nao abriu");
  return false;
}
var TRIAL_KEY = "orbeTrialInicio." + VARIANTE;
var TRIAL_VISTO_KEY = "orbeTrialVisto." + VARIANTE;
var LOG_KEY = "orbeLog." + VARIANTE;
var PRESETS_KEY = "orbePresets." + VARIANTE;
// Geracao v3 (Alpha 0.61, onboarding restaurado): chave NOVA de
// proposito. A v2 era marcada "existente" so por haver sessao/presets
// salvos (migracao), entao quem ja usava nunca via o tour e a marca
// ficava gravada como se tivesse visto. Na v3 so concluir/pular/X
// DESTA geracao marca visto; sessao, presets e flags antigos
// (v1/v2/"existente") nao escondem nem marcam nada.
var ONBOARDING_KEY = "orbeOnboarding." + VARIANTE + ".v3";
var ONBOARDING_IDIOMA_KEY = "orbeOnboardingIdioma." + VARIANTE;
var MODO_LEVE_KEY = "orbeModoLeve." + VARIANTE;
var CANAL_BETA_KEY = "orbeCanalBeta." + VARIANTE;
// Storage proprio por variante (regra do pack): sessao, token, erro,
// pendencia de update e marca visual nao vazam entre OFICIAL/TESTE/
// BETATESTER que convivem no mesmo PC. Leitura cai na chave antiga sem
// sufixo (instalacao anterior a 0.52) e a proxima gravacao migra.
var SESSAO_KEY = "carrosselAE." + VARIANTE;
var ERRO_KEY = "orbe_ultimo_erro." + VARIANTE;
// 0.62: canal publico, sem token do GitHub guardado em texto puro no
// localStorage (escopo repo era poder demais p/ baixar update).
// Apaga o que versoes antigas guardaram, de todas as variantes.
try {
  ["carrossel_gh_token", "carrossel_gh_token.oficial",
   "carrossel_gh_token.teste", "carrossel_gh_token.betatester"]
    .forEach(function (k) { localStorage.removeItem(k); });
} catch (eToken) {}
var PENDING_KEY = "carrossel_pending_update." + VARIANTE;
var VISUAL_KEY = "orbe_visual_v5." + VARIANTE;
// (Alpha 0.61) Sem inferencia de "ja usava": sessao/presets salvos nao
// sao prova de tour visto e nao podem marcar o onboarding como visto.
function lerStorage(chave, chaveAntiga) {
  try {
    var v = localStorage.getItem(chave);
    if ((v === null || v === "") && chaveAntiga) {
      v = localStorage.getItem(chaveAntiga);
    }
    return v;
  } catch (e) { return null; }
}
// Camada de dominio pura (domain.js): regras sem DOM/host, preparacao UXP.
var DOM = (typeof ORBE_DOMAIN !== "undefined") ? ORBE_DOMAIN : null;
var modoLeve = false;
var ultimoCodigoErro = "";
var hostRecursos = {};
function debounce(fn, ms) {
  var timer = null;
  return function () {
    var args = arguments, self = this;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; fn.apply(self, args); }, ms || 180);
  };
}
var ORBE_LOG = [];
function registrar(evento, detalhe) {
  try {
    var det = detalhe ? " " + (DOM ? DOM.sanitizarDiagnostico(detalhe) : detalhe) : "";
    ORBE_LOG.push(new Date().toISOString() + " " + evento + det);
    if (ORBE_LOG.length > 40) ORBE_LOG = ORBE_LOG.slice(-40);
    localStorage.setItem(LOG_KEY, JSON.stringify(ORBE_LOG));
  } catch (e) {}
}
function trialExpirado() {
  if (VARIANTE !== "betatester") return false;
  try {
    var bruto = localStorage.getItem(TRIAL_KEY);
    var agora = Date.now();
    // Relogio voltado nao ganha tempo: o maior instante ja visto e o piso.
    var visto = Number(localStorage.getItem(TRIAL_VISTO_KEY) || 0);
    if (isFinite(visto) && visto > agora) agora = visto;
    try { localStorage.setItem(TRIAL_VISTO_KEY, String(agora)); } catch (eV) {}
    if (bruto === null || bruto === "") {
      localStorage.setItem(TRIAL_KEY, String(agora));
      return false;
    }
    var inicio = Number(bruto);
    // Dado corrompido ou inicio muito no futuro (relogio adiantado na
    // instalacao e depois corrigido) nao reinicia o trial: bloqueia e o
    // botao de contato resolve. Tolerancia de 1 dia p/ fuso/relogio.
    if (!isFinite(inicio) || inicio <= 0 ||
        inicio > agora + 24 * 60 * 60 * 1000) return true;
    return agora - inicio > TRIAL_DIAS * 24 * 60 * 60 * 1000;
  } catch (e) {
    // Sem storage nao da p/ provar o prazo: BETATESTER fecha (fail-closed)
    // em vez de virar oficial gratis. Oficial/teste nem chegam aqui.
    return true;
  }
}
function aplicarTrial() {
  var expirado = trialExpirado();
  var box = document.getElementById("trialBox");
  if (box) box.style.display = expirado ? "block" : "none";
  ["btnCriar", "btnCriarTexto"].forEach(function (id) {
    var b = document.getElementById(id);
    if (b) b.disabled = expirado;
  });
  return expirado;
}
var ESTILOS = {
  "apple-claro":  { nome: "Apple claro",  fundo: "#f5f5f7", texto: "#1d1d1f", destaque: "#0071e3" },
  "apple-escuro": { nome: "Apple escuro", fundo: "#161617", texto: "#f5f5f7", destaque: "#2997ff" },
  "grafite":      { nome: "Grafite",      fundo: "#2b2b2e", texto: "#f5f5f7", destaque: "#30d158" },
  "areia":        { nome: "Areia",        fundo: "#f2ede4", texto: "#33302a", destaque: "#c96f2e" },
  "oceano":       { nome: "Oceano",       fundo: "#0a2540", texto: "#ffffff", destaque: "#64d2ff" },
  "lima":         { nome: "Lima",         fundo: "#f4f8e8", texto: "#243012", destaque: "#6aa84f" }
};
var slides = [];
var ultimoResultado = null;

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
var MAX_CARDS = DOM.MAX_CARDS;
var EXT_FOTO = DOM.EXT_FOTO;
var EXT_VIDEO = DOM.EXT_VIDEO;
function extensaoMidia(caminho) { return DOM.extensaoMidia(caminho); }
function classificarMidia(caminho) { return DOM.classificarMidia(caminho); }
function nomeArquivo(caminho) { return DOM.nomeArquivo(caminho); }
function validarMidias(arquivos) { return DOM.validarMidias(arquivos); }
function novoSlide(d) { return DOM.novoSlide(d); }
function qtdMidias() {
  return slides.filter(function (s) { return s.imagem && s.imagem.trim(); }).length;
}
// Quantidade automatica (ordem do Andre) mora no dominio puro; aqui so
// trocamos o estado do painel pelo retorno.
function aplicarMidias(arquivos, indiceAlvo, modoConjunto) {
  var r = DOM.aplicarMidias(slides, arquivos, indiceAlvo, modoConjunto);
  slides = r.slides;
  return r.resultado;
}
function reordenarCard(de, para) {
  var r = DOM.reordenar(slides, de, para);
  slides = r.slides;
  return r.moveu;
}
function avisarAplicacao(r, origem) {
  var partes = [];
  if (r.aplicadas) {
    partes.push(r.aplicadas + (r.aplicadas === 1 ? " mídia" : " mídias") + " " + origem +
                " — agora são " + r.totalCards + " cards (" + r.qtdMidias +
                (r.qtdMidias === 1 ? " mídia" : " mídias") + ").");
  }
  if (r.removidos) partes.push(r.removidos + " card(s) do conjunto anterior saíram para acompanhar a nova quantidade.");
  if (r.excedentes) partes.push(r.excedentes + " arquivo(s) ficaram de fora: máximo de " + MAX_CARDS + " cards.");
  if (r.invalidas.length) partes.push("Não entraram: " + r.invalidas.join("; ") + ".");
  status(partes.join(" ") || "Nenhuma mídia válida.", r.invalidas.length && !r.aplicadas ? "erro" : "ok");
  registrar("midias", origem + " aplicadas=" + r.aplicadas + " cards=" + r.totalCards);
}
function status(msg, tipo, codigo) {
  if (tipo === "erro") {
    ultimoCodigoErro = codigo || "HOST_ERRO";
    try { localStorage.setItem(ERRO_KEY,
      new Date().toISOString() + " [" + ultimoCodigoErro + "] " +
      DOM.sanitizarDiagnostico(msg)); } catch (e) {}
    registrar("erro", "[" + ultimoCodigoErro + "] " + String(msg).slice(0, 200));
  }
  var el = $("status");
  if (!el) return;
  el.textContent = msg;
  el.className = "status" + (tipo ? " " + tipo : "");
}
function hostInfo() {
  var info = { app: "", versao: "", idioma: "" };
  try {
    var env = cs.getHostEnvironment();
    info.app = env.appName || "";
    info.versao = env.appVersion || "";
    info.idioma = env.appLocale || env.appUILocale || "";
  } catch (e) {}
  return info;
}
function montarDiagnostico() {
  var h = hostInfo();
  var ultimoErro = "";
  try { ultimoErro = lerStorage(ERRO_KEY, "orbe_ultimo_erro") || ""; } catch (e) {}
  var logSalvo = [];
  try { logSalvo = JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e2) {}
  var linhas = [
    "PixelOrbit — Carousel Studio " + CA_DISPLAY + " (" + CA_VERSION + ", variante " + VARIANTE + ")",
    "Programa: " + (h.app || "?") + " " + (h.versao || "?") + " | Idioma: " + (h.idioma || "?"),
    "Sistema: " + ((navigator && (navigator.platform || navigator.userAgent)) || "?"),
    "Canal de atualizacao: " + DOM.canalAtual(canalBetaAtivo()) +
      " | Modo leve: " + (modoLeve ? "sim" : "nao"),
    "Recursos do host: " + JSON.stringify(hostRecursos || {}),
    "Trial expirado: " + (trialExpirado() ? "sim" : "nao"),
    "Atualizacao: estado=" + caEstado + " pendente-reiniciar=" +
      (lerStorage(PENDING_KEY, "carrossel_pending_update") || "-"),
    "Ultimo erro: " + (ultimoErro || "-"),
    "Log (sem nomes de comp/clipe/camada, sem caminhos):"
  ].concat((ORBE_LOG.length ? ORBE_LOG : logSalvo).slice(-15));
  return DOM.sanitizarDiagnostico(linhas.join("\n"));
}
function copiarDiagnostico() {
  // Opt-in de verdade: so copia. Nada e enviado automaticamente.
  var texto = montarDiagnostico();
  function feito() { status("Diagnóstico copiado. Cole onde for pedir ajuda.", "ok"); }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(feito, function () { copiarViaTextarea(texto); feito(); });
  } else { copiarViaTextarea(texto); feito(); }
}
function copiarViaTextarea(texto) {
  var area = document.createElement("textarea");
  area.value = texto;
  document.body.appendChild(area); area.select();
  try { document.execCommand("copy"); } catch (e) {}
  document.body.removeChild(area);
}
function aplicarEstilo() {
  var e = ESTILOS[$("estilo").value];
  if (!e) return;
  $("corFundo").value = e.fundo; $("corTexto").value = e.texto; $("corDestaque").value = e.destaque;
  renderPreview(); salvar();
}
function renderPreview() {
  var f = $("corFundo").value, t = $("corTexto").value, d = $("corDestaque").value;
  $("qtdSlides").textContent = "(" + slides.length + " cards · " + qtdMidias() +
    (qtdMidias() === 1 ? " mídia" : " mídias") + ")";
  var qm = $("qtdMidias");
  if (qm) qm.textContent = qtdMidias() + (qtdMidias() === 1 ? " mídia" : " mídias") +
    " · " + slides.length + " cards";
  $("preview").innerHTML = slides.map(function (s, i) {
    return '<div class="pv" style="background:' + f + ';color:' + t + '">' +
      "<small>" + esc(s.kicker || (i + 1) + "/" + slides.length) + "</small>" +
      "<b>" + esc(s.headline || ("Card " + (i + 1))) + "</b>" +
      '<i style="color:' + d + '">' + esc(s.tag || (i < slides.length - 1 ? "arrasta →" : "salva aí")) + "</i></div>";
  }).join("");
}
function renderSlides() {
  $("slides").innerHTML = slides.map(function (s, i) {
    var tipo = s.imagem ? classificarMidia(s.imagem) : "";
    var thumb = !s.imagem ? "" :
      '<div class="midia-thumb">' +
      (tipo === "foto"
        ? '<img alt="" src="' + esc(urlArquivo(s.imagem)) + '" onerror="this.style.display=\'none\'">'
        : '<span class="thumb-vazio" aria-hidden="true">▶</span>') +
      '<span class="midia-info"><b>' + (tipo === "video" ? "Vídeo" : "Foto") + " · " +
      esc(nomeArquivo(s.imagem)) + "</b>Solte outra mídia sobre este card para trocar.</span></div>";
    return '<div class="slide" data-i="' + i + '">' +
      '<div class="slide-head"><button type="button" class="drag-handle" draggable="true" data-arrastar="' + i + '" title="Arraste para reordenar" aria-label="Arrastar para reordenar">↕</button><b>Card ' + (i + 1) + '</b><span class="sp"></span>' +
      '<button type="button" data-acao="cima" title="Subir" aria-label="Mover card ' + (i + 1) + ' para cima">↑</button>' +
      '<button type="button" data-acao="baixo" title="Descer" aria-label="Mover card ' + (i + 1) + ' para baixo">↓</button>' +
      '<button type="button" data-acao="duplicar">Duplicar</button>' +
      '<button type="button" data-acao="remover">Remover</button></div>' + thumb +
      '<label class="fld"><span>Kicker (texto pequeno)</span><input type="text" data-campo="kicker" value="' + esc(s.kicker) + '" placeholder="Ex.: PASSO 1"></label>' +
      '<label class="fld"><span>Headline</span><textarea data-campo="headline" placeholder="Frase forte e curta">' + esc(s.headline) + "</textarea></label>" +
      '<label class="fld"><span>Texto de apoio</span><textarea data-campo="sub" placeholder="Uma ou duas linhas">' + esc(s.sub) + "</textarea></label>" +
      '<div class="grid2"><label class="fld"><span>Tag / CTA</span><input type="text" data-campo="tag" value="' + esc(s.tag) + '" placeholder="Ex.: SALVA AÍ"></label>' +
      '<label class="fld"><span>Imagem ou vídeo (opcional)</span><span class="imgrow">' +
      '<input type="text" data-campo="imagem" value="' + esc(s.imagem) + '" placeholder="Caminho do arquivo">' +
      '<button type="button" data-acao="buscar">Buscar…</button></span></label></div>' +
      "</div>";
  }).join("");
  renderPreview();
}
function coletar() {
  var fmt = $("formato").value.split("x");
  var largura = parseInt(fmt[0], 10), altura = parseInt(fmt[1], 10);
  if (!(largura >= 64 && largura <= 7680)) largura = 1080;
  if (!(altura >= 64 && altura <= 7680)) altura = 1350;
  var duracao = parseFloat($("duracao").value);
  if (!(duracao >= 1 && duracao <= 120)) duracao = 8;
  var cfg = {
    versao: "0.63.0",
    modoLeve: !!modoLeve,
    titulo: $("titulo").value.trim() || "Carrossel animado",
    modo: $("modo").value,
    orientacao: $("orientacao").value,
    fonteItens: $("fonteItens").value,
    caminhoForma: $("caminhoForma").value,
    pausa: parseFloat($("pausa").value) / 100,
    avancado: {
      escalaGlobal: parseFloat($("escalaGlobal").value) || 100,
      escalaFundo: parseFloat($("escalaFundo").value) || 90,
      opacidadeFundo: parseFloat($("opacidadeFundo").value),
      inclinacao: parseFloat($("inclinacao").value) || 0,
      inicioPct: parseFloat($("inicioPct").value) || 0,
      fimPct: parseFloat($("fimPct").value)
    },
    espacamento: parseFloat($("espacamento").value) / 100,
    largura: largura, altura: altura,
    duracao: duracao,
    animacao: $("animacao").value,
    giro: parseFloat($("giro").value),
    cardAspecto: parseFloat($("cardFormato").value),
    estilo: $("estilo").value,
    cores: { fundo: $("corFundo").value, texto: $("corTexto").value, destaque: $("corDestaque").value },
    handle: $("handle").value.trim(),
    fonte: $("fonte").value,
    opcoes: {
      contador: $("optContador").checked, progresso: $("optProgresso").checked,
      arrasta: $("optArrasta").checked, loop: $("optLoop").checked, verso: $("optVerso").checked,
      nulls: $("optNulls").checked, alinharCentro: $("optAlinhar").checked,
      fundoComp: !!($("optFundoComp") && $("optFundoComp").checked),
      textos: $("optTextos").checked,
    fundoComp: !!($("optFundoComp") && $("optFundoComp").checked), moldura: $("optMoldura").checked
    },
    premium: {
      ativo: $("optPremium").checked, material: $("material").value,
      render3d: $("render3d").value, curvatura: parseFloat($("curvatura").value) || 0,
      sombra: $("optSombra").checked, reflexo: $("optReflexo").checked,
      dof: $("optDof").checked, motionBlur: $("optMotionBlur").checked,
      espessura: $("optEspessura").checked, cameraViva: $("optCameraViva").checked,
      grao: $("optGrao").checked, entrada: true
    },
    midiaOpcoes: {
      videoDuracao: ($("videoDuracao") || {}).value || "loop",
      audioVideo: !!($("optAudioVideo") && $("optAudioVideo").checked)
    },
    slides: (function () {
      var fonte = document.getElementById("fonteItens");
      if (fonte && fonte.value === "selecionadas" && stage.selecaoTotal >= 2) {
        var arr = [];
        for (var q = 0; q < stage.selecaoTotal; q++) {
          arr.push({ headline: (stage.selecaoNomes[q] || ("Foto " + (q + 1)))
            .replace(/\.(heic|jpg|jpeg|png|mp4|mov)$/i, ""), kicker: "", sub: "", tag: "", imagem: "" });
        }
        return arr;
      }
      // Headline opcional: card so com kicker/apoio/tag (sem headline e
      // sem midia) tambem e card e nao pode sumir na coleta.
      return slides.filter(function (s) {
        return s.headline.trim() || s.imagem.trim() || s.kicker.trim() ||
               s.sub.trim() || s.tag.trim();
      });
    })()
  };
  cfg.operacaoId = DOM.operacaoId(cfg);
  return cfg;
}
function chamarHostScript(script, cb, timeoutMs) {
  var respondeu = false;
  var timer = null;
  function responder(out) {
    if (respondeu) return;
    respondeu = true;
    if (timer) clearTimeout(timer);
    out = DOM.normalizarResposta(out);
    if (!out.ok && !out.cancelado) registrar("host", out.code);
    cb(out);
  }
  timer = setTimeout(function () {
    responder({ ok: false, code: "HOST_TIMEOUT",
                message: DOM.mensagemErro("HOST_TIMEOUT") });
  }, timeoutMs || 180000);
  try {
    cs.evalScript(script, function (res) {
      var out;
      try { out = JSON.parse(res); }
      catch (e) {
        // Nunca mostrar a resposta crua do host pro cliente.
        out = { ok: false, code: "HOST_RESPOSTA_INVALIDA",
                message: DOM.mensagemErro("HOST_RESPOSTA_INVALIDA") };
      }
      responder(out);
    });
  } catch (eEval) {
    responder({ ok: false, code: "HOST_INDISPONIVEL",
                message: DOM.mensagemErro("HOST_INDISPONIVEL") });
  }
}
function chamarHost(fn, payload, cb, timeoutMs) {
  var script;
  try {
    script = (DOM && DOM.montarScriptHost)
      ? DOM.montarScriptHost(fn, payload)
      : fn + '(decodeURIComponent("' +
        encodeURIComponent(JSON.stringify(payload || {})) + '"))';
  } catch (eScript) {
    cb(DOM.normalizarResposta({ ok: false, code: "HOST_INDISPONIVEL",
      message: DOM.mensagemErro("HOST_INDISPONIVEL") }));
    return;
  }
  chamarHostScript(script, cb, timeoutMs);
}
function configAtual() {
  var cfg = coletar();
  cfg.slides = slides.map(novoSlide); // estado cru, inclusive card vazio
  cfg.formato = $("formato").value;
  return cfg;
}
function salvar() {
  try { localStorage.setItem(SESSAO_KEY, JSON.stringify(configAtual())); }
  catch (e) {}
}
var salvarDebounced = debounce(salvar, 250);
var renderPreviewDebounced = debounce(function () { renderPreview(); }, 160);
function setValor(id, valor) {
  var el = $(id);
  if (el && valor !== undefined && valor !== null) el.value = valor;
}
function setCheck(id, valor) {
  var el = $(id);
  if (el && valor !== undefined) el.checked = !!valor;
}
// Aplica uma configuracao (restaurar sessao ou preset) na interface.
// Preset nao traz midias: as atuais sao preservadas por posicao.
function aplicarConfig(cfg, preservarMidias) {
  if (!cfg) return false;
  var midiasAtuais = slides.map(function (s) { return s.imagem; });
  setValor("titulo", cfg.titulo); setValor("modo", cfg.modo);
  setValor("orientacao", cfg.orientacao); setValor("fonteItens", cfg.fonteItens);
  setValor("caminhoForma", cfg.caminhoForma);
  if (cfg.pausa !== undefined) setValor("pausa", Math.round(cfg.pausa * 100));
  if (cfg.espacamento !== undefined) setValor("espacamento", Math.round(cfg.espacamento * 100));
  setValor("formato", cfg.formato ||
    (cfg.largura && cfg.altura ? cfg.largura + "x" + cfg.altura : undefined));
  setValor("duracao", cfg.duracao); setValor("animacao", cfg.animacao);
  setValor("giro", cfg.giro); setValor("cardFormato", cfg.cardAspecto);
  setValor("estilo", cfg.estilo); setValor("handle", cfg.handle);
  setValor("fonte", cfg.fonte);
  var cores = cfg.cores || {};
  if (!cores.fundo && ESTILOS[cfg.estilo]) cores = ESTILOS[cfg.estilo];
  setValor("corFundo", cores.fundo); setValor("corTexto", cores.texto);
  setValor("corDestaque", cores.destaque);
  var av = cfg.avancado || {};
  setValor("escalaGlobal", av.escalaGlobal); setValor("escalaFundo", av.escalaFundo);
  setValor("opacidadeFundo", av.opacidadeFundo); setValor("inclinacao", av.inclinacao);
  setValor("inicioPct", av.inicioPct); setValor("fimPct", av.fimPct);
  var op = cfg.opcoes || {};
  setCheck("optContador", op.contador); setCheck("optProgresso", op.progresso);
  setCheck("optArrasta", op.arrasta); setCheck("optLoop", op.loop);
  setCheck("optVerso", op.verso); setCheck("optNulls", op.nulls);
  setCheck("optAlinhar", op.alinharCentro); setCheck("optTextos", op.textos);
  setCheck("optFundoComp", op.fundoComp);
  setCheck("optMoldura", op.moldura);
  var pr = cfg.premium || {};
  setCheck("optPremium", pr.ativo); setValor("material", pr.material);
  setValor("render3d", pr.render3d); setValor("curvatura", pr.curvatura);
  setCheck("optSombra", pr.sombra); setCheck("optReflexo", pr.reflexo);
  setCheck("optDof", pr.dof); setCheck("optMotionBlur", pr.motionBlur);
  setCheck("optEspessura", pr.espessura); setCheck("optCameraViva", pr.cameraViva);
  setCheck("optGrao", pr.grao);
  var mo = cfg.midiaOpcoes || {};
  setValor("videoDuracao", mo.videoDuracao); setCheck("optAudioVideo", mo.audioVideo);
  if (cfg.slides && cfg.slides.length) {
    slides = cfg.slides.slice(0, MAX_CARDS).map(function (sl, i) {
      var novo = novoSlide(sl);
      if (preservarMidias && !novo.imagem && midiasAtuais[i]) {
        novo.imagem = midiasAtuais[i];
        novo.tipoMidia = classificarMidia(novo.imagem);
      }
      return novo;
    });
    while (slides.length < 2) slides.push(novoSlide());
  }
  sincronizarGaleria();
  renderSlides();
  return true;
}
function restaurar() {
  try {
    var d = JSON.parse(lerStorage(SESSAO_KEY, "carrosselAE") || "null");
    if (!d) return false;
    // Formato antigo (0.48 e antes) nao tinha todos os campos: aplicarConfig
    // so mexe no que existe, entao a sessao antiga continua abrindo.
    return aplicarConfig(d, false) && slides.length > 0;
  } catch (e) { return false; }
}

// ---------- Presets do usuario (importar/exportar) ----------
function lerPresets() {
  try {
    var lista = JSON.parse(localStorage.getItem(PRESETS_KEY) || "[]");
    return Array.isArray(lista) ? lista : [];
  } catch (e) { return []; }
}
function gravarPresets(lista) {
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(lista)); } catch (e) {}
}
function atualizarListaPresets(selecionar) {
  var sel = $("presetLista");
  if (!sel) return;
  var lista = lerPresets();
  sel.innerHTML = "";
  if (!lista.length) {
    var vazio = document.createElement("option");
    vazio.value = ""; vazio.textContent = "Nenhum preset salvo ainda";
    sel.appendChild(vazio);
    return;
  }
  lista.forEach(function (pr, i) {
    var o = document.createElement("option");
    o.value = String(i); o.textContent = pr.nome || ("Preset " + (i + 1));
    sel.appendChild(o);
  });
  if (selecionar !== undefined) sel.value = String(selecionar);
}
function presetSelecionado() {
  var sel = $("presetLista");
  var lista = lerPresets();
  var i = sel ? parseInt(sel.value, 10) : NaN;
  return (!isNaN(i) && lista[i]) ? { preset: lista[i], indice: i } : null;
}
function infoPreset(msg) {
  var el = $("presetInfo");
  if (el) el.textContent = msg;
  status(msg, "ok");
}
function salvarPreset() {
  var nome = ($("presetNome").value || "").trim() ||
    ($("titulo").value || "").trim() || "Meu preset";
  var preset = DOM.montarPreset(nome, configAtual());
  var lista = lerPresets();
  var existente = -1;
  lista.forEach(function (pr, i) { if (pr.nome === preset.nome) existente = i; });
  if (existente >= 0) lista[existente] = preset; else lista.push(preset);
  gravarPresets(lista);
  atualizarListaPresets(existente >= 0 ? existente : lista.length - 1);
  registrar("preset-salvar", "total=" + lista.length);
  infoPreset("Preset '" + preset.nome + "' salvo neste computador.");
}
function aplicarPreset() {
  var sel = presetSelecionado();
  if (!sel) { status("Salve um preset primeiro.", "erro", "PRESET_INVALIDO"); return; }
  var v = DOM.validarPreset(sel.preset);
  if (!v.ok) { status(v.message, "erro", v.code); return; }
  aplicarConfig(v.preset.config, true);
  salvar();
  infoPreset("Preset '" + v.preset.nome + "' aplicado (mídias atuais preservadas).");
}
function excluirPreset() {
  var sel = presetSelecionado();
  if (!sel) { status("Nenhum preset para excluir.", "erro", "PRESET_INVALIDO"); return; }
  var lista = lerPresets();
  lista.splice(sel.indice, 1);
  gravarPresets(lista);
  atualizarListaPresets(0);
  infoPreset("Preset excluído.");
}
function exportarPreset() {
  var sel = presetSelecionado();
  var preset = sel ? sel.preset
    : DOM.montarPreset(($("presetNome").value || "").trim() || "Meu preset", configAtual());
  var texto = JSON.stringify(preset, null, 2);
  $("presetTexto").value = texto;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(function () {}, function () {});
  }
  infoPreset("Preset '" + preset.nome + "' exportado: JSON copiado e no campo abaixo (sem caminhos de mídia).");
}
function importarPreset() {
  var texto = ($("presetTexto").value || "").trim();
  if (!texto) { status("Cole o JSON do preset no campo e clique em Importar.", "erro", "PRESET_INVALIDO"); return; }
  var obj;
  try { obj = JSON.parse(texto); }
  catch (e) { status(DOM.mensagemErro("PRESET_INVALIDO"), "erro", "PRESET_INVALIDO"); return; }
  var v = DOM.validarPreset(obj);
  if (!v.ok) { status(v.message, "erro", v.code); return; }
  var lista = lerPresets();
  lista.push(v.preset);
  gravarPresets(lista);
  atualizarListaPresets(lista.length - 1);
  aplicarConfig(v.preset.config, true);
  salvar();
  infoPreset("Preset '" + v.preset.nome + "' importado e aplicado.");
}
function exemplo() {
  // Exemplo pronto p/ testar sem midia perfeita. Se ja ha midias, elas
  // sao preservadas (nada do usuario e apagado): so completa textos
  // vazios. Sem midia, monta 5 cards de texto criaveis na hora.
  var tinhaMidia = qtdMidias() > 0;
  if (!tinhaMidia) {
    $("titulo").value = "Carrossel 3D de exemplo";
    if ($("modo")) $("modo").value = "coverflow";
    slides = [
      novoSlide({ kicker: "PASSO 1", headline: "Comece por aqui",
                  sub: "Troque pela sua primeira foto ou vídeo." }),
      novoSlide({ kicker: "PASSO 2", headline: "Foto ou vídeo",
                  sub: "Arraste na aba Cards: a quantidade vira cards." }),
      novoSlide({ kicker: "PASSO 3", headline: "Headline é opcional",
                  sub: "Sem texto, o card é só a mídia, limpo." }),
      novoSlide({ kicker: "PASSO 4", headline: "Confira a prévia",
                  sub: "Modo, cores e material animando no painel." }),
      novoSlide({ kicker: "PASSO 5", headline: "Clique em criar",
                  sub: "Nasce uma comp editável no seu projeto." })
    ];
  } else {
    if (!$("titulo").value.trim()) $("titulo").value = "Meu carrossel";
    slides.forEach(function (s, i) {
      if (!s.headline.trim()) s.headline = "Foto " + (i + 1);
    });
  }
  if ($("optTextos")) $("optTextos").checked = true;
  renderSlides(); salvar(); desenharStageEstatico();
  status(tinhaMidia
    ? "Exemplo aplicado sem apagar suas mídias. Confira a prévia na aba Carrossel e clique em criar."
    : "Exemplo pronto: 5 cards para criar agora. Confira a prévia na aba Carrossel e clique em criar.", "ok");
}

// ---------- Preview animado real (frames PNG da comp via saveFrameToPng) ----------
var pv = { frames: [], i: 0, tocando: false, timer: null, duracao: 0 };
var pvCache = DOM.criarCache(2); // frames reais por operacao/comp
function nodeRequire(nome) {
  try { if (typeof require === "function") return require(nome); } catch (e) {}
  try { if (window.cep_node && window.cep_node.require) return window.cep_node.require(nome); } catch (e2) {}
  try { if (window.require) return window.require(nome); } catch (e3) {}
  return null;
}
function pvFs() {
  try { if (typeof require === "function") return require("fs"); } catch (e) {}
  try { if (window.cep_node && window.cep_node.require) return window.cep_node.require("fs"); } catch (e2) {}
  try { if (window.require) return window.require("fs"); } catch (e3) {}
  return null;
}
function pvMostrar(i) {
  if (!pv.frames.length) return;
  pv.i = ((i % pv.frames.length) + pv.frames.length) % pv.frames.length;
  var img = $("pvAnimImg");
  img.onerror = function () {
    pvParar();
    pvErro("Um frame do preview não abriu. Clique em Gerar preview de novo.",
           "PREVIEW_FALHOU");
  };
  img.src = pv.frames[pv.i];
  img.style.display = "block";
  $("pvAnimVazio").style.display = "none";
  $("pvScrub").value = pv.i;
  $("pvTempo").textContent = (pv.duracao * pv.i / pv.frames.length).toFixed(1) + "s / " + pv.duracao.toFixed(1) + "s";
}
function pvParar() {
  pv.tocando = false;
  if (pv.timer) { clearInterval(pv.timer); pv.timer = null; }
  $("btnPvPlay").textContent = "▶ Tocar";
}
function pvTocar() {
  if (!pv.frames.length) return;
  pvParar();
  pv.tocando = true;
  $("btnPvPlay").textContent = "Pausar";
  var passo = Math.max(40, pv.duracao * 1000 / pv.frames.length);
  pv.timer = setInterval(function () { pvMostrar(pv.i + 1); }, passo);
}
function pvFramePronto(fs, arquivo) {
  try {
    var st = fs.statSync(arquivo);
    if (!st || st.size < 800) return false;
    // PNG ainda sendo escrito existe mas esta truncado: so conta com o
    // marcador final IEND nos ultimos bytes (saveFrameToPng e assincrono).
    if (fs.openSync && fs.readSync && fs.closeSync) {
      var fd = fs.openSync(arquivo, "r");
      try {
        var buf = Buffer.alloc(16);
        var lidos = fs.readSync(fd, buf, 0, 16, Math.max(0, st.size - 16));
        return buf.slice(0, lidos).toString("latin1").indexOf("IEND") >= 0;
      } finally { try { fs.closeSync(fd); } catch (eF) {} }
    }
    return true;
  } catch (e) { return false; }
}
function pvErro(msg, codigo) {
  var vazio = $("pvAnimVazio");
  if (vazio) { vazio.textContent = msg; vazio.style.display = "block"; }
  var img = $("pvAnimImg");
  if (img && !pv.frames.length) img.style.display = "none";
  status(msg, "erro", codigo || "PREVIEW_FALHOU");
}
function preencherCompsPreview(out) {
  var sel = $("pvComp");
  if (!sel) return;
  sel.innerHTML = "";
  (out.renderComps || []).forEach(function (nome) {
    var o = document.createElement("option");
    o.value = nome; o.textContent = nome;
    sel.appendChild(o);
  });
  sel.disabled = !(out.renderComps && out.renderComps.length);
}
function compPreviewEscolhida() {
  var sel = $("pvComp");
  if (sel && sel.value && ultimoResultado &&
      (ultimoResultado.renderComps || []).indexOf(sel.value) >= 0) {
    return sel.value;
  }
  return ultimoResultado && ultimoResultado.renderComps &&
    ultimoResultado.renderComps[0];
}
function gerarPreview(forcar) {
  if (!ultimoResultado || !ultimoResultado.renderComps ||
      !ultimoResultado.renderComps.length) {
    pvErro("Crie o carrossel primeiro: o preview animado nasce da comp criada.",
           "SEM_COMP");
    return;
  }
  var compPv = compPreviewEscolhida();
  var chavePv = (ultimoResultado.operacaoId || ultimoResultado.pasta || "") +
    "|" + compPv;
  if (!forcar) {
    var emCache = pvCache.get(chavePv);
    if (emCache && emCache.frames.length) {
      pv.frames = emCache.frames; pv.duracao = emCache.duracao;
      $("pvScrub").max = pv.frames.length - 1;
      $("pvScrub").disabled = false; $("btnPvPlay").disabled = false;
      pvMostrar(0);
      if (!modoLeve) pvTocar(); else pvParar();
      status("Preview animado do cache (" + pv.frames.length + " frames).", "ok");
      return;
    }
  }
  var fs = pvFs();
  if (!fs) {
    pvErro("Preview animado indisponível: o painel não conseguiu ler os " +
           "frames neste After Effects. O carrossel foi criado; confira na comp.",
           "PREVIEW_FALHOU");
    return;
  }
  $("btnPreview").disabled = true;
  status("Renderizando frames do preview animado no After Effects…");
  chamarHost("CARROSSEL_preview",
    { comp: compPv, frames: modoLeve ? 8 : 16 }, function (out) {
    if (!out.ok) {
      $("btnPreview").disabled = false;
      pvErro(out.message || "Falhou o preview animado.", out.code);
      return;
    }
    pv.duracao = out.duracao || 8;
    var arquivos = out.arquivos || [];
    var restaurarFator = function () {
      if (out.fatorAnterior) {
        chamarHost("CARROSSEL_previewRestaurar",
          { comp: out.comp || compPv, fatorAnterior: out.fatorAnterior },
          function () {}, 15000);
        out.fatorAnterior = null;
      }
    };
    if (!arquivos.length) {
      $("btnPreview").disabled = false;
      pvErro("O After Effects não devolveu frames do preview. " +
             "Confira Preferências > Scripting e tente Gerar preview de novo.",
             "PREVIEW_FALHOU");
      return;
    }
    // Espera finita e leve: confere a cada 600ms, no maximo 60s, status
    // so quando a contagem muda. Parcial aproveitavel (>=8) aparece com
    // aviso; zero frames vira erro visivel. Nada mudo, nada infinito.
    var tentativas = 0, ultimoContagem = -1, semProgresso = 0;
    var espera = setInterval(function () {
      tentativas++;
      var prontos = arquivos.filter(function (a) {
        return pvFramePronto(fs, a);
      });
      if (prontos.length !== ultimoContagem) {
        ultimoContagem = prontos.length;
        semProgresso = 0;
        status("Preview animado: " + prontos.length + "/" +
               arquivos.length + " frames…");
      } else semProgresso++;
      var completo = prontos.length === arquivos.length;
      var parcialUtil = prontos.length >= 8 && semProgresso >= 17;
      if (!completo && !parcialUtil && tentativas <= 100) return;
      clearInterval(espera);
      restaurarFator();
      $("btnPreview").disabled = false;
      if (!prontos.length) {
        pvErro("Os frames do preview não saíram em 60s. Confira se scripts " +
               "podem escrever arquivos (Preferências > Scripting e " +
               "Expressões) e clique em Gerar preview de novo.",
               "PREVIEW_FALHOU");
        return;
      }
      try {
        pv.frames = prontos.map(function (a) {
          return "data:image/png;base64," + fs.readFileSync(a).toString("base64");
        });
      } catch (eLeitura) {
        pvErro("Não consegui ler os frames do preview. Clique em Gerar " +
               "preview de novo.", "PREVIEW_FALHOU");
        return;
      }
      pvCache.set(chavePv, { frames: pv.frames, duracao: pv.duracao });
      $("pvScrub").max = pv.frames.length - 1;
      $("pvScrub").disabled = false;
      $("btnPvPlay").disabled = false;
      pvMostrar(0);
      if (!modoLeve) pvTocar(); else pvParar();
      status(completo
        ? "Preview animado pronto (" + pv.frames.length + " frames reais da comp)."
        : "Preview animado parcial (" + pv.frames.length + " de " +
          arquivos.length + " frames). Gerar preview de novo completa.",
        completo ? "ok" : "erro", completo ? undefined : "PREVIEW_FALHOU");
    }, 600);
  }, 60000);
}

// ---------- Stage: previa animada ao vivo no painel (estilo PixelFlow) ----------
// Desenha o carrossel em canvas com textos/cores/material atuais, ANTES de
// criar qualquer coisa no AE. Galeria de modos com miniaturas animadas.
var MODOS_GALERIA = [
  ["cilindro", "Cilindro 3D"], ["hexagono", "Hexágono"], ["linear", "Linear Apple"],
  ["texto3d", "Texto 3D"], ["circular2d", "Circular 2D"], ["exponencial", "Exponencial"],
  ["caminho", "Caminho"], ["grade", "Grade"], ["slides", "Slides"],
  ["coverflow", "Cover Flow"], ["curvedwall", "Curved Wall"], ["orbit", "Orbit"],
  ["stack", "Stack"], ["esfera", "Esfera"], ["cccylinder", "CC Cylinder"],
  ["graderadial", "Grade Radial"], ["grademorph", "Grade Morph"], ["gradeesfera", "Grade Esfera"],
  ["screenwall", "Screen Wall"], ["sequenciador", "Sequenciador"], ["textcarousel", "Carrossel de Texto"]
];
var stage = { tocando: true, t0: null, ultimoMini: 0, ultimoFrame: 0, rafId: null };
var stageImgCache = DOM.criarCache(12);
function hexRgb(h) {
  h = String(h || "#888888").replace("#", "");
  return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
}
function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
function misturar(a, b, t) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); }); }
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function imgDoSlide(s) {
  if (!s.imagem || modoLeve) return null; // leve: sem ler imagem na previa
  try {
    var ext = extensaoMidia(s.imagem);
    if (EXT_FOTO.indexOf(ext) < 0) return null; // video nunca vira imagem no Stage
    var agora = Date.now();
    var emCache = stageImgCache.get(s.imagem);
    if (emCache && agora - emCache.verificadoEm < 2000) return emCache.img;
    // Sem readFileSync/base64 (era ate 25MB por foto, cache de 12):
    // a imagem carrega por file:// igual as miniaturas dos cards.
    // stat so p/ teto de tamanho e invalidar cache se o arquivo trocar.
    var chave = s.imagem;
    var fs = pvFs();
    if (fs) {
      var st = fs.statSync(s.imagem);
      if (st.size > 25 * 1024 * 1024) return null;
      chave = st.size + "|" + (st.mtimeMs || 0);
      if (emCache && emCache.chave === chave) {
        emCache.verificadoEm = agora;
        return emCache.img;
      }
    }
    var img = new Image();
    img.src = urlArquivo(s.imagem);
    stageImgCache.set(s.imagem, { img: img, chave: chave, verificadoEm: agora });
    return img;
  } catch (e) { return null; }
}
function desenharCard(ctx, s, i, n, x, y, w, h, cfg, prof, rotY, mini, alpha) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  var squash = Math.max(0.25, Math.abs(Math.cos(rotY || 0)));
  ctx.scale(squash, 1);
  ctx.globalAlpha = alpha == null ? (0.45 + 0.55 * prof) : alpha;
  if (!mini && !modoLeve && prof > 0.9) {
    ctx.shadowColor = "rgba(0,0,0,0.18)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 8;
  }
  var img = imgDoSlide(s);
  // Base do card = cores.fundo + toque do destaque (igual ao motor),
  // nao pastel inventado que ignorava a cor escolhida.
  var baseCard = misturar(cfg.fundo, cfg.destaque, i % 2 ? 0.14 : 0.07);
  ctx.fillStyle = img ? "#ffffff" : rgba(baseCard, 1);
  rr(ctx, -w / 2, -h / 2, w, h, Math.min(28, w * 0.12)); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, Math.min(28, w * 0.12)); ctx.clip();
  if (img && img.complete && img.naturalWidth) {
    var esc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    ctx.drawImage(img, -img.naturalWidth * esc / 2, -img.naturalHeight * esc / 2,
                  img.naturalWidth * esc, img.naturalHeight * esc);
  } else if (!s.imagem && !s.headline && !s.kicker && !s.sub && !s.tag) {
    ctx.fillStyle = rgba(cfg.destaque, 0.9); ctx.textAlign = "center";
    ctx.font = "800 " + w * 0.42 + "px Arial";
    ctx.fillText(String(i + 1).padStart(2, "0"), 0, h * 0.16);
  }
  ctx.restore();
  if (cfg.textos !== false) {
    var lum = (0.2126 * baseCard[0] + 0.7152 * baseCard[1] +
               0.0722 * baseCard[2]) / 255;
    ctx.fillStyle = img ? "rgba(255,255,255,0.96)"
                        : (lum > 0.6 ? "rgba(29,29,31,0.92)" : "rgba(250,250,250,0.96)");
    ctx.textAlign = "center";
    var margemT = w * 0.085;
    if (s.kicker) {
      ctx.fillStyle = rgba(cfg.destaque, 1);
      ctx.font = "700 " + Math.max(10, w * 0.045) + "px Arial";
      ctx.fillText(String(s.kicker).toUpperCase().substr(0, 24), 0, h * 0.06);
      ctx.fillStyle = img ? "rgba(255,255,255,0.96)"
                          : (lum > 0.6 ? "rgba(29,29,31,0.92)" : "rgba(250,250,250,0.96)");
    }
    // Card so com kicker/apoio/tag nao some: o texto que existe aparece.
    var principal = s.headline || s.sub || s.tag || "";
    if (principal) {
      ctx.font = "800 " + Math.max(12, w * 0.11) + "px Arial";
      ctx.fillText(String(principal).substr(0, 22), 0, h * 0.2, w - margemT * 2);
    }
    if (s.headline && s.sub) {
      ctx.font = "500 " + Math.max(10, w * 0.05) + "px Arial";
      ctx.fillText(String(s.sub).substr(0, 34), 0, h * 0.32, w - margemT * 2);
    }
    if (cfg.contador) {
      ctx.font = "600 " + Math.max(10, w * 0.045) + "px Arial";
      ctx.textAlign = "right";
      ctx.fillText((i + 1) + "/" + n, w / 2 - margemT, -h / 2 + h * 0.09);
    }
  }
  ctx.restore();
}
function desenharVerso(ctx, i, x, y, w, h, cfg, alpha) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = rgba(misturar(cfg.fundo, cfg.destaque, 0.12), 1);
  rr(ctx, -w / 2, -h / 2, w, h, Math.min(28, w * 0.12)); ctx.fill();
  ctx.strokeStyle = rgba(cfg.destaque, 0.55); ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath(); ctx.arc(0, 0, w * 0.31, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, w * 0.2, 0, 7); ctx.stroke();
  ctx.fillStyle = rgba(cfg.texto, 0.95); ctx.textAlign = "center";
  ctx.font = "700 " + Math.max(11, w * 0.07) + "px Arial";
  ctx.fillText(cfg.handle || cfg.titulo || "", 0, h * 0.03, w * 0.85);
  ctx.restore();
}
function desenharTexto3d(ctx, s, x, y, w, h, cfg, prof, rotY, alpha) {
  // Texto 3D e so a palavra (transparente), nunca card de foto.
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(Math.max(0.2, Math.abs(Math.cos(rotY || 0))), 1);
  ctx.globalAlpha = alpha;
  var palavra = String(s.headline || s.kicker || "");
  var tam = Math.max(w * 0.045,
    Math.min(w * 0.15, (w * 0.83) / Math.max(1, palavra.length * 0.62)));
  ctx.fillStyle = rgba(cfg.texto, 1); ctx.textAlign = "center";
  ctx.font = "800 " + tam + "px Arial";
  ctx.fillText(palavra, 0, tam * 0.35, w * 0.92);
  ctx.restore();
}
var padraoXadrez = null;
function fundoStage(ctx, W, H, cfg) {
  if (!cfg.fundoComp) { // transparente: xadrez igual ao AE, via pattern
    if (!padraoXadrez) {
      var c = document.createElement("canvas");
      c.width = c.height = 32;
      var g = c.getContext("2d");
      g.fillStyle = "#2c2c2e"; g.fillRect(0, 0, 32, 32);
      g.fillStyle = "#3a3a3c";
      g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16);
      padraoXadrez = ctx.createPattern(c, "repeat");
    }
    ctx.fillStyle = padraoXadrez || "#2c2c2e";
    ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.fillStyle = rgba(cfg.fundo, 1); ctx.fillRect(0, 0, W, H);
}
var cfgStageCache = { quando: 0, cfg: null };
function cfgStage() {
  var agora = Date.now();
  if (cfgStageCache.cfg && agora - cfgStageCache.quando < 200) {
    return cfgStageCache.cfg;
  }
  var fmt = String($("formato").value || "1080x1350").split("x");
  var fonteSel = $("fonteItens") && $("fonteItens").value === "selecionadas";
  var lista;
  if (fonteSel && stage.selecaoTotal >= 2) {
    lista = [];
    for (var q = 0; q < stage.selecaoTotal; q++) {
      lista.push({ headline: (stage.selecaoNomes[q] || ("Camada " + (q + 1)))
        .replace(/\.(heic|jpg|jpeg|png|mp4|mov)$/i, ""),
        kicker: "", sub: "", tag: "", imagem: "" });
    }
  } else {
    lista = slides.filter(function (s) {
      return s.headline.trim() || s.imagem.trim() || s.kicker.trim() ||
             s.sub.trim() || s.tag.trim();
    });
  }
  var cfg = {
    fundo: hexRgb($("corFundo").value), texto: hexRgb($("corTexto").value),
    destaque: hexRgb($("corDestaque").value), material: $("material").value,
    espessura: $("optEspessura").checked, reflexo: $("optReflexo").checked,
    sombra: $("optSombra").checked, contador: $("optContador").checked,
    textos: $("optTextos").checked, verso: $("optVerso").checked,
    premium: $("optPremium").checked,
    fundoComp: !!($("optFundoComp") && $("optFundoComp").checked),
    alinhar: $("optAlinhar").checked,
    curvatura: parseFloat($("curvatura").value) || 0,
    handle: $("handle").value.trim(), titulo: $("titulo").value.trim(),
    animacao: $("animacao").value, pausa: parseFloat($("pausa").value) / 100,
    duracao: parseFloat($("duracao").value) || 8,
    vertical: $("orientacao").value === "vertical",
    caminhoForma: $("caminhoForma").value,
    largura: parseInt(fmt[0], 10) || 1080, altura: parseInt(fmt[1], 10) || 1350,
    cardAspecto: parseFloat($("cardFormato").value) || 0.8,
    espacamento: parseFloat($("espacamento").value) / 100 || 0,
    escalaGlobal: parseFloat($("escalaGlobal").value) || 100,
    escalaFundo: parseFloat($("escalaFundo").value) || 62,
    opacidadeFundo: parseFloat($("opacidadeFundo").value),
    inicioPct: parseFloat($("inicioPct").value) || 0,
    fimPct: parseFloat($("fimPct").value),
    slides: lista
  };
  if (!(cfg.opacidadeFundo >= 0)) cfg.opacidadeFundo = 35;
  if (!(cfg.fimPct > cfg.inicioPct)) cfg.fimPct = 100;
  cfgStageCache = { quando: agora, cfg: cfg };
  return cfg;
}
function anguloAnimado(cfg, t, n) {
  var ciclo = (t % cfg.duracao) / cfg.duracao;
  if (cfg.animacao === "paradas" && n > 0) {
    var seg = ciclo * n, i = Math.floor(seg), f = seg - i;
    var avanco = f < cfg.pausa ? 0 : (function (u) {
      u = (u - cfg.pausa) / (1 - cfg.pausa);
      return 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.045 * (1 - u);
    })(f);
    return (i + avanco) / n * Math.PI * 2;
  }
  return ciclo * Math.PI * 2;
}
function desenharCena(ctx, Wc, Hc, modoBruto, t, cfg, mini) {
  // Mesmo mapa alias->motor, mesmo formato (letterbox), mesma escala
  // de card do host: previa e comp contam a mesma historia.
  var modo = DOM.modoCanonico(modoBruto);
  var W = cfg.largura, H = cfg.altura;
  var lista = cfg.slides, n = lista.length;
  fundoStage(ctx, Wc, Hc, cfg);
  var vista = Math.min(Wc / W, Hc / H);
  ctx.save();
  ctx.translate((Wc - W * vista) / 2, (Hc - H * vista) / 2);
  ctx.scale(vista, vista);
  if (cfg.fundoComp) { ctx.fillStyle = rgba(cfg.fundo, 1); ctx.fillRect(0, 0, W, H); }
  if (!n) {
    ctx.fillStyle = rgba(cfg.texto, 0.85); ctx.textAlign = "center";
    ctx.font = "600 " + Math.max(28, W * 0.035) + "px Arial";
    ctx.fillText("Arraste mídias na aba Cards", W / 2, H / 2);
    ctx.restore();
    return;
  }
  if (cfg.handle && !mini) {
    ctx.textAlign = "center"; ctx.fillStyle = rgba(cfg.texto, 0.92);
    ctx.font = "700 " + H * 0.032 + "px Arial";
    ctx.fillText(cfg.handle, W / 2, H * 0.055);
  }
  var ang = anguloAnimado(cfg, t, n);
  var tam = DOM.tamanhoCard(W, H, cfg.cardAspecto);
  var escGlobal = cfg.escalaGlobal / 100;
  var i, a;
  function escProfundidade(prof) {
    return escGlobal * (cfg.escalaFundo / 100 +
      (1 - cfg.escalaFundo / 100) * prof);
  }
  function alphaProfundidade(prof) {
    return (cfg.opacidadeFundo + (100 - cfg.opacidadeFundo) * prof) / 100;
  }
  if (modo === "slides") {
    var seg = (t % cfg.duracao) / cfg.duracao * n;
    var idx = Math.floor(seg) % n, f = seg - Math.floor(seg);
    var entrada = Math.min(1, f / 0.22);
    var sp = 1 - Math.pow(1 - entrada, 3) + Math.sin(entrada * Math.PI) * 0.05;
    var wS = W * sp, hS = H * sp;
    desenharCard(ctx, lista[idx], idx, n, (W - wS) / 2,
      (H - hS) / 2 + (1 - entrada) * H * 0.08, wS, hS, cfg, 1, 0, mini, 1);
    ctx.fillStyle = rgba(cfg.destaque, 1);
    rr(ctx, W * 0.085, H - 26, (W * 0.83) * ((idx + f) / n), 8, 99); ctx.fill();
    ctx.restore();
    return;
  }
  if (modo === "grade") {
    var cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols);
    var margemG = Math.min(W, H) * 0.07, gap = Math.min(W, H) * 0.025;
    var cellW = (W - margemG * 2 - gap * (cols - 1)) / cols;
    var cellH = (H - margemG * 2 - gap * (rows - 1)) / rows;
    var escBase = Math.min(cellW / tam.w, cellH / tam.h) * escGlobal;
    for (i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      var entradaG = Math.min(1, Math.max(0, (t % cfg.duracao - i * 0.12) / 0.7));
      var spG = 1 - Math.pow(1 - entradaG, 3);
      var gw = tam.w * escBase * spG, gh = tam.h * escBase * spG;
      var gx = margemG + col * (cellW + gap) + (cellW - gw) / 2;
      var gy = margemG + row * (cellH + gap) + (cellH - gh) / 2 +
        Math.sin(t * 1.4 + i * 0.7) * 8;
      desenharCard(ctx, lista[i], i, n, gx, gy, gw, gh, cfg,
        Math.max(0.2, entradaG), 0, mini, entradaG);
    }
    ctx.restore();
    return;
  }
  var itens = [];
  for (i = 0; i < n; i++) {
    a = ang + i * Math.PI * 2 / n;
    var prof = (Math.cos(a) + 1) / 2, x, y, esc, rotY = 0, rotZ = 0, alpha;
    if (modo === "cilindro" || modo === "hexagono" || modo === "texto3d") {
      var lado = cfg.vertical ? tam.h : tam.w;
      var raio = modo === "hexagono"
        ? (lado / 2) / Math.tan(Math.PI / Math.max(3, n))
        : Math.max(lado * 0.78, lado * n / (2 * Math.PI) * 1.1);
      raio *= (1 + cfg.espacamento);
      // Projecao simples do anel 3D: frente maior, fundo menor.
      var proj = 0.82 + 0.18 * prof;
      x = cfg.vertical ? W / 2 : W / 2 + Math.sin(a) * raio * proj;
      y = cfg.vertical ? H / 2 + Math.sin(a) * raio * proj : H / 2;
      esc = escProfundidade(prof) * proj;
      rotY = a;
      alpha = Math.max(0, Math.min(1, (Math.cos(a) - 0.05) / 0.4));
      if (cfg.verso && modo !== "texto3d") {
        alpha = Math.max(alpha,
          Math.max(0, Math.min(1, (-Math.cos(a) - 0.05) / 0.4)));
      }
    } else if (modo === "linear" || modo === "exponencial") {
      var u = ((i / n + (t % cfg.duracao) / cfg.duracao) % 1 + 1) % 1;
      var passoBase = (cfg.vertical ? tam.h : tam.w) * 1.14 *
        (1 + cfg.espacamento);
      var eixo = cfg.vertical ? H : W;
      var passo = Math.max(passoBase,
        (eixo + (cfg.vertical ? tam.h : tam.w) * 1.2) / n);
      var desloc = (u - 0.5) * passo * n;
      x = cfg.vertical ? W / 2 : W / 2 + desloc;
      y = cfg.vertical ? H / 2 + desloc : H / 2;
      prof = Math.max(0, 1 - Math.abs(desloc) / (eixo * 0.55));
      esc = modo === "exponencial"
        ? escGlobal * Math.max(0.14, Math.min(2.1,
            Math.pow(1.85, desloc / passo)))
        : escProfundidade(prof);
      rotY = Math.max(-0.45, Math.min(0.45, desloc / eixo * 0.9));
      alpha = alphaProfundidade(prof);
    } else if (modo === "circular2d") {
      var geo = DOM.geometriaCircular(W, H, tam.w, tam.h, cfg.espacamento);
      var ini = cfg.inicioPct / 100 * Math.PI * 2;
      var fim = cfg.fimPct / 100 * Math.PI * 2;
      var denom = (cfg.fimPct - cfg.inicioPct >= 99) ? n : Math.max(1, n - 1);
      a = ang + ini + (fim - ini) * i / denom;
      x = W / 2 + Math.sin(a) * geo.raio;
      y = H / 2 - Math.cos(a) * geo.raio;
      esc = geo.escala * escGlobal;
      rotZ = cfg.alinhar ? a : 0; // rotacao inteira, igual ao motor
      prof = 0.75; alpha = 1;
    } else { // caminho
      var u2 = ((i / n + (t % cfg.duracao) / cfg.duracao) % 1 + 1) % 1;
      var rx = W * 0.36 * (1 + cfg.espacamento);
      if (cfg.caminhoForma === "s") {
        x = -W * 0.18 + u2 * (W * 1.36);
        y = H / 2 + Math.sin(u2 * Math.PI * 4) * H * 0.16;
        rotZ = Math.atan(Math.cos(u2 * Math.PI * 4) * H * 0.16 *
          Math.PI * 4 / W);
        prof = Math.min(1, Math.min(u2, 1 - u2) * 8);
        alpha = prof;
      } else if (cfg.caminhoForma === "quadrado") {
        var hw = W * 0.34, hh = H * 0.3;
        var per = 2 * (2 * hw + 2 * hh);
        var f1 = (2 * hw) / per, f2 = f1 + (2 * hh) / per, f3 = f2 + (2 * hw) / per;
        if (u2 < f1) { x = W / 2 - hw + u2 / f1 * 2 * hw; y = H / 2 - hh; rotZ = 0; }
        else if (u2 < f2) { x = W / 2 + hw; y = H / 2 - hh + (u2 - f1) / (f2 - f1) * 2 * hh; rotZ = Math.PI / 2; }
        else if (u2 < f3) { x = W / 2 + hw - (u2 - f2) / (f3 - f2) * 2 * hw; y = H / 2 + hh; rotZ = Math.PI; }
        else { x = W / 2 - hw; y = H / 2 + hh - (u2 - f3) / (1 - f3) * 2 * hh; rotZ = Math.PI * 1.5; }
        prof = 0.85; alpha = 1;
      } else {
        var ry = cfg.caminhoForma === "circulo"
          ? Math.min(rx, H * 0.36) : H * 0.32;
        var aa = u2 * Math.PI * 2;
        x = W / 2 + Math.sin(aa) * rx;
        y = H / 2 - Math.cos(aa) * ry;
        rotZ = Math.atan2(Math.sin(aa) * ry, Math.cos(aa) * rx);
        prof = 0.85; alpha = 1;
      }
      esc = escGlobal;
    }
    itens.push({ i: i, x: x, y: y, esc: esc, prof: prof, rotY: rotY,
                 rotZ: rotZ, alpha: alpha, a: a });
  }
  itens.sort(function (p, q) { return p.prof - q.prof; });
  var comReflexo = cfg.premium && cfg.reflexo && cfg.fundoComp &&
    !mini && !modoLeve && modo !== "circular2d" && modo !== "texto3d";
  if (comReflexo) {
    var g2 = ctx.createRadialGradient(W / 2, H * 0.84, 0, W / 2, H * 0.84, W * 0.48);
    g2.addColorStop(0, rgba(cfg.destaque, 0.22)); g2.addColorStop(1, rgba(cfg.destaque, 0));
    ctx.fillStyle = g2;
    ctx.save(); ctx.translate(W / 2, H * 0.84); ctx.scale(1, 0.22);
    ctx.beginPath(); ctx.arc(0, 0, W * 0.48, 0, 7); ctx.fill(); ctx.restore();
  }
  itens.forEach(function (it) {
    var w = tam.w * it.esc, h = tam.h * it.esc;
    if (cfg.premium && cfg.sombra && !modoLeve && modo !== "texto3d") {
      ctx.fillStyle = "rgba(0,0,0," + (0.16 + 0.3 * it.prof) + ")";
      ctx.save(); ctx.translate(it.x, H * 0.845); ctx.scale(1, 0.16);
      ctx.beginPath(); ctx.arc(0, 0, w * 0.52, 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.save();
    if (it.rotZ) {
      ctx.translate(it.x, it.y); ctx.rotate(it.rotZ);
      ctx.translate(-it.x, -it.y);
    }
    var deCostas = (modo === "cilindro" || modo === "hexagono") &&
      Math.cos(it.a) < 0;
    if (modo === "texto3d") {
      desenharTexto3d(ctx, lista[it.i], it.x - w / 2, it.y - h / 2, w, h,
        cfg, it.prof, it.rotY, it.alpha);
    } else if (deCostas && cfg.verso) {
      desenharVerso(ctx, it.i, it.x - w / 2, it.y - h / 2, w, h, cfg, it.alpha);
    } else {
      desenharCard(ctx, lista[it.i], it.i, n, it.x - w / 2, it.y - h / 2,
        w, h, cfg, it.prof, it.rotY, mini, it.alpha);
    }
    ctx.restore();
  });
  ctx.restore();
}
function montarGaleria() {
  var gal = $("galeriaModos");
  gal.innerHTML = MODOS_GALERIA.map(function (m) {
    return '<button type="button" class="gal-item" data-modo="' + m[0] +
      '" aria-label="Usar modo ' + m[1] + '"><canvas width="160" height="110" aria-hidden="true"></canvas><span>' + m[1] + "</span></button>";
  }).join("");
  gal.addEventListener("click", function (ev) {
    var item = ev.target.closest(".gal-item");
    if (!item) return;
    $("modo").value = item.dataset.modo;
    if ($("modo").value !== item.dataset.modo) {
      status("Este modo nao esta disponivel nesta versao do painel.", "erro");
      return;
    }
    sincronizarGaleria(); salvar(); desenharStageEstatico();
    status("Modo " + item.querySelector("span").textContent + " no Stage. Clique em criar quando gostar.");
  });
  stage.galItens = Array.prototype.slice.call(
    document.querySelectorAll(".gal-item"));
  sincronizarGaleria();
}
function sincronizarGaleria() {
  var modo = $("modo").value;
  Array.prototype.forEach.call(document.querySelectorAll(".gal-item"), function (el) {
    el.className = "gal-item" + (el.dataset.modo === modo ? " ativo" : "");
  });
}
// Polling da selecao: UM intervalo so, folgado, pausado com painel oculto,
// so quando a fonte e "selecionadas" e so reagindo se mudou de verdade.
var selecaoTimer = null, selecaoEmVoo = false, selecaoAssinatura = "";
function iniciarPollingSelecao() {
  if (selecaoTimer) return;
  selecaoTimer = setInterval(function () {
    if (document.hidden || selecaoEmVoo || modoLeve) return;
    if (hostAtual() !== "AEFT") return;
    var fonte = $("fonteItens");
    if (!fonte || fonte.value !== "selecionadas") return;
    selecaoEmVoo = true;
    chamarHost("CARROSSEL_selecao", {}, function (out) {
      selecaoEmVoo = false;
      if (!out.ok) return;
      var assinatura = out.total + "|" + (out.nomes || []).join("|");
      if (assinatura === selecaoAssinatura) return;
      selecaoAssinatura = assinatura;
      stage.selecaoTotal = out.total;
      stage.selecaoNomes = out.nomes || [];
      if (out.total >= 2) {
        status(out.total + " camadas selecionadas — Stage atualizado com essa quantidade.");
      }
    }, 12000);
  }, 4000);
}
function desenharStage(agora) {
  var t = stage.t0 === null ? 0 : (agora - stage.t0) / 1000;
  var cfg = cfgStage();
  var cv = $("stage");
  try {
    desenharCena(cv.getContext("2d"), cv.width, cv.height, $("modo").value, t, cfg, false);
  } catch (eStage) {
    var ctxE = cv.getContext("2d");
    ctxE.fillStyle = "#181a20"; ctxE.fillRect(0, 0, cv.width, cv.height);
    ctxE.fillStyle = "#f5f2ea"; ctxE.font = "600 22px sans-serif"; ctxE.textAlign = "center";
    ctxE.fillText("Prévia tropeçou. Copie o diagnóstico se persistir.", cv.width / 2, cv.height / 2);
    registrar("stage-erro", String(eStage && eStage.message || eStage).slice(0, 120));
  }
  return { t: t, cfg: cfg };
}
function acordarStage() {
  if (modoLeve || document.hidden || !stage.tocando ||
      abaAtual !== "criar" || stage.rafId) return;
  if (typeof requestAnimationFrame === "function")
    stage.rafId = requestAnimationFrame(loopStage);
}
function loopStage(agora) {
  stage.rafId = null;
  /* Cadeia PARA oculta/pausada/outra aba/modo leve: zero wakeup
     (antes rAF a 60fps so p/ descobrir que nao devia desenhar).
     Volta em acordarStage: aba, play, visibilidade, modo leve. */
  if (modoLeve || document.hidden || !stage.tocando ||
      abaAtual !== "criar") return;
  stage.rafId = requestAnimationFrame(loopStage);
  if (agora - stage.ultimoFrame < 33) return; // previa a ~30fps, leve
  stage.ultimoFrame = agora;
  if (stage.t0 === null) stage.t0 = agora;
  var desenho = desenharStage(agora);
  if (agora - stage.ultimoMini > 400) { // miniaturas a ~2,5fps, so visiveis
    stage.ultimoMini = agora;
    (stage.galItens || []).forEach(function (el) {
      var r = null;
      try { r = el.getBoundingClientRect && el.getBoundingClientRect(); }
      catch (eR) {}
      if (r && (r.bottom < 0 || r.top > (window.innerHeight || 9999))) return;
      var c = el.querySelector("canvas");
      desenharCena(c.getContext("2d"), c.width, c.height, el.dataset.modo, desenho.t, desenho.cfg, true);
    });
  }
}
var desenharStageEstatico = debounce(function () {
  if (!modoLeve && stage.tocando) return; // loop animado ja desenha
  desenharStage(stage.t0 === null ? 0 : performance.now());
}, 200);
function aplicarModoLeve(ligado, avisar) {
  modoLeve = !!ligado;
  try { localStorage.setItem(MODO_LEVE_KEY, modoLeve ? "1" : "0"); } catch (e) {}
  var chk = $("optModoLeve");
  if (chk) chk.checked = modoLeve;
  if (document.body && document.body.classList) {
    document.body.classList[modoLeve ? "add" : "remove"]("modo-leve");
  }
  if (modoLeve) {
    pvParar();
    desenharStageEstatico();
    if (avisar) status("Modo leve ligado: Stage parado, sem monitoramento de seleção e sem miniaturas animadas.", "ok");
  } else {
    stage.t0 = null;
    acordarStage();
    if (avisar) status("Modo leve desligado: prévia animada de volta.", "ok");
  }
  registrar("modo-leve", modoLeve ? "ligado" : "desligado");
}

// ---------- Atualizacao automatica (mesma interligacao do PixelFlow) ----------
// Confere version.json no repositorio oficial ao abrir; se houver versao nova,
// mostra faixa no topo e o botao baixa os arquivos do painel, confere o
// SHA-256 de cada um (mapa "sha256" do version.json) ANTES de gravar qualquer
// coisa, faz backup fora de CEP/extensions e troca com rollback.
var CA_VERSION = "0.63.0";
var CA_DISPLAY = "Alpha 0.63";
var CA_REPO = "andreluizferreira1988-coder/orbe-carousel-updates";
// icon.png entra no atualizador (binario, hash dos bytes): icone novo
// nao fica preso na instalacao antiga. Arquivo futuro: o canal declara
// "arquivos": [...] no version.json e a lista valida entra junto
// (DOM.listaArquivosAtualizacao), sempre com sha256 obrigatorio.
var CA_ARQUIVOS = ["CSXS/manifest.xml", "client/index.html", "client/CSInterface.js",
                   "client/domain.js", "client/main.js", "client/style.css",
                   "client/icon.png", "host/hostscript.jsx"];
var CA_LIMITE_TEXTO = 2 * 1024 * 1024;
var CA_LIMITE_BINARIO = 1024 * 1024;
function canalBetaAtivo() {
  try { return localStorage.getItem(CANAL_BETA_KEY) === "1"; } catch (e) { return false; }
}
function caUpdateUrl() {
  // Beta so com opt-in: sem marcar a caixa, o painel nem pede o arquivo beta.
  var arquivo = DOM.CANAIS[DOM.canalAtual(canalBetaAtivo())].arquivo;
  return "https://raw.githubusercontent.com/" + CA_REPO + "/main/" + arquivo;
}
function renderChangelog(notasCanal, versaoCanal) {
  var box = $("changelog");
  if (!box) return;
  var html = "";
  if (notasCanal && notasCanal.length) {
    html += "<h4>" + esc(versaoCanal || "Versão nova") + " (canal)</h4><ul>" +
      notasCanal.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>";
  }
  html += DOM.CHANGELOG.map(function (item) {
    return "<h4>" + esc(item.versao) + "</h4><ul>" +
      item.notas.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>";
  }).join("");
  box.innerHTML = html;
  var info = $("canalInfo");
  if (info) info.textContent = "Canal atual: " +
    DOM.CANAIS[DOM.canalAtual(canalBetaAtivo())].rotulo +
    " · instalada: " + CA_DISPLAY + ".";
}
function caNewer(a, b) { return DOM.versaoMaior(a, b); }
function caFetch(url, ms) {
  // Canal publico: sem token, sem Authorization. O timeout cobre
  // cabecalho E corpo (nao limpa ao resolver o fetch): corpo travado
  // aborta igual a conexao travada.
  var opts = { headers: {} };
  if (typeof AbortController === "function") {
    var ctl = new AbortController();
    setTimeout(function () { try { ctl.abort(); } catch (eA) {} }, ms);
    opts.signal = ctl.signal;
  }
  return fetch(url, opts);
}
// Leitura com teto: content-length mentiroso/ausente nao fura, o
// tamanho real lido confere antes de usar (download sem teto fora).
function caLerLimitado(resposta, limiteBytes, binario) {
  var declarado = 0;
  try {
    declarado = parseInt(resposta.headers.get("content-length") || "0", 10);
  } catch (eH) {}
  if (declarado > limiteBytes) {
    return Promise.reject(new Error("download maior que o teto (" +
      Math.round(limiteBytes / 1024) + " KB)"));
  }
  // 0.63: le por stream somando bytes DURANTE a leitura e cancela ao
  // passar do teto; antes arrayBuffer()/text() lia tudo na memoria e
  // so depois conferia (content-length ausente/mentiroso furava).
  if (resposta.body && typeof resposta.body.getReader === "function") {
    var leitor = resposta.body.getReader();
    var partes = [], total = 0;
    function passo() {
      return leitor.read().then(function (r) {
        if (r.done) {
          var junto = new Uint8Array(total), pos = 0;
          partes.forEach(function (parte) { junto.set(parte, pos); pos += parte.length; });
          if (binario) return junto.buffer;
          return new TextDecoder("utf-8").decode(junto);
        }
        total += r.value.length;
        if (total > limiteBytes) {
          try { leitor.cancel(); } catch (eC) {}
          throw new Error("download maior que o teto (" +
            Math.round(limiteBytes / 1024) + " KB)");
        }
        partes.push(r.value);
        return passo();
      });
    }
    return passo();
  }
  if (binario) {
    return resposta.arrayBuffer().then(function (buf) {
      if (buf.byteLength > limiteBytes) {
        throw new Error("download maior que o teto (" +
          Math.round(limiteBytes / 1024) + " KB)");
      }
      return buf;
    });
  }
  return resposta.text().then(function (txt) {
    if (txt.length > limiteBytes) {
      throw new Error("download maior que o teto (" +
        Math.round(limiteBytes / 1024) + " KB)");
    }
    return txt;
  });
}
function caSha256(dados) {
  var crypto = nodeRequire("crypto");
  if (!crypto || !crypto.createHash) return "";
  var hash = crypto.createHash("sha256");
  if (typeof dados === "string") hash.update(dados, "utf8");
  else if (dados && typeof Buffer !== "undefined" && Buffer.isBuffer(dados)) {
    hash.update(dados);
  } else if (dados && dados.byteLength !== undefined) {
    hash.update(Buffer.from(dados));
  } else return "";
  return hash.digest("hex");
}
function caEhBinario(rel) { return /\.(png|svg)$/i.test(rel) && /\.png$/i.test(rel); }
// Integridade: o version.json da release precisa trazer "sha256" com o hash
// de cada arquivo do painel (gerar com gerar-sha256-atualizacao.js). Sem hash
// ou com hash divergente, a atualizacao e recusada antes de gravar nada.
function caHashConfere(info, baixados, arquivos) {
  var mapa = info && info.sha256;
  if (!mapa || typeof mapa !== "object") return "version.json sem mapa sha256";
  var lista = arquivos || CA_ARQUIVOS;
  for (var i = 0; i < lista.length; i++) {
    var rel = lista[i];
    var esperado = String(mapa[rel] || "").toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(esperado)) return "sha256 ausente ou invalido: " + rel;
    var obtido = caSha256(baixados[rel]);
    if (!obtido) return "crypto indisponivel no painel";
    if (obtido !== esperado) return "sha256 nao confere: " + rel;
  }
  return "";
}
function caForaDeExtensions(p) {
  var n = String(p || "").replace(/\\/g, "/").toLowerCase();
  return n.indexOf("/cep/extensions/") < 0 &&
    n.slice(-"/cep/extensions".length) !== "/cep/extensions";
}
function caSafeUrl(url) {
  // So baixa do repositorio oficial; version.json adulterado nao manda o
  // painel baixar arquivo de outro lugar.
  return new RegExp("^https://raw\\.githubusercontent\\.com/" +
    CA_REPO.replace("/", "\\/") + "/").test(String(url || ""));
}
var caAtualizando = false;
var caEstado = "parado";
function caSetEstado(estado, msg) {
  caEstado = estado;
  var st = $("updateTopStatus");
  if (st) { if (msg) st.textContent = msg; if (st.setAttribute) st.setAttribute("data-estado", estado); }
  registrar("update-estado", estado);
}
function caAvisoReiniciarPendente() {
  var pend = null;
  try { pend = lerStorage(PENDING_KEY, "carrossel_pending_update"); } catch (e) {}
  if (!pend || !caNewer(pend, CA_VERSION)) return false;
  var dispensado = null;
  try { dispensado = lerStorage(PENDING_KEY + "_dispensado"); } catch (eD) {}
  if (dispensado === pend) return false;
  var box = $("updateTop"); if (!box) return false;
  $("updateTopTitle").textContent = "PixelOrbit atualizado — falta reiniciar";
  $("updateTopNotes").textContent = "A versao " + pend + " ja esta gravada no disco. Feche e reabra o After Effects para ela entrar; ate la o painel continua na " + CA_DISPLAY + ".";
  box.style.display = "block";
  var btn = $("btnUpdateNow"); if (btn) btn.style.display = "none";
  var fechar = $("btnUpdateTopClose");
  if (fechar) fechar.onclick = function () {
    box.style.display = "none";
    try { localStorage.setItem(PENDING_KEY + "_dispensado", pend); } catch (eF) {}
  };
  caSetEstado("aguardando-reiniciar", "atualização concluída — reinicie o programa para a nova versão entrar.");
  return true;
}
function caAutoUpdate(info) {
  var st = $("updateTopStatus");
  if (caAtualizando) return; // clique duplo nao dispara duas trocas
  if (!DOM.varianteCanalCompativel(info, VARIANTE)) {
    registrar("update-erro", "canal de outra variante recusado (" + VARIANTE + ")");
    st.textContent = "Atualizacao recusada: o canal serve outra variante do PixelOrbit. " +
      "Nada foi alterado; sua variante (" + VARIANTE + ") continua instalada.";
    return;
  }
  var fs = pvFs();
  if (!fs) { st.textContent = "Atualização automática precisa do Node do painel (reinstale a Alpha 0.5)."; return; }
  var base = "https://raw.githubusercontent.com/" + CA_REPO + "/main/painel/";
  if (!caSafeUrl(base)) { st.textContent = "Download recusado: endereço fora do repositório oficial."; return; }
  var extPath = "";
  try { extPath = normalizarCaminhoSistema(cs.getSystemPath(SystemPath.EXTENSION)); } catch (e) {}
  if (!extPath) { st.textContent = "Não achei a pasta do painel para atualizar."; return; }
  extPath = String(extPath).replace(/\\/g, "/");
  // 0.63: a pasta tem de ser DESTE bundle/variante antes de gravar
  // (SystemPath errado gravava por cima de outro plugin).
  try {
    var manAtual = fs.readFileSync(extPath + "/CSXS/manifest.xml", "utf8");
    var bundleEsperado = "com.andreferreira.carrosselae" +
      (VARIANTE === "oficial" ? "" : "." + VARIANTE);
    if (manAtual.indexOf('ExtensionBundleId="' + bundleEsperado + '"') < 0) {
      st.textContent = "Atualizacao recusada: a pasta do painel nao e a desta variante. Nada foi alterado.";
      return;
    }
  } catch (eMan) {
    st.textContent = "Atualizacao recusada: nao confirmei a pasta do painel. Nada foi alterado.";
    return;
  }
  caAtualizando = true;
  var btnUpd = $("btnUpdateNow");
  if (btnUpd) btnUpd.disabled = true;
  function encerrar() {
    caAtualizando = false;
    if (btnUpd) btnUpd.disabled = false;
  }
  var arquivos = DOM.listaArquivosAtualizacao(CA_ARQUIVOS, info.arquivos);
  caSetEstado("baixando", "Baixando " + (info.name || info.version) + "…");
  var baixados = {};
  var fila = arquivos.slice();
  function proximo() {
    if (!fila.length) return gravar();
    var rel = fila.shift();
    var binario = caEhBinario(rel);
    caFetch(base + rel + "?t=" + Date.now(), 30000).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return caLerLimitado(r, binario ? CA_LIMITE_BINARIO : CA_LIMITE_TEXTO,
                           binario);
    }).then(function (dados) {
      var tamanho = binario ? dados.byteLength : dados.length;
      if (!tamanho || tamanho < 100) throw new Error("arquivo vazio: " + rel);
      if (binario) {
        var bytes = new Uint8Array(dados);
        // Assinatura PNG: binario trocado nao entra como icone.
        if (!(bytes[0] === 0x89 && bytes[1] === 0x50 &&
              bytes[2] === 0x4e && bytes[3] === 0x47)) {
          throw new Error("arquivo binario invalido: " + rel);
        }
        baixados[rel] = (typeof Buffer !== "undefined")
          ? Buffer.from(dados) : dados;
      } else {
        baixados[rel] = dados;
      }
      st.textContent = "Baixando… " + (arquivos.length - fila.length) + "/" + arquivos.length;
      proximo();
    }).catch(function (e) {
      encerrar();
      caSetEstado("falhou", "Falhou o download (" + e.message + "). Nada foi alterado; tente de novo.");
    });
  }
  function gravar() {
    caSetEstado("conferindo", "Conferindo integridade (SHA-256) e variante antes de gravar…");
    // Confere assinatura antes de gravar qualquer arquivo
    if (baixados["client/main.js"].indexOf("CARROSSEL") < 0 ||
        baixados["host/hostscript.jsx"].indexOf("CARROSSEL_criar") < 0 ||
        baixados["CSXS/manifest.xml"].indexOf("com.andreferreira.carrosselae") < 0) {
      encerrar();
      st.textContent = "Arquivos baixados nao conferem. Nada foi alterado.";
      return;
    }
    // Hash antes de qualquer gravacao: download adulterado/corrompido ou
    // version.json sem sha256 nao toca na instalacao atual.
    var erroHash = caHashConfere(info, baixados, arquivos);
    if (erroHash) {
      registrar("update-erro", "integridade: " + erroHash);
      encerrar();
      st.textContent = "Atualizacao recusada: conferencia de integridade falhou (" +
        erroHash + "). Nada foi alterado.";
      return;
    }
    // FURO CORRIGIDO (0.52): o canal serve painel/ da variante oficial.
    // O hash acima conferiu os bytes baixados; agora a identidade da
    // variante INSTALADA e reaplicada (VARIANTE, bundle/menu, rotulo)
    // antes de gravar, senao TESTE/BETATESTER virariam oficial e o
    // trial de 90 dias cairia. Sem marcador, recusa sem tocar em nada.
    // A leitura de volta abaixo confere os bytes ja preservados.
    var preservado = DOM.preservarVariante(baixados, VARIANTE);
    if (!preservado.ok) {
      registrar("update-erro", "variante nao preservada: " + preservado.code);
      encerrar();
      st.textContent = "Atualizacao recusada: nao confirmei a variante (" +
        VARIANTE + ") nos arquivos baixados. Nada foi alterado.";
      return;
    }
    baixados = preservado.arquivos;
    var os = nodeRequire("os"), path = nodeRequire("path");
    if (!os || !path) { encerrar(); st.textContent = "Atualizacao automatica indisponivel neste painel."; return; }
    var carimbo = String(Date.now());
    // Staging e backup FORA das pastas CEP/extensions: copia dentro de
    // extensions continua sendo plugin carregavel pelo host.
    var staging = path.join(os.tmpdir(), "orbe-update-" + VARIANTE + "-" + carimbo);
    // Backup proprio da variante: desinstalar uma nao apaga o da outra.
    var baseBackup = process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "ORBE", "backups-" + VARIANTE)
      : path.join(os.homedir(), ".orbe", "backups-" + VARIANTE);
    var backup = path.join(baseBackup, carimbo);
    // %TEMP%/backup validados: staging tem de estar sob o tmp do sistema e
    // nenhum dos dois pode cair dentro de CEP/extensions.
    var tmpReal = path.resolve(os.tmpdir());
    if (path.resolve(staging).indexOf(tmpReal + path.sep) !== 0 ||
        !caForaDeExtensions(staging) || !caForaDeExtensions(backup)) {
      registrar("update-erro", "staging/backup fora do lugar seguro");
      encerrar();
      st.textContent = "Atualizacao recusada: pasta temporaria/backup insegura. Nada foi alterado.";
      return;
    }
    function garantirPasta(dir) { fs.mkdirSync(dir, { recursive: true }); }
    // Rollback nao engole erro: restaura e RELÊ o disco comparando com
    // o backup; o que nao conferir volta nomeado p/ mensagem final.
    function restaurarBackup() {
      var falhas = [];
      arquivos.forEach(function (rel) {
        var copia = path.join(backup, rel);
        var dest = path.join(extPath, rel);
        try {
          if (fs.existsSync(copia)) {
            garantirPasta(path.dirname(dest));
            fs.copyFileSync(copia, dest);
            if (caSha256(fs.readFileSync(dest)) !==
                caSha256(fs.readFileSync(copia))) falhas.push(rel);
          } else if (fs.existsSync(dest)) {
            fs.unlinkSync(dest);
            if (fs.existsSync(dest)) falhas.push(rel);
          }
          var tmp = dest + ".novo-" + carimbo;
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch (eRb) { falhas.push(rel); }
      });
      return falhas;
    }
    function caApagar(alvo) {
      // Sem fs.rmSync (Node antigo do CEP): recursivo sem seguir symlink.
      try {
        if (fs.rmSync) { fs.rmSync(alvo, { recursive: true, force: true }); return; }
      } catch (eRm) {}
      try {
        var st = fs.lstatSync(alvo);
        if (st.isDirectory() && !st.isSymbolicLink()) {
          fs.readdirSync(alvo).forEach(function (nome) {
            caApagar(path.join(alvo, nome));
          });
          fs.rmdirSync(alvo);
        } else fs.unlinkSync(alvo);
      } catch (eAp) {}
    }
    function podarBackups() {
      // Mantem os 3 backups mais novos desta variante; resto sai.
      try {
        var nomes = fs.readdirSync(baseBackup).filter(function (nome) {
          return /^\d{10,}$/.test(nome);
        }).sort().reverse();
        nomes.slice(3).forEach(function (nome) {
          var alvo = path.join(baseBackup, nome);
          if (path.resolve(alvo).indexOf(path.resolve(baseBackup) + path.sep) === 0) {
            caApagar(alvo);
          }
        });
      } catch (ePoda) {}
    }
    function limparStaging() {
      try {
        if (path.basename(staging).indexOf("orbe-update-") === 0) {
          caApagar(staging);
        }
      } catch (eLimpa) {}
    }
    try {
      // 1) grava tudo no staging e le de volta conferindo
      arquivos.forEach(function (rel) {
        var dest = path.join(staging, rel);
        garantirPasta(path.dirname(dest));
        if (caEhBinario(rel)) fs.writeFileSync(dest, baixados[rel]);
        else fs.writeFileSync(dest, baixados[rel], "utf8");
        if (caSha256(fs.readFileSync(dest)) !== caSha256(baixados[rel])) {
          throw new Error("conferencia falhou em " + rel);
        }
      });
      // 2) backup da versao atual fora de extensions
      arquivos.forEach(function (rel) {
        var atual = path.join(extPath, rel);
        if (fs.existsSync(atual)) {
          var copia = path.join(backup, rel);
          garantirPasta(path.dirname(copia));
          fs.copyFileSync(atual, copia);
        }
      });
      // 3) troca: renomeia staging por cima, arquivo a arquivo; se falhar
      //    no meio, restaura o backup inteiro (rollback).
      try {
        arquivos.forEach(function (rel) {
          var dest = path.join(extPath, rel);
          garantirPasta(path.dirname(dest));
          var tmp = dest + ".novo-" + carimbo;
          fs.copyFileSync(path.join(staging, rel), tmp);
          fs.renameSync(tmp, dest);
          // Leitura de volta: o que ficou no disco tem de ser o baixado.
          if (caSha256(fs.readFileSync(dest)) !== caSha256(baixados[rel])) {
            throw new Error("leitura de volta nao confere: " + rel);
          }
        });
      } catch (eTroca) {
        var falhasRb = restaurarBackup();
        throw new Error(eTroca.message + (falhasRb.length
          ? "; rollback NAO conferiu no disco em: " + falhasRb.join(", ") +
            " (backup guardado em " + backup + ")"
          : "; versao anterior restaurada e conferida no disco"));
      }
      // Sucesso SO com a versao conferida no disco (manifest + main.js):
      // divergiu, o catch abaixo restaura o backup (rollback).
      caSetEstado("gravando", "Gravado; conferindo a versao no disco…");
      var manDisco = fs.readFileSync(path.join(extPath, "CSXS/manifest.xml"), "utf8");
      var mainDisco = fs.readFileSync(path.join(extPath, "client/main.js"), "utf8");
      var mMan = manDisco.match(/ExtensionBundleVersion="([\d.]+)"/);
      var mMain = mainDisco.match(/var CA_VERSION = "([\d.]+)";/);
      if (!mMan || mMan[1] !== String(info.version) ||
          !mMain || mMain[1] !== String(info.version)) {
        var falhasRb2 = restaurarBackup();
        throw new Error("versao no disco nao confere (manifest " +
          (mMan ? mMan[1] : "?") + ", painel " + (mMain ? mMain[1] : "?") +
          ", esperada " + info.version + ")" + (falhasRb2.length
            ? "; rollback NAO conferiu no disco em: " + falhasRb2.join(", ") +
              " (backup guardado em " + backup + ")"
            : "; versao anterior restaurada e conferida no disco"));
      }
      try { localStorage.setItem(PENDING_KEY, info.version); } catch (eP) {}
      registrar("update", "instalada " + info.version + " variante " + VARIANTE +
                " preservada, sha256 ok, backup fora de extensions");
      podarBackups();
      caSetEstado("concluida-aguardando-reiniciar", "atualização concluída — reinicie");
      status("atualização concluída — reinicie", "ok");
    } catch (e) {
      registrar("update-erro", String(e.message || e).slice(0, 160));
      var msgFalha = String(e.message || e);
      caSetEstado("falhou", "Nao consegui gravar a atualizacao (" + msgFalha + ")" +
        (/rollback NAO conferiu/.test(msgFalha)
          ? ". Confira o backup nomeado acima antes de usar o painel."
          : /restaurada e conferida/.test(msgFalha)
            ? "."
            : ". A versao anterior foi mantida."));
    }
    limparStaging();
    encerrar();
  }
  proximo();
}
function caCheckUpdate(manual) {
  caAvisoReiniciarPendente();
  if (manual) caSetEstado("verificando", "Verificando atualizacoes…");
  caFetch(caUpdateUrl() + "?t=" + Date.now(), 12000)
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return caLerLimitado(r, 256 * 1024, false);
    })
    .then(function (txt) { return JSON.parse(txt); })
    .then(function (info) {
      var pend = null;
      try { pend = lerStorage(PENDING_KEY, "carrossel_pending_update"); } catch (e) {}
      if (pend && !caNewer(pend, CA_VERSION)) {
        try { localStorage.removeItem(PENDING_KEY); localStorage.removeItem("carrossel_pending_update"); } catch (e2) {}
        pend = null;
        if (!manual) status("PixelOrbit atualizado para a " + CA_DISPLAY + ".", "ok");
      }
      if (info && info.version && caNewer(info.version, CA_VERSION) &&
          !DOM.varianteCanalCompativel(info, VARIANTE)) {
        registrar("update-erro", "canal de outra variante nao oferecido (" + VARIANTE + ")");
        if (manual) status("A versao do canal e de outra variante do PixelOrbit; " +
          "sua variante (" + VARIANTE + ") nao foi alterada.", "erro",
          "UPDATE_VARIANTE_DIVERGENTE");
      } else if (info && info.version && caNewer(info.version, CA_VERSION)) {
        $("updateTopTitle").textContent = "PixelOrbit " +
          (info.name || ("v" + info.version)) + " disponível — você está na " + CA_DISPLAY;
        $("updateTopNotes").textContent = info.notes || "";
        renderChangelog(info.changelog || (info.notes ? [info.notes] : []),
                        info.name || ("v" + info.version));
        $("updateTop").style.display = "block";
        // Aviso de reiniciar pode ter escondido o botao: versao nova
        // de verdade mostra ele de volta.
        $("btnUpdateNow").style.display = "";
        $("btnUpdateTopClose").onclick = function () { $("updateTop").style.display = "none"; };
        var confirmouFechar = false;
        $("btnUpdateNow").onclick = function () {
          if (!confirmouFechar) {
            confirmouFechar = true;
            $("updateTopStatus").textContent =
              "Antes de atualizar, feche o After Effects (o painel esta aberto agora). " +
              "Clique em Atualizar agora de novo para continuar — ao terminar, reinicie o programa.";
            return;
          }
          caAutoUpdate(info);
        };
        if (pend === info.version) {
          $("updateTopStatus").textContent =
            "Atualização já instalada. FECHE e REINICIE o After Effects para ela entrar.";
        }
      } else if (manual) {
        status("Você já está na versão mais recente do canal " +
          DOM.CANAIS[DOM.canalAtual(canalBetaAtivo())].rotulo +
          " (" + CA_DISPLAY + ").", "ok");
      }
    })
    .catch(function () {
      caSetEstado("falhou-verificacao", "Nao consegui conferir atualizacoes agora (sem internet ou canal fora do ar). Nada foi alterado; tente de novo.");
      if (manual) status("Não consegui conferir atualizações agora. Confira a internet e tente de novo — nada foi alterado.", "erro", "UPDATE_SEM_CANAL");
    });
}


var abaAtual = "criar";
function mostrarAba(nome) {
  abaAtual = nome;
  Array.prototype.forEach.call(document.querySelectorAll("#abas button"), function (b) {
    b.className = b.dataset.aba === nome ? "ativa" : "";
    if (b.setAttribute) b.setAttribute("aria-selected", b.dataset.aba === nome ? "true" : "false");
  });
  Array.prototype.forEach.call(document.querySelectorAll("section[data-aba]"), function (sec) {
    sec.className = sec.className.replace(/\s*visivel/g, "") + (sec.dataset.aba === nome ? " visivel" : "");
  });
  window.scrollTo(0, 0);
  if (nome === "criar") acordarStage();
}


function hostAtual() {
  try { return cs.getHostEnvironment().appName; } catch (e) { return "AEFT"; }
}
function enviarCorrecao() {
  var tipo = $("corrTipo").value;
  var texto = $("corrTexto").value.trim();
  if (!texto) { status("Escreve o problema ou a sugestao antes de enviar.", "erro"); return; }
  var titulo = "[PixelOrbit " + CA_DISPLAY + "] " + (tipo === "problema" ? "Problema" : "Sugestao") +
    " - " + texto.split("\n")[0].slice(0, 70);
  var corpo = texto + "\n\n---\nPixelOrbit " + CA_DISPLAY +
    " | After Effects" +
    " | Modo: " + $("modo").value +
    ($("corrNome").value.trim() ? " | De: " + $("corrNome").value.trim() : "");
  // Diagnostico so entra com consentimento explicito (caixa marcada).
  if ($("optIncluirDiagnostico") && $("optIncluirDiagnostico").checked) {
    corpo += "\n\nDiagnostico (autorizado pelo usuario):\n" + montarDiagnostico();
  }
  // Sem token guardado no painel (0.62): o relatorio sai copiado e a
  // pessoa cola onde quiser. Nada e enviado automaticamente.
  var area = document.createElement("textarea");
  area.value = titulo + "\n\n" + corpo;
  document.body.appendChild(area); area.select();
  try { document.execCommand("copy"); } catch (e) {}
  document.body.removeChild(area);
  status("Relatorio copiado. Cole e envie pra gente.", "ok");
}


// ---------- Entrada de midia: arrastar/soltar E botao Buscar ----------
// Os dois caminhos levam ao mesmo estado de cards (aplicarMidias).
function urlArquivo(caminho) {
  var p = String(caminho || "").replace(/\\/g, "/");
  if (/^[a-zA-Z]:\//.test(p)) p = "/" + p;
  return "file://" + p.split("/").map(encodeURIComponent).join("/");
}
function arquivosDoDrop(ev) {
  var lista = [];
  var dt = ev && ev.dataTransfer;
  if (!dt) return lista;
  if (dt.files && dt.files.length) {
    for (var i = 0; i < dt.files.length; i++) {
      var f = dt.files[i];
      lista.push({ path: DOM.normalizarCaminhoMidia(f.path || ""),
                   name: f.name || "", size: f.size });
    }
    if (lista.some(function (a) { return a.path; })) return lista;
    lista = []; // sem caminho no File: tenta o uri-list abaixo
  }
  try {
    var uri = dt.getData("text/uri-list") || "";
    uri.split(/\r?\n/).forEach(function (linha) {
      linha = linha.trim();
      if (linha.indexOf("file://") === 0) {
        var p = decodeURIComponent(linha.replace(/^file:\/\//, ""));
        if (/^\/[a-zA-Z]:\//.test(p)) p = p.slice(1);
        lista.push({ path: p, name: nomeArquivo(p) });
      }
    });
  } catch (eUri) {}
  return lista;
}
function buscarMidias(indiceAlvo, modoConjunto) {
  chamarHost("CARROSSEL_escolherMidias", {}, function (out) {
    if (out.ok && out.caminhos && out.caminhos.length) {
      var r = aplicarMidias(out.caminhos, indiceAlvo, modoConjunto);
      renderSlides(); salvar();
      avisarAplicacao(r, "selecionadas");
    } else if (!out.cancelado) {
      status(out.message || "Não consegui abrir o seletor de arquivos.", "erro");
    }
  });
}
function ligarEntradaMidia() {
  var zona = $("dropMidia");
  function marcar(el, ligado) { if (el && el.classList) el.classList[ligado ? "add" : "remove"]("sobre"); }
  // Sem isto, soltar arquivo fora da zona navega o painel pro arquivo.
  ["dragover", "drop"].forEach(function (nome) {
    document.addEventListener(nome, function (ev) { ev.preventDefault(); });
  });
  if (zona) {
    zona.addEventListener("dragover", function (ev) { ev.preventDefault(); marcar(zona, true); });
    zona.addEventListener("dragleave", function () { marcar(zona, false); });
    zona.addEventListener("keydown", function (ev) {
      if (ev.target === zona && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        buscarMidias(0, true);
      }
    });
    zona.addEventListener("drop", function (ev) {
      ev.preventDefault(); marcar(zona, false);
      var r = aplicarMidias(arquivosDoDrop(ev), 0, true);
      renderSlides(); salvar();
      avisarAplicacao(r, "arrastadas");
    });
  }
  ligar("btnBuscarMidias", "click", function () { buscarMidias(0, true); });
  ["videoDuracao", "optAudioVideo"].forEach(function (id) { ligar(id, "change", salvar); });
  var box = $("slides");
  if (!box) return;
  var arrastandoCard = -1;
  box.addEventListener("dragstart", function (ev) {
    var h = ev.target && ev.target.closest ? ev.target.closest("[data-arrastar]") : null;
    if (!h) return;
    arrastandoCard = +h.dataset.arrastar;
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = "move";
      try { ev.dataTransfer.setData("text/plain", "orbe-card:" + arrastandoCard); } catch (eDt) {}
    }
  });
  box.addEventListener("dragover", function (ev) {
    var slide = ev.target && ev.target.closest ? ev.target.closest(".slide") : null;
    if (!slide) return;
    ev.preventDefault();
    Array.prototype.forEach.call(box.querySelectorAll(".slide"), function (s) { marcar(s, s === slide); });
  });
  box.addEventListener("dragleave", function () {
    Array.prototype.forEach.call(box.querySelectorAll(".slide"), function (s) { marcar(s, false); });
  });
  box.addEventListener("drop", function (ev) {
    var slide = ev.target && ev.target.closest ? ev.target.closest(".slide") : null;
    Array.prototype.forEach.call(box.querySelectorAll(".slide"), function (s) { marcar(s, false); });
    if (!slide) return;
    ev.preventDefault();
    var alvo = +slide.dataset.i;
    var arquivos = arquivosDoDrop(ev);
    if (arquivos.length) {
      var r = aplicarMidias(arquivos, alvo, false);
      renderSlides(); salvar();
      avisarAplicacao(r, "arrastadas");
    } else if (arrastandoCard >= 0 && reordenarCard(arrastandoCard, alvo)) {
      renderSlides(); salvar();
      status("Card movido para a posição " + (alvo + 1) + " de " + slides.length + ".", "ok");
    }
    arrastandoCard = -1;
  });
}

// Init isolado por secao: elemento ausente ou erro numa secao nunca mata
// as outras; o erro vira mensagem no painel (bug Alpha 0.46: btnCriarTexto
// inexistente derrubava o init inteiro e o fluxo ficava inacessivel).
function secaoInit(nome, fn) {
  try { fn(); }
  catch (e) {
    registrar("init-erro", nome + ": " + String(e && e.message || e).slice(0, 160));
    status("Uma parte do painel nao carregou (" + nome + "). O resto funciona; " +
           "copie o diagnostico na aba Atualizacoes se persistir.", "erro");
  }
}
function ligar(id, evento, fn) {
  var el = $(id);
  if (!el) { registrar("init-sem-elemento", id); return null; }
  el.addEventListener(evento, fn);
  return el;
}
function init() {
  registrar("abrir", VARIANTE + " " + CA_DISPLAY);
  secaoInit("estilos e slides", function () {
    var sel = $("estilo");
    Object.keys(ESTILOS).forEach(function (k) {
      var o = document.createElement("option"); o.value = k; o.textContent = ESTILOS[k].nome; sel.appendChild(o);
    });
    sel.value = "apple-escuro";
    try {
      if (!lerStorage(VISUAL_KEY, "orbe_visual_v5")) {
        localStorage.setItem(VISUAL_KEY, "1");
        sel.value = "apple-escuro";
        if (slides.some(function (sl) { return /SEU PRODUTO|COMEÇA AQUI/i.test(sl.headline + sl.kicker); })) {
          slides = [1,2,3,4,5].map(function (i) { return novoSlide({ headline: "Foto " + i }); });
        }
      }
    } catch (eV) {}
    if (!restaurar()) {
      slides = [novoSlide(), novoSlide(), novoSlide(), novoSlide(), novoSlide()];
      aplicarEstilo(); renderSlides();
    }
    sel.addEventListener("change", aplicarEstilo);
    ["corFundo", "corTexto", "corDestaque"].forEach(function (id) {
      ligar(id, "input", function () {
        renderPreviewDebounced(); salvarDebounced(); desenharStageEstatico();
      });
    });
    ["titulo", "modo", "formato", "duracao", "animacao", "handle", "fonte",
     "orientacao", "caminhoForma", "cardFormato", "giro", "material", "render3d",
     "fonteItens"].forEach(function (id) {
      ligar(id, "change", function () { salvarDebounced(); desenharStageEstatico(); });
    });
    ["optTextos", "optMoldura", "optContador", "optProgresso", "optArrasta",
     "optLoop", "optVerso", "optNulls", "optAlinhar", "optPremium", "optSombra",
     "optReflexo", "optDof", "optMotionBlur", "optEspessura", "optCameraViva",
     "optGrao"].forEach(function (id) {
      ligar(id, "change", function () { salvarDebounced(); desenharStageEstatico(); });
    });
  });
  secaoInit("entrada de midia", ligarEntradaMidia);
  secaoInit("cards", function () {
    ligar("btnAdd", "click", function () {
      if (slides.length >= MAX_CARDS) { status("Máximo de " + MAX_CARDS + " cards nesta versão.", "erro"); return; }
      slides.push(novoSlide()); renderSlides(); salvar();
    });
    ligar("btnExemplo", "click", exemplo);
    ligar("slides", "input", function (ev) {
      var box = ev.target.closest(".slide"); if (!box) return;
      slides[+box.dataset.i][ev.target.dataset.campo] = ev.target.value;
      renderPreviewDebounced(); salvarDebounced(); desenharStageEstatico();
    });
    ligar("slides", "click", function (ev) {
      var btn = ev.target.closest("button[data-acao]"); if (!btn) return;
      var i = +btn.closest(".slide").dataset.i, acao = btn.dataset.acao;
      if (acao === "remover") { if (slides.length > 2) slides.splice(i, 1); else status("O carrossel precisa de pelo menos 2 cards.", "erro"); }
      if (acao === "duplicar") {
      if (slides.length >= MAX_CARDS) { status("Máximo de " + MAX_CARDS + " cards nesta versão.", "erro"); return; }
      slides.splice(i + 1, 0, novoSlide(slides[i]));
    }
      if (acao === "cima" && i > 0) { var t = slides[i - 1]; slides[i - 1] = slides[i]; slides[i] = t; }
      if (acao === "baixo" && i < slides.length - 1) { var t2 = slides[i + 1]; slides[i + 1] = slides[i]; slides[i] = t2; }
      if (acao === "buscar") { buscarMidias(i, false); return; }
      renderSlides(); salvar();
    });
  });
  secaoInit("criar", function () {
    ligar("btnCriar", "click", function () {
      if (trialExpirado()) { aplicarTrial(); status("Periodo de teste encerrado.", "erro"); return; }
      var p = coletar();
      // Card vazio nao vira "Foto 1..5" inventado (e o operacaoId ja
      // foi calculado sobre o conteudo real): falta card, avisa.
      var minimo = DOM.minimoCards(p.modo);
      if (p.fonteItens !== "selecionadas" && p.slides.length < minimo) {
        status("Este modo precisa de pelo menos " + minimo + " cards" +
          (minimo === 3 ? " (anel com 2 nao fecha)" : "") + "; voce tem " +
          p.slides.length + " preenchido(s). Arraste midias ou use o Exemplo na aba Cards.",
          "erro", "SEM_CARDS"); return;
      }
      if (p.fonteItens === "selecionadas" && stage.selecaoTotal > 0 &&
          stage.selecaoTotal < minimo) {
        status("Selecione pelo menos " + minimo + " camadas na comp ativa" +
          (minimo === 3 ? " (anel com 2 nao fecha)" : "") + ".",
          "erro", "SEM_SELECAO"); return;
      }
      status("Criando no After Effects…");
      $("btnCriar").disabled = true;
      chamarHost("CARROSSEL_criar", p, function (out) {
        $("btnCriar").disabled = trialExpirado();
        if (out.ok) {
          ultimoResultado = out;
          $("btnRender").disabled = false;
          // Atualizar midias so onde ha comps Midia (painel, nao
          // selecionadas/texto): botao nao promete o que nao existe.
          $("btnAtualizar").disabled = out.temMidiasAtualizaveis === false;
          $("btnAtualizar").title = out.temMidiasAtualizaveis === false
            ? "Este carrossel nao tem comps de midia p/ atualizar (selecionadas/texto)"
            : "Troque as imagens e clique para atualizar os cards criados";
          $("btnPreview").disabled = false;
          if ($("btnRemover")) $("btnRemover").disabled = false;
          preencherCompsPreview(out);
          status(out.message, "ok");
          mostrarAba("finalizar");
          gerarPreview(false);
        } else status(out.message, "erro", out.code);
      });
    });
    ligar("btnCriarTexto", "click", function () {
      if (trialExpirado()) { aplicarTrial(); status("Periodo de teste encerrado.", "erro"); return; }
      var campo = $("textoPalavras");
      var palavras = (campo ? campo.value : "").split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
      if (palavras.length < 3) { status("Escreve pelo menos 3 palavras, uma por linha.", "erro"); return; }
      if (palavras.length > MAX_CARDS) {
        status("Maximo de " + MAX_CARDS + " palavras (cards) nesta versao: " +
               (palavras.length - MAX_CARDS) + " ficaram de fora.", "erro");
        palavras = palavras.slice(0, MAX_CARDS);
      }
      var p = coletar(); p.modo = "textcarousel"; p.fonteItens = "painel";
      // A palavra e o card: "Textos nos cards" desligado (p/ foto) nao
      // pode apagar o anel de texto. Id recalculado apos trocar
      // modo/slides, senao palavras novas reusavam o carrossel antigo.
      p.opcoes = p.opcoes || {}; p.opcoes.textos = true;
      p.slides = palavras.map(function (w) { return { headline: w, kicker: "", sub: "", tag: "", imagem: "" }; });
      p.operacaoId = DOM.operacaoId(p);
      status("Criando carrossel de texto…");
      var btnTexto = $("btnCriarTexto");
      if (btnTexto) btnTexto.disabled = true;
      chamarHost("CARROSSEL_criar", p, function (out) {
        if (btnTexto) btnTexto.disabled = trialExpirado();
        status(out.message, out.ok ? "ok" : "erro", out.code);
        if (out.ok) {
          ultimoResultado = out;
          $("btnRender").disabled = false;
          $("btnAtualizar").disabled = true;
          $("btnPreview").disabled = false;
          if ($("btnRemover")) $("btnRemover").disabled = false;
          preencherCompsPreview(out);
          mostrarAba("finalizar");
          gerarPreview(false);
        }
      });
    });
    ligar("btnExportar3D", "click", function () { chamarHost("CARROSSEL_exportar3D", {}, function (out) { status(out.ok ? ("Ponte 3D exportada: " + out.camadas + " camadas.") : out.message, out.ok ? "ok" : "erro", out.code); }); });
    ligar("btnRender", "click", function () {
      if (!ultimoResultado) return;
      status("Escolha a pasta de saída no After Effects…");
      chamarHost("CARROSSEL_render", { comps: ultimoResultado.renderComps || [], operacaoId: ultimoResultado.operacaoId || "", pasta: ultimoResultado.pasta || "" }, function (out) {
        status(out.message, out.ok ? "ok" : "erro", out.code);
      });
    });
    ligar("btnRemover", "click", function () {
      if (!ultimoResultado) return;
      status("Removendo o carrossel criado…");
      chamarHost("CARROSSEL_remover", {
        pasta: ultimoResultado.pasta,
        operacaoId: ultimoResultado.operacaoId || ""
      }, function (out) {
        status(out.message, out.ok ? "ok" : "erro", out.code);
        if (out.ok) {
          ultimoResultado = null;
          pvCache.limpar(); pv.frames = []; pvParar();
          $("btnRender").disabled = true;
          $("btnAtualizar").disabled = true;
          $("btnPreview").disabled = true;
          $("btnRemover").disabled = true;
        }
      });
    });
    ligar("btnAtualizar", "click", function () {
      if (!ultimoResultado) return;
      var p = coletar();
      status("Atualizando mídias dos cards…");
      chamarHost("CARROSSEL_atualizarMidias", { pasta: ultimoResultado.pasta, operacaoId: ultimoResultado.operacaoId || "", slides: p.slides, midiaOpcoes: p.midiaOpcoes }, function (out) {
        status(out.message, out.ok ? "ok" : "erro", out.code);
      });
    });
  });
  secaoInit("preview", function () {
    ligar("btnPreview", "click", function () { gerarPreview(true); });
    ligar("pvComp", "change", function () { gerarPreview(false); });
    ligar("btnPvPlay", "click", function () { pv.tocando ? pvParar() : pvTocar(); });
    ligar("pvScrub", "input", function () { pvParar(); pvMostrar(parseInt($("pvScrub").value, 10)); });
    ligar("curvatura", "input", function () { $("curvOut").textContent = $("curvatura").value + "%"; salvarDebounced(); desenharStageEstatico(); });
    ligar("espacamento", "input", function () { $("espOut").textContent = $("espacamento").value + "%"; salvarDebounced(); });
    ligar("pausa", "input", function () { $("pausaOut").textContent = $("pausa").value + "%"; salvarDebounced(); desenharStageEstatico(); });
  });
  secaoInit("atualizacoes e diagnostico", function () {
    ligar("btnCheckUpdate", "click", function () { caCheckUpdate(true); });
    var chkBeta = $("optCanalBeta");
    if (chkBeta) chkBeta.checked = canalBetaAtivo();
    ligar("optCanalBeta", "change", function () {
      try { localStorage.setItem(CANAL_BETA_KEY, $("optCanalBeta").checked ? "1" : "0"); } catch (eB) {}
      renderChangelog();
      status($("optCanalBeta").checked
        ? "Canal beta ligado: você recebe versões de teste antes. Pode desligar quando quiser."
        : "Canal estável: só versões aprovadas.", "ok");
      caCheckUpdate(true);
    });
    renderChangelog();
    ligar("btnVerTour", "click", function () { mostrarOnboarding(true); });
    ligar("btnDiagnostico", "click", copiarDiagnostico);
    ligar("btnContato", "click", function () {
      abrirLinkExterno(LINK_CONTATO, "contato");
    });
    caCheckUpdate(false);
  });
  secaoInit("correcoes", function () {
    ligar("btnCorrecao", "click", enviarCorrecao);
  });
  secaoInit("presets", function () {
    atualizarListaPresets(0);
    ligar("btnPresetSalvar", "click", salvarPreset);
    ligar("btnPresetAplicar", "click", aplicarPreset);
    ligar("btnPresetExcluir", "click", excluirPreset);
    ligar("btnPresetExportar", "click", exportarPreset);
    ligar("btnPresetImportar", "click", importarPreset);
  });
  secaoInit("onboarding e modo leve", function () {
    ligar("btnOnbOk", "click", tourProximo);
    ligar("btnOnbVoltar", "click", tourVoltar);
    ligar("btnOnbPular", "click", tourPular);
    ligar("btnOnbFechar", "click", tourPular);
    ligar("btnOnbExemplo", "click", function () {
      exemplo();
      tourIrPara(tour.passo + 1);
    });
    ligar("btnOnbIdioma", "click", function () {
      tour.idioma = tour.idioma === "en" ? "pt" : "en";
      try { localStorage.setItem(ONBOARDING_IDIOMA_KEY, tour.idioma); } catch (eI) {}
      tour.passos = DOM.tourPassos(VARIANTE, tour.idioma);
      tourRender(false);
      var b = $("btnOnbIdioma");
      if (b && b.focus) b.focus();
    });
    // Esc/setas valem com o tour aberto mesmo sem foco na caixa dele
    // (antes so funcionava clicando dentro do tour). Setas nao roubam
    // quem esta digitando num campo.
    document.addEventListener("keydown", function (ev) {
      if (!tour.ativo) return;
      var alvo = ev.target;
      var digitando = alvo && (alvo.tagName === "INPUT" ||
        alvo.tagName === "TEXTAREA" || alvo.tagName === "SELECT" ||
        alvo.isContentEditable);
      if (ev.key === "Escape") { ev.preventDefault(); tourPular(); }
      else if (!digitando && ev.key === "ArrowRight") {
        ev.preventDefault(); tourProximo();
      } else if (!digitando && ev.key === "ArrowLeft") {
        ev.preventDefault(); tourVoltar();
      }
    });
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("resize", tourPosicionar);
      window.addEventListener("scroll", tourPosicionar, true);
    }
    mostrarOnboarding(false);
    var leveSalvo = null;
    try { leveSalvo = localStorage.getItem(MODO_LEVE_KEY); } catch (eL) {}
    var reduzMovimento = false;
    try {
      reduzMovimento = !!(window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (eR) {}
    aplicarModoLeve(leveSalvo === null ? reduzMovimento : leveSalvo === "1", false);
    ligar("optModoLeve", "change", function () {
      aplicarModoLeve($("optModoLeve").checked, true);
    });
  });
  secaoInit("abas e stage", function () {
    Array.prototype.forEach.call(document.querySelectorAll("#abas button"), function (b) {
      b.addEventListener("click", function () { mostrarAba(b.dataset.aba); });
    });
    mostrarAba("criar");
    montarGaleria();
    ligar("modo", "change", sincronizarGaleria);
    ligar("btnStagePlay", "click", function () {
      stage.tocando = !stage.tocando;
      if (stage.tocando) { stage.t0 = null; acordarStage(); }
      $("btnStagePlay").textContent = stage.tocando ? "Pausar" : "▶ Tocar";
    });
    if (document.addEventListener)
      document.addEventListener("visibilitychange", acordarStage);
    acordarStage();
    iniciarPollingSelecao();
  });
  secaoInit("trial e ping", function () {
    aplicarTrial();
    chamarHost("CARROSSEL_ping", {}, function (out) {
      hostRecursos = out.recursos || {};
      var el = $("hostStatus");
      if (!el) return;
      if (out.ok) {
        el.textContent = "AE " + out.versaoAE + (out.idioma ? " · " + out.idioma : "");
        el.className = "pill ok";
        if (hostRecursos.saveFrameToPng === false) {
          registrar("capability", "saveFrameToPng ausente");
        }
        var maior = parseInt(String(out.versaoAE || "0").split(".")[0], 10);
        if (maior && maior < 22) {
          status("Seu After Effects e anterior ao 2022: o PixelOrbit precisa do AE 2022 ou mais novo. " +
                 "Atualize o programa para criar carrosseis.", "erro");
          ["btnCriar", "btnCriarTexto"].forEach(function (id) {
            var b = $(id); if (b) b.disabled = true;
          });
        } else if (out.recursos && out.recursos.projetoAberto === false) {
          status("Abra ou crie um projeto no After Effects para usar o PixelOrbit.");
        }
      } else {
        el.textContent = "fora do AE";
        status("Não consegui falar com o After Effects. Abra o painel dentro do AE " +
               "(Janela > Extensões > PixelOrbit) e tente de novo.", "erro", out.code);
      }
    }, 15000);
  });
}
// ---------- Onboarding completo (0.53; restaurado na 0.61) ----------
// Tour guiado da primeira abertura: spotlight + coach mark NAO-modal
// (o painel continua clicavel por baixo; X/Pular sempre visiveis, Esc
// pula, Comecar no 1o passo). Passos/textos PT-EN puros no domain.js,
// na ordem real do fluxo. Estado por variante (ONBOARDING_KEY v3):
// abre na primeira abertura da instalacao nova E de quem vinha de
// versao antiga (flags v1/v2/"existente" e sessao/presets nao contam
// como visto); concluir/pular/X grava e nao repete. Rever fica em
// Atualizacoes > Ajuda > Ver o tour de novo.
var tour = { ativo: false, passo: 0, passos: [], idioma: "pt",
             forcado: false, retornoFoco: null };
function tourIdiomaInicial() {
  try {
    var salvo = localStorage.getItem(ONBOARDING_IDIOMA_KEY);
    if (salvo === "pt" || salvo === "en") return salvo;
  } catch (e) {}
  var loc = "";
  try { loc = hostInfo().idioma || ""; } catch (e2) {}
  if (!loc && typeof navigator !== "undefined") {
    loc = navigator.language || navigator.userLanguage || "";
  }
  return DOM.tourIdioma(loc);
}
function tourTextos() { return DOM.TOUR_TEXTOS[tour.idioma] || DOM.TOUR_TEXTOS.pt; }
function tourAlvoEl(passo) {
  if (!passo || !passo.alvo) return null;
  try {
    if (document.querySelector) return document.querySelector(passo.alvo);
  } catch (e) {}
  return null;
}
function tourMovimentoReduzido() {
  if (modoLeve) return true;
  try {
    return !!(window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (e) { return false; }
}
function tourPosicionar() {
  var box = $("onboarding"), spot = $("tourSpotlight");
  if (!box || !tour.ativo) return;
  var passo = tour.passos[tour.passo];
  var alvo = tourAlvoEl(passo);
  var r = null;
  try { if (alvo && alvo.getBoundingClientRect) r = alvo.getBoundingClientRect(); }
  catch (e) {}
  if (!r || !r.width || !r.height) {
    if (spot) spot.style.display = "none";
    return; // sem retangulo (mock/host estranho): coach card no lugar padrao
  }
  var vw = window.innerWidth || 480, vh = window.innerHeight || 720;
  var margem = 6;
  var sx = Math.max(2, r.left - margem), sy = Math.max(2, r.top - margem);
  var sw = Math.min(vw - sx - 2, r.width + margem * 2);
  var sh = Math.min(vh - sy - 2, r.height + margem * 2);
  if (spot) {
    spot.style.display = "block";
    spot.style.left = sx + "px"; spot.style.top = sy + "px";
    spot.style.width = sw + "px"; spot.style.height = sh + "px";
  }
  var trilho = vw <= 380 ? 68 : 76;
  var largura = box.offsetWidth || Math.min(374, vw - trilho - 22);
  var altura = box.offsetHeight || 210;
  var esquerda = Math.max(trilho + 8,
    Math.min(r.left, vw - largura - 8));
  var topo = r.bottom + 14;
  if (topo + altura > vh - 8) topo = r.top - altura - 14;
  topo = Math.max(8, Math.min(topo, vh - altura - 8));
  box.style.left = esquerda + "px";
  box.style.top = topo + "px";
  box.style.bottom = "auto";
}
function tourRender(focar) {
  var passo = tour.passos[tour.passo];
  var box = $("onboarding");
  if (!passo || !box) return;
  var t = tourTextos();
  mostrarAba(passo.aba);
  box.style.display = "block";
  $("onbTitulo").textContent = passo.titulo;
  $("onbTexto").textContent = passo.texto;
  $("onbDica").textContent = passo.dica || "";
  $("onbDica").style.display = passo.dica ? "block" : "none";
  $("onbProgresso").textContent = t.progresso
    .replace("{n}", String(tour.passo + 1))
    .replace("{total}", String(tour.passos.length));
  var fill = $("onbBarraFill");
  if (fill) fill.style.width =
    Math.round((tour.passo + 1) * 100 / tour.passos.length) + "%";
  $("btnOnbPular").textContent = t.pular;
  var btnFechar = $("btnOnbFechar");
  if (btnFechar && btnFechar.setAttribute)
    btnFechar.setAttribute("aria-label", t.fechar || t.pular);
  $("btnOnbVoltar").textContent = t.voltar;
  $("btnOnbVoltar").disabled = tour.passo === 0;
  $("btnOnbExemplo").textContent = t.exemplo;
  $("btnOnbExemplo").style.display = passo.acao === "exemplo" ? "" : "none";
  $("btnOnbOk").textContent = tour.passo === 0 ? t.comecar
    : (tour.passo === tour.passos.length - 1 ? t.concluir : t.proximo);
  var btnIdioma = $("btnOnbIdioma");
  btnIdioma.textContent = t.idioma;
  if (btnIdioma.setAttribute) btnIdioma.setAttribute("aria-label", t.idiomaRotulo);
  var alvo = tourAlvoEl(passo);
  if (alvo && alvo.scrollIntoView && passo.alvo !== "#btnCriar" &&
      passo.alvo !== "#maisAcoes") {
    try {
      alvo.scrollIntoView({ block: "center",
        behavior: tourMovimentoReduzido() ? "auto" : "smooth" });
    } catch (e) { try { alvo.scrollIntoView(); } catch (e2) {} }
  }
  tourPosicionar();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(tourPosicionar);
  }
  if (focar) {
    var btn = $("btnOnbOk");
    if (btn && btn.focus) btn.focus();
  }
}
function tourIrPara(indice, focar) {
  if (!tour.ativo) return;
  tour.passo = Math.max(0, Math.min(indice, tour.passos.length - 1));
  tourRender(focar !== false);
}
function tourProximo() {
  if (!tour.ativo) return;
  if (tour.passo >= tour.passos.length - 1) { fecharOnboarding("concluido"); return; }
  tourIrPara(tour.passo + 1);
}
function tourVoltar() { if (tour.ativo) tourIrPara(tour.passo - 1); }
function tourPular() { if (tour.ativo) fecharOnboarding("pulado"); }
function mostrarOnboarding(forcar) {
  var box = $("onboarding");
  if (!box) return false;
  if (!forcar) {
    var jaViu = null;
    try { jaViu = localStorage.getItem(ONBOARDING_KEY); } catch (e) {}
    // So concluir/pular/X desta geracao (v3) esconde. Qualquer outro
    // valor/ausencia = primeira abertura: mostra, sem gravar nada.
    if (jaViu === "concluido" || jaViu === "pulado") {
      box.style.display = "none"; return false;
    }
  }
  tour.idioma = tourIdiomaInicial();
  tour.passos = DOM.tourPassos(VARIANTE, tour.idioma);
  tour.passo = 0;
  tour.ativo = true;
  tour.forcado = !!forcar;
  try { tour.retornoFoco = document.activeElement || null; } catch (e3) {}
  registrar("onboarding", (forcar ? "rever " : "primeira-execucao ") +
            VARIANTE + " " + tour.idioma);
  tourRender(true);
  return true;
}
function fecharOnboarding(motivo) {
  var box = $("onboarding"), spot = $("tourSpotlight");
  var estavaAtivo = tour.ativo;
  var forcado = tour.forcado;
  tour.ativo = false;
  if (box) box.style.display = "none";
  if (spot) spot.style.display = "none";
  if (!estavaAtivo) return; // fechar sem tour aberto nao marca visto
  try {
    localStorage.setItem(ONBOARDING_KEY,
      motivo === "pulado" ? "pulado" : "concluido");
  } catch (e) {}
  registrar("onboarding", motivo || "concluido");
  mostrarAba("criar");
  status(tour.idioma === "en"
    ? "Ready: drag media in the Cards tab, check the preview and click Create carousel."
    : "Pronto: arraste as mídias na aba Cards, confira a prévia e clique em Criar carrossel.",
    "ok");
  var destino = forcado ? $("btnVerTour") : $("btnCriar");
  if (destino && destino.focus) destino.focus();
}
document.addEventListener("DOMContentLoaded", init);
