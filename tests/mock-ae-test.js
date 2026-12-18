// Teste com mock do DOM do After Effects: valida que o motor cria comps,
// camadas 3D, expressoes e fila de render sem erro de logica/sintaxe.
// Nao substitui o teste no AE real do Andre.
"use strict";
const fs = require("fs");
const assert = require("assert");

class Prop {
  constructor(name) { this.name = name; this.value = [0, 0]; this.keys = []; this.children = {}; this.expression = ""; }
  property(n) { if (!this.children[n]) this.children[n] = new Prop(n); return this.children[n]; }
  addProperty(n) { const p = new Prop(n); (this.added = this.added || []).push(p); return p; }
  setValue(v) { this.value = v; }
  setValueAtTime(t, v) { this.keys.push([t, v]); this.value = v; }
  get numKeys() { return this.keys.length; }
  setTemporalEaseAtKey() {}
}
class Layer {
  constructor(name, source) {
    this.name = name || "layer"; this.source = source || null; this.props = {};
    this.threeDLayer = false; this.enabled = true; this.startTime = 0;
  }
  property(n) { if (!this.props[n]) this.props[n] = new Prop(n); return this.props[n]; }
  sourceRectAtTime() { return { left: 0, top: -40, width: 300, height: 80 }; }
  replaceSource(item) { this.source = item; }
}
class CompItem {
  constructor(name, w, h, dur) {
    this.name = name; this.width = w; this.height = h; this.duration = dur;
    this._layers = []; this.children = [];
    const self = this;
    this.layers = {
      add(src) { const l = new Layer(src && src.name, src); self._layers.unshift(l); return l; },
      addShape() { const l = new Layer("shape"); self._layers.unshift(l); return l; },
      addText(t) { const l = new Layer(t); self._layers.unshift(l); return l; },
      addBoxText(size, t) { const l = new Layer(t); self._layers.unshift(l); return l; },
      addSolid(c, name) { const l = new Layer(name); self._layers.unshift(l); return l; },
      addNull() { const l = new Layer("null"); self._layers.unshift(l); return l; },
      addCamera(name) { const l = new Layer(name); self._layers.unshift(l); return l; },
      addLight(name) { const l = new Layer(name); self._layers.unshift(l); return l; }
    };
  }
  get numLayers() { return this._layers.length; }
  layer(i) { return this._layers[i - 1]; }
  get numItems() { return this.children.length; }
  item(i) { return this.children[i - 1]; }
  openInViewer() {}
  saveFrameToPng(t, file) { (this._frames = this._frames || []).push([t, file.fsName]); }
}
function registrarPai(item) {
  let pai = null;
  Object.defineProperty(item, "parentFolder", {
    get: () => pai,
    set: (p) => { pai = p; if (p && p.children) p.children.push(item); }
  });
  return item;
}
function novoProjeto() {
  const items = [];
  global.app = {
    version: "25.0-mock", name: "After Effects",
    beginUndoGroup() {}, endUndoGroup() {},
    project: {
      get numItems() { return items.length; },
      item(i) { return items[i - 1]; },
      items: {
        addComp(name, w, h, pa, dur) { const c = registrarPai(new CompItem(name, w, h, dur)); items.push(c); return c; },
        addFolder(name) { const f = registrarPai(new CompItem(name, 0, 0, 0)); items.push(f); return f; }
      },
      importFile(io) {
        const item = registrarPai({ name: io.file.fsName.split("/").pop(), width: 1200, height: 900, duration: 0 });
        items.push(item); return item;
      },
      renderQueue: { items: { add(comp) {
        return { outputModule() { return { applyTemplate() {}, set file(f) { this._file = f; } }; } };
      } } }
    }
  };
  return items;
}
global.CompItem = CompItem;
global.ParagraphJustification = { LEFT_JUSTIFY: 0, CENTER_JUSTIFY: 1, RIGHT_JUSTIFY: 2 };
global.TrackMatteType = { ALPHA: 1 };
global.ImportAsType = { FOOTAGE: 1 };
global.KeyframeEase = class { constructor(s, i) { this.speed = s; this.influence = i; } };
global.File = class { constructor(p) { this.fsName = p; this.exists = /\.(png|jpe?g|mp4|mov)$/i.test(p); } };
global.Folder = class { constructor(p) { this.fsName = p; this.exists = true; } create() { this.exists = true; }
  static get temp() { return { fsName: "/tmp" }; } static selectDialog() { return { fsName: "/tmp/saida" }; } };
global.LightType = { SPOT: 1, POINT: 2, ENVIRONMENT: 3 };
global.BlendingMode = { ADD: 1, OVERLAY: 2 };
global.ImportOptions = class { constructor(file) { this.file = file; } canImportAs() { return true; } };

const codigo = fs.readFileSync(__dirname + "/../painel/host/hostscript.jsx", "utf8");
(0, eval)(codigo);

function payload(modo, extra) {
  return JSON.stringify(Object.assign({
    titulo: "Teste " + modo, modo, orientacao: "horizontal", espacamento: 0,
    largura: 1080, altura: 1350, duracao: 8, animacao: "continuo", giro: 1,
    cardAspecto: 0.8, estilo: "dark-cinema",
    cores: { fundo: "#101114", texto: "#f5f2ea", destaque: "#c8f542" },
    handle: "@teste", fonte: "Arial-BoldMT",
    opcoes: { contador: true, progresso: true, arrasta: true, loop: true, verso: true, nulls: false, alinharCentro: true },
    fonteItens: "painel", caminhoForma: "s", pausa: 0.55,
    avancado: { escalaGlobal: 100, escalaFundo: 90, opacidadeFundo: 35, inclinacao: -6, inicioPct: 0, fimPct: 100 },
    premium: { ativo: true, material: "vidro", render3d: "classico", curvatura: 30, sombra: true,
               reflexo: true, dof: true, motionBlur: true, espessura: true, cameraViva: true,
               grao: true, entrada: true },
    slides: [1, 2, 3, 4, 5].map((i) => ({
      kicker: "PASSO " + i, headline: "Headline numero " + i, sub: "Apoio do card " + i,
      tag: "0" + i, imagem: i === 2 ? "C:/fotos/card2.png" : ""
    }))
  }, extra || {}));
}
for (const [modo, extra] of [
  ["cilindro", {}], ["hexagono", {}], ["linear", {}],
  ["linear", { orientacao: "vertical", animacao: "paradas" }],
  ["cilindro", { orientacao: "vertical", animacao: "paradas", largura: 1920, altura: 1080 }],
  ["texto3d", {}], ["slides", { animacao: "slam" }],
  ["circular2d", {}], ["circular2d", { avancado: { escalaGlobal: 80, escalaFundo: 90, opacidadeFundo: 35, inclinacao: 0, inicioPct: 10, fimPct: 70 } }],
  ["exponencial", {}], ["caminho", { caminhoForma: "s" }],
  ["caminho", { caminhoForma: "oval" }], ["caminho", { caminhoForma: "quadrado" }],
  ["cilindro", { premium: { ativo: true, material: "metal", render3d: "advanced", curvatura: 60, sombra: true, reflexo: true, dof: true, motionBlur: true, espessura: true, cameraViva: true, grao: true, entrada: true } }],
  ["linear", { premium: { ativo: false } }],
  ["cilindro", { animacao: "paradas" }],
  ["cilindro", { opcoes: { contador: true, progresso: true, arrasta: true, loop: true, verso: true, nulls: true, alinharCentro: true } }]
]) {
  const items = novoProjeto();
  const out = JSON.parse(CARROSSEL_criar(payload(modo, extra)));
  assert.strictEqual(out.ok, true, modo + ": " + out.message);
  assert.ok(out.renderComps.length >= 1, modo + " sem comp de render");
  const main = items.find((i) => i.name === out.renderComps[0]);
  assert.ok(main, modo + " comp principal nao encontrada");
  if (modo !== "slides") {
    const controle = main._layers.find((l) => l.name === "CONTROLE");
    assert.ok(controle, modo + " sem CONTROLE");
    const comExpressao = main._layers.filter((l) =>
      l.props["ADBE Transform Group"] &&
      Object.values(l.props["ADBE Transform Group"].children).some((p) => p.expression));
    assert.ok(comExpressao.length >= 5, modo + " poucas camadas com expressao: " + comExpressao.length);
    const expr = comExpressao.map((l) =>
      Object.values(l.props["ADBE Transform Group"].children).map((p) => p.expression).join(" ")).join(" ");
    assert.ok(!/effect\('Raio'\)\('Slider'\)/.test(expr), "expressao nao universal");
  }
  console.log("OK", modo, extra.orientacao || "horizontal", "->", out.renderComps.join(", "));
  if (modo === "cilindro" && !extra.orientacao) {
    const upd = JSON.parse(CARROSSEL_atualizarMidias(JSON.stringify({
      pasta: out.pasta,
      slides: [{ imagem: "C:/fotos/nova1.jpg" }, { imagem: "C:/fotos/nova2.jpg" }]
    })));
    assert.strictEqual(upd.ok, true, "smart update: " + upd.message);
    console.log("OK atualizarMidias ->", upd.message);
    const pv = JSON.parse(CARROSSEL_preview(JSON.stringify({ comp: out.renderComps[0], frames: 24 })));
    assert.strictEqual(pv.ok, true, "preview: " + pv.message);
    assert.strictEqual(pv.arquivos.length, 24, "preview sem 24 frames");
    assert.ok(main._layers.some((l) => l.name === "Luz Principal"), "sem luz principal");
    assert.ok(main._layers.some((l) => l.name === "Chao reflexivo"), "sem chao reflexivo");
    assert.ok(main._layers.some((l) => l.name.startsWith("Espessura")), "sem espessura");
    console.log("OK preview animado ->", pv.arquivos.length, "frames em", pv.pasta);
    const rend = JSON.parse(CARROSSEL_render(JSON.stringify({ comps: out.renderComps })));
    assert.strictEqual(rend.ok, true, "render: " + rend.message);
    console.log("OK render ->", rend.message);
  }
}
// Camadas selecionadas na comp ativa (estilo Carousel XPress)
for (const modo of ["cilindro", "linear", "circular2d", "caminho", "exponencial"]) {
  novoProjeto();
  const comp = app.project.items.addComp("Minha Comp", 1920, 1080, 1, 10, 30);
  comp.selectedLayers = [];
  for (let i = 0; i < 6; i++) comp.selectedLayers.push(comp.layers.addShape());
  app.project.activeItem = comp;
  const out = JSON.parse(CARROSSEL_criar(payload(modo, { fonteItens: "selecionadas", slides: [] })));
  assert.strictEqual(out.ok, true, "selecionadas " + modo + ": " + out.message);
  assert.ok(comp._layers.some((l) => l.name === "CONTROLE"), modo + " sem CONTROLE na comp ativa");
  console.log("OK selecionadas", modo, "->", out.message.slice(0, 60));
}
console.log("TODOS OS TESTES MOCK PASSARAM");
