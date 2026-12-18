"use strict";
var cs = new CSInterface();
var ESTILOS = {
  "papel-editorial": { nome: "Papel editorial", fundo: "#f4efe6", texto: "#191713", destaque: "#e4572e" },
  "dark-cinema":     { nome: "Dark cinema",     fundo: "#101114", texto: "#f5f2ea", destaque: "#c8f542" },
  "neon-tech":       { nome: "Neon tech",       fundo: "#0b1020", texto: "#eef4ff", destaque: "#38e1ff" },
  "biblico":         { nome: "Bíblico clássico",fundo: "#f7f0dd", texto: "#3a2c18", destaque: "#b8862b" },
  "neo-brutalista":  { nome: "Neo-brutalista",  fundo: "#ffe94a", texto: "#111111", destaque: "#ff4d8d" },
  "minimal":         { nome: "Minimal premium", fundo: "#fafafa", texto: "#161616", destaque: "#6c5ce7" },
  "roxo-heroi":      { nome: "Roxo herói",      fundo: "#2a1454", texto: "#ffffff", destaque: "#ffcf3f" },
  "lima":            { nome: "Lima assinatura", fundo: "#eaffd0", texto: "#17240a", destaque: "#58b368" }
};
var slides = [];
var ultimoResultado = null;

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function novoSlide(d) {
  d = d || {};
  return { kicker: d.kicker || "", headline: d.headline || "", sub: d.sub || "", tag: d.tag || "", imagem: d.imagem || "" };
}
function status(msg, tipo) {
  var el = $("status");
  el.textContent = msg;
  el.className = "status" + (tipo ? " " + tipo : "");
}
function aplicarEstilo() {
  var e = ESTILOS[$("estilo").value];
  if (!e) return;
  $("corFundo").value = e.fundo; $("corTexto").value = e.texto; $("corDestaque").value = e.destaque;
  renderPreview(); salvar();
}
function renderPreview() {
  var f = $("corFundo").value, t = $("corTexto").value, d = $("corDestaque").value;
  $("qtdSlides").textContent = "(" + slides.length + ")";
  $("preview").innerHTML = slides.map(function (s, i) {
    return '<div class="pv" style="background:' + f + ';color:' + t + '">' +
      "<small>" + esc(s.kicker || (i + 1) + "/" + slides.length) + "</small>" +
      "<b>" + esc(s.headline || "Headline") + "</b>" +
      '<i style="color:' + d + '">' + esc(s.tag || (i < slides.length - 1 ? "arrasta →" : "salva aí")) + "</i></div>";
  }).join("");
}
function renderSlides() {
  $("slides").innerHTML = slides.map(function (s, i) {
    return '<div class="slide" data-i="' + i + '">' +
      '<div class="slide-head"><b>Card ' + (i + 1) + '</b><span class="sp"></span>' +
      '<button type="button" data-acao="cima" title="Subir">↑</button>' +
      '<button type="button" data-acao="baixo" title="Descer">↓</button>' +
      '<button type="button" data-acao="duplicar">Duplicar</button>' +
      '<button type="button" data-acao="remover">Remover</button></div>' +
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
  return {
    versao: "0.20.0",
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
    largura: parseInt(fmt[0], 10), altura: parseInt(fmt[1], 10),
    duracao: parseFloat($("duracao").value),
    animacao: $("animacao").value,
    giro: parseFloat($("giro").value),
    cardAspecto: parseFloat($("cardFormato").value),
    estilo: $("estilo").value,
    cores: { fundo: $("corFundo").value, texto: $("corTexto").value, destaque: $("corDestaque").value },
    handle: $("handle").value.trim(),
    fonte: $("fonte").value,
    opcoes: {
      contador: $("optContador").checked, textos: $("optTextos").checked, progresso: $("optProgresso").checked,
      arrasta: $("optArrasta").checked, loop: $("optLoop").checked, verso: $("optVerso").checked,
      nulls: $("optNulls").checked, alinharCentro: $("optAlinhar").checked,
      textos: $("optTextos").checked, moldura: $("optMoldura").checked
    },
    premium: {
      ativo: $("optPremium").checked, material: $("material").value,
      render3d: $("render3d").value, curvatura: parseFloat($("curvatura").value) || 0,
      sombra: $("optSombra").checked, reflexo: $("optReflexo").checked,
      dof: $("optDof").checked, motionBlur: $("optMotionBlur").checked,
      espessura: $("optEspessura").checked, cameraViva: $("optCameraViva").checked,
      grao: $("optGrao").checked, entrada: true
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
      return slides.filter(function (s) { return s.headline.trim() || s.imagem.trim(); });
    })()
  };
}
function chamarHost(fn, payload, cb) {
  var script = fn + '(decodeURIComponent("' + encodeURIComponent(JSON.stringify(payload || {})) + '"))';
  cs.evalScript(script, function (res) {
    var out;
    try { out = JSON.parse(res); } catch (e) { out = { ok: false, message: String(res || "Sem resposta do After Effects.") }; }
    cb(out);
  });
}
function salvar() {
  try {
    localStorage.setItem("carrosselAE", JSON.stringify({
      titulo: $("titulo").value, modo: $("modo").value,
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
    espacamento: parseFloat($("espacamento").value) / 100, formato: $("formato").value,
      duracao: $("duracao").value, animacao: $("animacao").value, estilo: $("estilo").value,
      handle: $("handle").value, fonte: $("fonte").value, slides: slides
    }));
  } catch (e) {}
}
function restaurar() {
  try {
    var d = JSON.parse(localStorage.getItem("carrosselAE") || "null");
    if (!d) return false;
    $("titulo").value = d.titulo || ""; $("modo").value = d.modo || "cilindro";
    $("formato").value = d.formato || "1080x1350"; $("duracao").value = d.duracao || "8";
    $("animacao").value = d.animacao || "continuo"; $("estilo").value = d.estilo || "dark-cinema";
    $("handle").value = d.handle || ""; $("fonte").value = d.fonte || "Arial-BoldMT";
    slides = (d.slides && d.slides.length ? d.slides : []).map(novoSlide);
    return slides.length > 0;
  } catch (e) { return false; }
}
function exemplo() {
  $("titulo").value = "Carrossel 3D de exemplo";
  slides = [
    novoSlide({ headline: "Foto 1" }), novoSlide({ headline: "Foto 2" }),
    novoSlide({ headline: "Foto 3" }), novoSlide({ headline: "Foto 4" }),
    novoSlide({ headline: "Foto 5" })
  ];
  renderSlides(); salvar();
  status("Exemplo preenchido. Troque textos/mídias e clique em criar.");
}

// ---------- Preview animado real (frames PNG da comp via saveFrameToPng) ----------
var pv = { frames: [], i: 0, tocando: false, timer: null, duracao: 0 };
function pvFs() {
  try { return (typeof require === "function") ? require("fs") : null; } catch (e) { return null; }
}
function pvMostrar(i) {
  if (!pv.frames.length) return;
  pv.i = ((i % pv.frames.length) + pv.frames.length) % pv.frames.length;
  var img = $("pvAnimImg");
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
  $("btnPvPlay").textContent = "⏸ Pausar";
  var passo = Math.max(40, pv.duracao * 1000 / pv.frames.length);
  pv.timer = setInterval(function () { pvMostrar(pv.i + 1); }, passo);
}
function gerarPreview() {
  if (!ultimoResultado || !ultimoResultado.renderComps || !ultimoResultado.renderComps.length) return;
  var fs = pvFs();
  if (!fs) { status("Preview animado precisa do Node do painel (reinstale a Alpha 0.3).", "erro"); return; }
  $("btnPreview").disabled = true;
  status("Renderizando frames do preview animado no After Effects…");
  chamarHost("CARROSSEL_preview", { comp: ultimoResultado.renderComps[0], frames: 24 }, function (out) {
    if (!out.ok) { $("btnPreview").disabled = false; status(out.message || "Falhou o preview.", "erro"); return; }
    pv.duracao = out.duracao || 8;
    var arquivos = out.arquivos || [], tentativas = 0;
    var espera = setInterval(function () {
      tentativas++;
      var prontos = arquivos.filter(function (a) {
        try { return fs.existsSync(a) && fs.statSync(a).size > 2000; } catch (e) { return false; }
      });
      status("Preview animado: " + prontos.length + "/" + arquivos.length + " frames…");
      if (prontos.length === arquivos.length || tentativas > 120) {
        clearInterval(espera);
        $("btnPreview").disabled = false;
        if (!prontos.length) { status("Os frames do preview não saíram. Confira se scripts podem escrever arquivos (Preferências > Scripting).", "erro"); return; }
        pv.frames = prontos.map(function (a) {
          return "data:image/png;base64," + fs.readFileSync(a).toString("base64");
        });
        $("pvScrub").max = pv.frames.length - 1;
        $("pvScrub").disabled = false;
        $("btnPvPlay").disabled = false;
        pvMostrar(0); pvTocar();
        status("Preview animado pronto (" + pv.frames.length + " frames reais da comp).", "ok");
      }
    }, 500);
  });
}

// ---------- Stage: previa animada ao vivo no painel (estilo PixelFlow) ----------
// Desenha o carrossel em canvas com textos/cores/material atuais, ANTES de
// criar qualquer coisa no AE. Galeria de modos com miniaturas animadas.
var MODOS_GALERIA = [
  ["cilindro", "Cilindro 3D"], ["hexagono", "Hexágono"], ["linear", "Linear Apple"],
  ["texto3d", "Texto 3D"], ["circular2d", "Circular 2D"], ["exponencial", "Exponencial"],
  ["caminho", "Caminho"], ["grade", "Grade"], ["slides", "Slides"]
];
var stage = { tocando: true, t0: null, ultimoMini: 0, imgs: {} };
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
  if (!s.imagem) return null;
  if (stage.imgs[s.imagem]) return stage.imgs[s.imagem];
  var fs = pvFs();
  if (!fs) return null;
  try {
    var ext = s.imagem.split(".").pop().toLowerCase();
    if (["png", "jpg", "jpeg", "webp", "gif"].indexOf(ext) < 0) return null;
    var img = new Image();
    img.src = "data:image/" + (ext === "jpg" ? "jpeg" : ext) + ";base64," + fs.readFileSync(s.imagem).toString("base64");
    stage.imgs[s.imagem] = img;
    return img;
  } catch (e) { return null; }
}
function desenharCard(ctx, s, i, n, x, y, w, h, cfg, prof, rotY) {
  var cor = cfg.destaque, mat = cfg.material;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  var squash = Math.max(0.18, Math.abs(Math.cos(rotY || 0)));
  ctx.scale(squash, 1);
  ctx.globalAlpha = 0.3 + 0.7 * prof;
  // espessura
  if (cfg.espessura) {
    ctx.fillStyle = rgba(misturar(cfg.fundo, cor, 0.35), 0.95);
    rr(ctx, -w / 2 + 7, -h / 2 + 8, w, h, w * 0.09); ctx.fill();
  }
  // corpo com degrade de material
  var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  var topo = mat === "metal" ? misturar(cfg.fundo, [255, 214, 120], 0.4)
           : mat === "vidro" ? misturar(cfg.fundo, [255, 255, 255], 0.22)
           : misturar(cfg.fundo, cor, 0.14);
  g.addColorStop(0, rgba(topo, mat === "vidro" ? 0.88 : 1));
  g.addColorStop(1, rgba(cfg.fundo, mat === "vidro" ? 0.92 : 1));
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, w * 0.09); ctx.fill();
  ctx.save(); rr(ctx, -w / 2, -h / 2, w, h, w * 0.09); ctx.clip();
  var img = imgDoSlide(s);
  if (img && img.complete && img.naturalWidth) {
    var esc = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    ctx.drawImage(img, -img.naturalWidth * esc / 2, -img.naturalHeight * esc / 2,
                  img.naturalWidth * esc, img.naturalHeight * esc);
    var sombra = ctx.createLinearGradient(0, 0, 0, h / 2);
    sombra.addColorStop(0, "rgba(0,0,0,0)"); sombra.addColorStop(1, "rgba(0,0,0,0.62)");
    ctx.fillStyle = sombra; ctx.fillRect(-w / 2, 0, w, h / 2);
  } else {
    ctx.fillStyle = rgba(cor, 0.16);
    ctx.beginPath(); ctx.arc(w * 0.34, -h * 0.3, w * 0.42, 0, 7); ctx.fill();
  }
  // gloss diagonal vidro/metal
  if (mat !== "fosco") {
    var gloss = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    gloss.addColorStop(0, "rgba(255,255,255," + (mat === "vidro" ? 0.34 : 0.22) + ")");
    gloss.addColorStop(0.45, "rgba(255,255,255,0)");
    ctx.fillStyle = gloss; ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
  ctx.strokeStyle = rgba(mat === "metal" ? [255, 214, 120] : cor, mat === "fosco" ? 0.5 : 0.9);
  ctx.lineWidth = 2.5;
  rr(ctx, -w / 2, -h / 2, w, h, w * 0.09); ctx.stroke();
  // textos (opcionais)
  if (cfg.textos === false) { ctx.restore(); return; }
  var margem = w * 0.09, corTxt = img ? [255, 255, 255] : cfg.texto;
  ctx.textAlign = "left";
  ctx.fillStyle = rgba(cor, 1);
  ctx.font = "800 " + Math.max(11, w * 0.11) + "px Arial";
  ctx.fillText(s.kicker ? s.kicker.toUpperCase().substr(0, 14) : ("0" + (i + 1)), -w / 2 + margem, -h / 2 + h * 0.16);
  ctx.fillStyle = rgba(corTxt, 1);
  var tam = Math.max(13, w * 0.115);
  ctx.font = "800 " + tam + "px Arial";
  var palavras = String(s.headline || "Headline").split(/\s+/), linhas = [], linha = "";
  palavras.forEach(function (p) {
    if ((linha + " " + p).trim().length > 13 && linha) { linhas.push(linha); linha = p; }
    else linha = (linha + " " + p).trim();
  });
  if (linha) linhas.push(linha);
  linhas.slice(0, 3).forEach(function (l, j) {
    ctx.fillText(l.toUpperCase(), -w / 2 + margem, h * 0.08 + j * tam * 1.18);
  });
  ctx.fillStyle = rgba(cor, 1);
  rr(ctx, -w / 2 + margem, h / 2 - h * 0.11, w * 0.2, Math.max(5, h * 0.022), 99); ctx.fill();
  if (cfg.contador) {
    ctx.textAlign = "right"; ctx.fillStyle = rgba(corTxt, 0.85);
    ctx.font = "700 " + Math.max(10, w * 0.07) + "px Arial";
    ctx.fillText((i + 1) + "/" + n, w / 2 - margem, -h / 2 + h * 0.12);
  }
  ctx.restore();
}
function fundoStage(ctx, W, H, cfg, t) {
  ctx.fillStyle = rgba(cfg.fundo, 1); ctx.fillRect(0, 0, W, H);
  var blobs = [[0.85, 0.1, cfg.destaque, 0.3], [0.1, 0.35, [120, 80, 255], 0.24],
               [0.9, 0.85, [255, 120, 60], 0.18], [0.12, 0.92, [56, 225, 255], 0.2]];
  blobs.forEach(function (b, i) {
    var x = W * b[0] + Math.sin(t * 0.4 + i * 2) * W * 0.02, y = H * b[1];
    var g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.55);
    g.addColorStop(0, rgba(b[2], b[3])); g.addColorStop(1, rgba(b[2], 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  });
  var vin = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  vin.addColorStop(0, "rgba(0,0,0,0)"); vin.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = vin; ctx.fillRect(0, 0, W, H);
}
function cfgStage() {
  return {
    fundo: hexRgb($("corFundo").value), texto: hexRgb($("corTexto").value),
    destaque: hexRgb($("corDestaque").value), material: $("material").value,
    espessura: $("optEspessura").checked, reflexo: $("optReflexo").checked,
    sombra: $("optSombra").checked, contador: $("optContador").checked, textos: $("optTextos").checked,
    curvatura: parseFloat($("curvatura").value) || 0,
    handle: $("handle").value.trim(),
    animacao: $("animacao").value, pausa: parseFloat($("pausa").value) / 100,
    duracao: parseFloat($("duracao").value) || 8,
    vertical: $("orientacao").value === "vertical",
    caminhoForma: $("caminhoForma").value,
    slides: slides.filter(function (s) { return s.headline.trim() || s.imagem.trim(); })
  };
}
function anguloAnimado(cfg, t, n) {
  var ciclo = (t % cfg.duracao) / cfg.duracao;
  if (cfg.animacao === "paradas" && n > 0) {
    var seg = ciclo * n, i = Math.floor(seg), f = seg - i;
    var avanco = f < cfg.pausa ? 0 : (function (u) {
      u = (u - cfg.pausa) / (1 - cfg.pausa);
      return 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.045 * (1 - u); // spring
    })(f);
    return (i + avanco) / n * Math.PI * 2;
  }
  return ciclo * Math.PI * 2;
}
function desenharCena(ctx, W, H, modo, t, cfg, mini) {
  var lista = cfg.slides.length >= 2 ? cfg.slides
    : [{ headline: "Foto 1" }, { headline: "Foto 2" }, { headline: "Foto 3" },
       { headline: "Foto 4" }, { headline: "Foto 5" }];
  var n = lista.length;
  fundoStage(ctx, W, H, cfg, t);
  if (cfg.handle && !mini) {
    ctx.textAlign = "center"; ctx.fillStyle = rgba(cfg.texto, 0.92);
    ctx.font = "700 " + H * 0.035 + "px Arial";
    ctx.fillText(cfg.handle, W / 2, H * 0.07);
  }
  var ang = anguloAnimado(cfg, t, n);
  var cardW = Math.min(W * 0.42, H * 0.4), cardH = cardW / 0.8;
  if (cardH > H * 0.68) { cardH = H * 0.68; cardW = cardH * 0.8; }
  var itens = [], i, a;
  if (modo === "slides") {
    var seg = (t % (cfg.duracao)) / cfg.duracao * n, idx = Math.floor(seg) % n, f = seg - Math.floor(seg);
    var entrada = Math.min(1, f / 0.22), sp = 1 - Math.pow(1 - entrada, 3) + Math.sin(entrada * Math.PI) * 0.05;
    var w = W * 0.62 * sp, h = w / 0.8;
    if (h > H * 0.8) { h = H * 0.8; w = h * 0.8; }
    desenharCard(ctx, lista[idx], idx, n, (W - w) / 2, (H - h) / 2 + (1 - entrada) * H * 0.08, w, h, cfg, 1, 0);
    ctx.fillStyle = rgba(cfg.destaque, 1);
    rr(ctx, W * 0.1, H - 14, W * 0.8 * ((idx + f) / n), 5, 99); ctx.fill();
    return;
  }
  if (modo === "grade") {
    var cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols);
    var margemG = Math.min(W, H) * 0.07, gap = Math.min(W, H) * 0.025;
    var cellW = (W - margemG * 2 - gap * (cols - 1)) / cols;
    var cellH = (H - margemG * 2 - gap * (rows - 1)) / rows;
    for (i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      var entradaG = Math.min(1, Math.max(0, (t % cfg.duracao - i * 0.12) / 0.7));
      var spG = 1 - Math.pow(1 - entradaG, 3);
      var gw = cellW * spG, gh = cellH * spG;
      var gx = margemG + col * (cellW + gap) + (cellW - gw) / 2;
      var gy = margemG + row * (cellH + gap) + (cellH - gh) / 2 + Math.sin(t * 1.4 + i * 0.7) * 4;
      desenharCard(ctx, lista[i], i, n, gx, gy, gw, gh, cfg, Math.max(0.2, entradaG), 0);
    }
    return;
  }
  for (i = 0; i < n; i++) {
    a = ang + i * Math.PI * 2 / n;
    var prof = (Math.cos(a) + 1) / 2, x, y, esc, rotY = 0, rotZ = 0;
    if (modo === "cilindro" || modo === "hexagono" || modo === "texto3d") {
      var raioX = W * (modo === "hexagono" ? 0.3 : 0.34), raioY = cfg.vertical ? H * 0.3 : H * 0.045;
      x = cfg.vertical ? W / 2 : W / 2 + Math.sin(a) * raioX;
      y = cfg.vertical ? H / 2 + Math.sin(a) * raioY : H * 0.47 + (1 - prof) * H * 0.03;
      esc = 0.55 + 0.5 * prof; rotY = a;
      if (modo === "texto3d") esc *= 0.92;
    } else if (modo === "linear" || modo === "exponencial") {
      var u = ((i / n + (t % cfg.duracao) / cfg.duracao) % 1 + 1) % 1;
      var dx = (u - 0.5) * W * 1.5;
      x = cfg.vertical ? W / 2 : W / 2 + dx;
      y = cfg.vertical ? H / 2 + (u - 0.5) * H * 1.4 : H * 0.47;
      prof = Math.max(0, 1 - Math.abs(u - 0.5) * 2);
      esc = modo === "exponencial" ? 0.35 + Math.pow(2.1, (u - 0.5)) * 0.55 : 0.62 + 0.45 * prof;
      rotY = (u - 0.5) * 0.9;
    } else if (modo === "circular2d") {
      x = W / 2 + Math.sin(a) * Math.min(W, H) * 0.33;
      y = H / 2 - Math.cos(a) * Math.min(W, H) * 0.33;
      esc = 0.62; rotZ = a; prof = 0.75;
    } else { // caminho
      var u2 = ((i / n + (t % cfg.duracao) / cfg.duracao) % 1 + 1) % 1;
      if (cfg.caminhoForma === "s") {
        x = -W * 0.1 + u2 * W * 1.2;
        y = H / 2 + Math.sin(u2 * Math.PI * 4) * H * 0.16;
        rotZ = Math.atan(Math.cos(u2 * Math.PI * 4) * 0.5);
        prof = Math.min(1, Math.min(u2, 1 - u2) * 8);
      } else if (cfg.caminhoForma === "quadrado") {
        var per = u2 * 4, lado = Math.floor(per), fr = per - lado, hw = W * 0.32, hh = H * 0.3;
        if (lado === 0) { x = W / 2 - hw + fr * 2 * hw; y = H / 2 - hh; }
        else if (lado === 1) { x = W / 2 + hw; y = H / 2 - hh + fr * 2 * hh; }
        else if (lado === 2) { x = W / 2 + hw - fr * 2 * hw; y = H / 2 + hh; }
        else { x = W / 2 - hw; y = H / 2 + hh - fr * 2 * hh; }
        esc = 0.6; prof = 0.85;
      } else {
        var aa = u2 * Math.PI * 2;
        x = W / 2 + Math.sin(aa) * W * 0.34;
        y = H / 2 - Math.cos(aa) * H * 0.3;
        esc = 0.62; prof = 0.85;
      }
      if (esc === undefined) esc = 0.72;
    }
    itens.push({ i: i, x: x, y: y, esc: esc, prof: prof, rotY: rotY, rotZ: rotZ });
  }
  itens.sort(function (p, q) { return p.prof - q.prof; });
  // chao: sombra + reflexo
  if (cfg.reflexo && modo !== "circular2d") {
    var g2 = ctx.createRadialGradient(W / 2, H * 0.84, 0, W / 2, H * 0.84, W * 0.48);
    g2.addColorStop(0, rgba(cfg.destaque, 0.22)); g2.addColorStop(1, rgba(cfg.destaque, 0));
    ctx.fillStyle = g2;
    ctx.save(); ctx.translate(W / 2, H * 0.84); ctx.scale(1, 0.22);
    ctx.beginPath(); ctx.arc(0, 0, W * 0.48, 0, 7); ctx.fill(); ctx.restore();
  }
  itens.forEach(function (it) {
    var w = cardW * it.esc, h = cardH * it.esc;
    if (cfg.sombra) {
      ctx.fillStyle = "rgba(0,0,0," + (0.16 + 0.3 * it.prof) + ")";
      ctx.save(); ctx.translate(it.x, H * 0.845); ctx.scale(1, 0.16);
      ctx.beginPath(); ctx.arc(0, 0, w * 0.52, 0, 7); ctx.fill(); ctx.restore();
    }
    if (cfg.reflexo && modo !== "circular2d") {
      ctx.save();
      ctx.translate(0, H * 1.69); ctx.scale(1, -1);
      ctx.globalAlpha = 0.16 * it.prof;
      desenharCard(ctx, lista[it.i], it.i, n, it.x - w / 2, it.y - h / 2, w, h, cfg, it.prof, it.rotY);
      ctx.restore();
    }
    ctx.save();
    if (it.rotZ) { ctx.translate(it.x, it.y); ctx.rotate(it.rotZ * 0.55); ctx.translate(-it.x, -it.y); }
    if (it.prof < 0.35 && ctx.filter !== undefined) ctx.filter = "blur(1.6px)"; // DOF fake
    desenharCard(ctx, lista[it.i], it.i, n, it.x - w / 2, it.y - h / 2, w, h, cfg, it.prof, it.rotY);
    ctx.restore();
  });
}
function montarGaleria() {
  var gal = $("galeriaModos");
  gal.innerHTML = MODOS_GALERIA.map(function (m) {
    return '<div class="gal-item" data-modo="' + m[0] + '"><canvas width="220" height="170"></canvas><span>' + m[1] + "</span></div>";
  }).join("");
  gal.addEventListener("click", function (ev) {
    var item = ev.target.closest(".gal-item");
    if (!item) return;
    $("modo").value = item.dataset.modo;
    sincronizarGaleria(); salvar();
    status("Modo " + item.querySelector("span").textContent + " no Stage. Clique em criar quando gostar.");
  });
  sincronizarGaleria();
}
function sincronizarGaleria() {
  var modo = $("modo").value;
  Array.prototype.forEach.call(document.querySelectorAll(".gal-item"), function (el) {
    el.className = "gal-item" + (el.dataset.modo === modo ? " ativo" : "");
  });
}
function loopStage(agora) {
  requestAnimationFrame(loopStage);
  setInterval(function () {
    if (hostAtual() !== "AEFT") return;
    cs.evalScript("CARROSSEL_selecao()", function (res) {
      try {
        var out = JSON.parse(res);
        if (out.ok && out.total !== stage.selecaoTotal) {
          stage.selecaoTotal = out.total;
          stage.selecaoNomes = out.nomes || [];
          if ($("fonteItens").value === "selecionadas" && out.total >= 2) {
            status(out.total + " fotos selecionadas — Stage atualizado com essa quantidade.");
          }
        }
      } catch (e) {}
    });
  }, 2000);
  if (!stage.tocando) return;
  if (stage.t0 === null) stage.t0 = agora;
  var t = (agora - stage.t0) / 1000;
  var cfg = cfgStage();
  var cv = $("stage");
  try {
    desenharCena(cv.getContext("2d"), cv.width, cv.height, $("modo").value, t, cfg, false);
  } catch (eStage) {
    var ctxE = cv.getContext("2d");
    ctxE.fillStyle = "#181a20"; ctxE.fillRect(0, 0, cv.width, cv.height);
    ctxE.fillStyle = "#f5f2ea"; ctxE.font = "600 22px sans-serif"; ctxE.textAlign = "center";
    ctxE.fillText("Preview tropecou: " + eStage.message, cv.width / 2, cv.height / 2);
  }
  if (agora - stage.ultimoMini > 90) { // miniaturas a ~11fps
    stage.ultimoMini = agora;
    Array.prototype.forEach.call(document.querySelectorAll(".gal-item"), function (el) {
      var c = el.querySelector("canvas");
      desenharCena(c.getContext("2d"), c.width, c.height, el.dataset.modo, t, cfg, true);
    });
  }
}

// ---------- Atualizacao automatica (mesma interligacao do PixelFlow) ----------
// Confere version.json no repositorio oficial ao abrir; se houver versao nova,
// mostra faixa no topo e o botao baixa os arquivos do painel e grava por cima
// (com backup .bak), pedindo reiniciar o After Effects.
var CA_VERSION = "0.20.0";
var CA_DISPLAY = "Alpha 0.20";
var CA_REPO = "andreluizferreira1988-coder/orbe-carousel-updates";
var CA_UPDATE_URL = "https://raw.githubusercontent.com/" + CA_REPO + "/main/version.json";
var CA_ARQUIVOS = ["CSXS/manifest.xml", "client/index.html", "client/main.js",
                   "client/style.css", "host/hostscript.jsx"];
function caNewer(a, b) {
  var pa = String(a).split("."), pb = String(b).split("."), i;
  for (i = 0; i < 3; i++) {
    var na = parseInt(pa[i] || "0", 10), nb = parseInt(pb[i] || "0", 10);
    if (na > nb) return true;
    if (na < nb) return false;
  }
  return false;
}
function caToken() {
  try { return localStorage.getItem("carrossel_gh_token") || ""; } catch (e) { return ""; }
}
function caFetch(url, ms) {
  // Repositorio PRIVADO: usa o token que so o dono cola no painel
  // (guardado so neste computador). Sem token, tenta acesso publico.
  var opts = { headers: {} };
  var tok = caToken();
  if (tok) {
    opts.headers["Authorization"] = "Bearer " + tok;
    opts.headers["Accept"] = "application/vnd.github.raw+json";
  }
  var alvo = tok ? url.replace("https://raw.githubusercontent.com/" + CA_REPO + "/main/",
                               "https://api.github.com/repos/" + CA_REPO + "/contents/")
                       .split("?")[0] + "?ref=main" : url;
  if (typeof AbortController === "function") {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, ms);
    opts.signal = ctl.signal;
    return fetch(alvo, opts).then(function (r) {
      clearTimeout(timer); return r;
    }, function (e) { clearTimeout(timer); throw e; });
  }
  return fetch(alvo, opts);
}
function caSafeUrl(url) {
  // So baixa do repositorio oficial; version.json adulterado nao manda o
  // painel baixar arquivo de outro lugar.
  return new RegExp("^https://raw\\.githubusercontent\\.com/" +
    CA_REPO.replace("/", "\\/") + "/").test(String(url || ""));
}
function caAutoUpdate(info) {
  var st = $("updateTopStatus");
  var fs = pvFs();
  if (!fs) { st.textContent = "Atualização automática precisa do Node do painel (reinstale a Alpha 0.5)."; return; }
  var base = "https://raw.githubusercontent.com/" + CA_REPO + "/main/painel/";
  if (!caSafeUrl(base)) { st.textContent = "Download recusado: endereço fora do repositório oficial."; return; }
  var extPath = "";
  try { extPath = cs.getSystemPath(SystemPath.EXTENSION); } catch (e) {}
  if (!extPath) { st.textContent = "Não achei a pasta do painel para atualizar."; return; }
  extPath = extPath.replace(/\\/g, "/");
  st.textContent = "Baixando " + (info.name || info.version) + "…";
  var baixados = {};
  var fila = CA_ARQUIVOS.slice();
  function proximo() {
    if (!fila.length) return gravar();
    var rel = fila.shift();
    caFetch(base + rel + "?t=" + Date.now(), 30000).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    }).then(function (txt) {
      if (!txt || txt.length < 200) throw new Error("arquivo vazio: " + rel);
      baixados[rel] = txt;
      st.textContent = "Baixando… " + (CA_ARQUIVOS.length - fila.length) + "/" + CA_ARQUIVOS.length;
      proximo();
    }).catch(function (e) {
      st.textContent = "Falhou o download (" + e.message + "). Nada foi alterado; tente de novo.";
    });
  }
  function gravar() {
    // Confere assinatura antes de gravar qualquer arquivo
    if (baixados["client/main.js"].indexOf("CARROSSEL") < 0 ||
        baixados["host/hostscript.jsx"].indexOf("CARROSSEL_criar") < 0 ||
        baixados["CSXS/manifest.xml"].indexOf("com.andreferreira.carrosselae") < 0) {
      st.textContent = "Arquivos baixados não conferem. Nada foi alterado.";
      return;
    }
    try {
      CA_ARQUIVOS.forEach(function (rel) {
        var dest = extPath + "/" + rel;
        try { if (fs.existsSync(dest)) fs.copyFileSync(dest, dest + ".bak"); } catch (eB) {}
        fs.writeFileSync(dest, baixados[rel], "utf8");
      });
      try { localStorage.setItem("carrossel_pending_update", info.version); } catch (eP) {}
      st.textContent = "Atualizado para " + (info.name || info.version) +
        "! FECHE e REINICIE o After Effects para a nova versão entrar.";
      status("Atualização instalada. Reinicie o After Effects.", "ok");
    } catch (e) {
      st.textContent = "Não consegui gravar a atualização (" + e.message + "). Baixe o instalador no GitHub.";
      if (info.page && cs.openURLInDefaultBrowser) cs.openURLInDefaultBrowser(info.page);
    }
  }
  proximo();
}
function caCheckUpdate(manual) {
  caFetch(CA_UPDATE_URL + "?t=" + Date.now(), 12000)
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (info) {
      var pend = null;
      try { pend = localStorage.getItem("carrossel_pending_update"); } catch (e) {}
      if (pend && !caNewer(pend, CA_VERSION)) {
        try { localStorage.removeItem("carrossel_pending_update"); } catch (e2) {}
        pend = null;
        if (!manual) status("ORBE atualizado para a " + CA_DISPLAY + ".", "ok");
      }
      if (info && info.version && caNewer(info.version, CA_VERSION)) {
        $("updateTopTitle").textContent = "ORBE " +
          (info.name || ("v" + info.version)) + " disponível — você está na " + CA_DISPLAY;
        $("updateTopNotes").textContent = info.notes || "";
        $("updateTop").style.display = "block";
        $("btnUpdateTopClose").onclick = function () { $("updateTop").style.display = "none"; };
        $("btnUpdateNow").onclick = function () { caAutoUpdate(info); };
        if (pend === info.version) {
          $("updateTopStatus").textContent =
            "Atualização já instalada. FECHE e REINICIE o After Effects para ela entrar.";
        }
      } else if (manual) {
        status("Você já está na versão mais recente (" + CA_DISPLAY + ").", "ok");
      }
    })
    .catch(function () {
      if (manual) status(caToken()
        ? "Não consegui conferir atualizações agora. Confira sua chave em Acesso privado."
        : "Falta sua chave: abra Acesso privado de atualização, gere a chave e cole aqui uma vez. Depois atualiza sozinho.", "erro");
    });
}


function mostrarAba(nome) {
  Array.prototype.forEach.call(document.querySelectorAll("#abas button"), function (b) {
    b.className = b.dataset.aba === nome ? "ativa" : "";
  });
  Array.prototype.forEach.call(document.querySelectorAll("section[data-aba]"), function (sec) {
    sec.className = sec.className.replace(/\s*visivel/g, "") + (sec.dataset.aba === nome ? " visivel" : "");
  });
  window.scrollTo(0, 0);
}


function hostAtual() {
  try { return cs.getHostEnvironment().appName; } catch (e) { return "AEFT"; }
}
// Premiere: o After Effects cria o carrossel num .aep e o Premiere importa
// a comp via Dynamic Link (editavel, sem renderizar).
function criarViaDynamicLink(cfg) {
  var fs, cp, os, path;
  try {
    fs = require("fs"); cp = require("child_process"); os = require("os"); path = require("path");
  } catch (e) { status("Node indisponivel no painel do Premiere.", "erro"); return; }
  var aeExe = null, base = "C:\\Program Files\\Adobe";
  try {
    fs.readdirSync(base).filter(function (d) { return d.indexOf("Adobe After Effects") === 0; })
      .sort().reverse().forEach(function (d) {
        var cand = path.join(base, d, "Support Files", "AfterFX.exe");
        if (!aeExe && fs.existsSync(cand)) aeExe = cand;
      });
  } catch (e) {}
  if (!aeExe) { status("After Effects nao encontrado neste PC (necessario p/ Dynamic Link).", "erro"); return; }
  var pastaTmp = path.join(os.tmpdir(), "orbe-dynamiclink");
  try { fs.mkdirSync(pastaTmp, { recursive: true }); } catch (e) {}
  var carimbo = Date.now();
  var aep = path.join(pastaTmp, "orbe-" + carimbo + ".aep");
  var jsx = path.join(pastaTmp, "orbe-" + carimbo + ".jsx");
  var hostPath = path.join(cs.getSystemPath(SystemPath.EXTENSION), "host", "hostscript.jsx")
    .replace(/\\/g, "\\\\");
  var script = "app.newProject();\n" +
    "$.evalFile(File(\"" + hostPath + "\"));\n" +
    "var r = CARROSSEL_criar(" + JSON.stringify(JSON.stringify(cfg)) + ");\n" +
    "var f = File(\"" + aep.replace(/\\/g, "\\\\") + "\");\n" +
    "app.project.save(f);\n" +
    "var log = File(\"" + (aep + ".json").replace(/\\/g, "\\\\") + "\");\n" +
    "log.open(\"w\"); log.write(r); log.close();\n";
  fs.writeFileSync(jsx, script, "utf8");
  status("After Effects criando o carrossel p/ Dynamic Link (pode levar um minuto)...");
  var proc = cp.spawn(aeExe, ["-noui", "-r", jsx], { detached: false });
  var tentativas = 0;
  var timer = setInterval(function () {
    tentativas++;
    if (fs.existsSync(aep + ".json") && fs.existsSync(aep)) {
      clearInterval(timer);
      try { proc.kill(); } catch (e) {}
      var out;
      try { out = JSON.parse(fs.readFileSync(aep + ".json", "utf8")); }
      catch (e) { out = { ok: false, message: "Resposta invalida do After Effects." }; }
      if (!out.ok) { status(out.message || "Erro ao criar no After Effects.", "erro"); return; }
      var nomeComp = (out.renderComps && out.renderComps[0]) || "";
      cs.evalScript("CARROSSEL_importarCompAE(" + JSON.stringify(aep) + "," +
        JSON.stringify(nomeComp) + ")", function (res) {
        var imp;
        try { imp = JSON.parse(res); } catch (e) { imp = { ok: false, message: res }; }
        status(imp.message, imp.ok ? "ok" : "erro");
        if (imp.ok) mostrarAba("finalizar");
      });
    } else if (tentativas > 240) {
      clearInterval(timer);
      try { proc.kill(); } catch (e) {}
      status("After Effects demorou demais p/ criar. Tente de novo.", "erro");
    }
  }, 1000);
}
function enviarCorrecao() {
  var tipo = $("corrTipo").value;
  var texto = $("corrTexto").value.trim();
  if (!texto) { status("Escreve o problema ou a sugestao antes de enviar.", "erro"); return; }
  var host = hostAtual() === "PPRO" ? "Premiere" : "After Effects";
  var titulo = "[ORBE " + CA_DISPLAY + "] " + (tipo === "problema" ? "Problema" : "Sugestao") +
    " - " + texto.split("\n")[0].slice(0, 70);
  var corpo = texto + "\n\n---\nORBE " + CA_DISPLAY + " | " + host +
    " | Modo: " + $("modo").value +
    ($("corrNome").value.trim() ? " | De: " + $("corrNome").value.trim() : "") +
    "\nUltimo status do painel: " + ($("status").textContent || "-");
  var token = "";
  try { token = localStorage.getItem("carrossel_gh_token") || ""; } catch (e) {}
  if (!token) {
    var area = document.createElement("textarea");
    area.value = titulo + "\n\n" + corpo;
    document.body.appendChild(area); area.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(area);
    status("Relatorio copiado. Cole e envie p/ gente (ou cole seu token em Acesso privado p/ enviar direto daqui).", "ok");
    return;
  }
  status("Enviando...");
  fetch("https://api.github.com/repos/" + CA_REPO + "/issues", {
    method: "POST",
    headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
               "Content-Type": "application/json" },
    body: JSON.stringify({ title: titulo, body: corpo,
      labels: [tipo === "problema" ? "problema" : "sugestao"] })
  }).then(function (r) {
    if (!r.ok) throw new Error("GitHub respondeu " + r.status);
    return r.json();
  }).then(function () {
    $("corrTexto").value = "";
    status("Recebido! Obrigado por ajudar a deixar o ORBE redondo.", "ok");
  }).catch(function (e) {
    status("Nao consegui enviar (" + e.message + "). Confira o token em Acesso privado.", "erro");
  });
}

function init() {
  var sel = $("estilo");
  Object.keys(ESTILOS).forEach(function (k) {
    var o = document.createElement("option"); o.value = k; o.textContent = ESTILOS[k].nome; sel.appendChild(o);
  });
  sel.value = "dark-cinema";
  try {
    if (!localStorage.getItem("orbe_visual_v2")) {
      localStorage.setItem("orbe_visual_v2", "1");
      sel.value = "dark-cinema";
      if (slides.some(function (sl) { return /SEU PRODUTO|COMEÇA AQUI/i.test(sl.headline + sl.kicker); })) {
        slides = [1,2,3,4,5].map(function (i) { return novoSlide({ headline: "Foto " + i }); });
      }
    }
  } catch (eV) {}
  if (!restaurar()) { slides = [novoSlide(), novoSlide(), novoSlide(), novoSlide(), novoSlide()]; }
  aplicarEstilo(); renderSlides();
  sel.addEventListener("change", aplicarEstilo);
  ["corFundo", "corTexto", "corDestaque"].forEach(function (id) { $(id).addEventListener("input", renderPreview); });
  ["titulo", "modo", "formato", "duracao", "animacao", "handle", "fonte"].forEach(function (id) {
    $(id).addEventListener("change", salvar);
  });
  $("btnAdd").addEventListener("click", function () {
    if (slides.length >= 12) { status("Máximo de 12 cards nesta versão.", "erro"); return; }
    slides.push(novoSlide()); renderSlides(); salvar();
  });
  $("btnExemplo").addEventListener("click", exemplo);
  $("slides").addEventListener("input", function (ev) {
    var box = ev.target.closest(".slide"); if (!box) return;
    slides[+box.dataset.i][ev.target.dataset.campo] = ev.target.value;
    renderPreview(); salvar();
  });
  $("slides").addEventListener("click", function (ev) {
    var btn = ev.target.closest("button[data-acao]"); if (!btn) return;
    var i = +btn.closest(".slide").dataset.i, acao = btn.dataset.acao;
    if (acao === "remover") { if (slides.length > 2) slides.splice(i, 1); else status("O carrossel precisa de pelo menos 2 cards.", "erro"); }
    if (acao === "duplicar") slides.splice(i + 1, 0, novoSlide(slides[i]));
    if (acao === "cima" && i > 0) { var t = slides[i - 1]; slides[i - 1] = slides[i]; slides[i] = t; }
    if (acao === "baixo" && i < slides.length - 1) { var t2 = slides[i + 1]; slides[i + 1] = slides[i]; slides[i] = t2; }
    if (acao === "buscar") {
      chamarHost("CARROSSEL_escolherMidia", {}, function (out) {
        if (out.ok && out.caminho) { slides[i].imagem = out.caminho; renderSlides(); salvar(); }
        else if (!out.cancelado) status(out.message || "Não consegui abrir o seletor de arquivo.", "erro");
      });
      return;
    }
    renderSlides(); salvar();
  });
  $("btnCriar").addEventListener("click", function () {
    var p = coletar();
    if (p.fonteItens !== "selecionadas" && p.slides.length < 2) { status("Preencha a headline (ou a mídia) de pelo menos 2 cards.", "erro"); return; }
    if (p.fonteItens !== "selecionadas" && (p.modo === "cilindro" || p.modo === "hexagono" || p.modo === "texto3d" || p.modo === "circular2d") && p.slides.length < 3) {
      status("No anel 3D use pelo menos 3 cards (5 a 8 fica melhor).", "erro"); return;
    }
    if (hostAtual() === "PPRO") { criarViaDynamicLink(p); return; }
    status("Criando no After Effects…");
    $("btnCriar").disabled = true;
    chamarHost("CARROSSEL_criar", p, function (out) {
      $("btnCriar").disabled = false;
      if (out.ok) {
        ultimoResultado = out;
        $("btnRender").disabled = false;
        $("btnAtualizar").disabled = false;
        $("btnPreview").disabled = false;
        status(out.message, "ok");
        mostrarAba("finalizar");
        gerarPreview();
      } else status(out.message || "Falhou ao criar.", "erro");
    });
  });
  $("btnRender").addEventListener("click", function () {
    if (!ultimoResultado) return;
    status("Escolha a pasta de saída no After Effects…");
    chamarHost("CARROSSEL_render", { comps: ultimoResultado.renderComps || [] }, function (out) {
      status(out.message || "", out.ok ? "ok" : "erro");
    });
  });
  $("btnPreview").addEventListener("click", gerarPreview);
  $("btnPvPlay").addEventListener("click", function () { pv.tocando ? pvParar() : pvTocar(); });
  $("pvScrub").addEventListener("input", function () { pvParar(); pvMostrar(parseInt($("pvScrub").value, 10)); });
  $("curvatura").addEventListener("input", function () { $("curvOut").textContent = $("curvatura").value + "%"; });
  $("espacamento").addEventListener("input", function () { $("espOut").textContent = $("espacamento").value + "%"; });
  $("pausa").addEventListener("input", function () { $("pausaOut").textContent = $("pausa").value + "%"; });
  $("btnAtualizar").addEventListener("click", function () {
    if (!ultimoResultado) return;
    var p = coletar();
    status("Atualizando mídias dos cards…");
    chamarHost("CARROSSEL_atualizarMidias", { pasta: ultimoResultado.pasta, slides: p.slides }, function (out) {
      status(out.message || "", out.ok ? "ok" : "erro");
    });
  });
  try { $("ghToken").value = caToken(); } catch (eT) {}
  $("ghToken").addEventListener("change", function () {
    try { localStorage.setItem("carrossel_gh_token", $("ghToken").value.trim()); } catch (eT2) {}
    status($("ghToken").value.trim() ? "Acesso privado salvo neste computador." : "Acesso privado removido.");
  });
  $("btnCorrecao").addEventListener("click", enviarCorrecao);
  var btnChave = $("btnGerarChave");
  if (btnChave) btnChave.addEventListener("click", function () {
    var url = "https://github.com/settings/tokens/new?description=ORBE%20atualizacao&scopes=repo";
    if (cs.openURLInDefaultBrowser) cs.openURLInDefaultBrowser(url);
    status("Gere a chave na pagina que abriu, copie e cole no campo acima. So uma vez.");
  });
  $("btnCheckUpdate").addEventListener("click", function () { caCheckUpdate(true); });
  caCheckUpdate(false);
  Array.prototype.forEach.call(document.querySelectorAll("#abas button"), function (b) {
    b.addEventListener("click", function () { mostrarAba(b.dataset.aba); });
  });
  mostrarAba("criar");
  if (hostAtual() === "PPRO") {
    $("btnCriar").textContent = "Criar carrossel (Dynamic Link c/ After Effects)";
    status("Voce esta no Premiere: o carrossel nasce no After Effects e entra aqui via Dynamic Link, editavel.");
  }
  montarGaleria();
  $("modo").addEventListener("change", sincronizarGaleria);
  $("btnStagePlay").addEventListener("click", function () {
    stage.tocando = !stage.tocando;
    if (stage.tocando) stage.t0 = null;
    $("btnStagePlay").textContent = stage.tocando ? "⏸ Pausar" : "▶ Tocar";
  });
  requestAnimationFrame(loopStage);
  chamarHost("CARROSSEL_ping", {}, function (out) {
    var el = $("hostStatus");
    if (out.ok) { el.textContent = "AE " + out.versaoAE; el.className = "pill ok"; }
    else { el.textContent = "fora do AE"; }
  });
}
document.addEventListener("DOMContentLoaded", init);
