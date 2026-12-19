// Carrossel Animado AE (nome provisorio) Alpha 0.3 - motor ExtendScript
// Plugin separado do PixelFlow. Modos: cilindro, hexagono, linear (Apple),
// texto3d e slides. Expressoes universais (indice, nao nome localizado).
// Referencias de comportamento estudadas: tutoriais publicos de carrossel 3D /
// Apple-style e a pagina publica do Carousel Pro (modos/orientacao/smart update).
// Codigo proprio, sem copiar template, preset ou arte de terceiros.

var CARROSSEL = (function () {
    function parse(s) {
        s = String(s || "{}").replace(/^\s+|\s+$/g, "");
        if (s.charAt(0) !== "{") throw new Error("Dados invalidos vindos do painel.");
        return eval("(" + s + ")");
    }
    function q(s) {
        return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"')
            .replace(/\n/g, "\\n").replace(/\r/g, "\\r") + '"';
    }
    function stringify(v) {
        if (v === null || v === undefined) return "null";
        if (typeof v === "number" || typeof v === "boolean") return String(v);
        if (typeof v === "string") return q(v);
        var out = [], i;
        if (v instanceof Array) {
            for (i = 0; i < v.length; i++) out.push(stringify(v[i]));
            return "[" + out.join(",") + "]";
        }
        for (var k in v) if (v.hasOwnProperty(k)) out.push(q(k) + ":" + stringify(v[k]));
        return "{" + out.join(",") + "}";
    }
    function hex(h) {
        h = String(h || "#888888").replace("#", "");
        return [parseInt(h.substring(0, 2), 16) / 255,
                parseInt(h.substring(2, 4), 16) / 255,
                parseInt(h.substring(4, 6), 16) / 255];
    }
    function mix(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function slug(s) {
        return String(s || "carrossel").replace(/[\\\/:*?"<>|]/g, "-").substring(0, 60);
    }
    function nomeUnico(base) {
        var nome = base, i = 2, existe = true;
        while (existe) {
            existe = false;
            for (var j = 1; j <= app.project.numItems; j++) {
                if (app.project.item(j).name === nome) { existe = true; break; }
            }
            if (existe) { nome = base + " " + i; i++; }
        }
        return nome;
    }
    function acharItem(nome) {
        for (var i = 1; i <= app.project.numItems; i++) {
            if (app.project.item(i).name === nome) return app.project.item(i);
        }
        return null;
    }
    function acharNaPasta(pasta, nome) {
        if (!pasta) return acharItem(nome);
        for (var i = 1; i <= pasta.numItems; i++) {
            if (pasta.item(i).name === nome) return pasta.item(i);
        }
        return null;
    }
    function tr(layer) { return layer.property("ADBE Transform Group"); }
    function prop(layer, nome) { return tr(layer).property(nome); }
    function ease(propObj, influencia) {
        try {
            var e = new KeyframeEase(0, influencia || 75);
            for (var i = 1; i <= propObj.numKeys; i++) {
                var feito = false, tentativas = [[e], [e, e], [e, e, e]], t;
                for (t = 0; t < tentativas.length && !feito; t++) {
                    try { propObj.setTemporalEaseAtKey(i, tentativas[t]); feito = true; } catch (err) {}
                }
            }
        } catch (err2) {}
    }
    function animarEntrada(layer, preset, atraso, dur, loop) {
        var pos = prop(layer, "ADBE Position"), opa = prop(layer, "ADBE Opacity");
        var base = pos.value, fim = Math.min(dur, atraso + 0.85);
        var dx = 0, dy = 80;
        if (preset === "mascara") dy = 150;
        if (preset === "parallax") { dx = 60; dy = 0; }
        if (preset === "slam") { dx = 0; dy = 0; }
        if (preset === "continuo" || preset === "paradas") { dy = 46; }
        pos.setValueAtTime(atraso, [base[0] + dx, base[1] + dy].concat(base.length > 2 ? [base[2]] : []));
        pos.setValueAtTime(fim, base);
        opa.setValueAtTime(atraso, 0);
        opa.setValueAtTime(Math.min(dur, atraso + 0.45), 100);
        if (preset === "slam") {
            var esc = prop(layer, "ADBE Scale");
            esc.setValueAtTime(atraso, [62, 62]);
            esc.setValueAtTime(atraso + 0.38, [106, 106]);
            esc.setValueAtTime(atraso + 0.62, [100, 100]);
            ease(esc, 80);
        }
        if (loop && dur > 1.2) {
            opa.setValueAtTime(dur - 0.35, 100);
            opa.setValueAtTime(dur, 0);
        }
        ease(pos, 78); ease(opa, 70);
    }
    // Forma (retangulo/elipse) centrada em (cx,cy) nas coordenadas da comp.
    function forma(comp, nome, tipo, w, h, raio, cor, opacidade, cx, cy) {
        var layer = comp.layers.addShape();
        layer.name = nome;
        var grupo = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
        var conteudo = grupo.property("ADBE Vectors Group");
        var shape;
        if (tipo === "elipse") {
            shape = conteudo.addProperty("ADBE Vector Shape - Ellipse");
            shape.property("ADBE Vector Ellipse Size").setValue([w, h]);
        } else {
            shape = conteudo.addProperty("ADBE Vector Shape - Rect");
            shape.property("ADBE Vector Rect Size").setValue([w, h]);
            try { shape.property("ADBE Vector Rect Roundness").setValue(raio || 0); } catch (e) {}
        }
        var fill = conteudo.addProperty("ADBE Vector Graphic - Fill");
        fill.property("ADBE Vector Fill Color").setValue(cor);
        fill.property("ADBE Vector Fill Opacity").setValue(opacidade == null ? 100 : opacidade);
        grupo.property("ADBE Vector Transform Group")
             .property("ADBE Vector Position").setValue([cx - comp.width / 2, cy - comp.height / 2]);
        return { layer: layer, grupo: grupo, shape: shape };
    }
    function estiloTexto(doc, cfg, tamanho, cor, alinhamento) {
        doc.fontSize = tamanho;
        doc.fillColor = cor;
        doc.applyFill = true;
        doc.leading = tamanho * 1.04;
        doc.tracking = 0;
        doc.justification = alinhamento;
        try { doc.font = cfg.fonte || "Arial-BoldMT"; } catch (e) {
            try { doc.font = "Arial-BoldMT"; } catch (e2) {}
        }
        return doc;
    }
    function textoCaixa(comp, nome, texto, x, y, w, h, cfg, tamanho, cor, alinhamento) {
        var layer = comp.layers.addBoxText([w, h], texto);
        layer.name = nome;
        var sp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        sp.setValue(estiloTexto(sp.value, cfg, tamanho, cor, alinhamento));
        var r = layer.sourceRectAtTime(0, false);
        var p = prop(layer, "ADBE Position").value;
        prop(layer, "ADBE Position").setValue([p[0] + (x - (p[0] + r.left)), p[1] + (y - (p[1] + r.top))]);
        return layer;
    }
    function textoPonto(comp, nome, texto, x, y, cfg, tamanho, cor, alinhamento) {
        var layer = comp.layers.addText(texto);
        layer.name = nome;
        var sp = layer.property("ADBE Text Properties").property("ADBE Text Document");
        sp.setValue(estiloTexto(sp.value, cfg, tamanho, cor, alinhamento));
        prop(layer, "ADBE Position").setValue([x, y]);
        return layer;
    }
    var cacheMidia = {};
    function importar(caminho, pasta, avisos) {
        if (!caminho) return null;
        if (cacheMidia[caminho]) return cacheMidia[caminho];
        var arquivo = new File(caminho);
        if (!arquivo.exists) { avisos.push("Midia nao encontrada: " + caminho); return null; }
        try {
            var io = new ImportOptions(arquivo);
            if (io.canImportAs(ImportAsType.FOOTAGE)) io.importAs = ImportAsType.FOOTAGE;
            var item = app.project.importFile(io);
            if (pasta) item.parentFolder = pasta;
            cacheMidia[caminho] = item;
            return item;
        } catch (e) {
            avisos.push("Nao consegui importar: " + caminho);
            return null;
        }
    }
    function encaixar(layer, item, w, h, cx, cy, dur) {
        var escala = Math.max(w / item.width, h / item.height) * 100;
        prop(layer, "ADBE Scale").setValue([escala, escala]);
        prop(layer, "ADBE Position").setValue([cx, cy]);
        layer.startTime = 0;
        try { layer.outPoint = dur; } catch (e) {}
        if (item.duration && item.duration > 0 && item.duration < dur) {
            try {
                layer.timeRemapEnabled = true;
                layer.property("ADBE Time Remapping").expression = "loopOut('cycle')";
            } catch (e2) {}
        }
    }
    // Precomp de midia do card: e aqui que o "atualizar midias" troca o arquivo.
    function criarMidia(cfg, slide, i, w, h, dur, pasta, avisos) {
        var comp = app.project.items.addComp("Midia " + pad(i + 1), Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        var cores = cfg._cores;
        var item = importar(slide.imagem, pasta, avisos);
        if (item) {
            var layer = comp.layers.add(item);
            layer.name = "MIDIA";
            encaixar(layer, item, w, h, w / 2, h / 2, dur);
        } else {
            forma(comp, "Fundo midia", "retangulo", w, h, 0, mix(cores.fundo, cores.destaque, 0.22), 100, w / 2, h / 2);
            forma(comp, "Circulo", "elipse", w * 0.95, w * 0.95, 0, cores.destaque, 32, w * 0.82, h * 0.2);
            textoPonto(comp, "Numero", pad(i + 1), w / 2, h * 0.58, cfg, w * 0.42, cores.destaque,
                       ParagraphJustification.CENTER_JUSTIFY);
        }
        return comp;
    }
    function criarCard(cfg, slide, i, n, w, h, dur, pasta, avisos, op) {
        op = op || {};
        var cores = cfg._cores, margem = w * 0.085;
        var comp = app.project.items.addComp(
            "Card " + pad(i + 1) + " - " + slug(slide.headline || ("slide " + (i + 1))),
            Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        var temMidia = !!slide.imagem;
        var corTexto = temMidia ? [1, 1, 1] : cores.texto;
        if (!op.transparente) {
            forma(comp, "Fundo card", "retangulo", w, h, Math.min(42, w * 0.06),
                  i % 2 ? mix(cores.fundo, cores.destaque, 0.1) : cores.fundo, 100, w / 2, h / 2);
            var midia = criarMidia(cfg, slide, i, w, h, dur, pasta, avisos);
            var camadaMidia = comp.layers.add(midia);
            camadaMidia.name = "Midia do card";
            prop(camadaMidia, "ADBE Position").setValue([w / 2, h / 2]);
            if (!temMidia) prop(camadaMidia, "ADBE Opacity").setValue(55);
            var matte = forma(comp, "Matte arredondado", "retangulo", w, h, Math.min(42, w * 0.06),
                              [1, 1, 1], 100, w / 2, h / 2);
            try { camadaMidia.trackMatteType = TrackMatteType.ALPHA; } catch (e) {}
            if (temMidia && !(cfg.opcoes && cfg.opcoes.textos === false)) {
                forma(comp, "Sombra texto", "retangulo", w, h * 0.62, 0, [0, 0, 0], 48, w / 2, h * 0.72);
            }
            forma(comp, "Barra destaque", "retangulo", w * 0.16, Math.max(8, h * 0.012), 99,
                  cores.destaque, 100, margem + w * 0.08, h * 0.1);
            if (premium(cfg).ativo) { try {
                var mat = premium(cfg).material;
                // Degrade de luz vindo do topo (material vidro/metal/fosco)
                var luz = forma(comp, "Luz do material", "retangulo", w, h,
                                Math.min(42, w * 0.06), [1, 1, 1], 100, w / 2, h / 2);
                var ramp = efeito(luz.layer, "ADBE Ramp");
                if (ramp) tentar(function () {
                    ramp.property(1).setValue([w / 2, 0]);
                    ramp.property(2).setValue(mat === "metal" ? [1, 0.93, 0.75] : [1, 1, 1]);
                    ramp.property(3).setValue([w / 2, h]);
                    ramp.property(4).setValue([0, 0, 0]);
                    ramp.property(5).setValue(1);
                });
                tentar(function () { luz.layer.blendingMode = BlendingMode.OVERLAY; });
                prop(luz.layer, "ADBE Opacity").setValue(mat === "vidro" ? 42 : (mat === "metal" ? 36 : 22));
                // Brilho especular diagonal (vidro/metal)
                if (mat !== "fosco") {
                    var gloss = forma(comp, "Brilho vidro", "elipse", w * 1.15, h * 0.42, 0,
                                      [1, 1, 1], mat === "vidro" ? 20 : 14, w * 0.28, h * 0.1);
                    var gb = efeito(gloss.layer, "ADBE Gaussian Blur 2");
                    if (gb) tentar(function () { gb.property(1).setValue(70); });
                    tentar(function () { gloss.layer.blendingMode = BlendingMode.ADD; });
                    tentar(function () { prop(gloss.layer, "ADBE Rotate Z").setValue(-18); });
                }
                // Borda interna luminosa
                var borda = forma(comp, "Borda card", "retangulo", w - 4, h - 4,
                                  Math.min(40, w * 0.055), [1, 1, 1], 0, w / 2, h / 2);
                tentar(function () {
                    var conteudo = borda.grupo.property("ADBE Vectors Group");
                    var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                    stroke.property("ADBE Vector Stroke Color").setValue(
                        mat === "metal" ? [1, 0.85, 0.45] : cores.destaque);
                    stroke.property("ADBE Vector Stroke Opacity").setValue(mat === "fosco" ? 38 : 70);
                    stroke.property("ADBE Vector Stroke Width").setValue(3);
                });
            } catch (eCard) {} }
        }
        var comTextos = !(cfg.opcoes && cfg.opcoes.textos === false);
        var baseY = op.transparente ? h * 0.3 : h * 0.52;
        if (comTextos && slide.kicker) {
            var kick = textoPonto(comp, "Kicker", String(slide.kicker).toUpperCase(),
                op.transparente ? w / 2 : margem, baseY, cfg, Math.max(22, w * 0.038), cores.destaque,
                op.transparente ? ParagraphJustification.CENTER_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY);
            if (op.animar) animarEntrada(kick, cfg.animacao, 0.05, dur, false);
        }
        var tamHead = clamp(w * 0.16 - String(slide.headline || "").length * w * 0.0016, w * 0.07, w * 0.17);
        if (op.transparente) tamHead = w * 0.15;
        var head = comTextos && slide.headline ? textoCaixa(comp, "Headline", slide.headline || "", margem, baseY + h * 0.035,
            w - margem * 2, h * 0.3, cfg, tamHead, corTexto,
            op.transparente ? ParagraphJustification.CENTER_JUSTIFY : ParagraphJustification.LEFT_JUSTIFY) : null;
        if (head && op.animar) animarEntrada(head, cfg.animacao, 0.18, dur, false);
        if (comTextos && slide.sub) {
            var sub = textoCaixa(comp, "Apoio", slide.sub, margem, h * 0.8, w - margem * 2, h * 0.14,
                cfg, Math.max(24, w * 0.042), corTexto, ParagraphJustification.LEFT_JUSTIFY);
            prop(sub, "ADBE Opacity").setValue(88);
            if (op.animar) animarEntrada(sub, cfg.animacao, 0.34, dur, false);
        }
        if (comTextos && slide.tag && !op.transparente) {
            var tagW = Math.max(w * 0.24, String(slide.tag).length * w * 0.032);
            forma(comp, "Fundo tag", "retangulo", tagW, h * 0.055, 99, cores.destaque, 100,
                  margem + tagW / 2, h * 0.935);
            textoPonto(comp, "Tag", String(slide.tag).toUpperCase(), margem + tagW / 2, h * 0.948,
                cfg, Math.max(20, w * 0.034), mix(cores.destaque, [0, 0, 0], 0.72),
                ParagraphJustification.CENTER_JUSTIFY);
        }
        if (comTextos && cfg.opcoes && cfg.opcoes.contador && !op.transparente) {
            textoPonto(comp, "Contador", (i + 1) + "/" + n, w - margem, h * 0.075, cfg,
                Math.max(22, w * 0.04), corTexto, ParagraphJustification.RIGHT_JUSTIFY);
        }
        return comp;
    }
    function criarVerso(cfg, w, h, dur, pasta) {
        var cores = cfg._cores;
        var comp = app.project.items.addComp("Verso dos cards", Math.round(w), Math.round(h), 1, dur, 30);
        comp.parentFolder = pasta;
        forma(comp, "Fundo verso", "retangulo", w, h, Math.min(42, w * 0.06),
              mix(cores.fundo, cores.destaque, 0.3), 100, w / 2, h / 2);
        forma(comp, "Anel verso", "elipse", w * 0.62, w * 0.62, 0, cores.destaque, 26, w / 2, h / 2);
        forma(comp, "Anel verso 2", "elipse", w * 0.4, w * 0.4, 0, cores.destaque, 30, w / 2, h / 2);
        textoPonto(comp, "Handle verso", cfg.handle || cfg.titulo || "", w / 2, h * 0.53, cfg,
            Math.max(26, w * 0.055), cores.texto, ParagraphJustification.CENTER_JUSTIFY);
        return comp;
    }
    function fundoPrincipal(cfg, comp) {
        var cores = cfg._cores, W = comp.width, H = comp.height;
        var solid = comp.layers.addSolid(cores.fundo, "Fundo", W, H, 1, comp.duration);
        var glow = forma(comp, "Brilho destaque", "elipse", W * 1.15, W * 1.15, 0,
                         cores.destaque, 20, W * 0.85, H * 0.08);
        try {
            var blur = glow.layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
            blur.property(1).setValue(180);
        } catch (e) {}
        var glow2 = forma(comp, "Brilho 2", "elipse", W * 0.9, W * 0.9, 0,
                          mix(cores.destaque, cores.fundo, 0.4), 16, W * 0.05, H * 0.95);
        try {
            var blur2 = glow2.layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
            blur2.property(1).setValue(200);
        } catch (e2) {}
        if (premium(cfg).ativo) { try {
            // Mesh gradient: 2 blobs extras de cor + vinheta + grao de filme
            var blob = forma(comp, "Mesh 1", "elipse", W * 0.8, W * 0.8, 0,
                             mix(cores.destaque, [0.35, 0.2, 0.9], 0.45), 15, W * 0.12, H * 0.3);
            var bb = efeito(blob.layer, "ADBE Gaussian Blur 2");
            if (bb) tentar(function () { bb.property(1).setValue(220); });
            var blob2 = forma(comp, "Mesh 2", "elipse", W * 0.7, W * 0.7, 0,
                              mix(cores.destaque, [1, 0.45, 0.2], 0.4), 11, W * 0.9, H * 0.78);
            var bb2 = efeito(blob2.layer, "ADBE Gaussian Blur 2");
            if (bb2) tentar(function () { bb2.property(1).setValue(240); });
            var vin = forma(comp, "Vinheta", "elipse", W * 1.9, H * 1.9, 0, [0, 0, 0], 0, W / 2, H / 2);
            tentar(function () {
                var conteudo = vin.grupo.property("ADBE Vectors Group");
                var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                stroke.property("ADBE Vector Stroke Color").setValue([0, 0, 0]);
                stroke.property("ADBE Vector Stroke Opacity").setValue(46);
                stroke.property("ADBE Vector Stroke Width").setValue(Math.min(W, H) * 0.34);
            });
            var vb = efeito(vin.layer, "ADBE Gaussian Blur 2");
            if (vb) tentar(function () { vb.property(1).setValue(160); });
            if (premium(cfg).grao) {
                var graoL = comp.layers.addSolid([0.5, 0.5, 0.5], "Grao de filme", W, H, 1, comp.duration);
                var noise = efeito(graoL, "ADBE Noise");
                if (noise) tentar(function () { noise.property(1).setValue(9); });
                tentar(function () { graoL.blendingMode = BlendingMode.OVERLAY; });
                prop(graoL, "ADBE Opacity").setValue(16);
            }
        } catch (eFundo) {} }
        if (cfg.handle) {
            textoPonto(comp, "Handle", cfg.handle, W / 2, H * 0.055, cfg,
                Math.max(26, W * 0.032), cores.texto, ParagraphJustification.CENTER_JUSTIFY);
        }
        return solid;
    }
    function slider(controle, nome, valor) {
        var fx = controle.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
        fx.name = nome;
        // addProperty invalida referencias anteriores: readquirir pelo nome
        var fx2 = controle.property("ADBE Effect Parade").property(nome);
        fx2.property(1).setValue(valor);
        return fx2.property(1);
    }

    // ---------- Alpha 0.3: visual premium ----------
    function premium(cfg) {
        var p = (cfg && cfg.premium) || {};
        return {
            ativo: p.ativo !== false, material: p.material || "fosco",
            render3d: p.render3d || "classico",
            sombra: p.sombra !== false, reflexo: p.reflexo !== false,
            dof: p.dof !== false, motionBlur: p.motionBlur !== false,
            grao: p.grao !== false, curvatura: p.curvatura == null ? 0 : p.curvatura,
            espessura: p.espessura !== false, cameraViva: p.cameraViva !== false,
            entrada: p.entrada !== false
        };
    }
    function tentar(fn) { try { return fn(); } catch (e) { return null; } }
    function efeito(layer, matchName) {
        return tentar(function () { return layer.property("ADBE Effect Parade").addProperty(matchName); });
    }
    function material3D(layer, cfg) {
        var p = premium(cfg), mat = p.material;
        tentar(function () {
            var g = layer.property("ADBE Material Options Group");
            function set(nome, v) { tentar(function () { g.property(nome).setValue(v); }); }
            set("ADBE Casts Shadows", p.sombra ? 1 : 0);
            set("ADBE Accepts Shadows", 1);
            set("ADBE Accepts Lights", 1);
            set("ADBE Ambient Coefficient", mat === "metal" ? 18 : 32);
            set("ADBE Diffuse Coefficient", mat === "vidro" ? 55 : 82);
            set("ADBE Specular Intensity", mat === "metal" ? 95 : (mat === "vidro" ? 80 : 38));
            set("ADBE Shininess", mat === "fosco" ? 12 : 55);
            set("ADBE Metal Coefficient", mat === "metal" ? 85 : 0);
        });
        if (p.motionBlur) tentar(function () { layer.motionBlur = true; });
        // Sombra suave projetada (funciona mesmo sem luz) + brilho de borda
        if (p.sombra) {
            var ds = efeito(layer, "ADBE Drop Shadow");
            if (ds) {
                tentar(function () { ds.property(2).setValue(120); });  // opacidade
                tentar(function () { ds.property(3).setValue(135); });  // direcao
                tentar(function () { ds.property(4).setValue(38); });   // distancia
                tentar(function () { ds.property(5).setValue(55); });   // suavidade
            }
        }
        if (p.curvatura > 0) {
            var cc = efeito(layer, "CC Cylinder");
            if (cc) tentar(function () {
                // Radius: quanto maior, menos curva. Slider 0-100 -> raio 4000..700
                cc.property("Radius").setValue(4000 - p.curvatura * 33);
            });
        }
    }
    function luzesPremium(cfg, comp, W, H, dur, raio) {
        var p = premium(cfg); if (!p.ativo) return;
        if (p.render3d === "advanced") {
            tentar(function () { comp.renderer = "ADBE Calder"; });
            var amb = tentar(function () { return comp.layers.addLight("Luz Ambiente", [W / 2, H / 2]); });
            if (amb) tentar(function () {
                amb.lightType = LightType.ENVIRONMENT;
                amb.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(85);
            });
        } else {
            tentar(function () { comp.renderer = "ADBE Advanced 3d"; }); // Classic 3D
        }
        var key = tentar(function () { return comp.layers.addLight("Luz Principal", [W * 0.72, H * 0.18]); });
        if (key) {
            tentar(function () { key.lightType = LightType.SPOT; });
            tentar(function () { prop(key, "ADBE Position").setValue([W * 0.75, H * 0.05, -(raio + H * 1.1)]); });
            tentar(function () {
                var g = key.property("ADBE Light Options Group");
                g.property("ADBE Light Intensity").setValue(115);
                tentar(function () { g.property("ADBE Light Cone Angle").setValue(58); });
                tentar(function () { g.property("ADBE Light Cone Feather").setValue(65); });
                tentar(function () { g.property("ADBE Light Shadow Darkness").setValue(55); });
                tentar(function () { g.property("ADBE Light Shadow Diffusion").setValue(38); });
            });
            tentar(function () { key.property("ADBE Light Options Group").property("ADBE Light Casts Shadows").setValue(1); });
        }
        var fill = tentar(function () { return comp.layers.addLight("Luz Preenchimento", [W * 0.2, H * 0.7]); });
        if (fill) {
            tentar(function () { fill.lightType = LightType.POINT; });
            tentar(function () { prop(fill, "ADBE Position").setValue([W * 0.12, H * 0.85, -(raio + H * 0.7)]); });
            tentar(function () {
                fill.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(38);
            });
        }
        if (p.motionBlur) tentar(function () {
            comp.motionBlur = true; comp.shutterAngle = 180; comp.shutterPhase = -90;
        });
    }
    function chaoReflexo(cfg, comp, W, H, dur, yChao) {
        var p = premium(cfg); if (!p.ativo || !p.reflexo) return;
        var cores = cfg._cores;
        var chao = comp.layers.addSolid(mix(cores.fundo, cores.destaque, 0.08), "Chao reflexivo", W, H, 1, dur);
        chao.threeDLayer = true;
        prop(chao, "ADBE Position").setValue([W / 2, yChao, 0]);
        tentar(function () { prop(chao, "ADBE Rotate X").setValue(-90); });
        prop(chao, "ADBE Scale").setValue([260, 260]);
        tentar(function () {
            var g = chao.property("ADBE Material Options Group");
            tentar(function () { g.property("ADBE Accepts Shadows").setValue(2); }); // so sombra
            tentar(function () { g.property("ADBE Accepts Lights").setValue(1); });
        });
        var ramp = efeito(chao, "ADBE Ramp");
        if (ramp) tentar(function () {
            ramp.property(2).setValue(mix(cores.destaque, cores.fundo, 0.55));
            ramp.property(4).setValue(cores.fundo);
            ramp.property(5).setValue(1);
        });
        prop(chao, "ADBE Opacity").setValue(72);
        // Brilho especular no chao, sob o carrossel
        var brilho = forma(comp, "Brilho no chao", "elipse", W * 0.72, H * 0.1, 0, cores.destaque, 26, W / 2, yChao + H * 0.015);
        var blur = efeito(brilho.layer, "ADBE Gaussian Blur 2");
        if (blur) tentar(function () { blur.property(1).setValue(90); });
        tentar(function () { brilho.layer.blendingMode = BlendingMode.ADD; });
    }
    function cameraPremium(cfg, camera, W, H, foco) {
        var p = premium(cfg); if (!p.ativo) return;
        if (p.dof) tentar(function () {
            var g = camera.property("ADBE Camera Options Group");
            g.property("ADBE Camera Depth of Field").setValue(1);
            tentar(function () { g.property("ADBE Camera Focus Distance").setValue(Math.abs(foco)); });
            tentar(function () { g.property("ADBE Camera Aperture").setValue(38); });
            tentar(function () { g.property("ADBE Camera Blur Level").setValue(72); });
        });
        if (p.cameraViva) {
            var pos = prop(camera, "ADBE Position").value;
            prop(camera, "ADBE Position").expression =
                "var t=time;[" + pos[0] + "+Math.sin(t*0.45)*" + Math.round(W * 0.012) + "," +
                pos[1] + "+Math.cos(t*0.32)*" + Math.round(H * 0.008) + "," +
                pos[2] + "+Math.sin(t*0.26)*" + Math.round(H * 0.05) + "];";
        }
    }
    function entradaExpr(cfg, i) {
        if (!premium(cfg).entrada) return "";
        var atraso = (i * 0.11).toFixed(2);
        return "var e=clamp((time-" + atraso + ")/0.85,0,1);" +
               "var sp=1-Math.pow(1-e,3)+Math.sin(e*Math.PI)*0.07*(1-e);";
    }
    function blurVelocidade(cfg, rig, sliderNome, divisor) {
        if (!premium(cfg).ativo) return;
        var blur = efeito(rig, "ADBE Gaussian Blur 2");
        if (!blur) return;
        tentar(function () {
            blur.property(1).expression =
                "var v=Math.abs(thisComp.layer('CONTROLE').effect('" + sliderNome + "')(1).velocity);" +
                "clamp(v/" + divisor + ",0,14);";
        });
    }
    function tamanhoCard(cfg) {
        var W = cfg.largura, H = cfg.altura, aspecto = cfg.cardAspecto || 0.8;
        var cardH = (W > H ? H * 0.74 : H * 0.6);
        var cardW = cardH * aspecto;
        if (cardW > W * 0.78) { cardW = W * 0.78; cardH = cardW / aspecto; }
        return { w: Math.round(cardW), h: Math.round(cardH) };
    }
    function controlesComuns(controle, cfg) {
        var av = cfg.avancado || {};
        slider(controle, "EscalaGlobal", av.escalaGlobal == null ? 100 : av.escalaGlobal);
        slider(controle, "EscalaFundo", av.escalaFundo == null ? 90 : av.escalaFundo);
        slider(controle, "OpacidadeFundo", av.opacidadeFundo == null ? 35 : av.opacidadeFundo);
        slider(controle, "Expoente", 1);
        slider(controle, "DeslocamentoInicial", 0);
    }
    function camadaRig(comp, item, nome, threeD, cfg, dur) {
        var base = item.layer ? item.layer : comp.layers.add(item.comp);
        if (!item.layer) base.name = nome;
        var rig = base;
        if (cfg.opcoes && cfg.opcoes.nulls) {
            rig = comp.layers.addNull(dur);
            rig.name = "Rig " + nome;
            base.parent = rig;
            try { prop(base, "ADBE Position").setValue(threeD ? [0, 0, 0] : [0, 0]); } catch (e) {}
            try { prop(base, "ADBE Rotate Z").setValue(0); } catch (e2) {}
        }
        try { rig.threeDLayer = !!threeD; } catch (e3) {}
        try {
            var fx = rig.property("ADBE Effect Parade").addProperty("ADBE Slider Control");
            fx.name = "Offset";
            fx.property(1).setValue(0);
        } catch (eFx) {}
        return rig;
    }
    function compAlvo(cfg, pasta, compExistente) {
        if (compExistente) return compExistente;
        var comp = app.project.items.addComp(nomeUnico("CARROSSEL - " + slug(cfg.titulo)),
                                             cfg.largura, cfg.altura, 1, cfg.duracao, 30);
        comp.parentFolder = pasta;
        fundoPrincipal(cfg, comp);
        return comp;
    }
    function duracaoAlvo(cfg, comp, compExistente) {
        return compExistente ? Math.min(cfg.duracao, comp.duration || cfg.duracao) : cfg.duracao;
    }
    function keyframesGiro(cfg, propriedade, dur, n, total, sinal) {
        var giro = cfg.giro || 1, pausa = cfg.pausa == null ? 0.55 : cfg.pausa, i;
        if (cfg.animacao === "paradas") {
            var seg = dur / n, passo = total / n;
            for (i = 0; i <= n; i++) {
                var valor = sinal * passo * i * (giro < 0 ? -1 : 1);
                propriedade.setValueAtTime(i * seg, valor);
                if (i < n) {
                    propriedade.setValueAtTime(i * seg + seg * pausa, valor);
                    // Spring: passa um pouco do ponto e assenta (overshoot)
                    var prox = sinal * passo * (i + 1) * (giro < 0 ? -1 : 1);
                    propriedade.setValueAtTime(i * seg + seg * 0.9, valor + (prox - valor) * 1.045);
                }
            }
            ease(propriedade, 82);
        } else {
            propriedade.setValueAtTime(0, 0);
            propriedade.setValueAtTime(dur, sinal * total * giro);
        }
    }
    function criarAnel(cfg, itens, verso, pasta, avisos, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, vertical = cfg.orientacao === "vertical";
        var tam = tamanhoCard(cfg), raio;
        if (cfg.modo === "hexagono") {
            var lado = vertical ? tam.h : tam.w;
            raio = (lado / 2) / Math.tan(Math.PI / Math.max(3, n));
        } else {
            raio = Math.max((vertical ? tam.h : tam.w) * 0.95,
                            (vertical ? tam.h : tam.w) * n / (2 * Math.PI) * 1.1);
        }
        raio *= (1 + (cfg.espacamento || 0));
        passoAtual = 'camada CONTROLE';
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        controle.threeDLayer = true;
        prop(controle, "ADBE Position").setValue([W / 2, H / 2, 0]);
        slider(controle, "Raio", Math.round(raio));
        var pRot = slider(controle, "Rotacao", 0);
        slider(controle, "Inclinacao", cfg.avancado && cfg.avancado.inclinacao != null
               ? cfg.avancado.inclinacao : (vertical ? 0 : -6));
        controlesComuns(controle, cfg);
        passoAtual = 'camera do anel';
        var camera = comp.layers.addCamera("Camera Carrossel", [W / 2, H / 2]);
        tentar(function () { camera.position.setValue([W / 2, H / 2 - H * 0.03,
                                                -(raio + Math.max(W, H) * 1.02)]); });
        try { prop(camera, "ADBE Anchor Point").setValue([W / 2, H / 2, 0]); } catch (e) {}
        tentar(function () { camera.property("ADBE Camera Options Group")
            .property("ADBE Camera Zoom").setValue(Math.max(W, H) * 1.25); });
        if (!compExistente) {
            tentar(function () { luzesPremium(cfg, comp, W, H, dur, raio); });
            tentar(function () { chaoReflexo(cfg, comp, W, H, dur, H / 2 + tam.h * 0.62); });
        }
        tentar(function () { cameraPremium(cfg, camera, W, H, raio + Math.max(W, H) * 1.02); });
        var passo = 360 / n, i, v;
        passoAtual = 'rig dos cards no anel';
        for (i = 0; i < n; i++) {
            var camadas = [{ item: itens[i], verso: false }];
            if (verso) camadas.push({ item: { comp: verso }, verso: true });
            for (v = 0; v < camadas.length; v++) {
                var rig; try { rig = camadaRig(comp, camadas[v].item,
                    (camadas[v].verso ? "Verso " : "Card ") + pad(i + 1), true, cfg, dur); } catch (eRig) { continue; }
                if (premium(cfg).ativo) {
                    tentar(function () { material3D(rig, cfg); });
                    tentar(function () { blurVelocidade(cfg, rig, "Rotacao", 26); });
                    // Espessura: copia escura atras do card (borda fisica)
                    if (premium(cfg).espessura && camadas[v].item.comp && !camadas[v].verso) { try {
                        var borda3d = comp.layers.add(camadas[v].item.comp);
                        borda3d.name = "Espessura " + pad(i + 1);
                        borda3d.threeDLayer = true;
                        borda3d.parent = rig;
                        tentar(function () { prop(borda3d, "ADBE Position").setValue([0, 0, 14]); });
                        var tint = efeito(borda3d, "ADBE Tint");
                        if (tint) tentar(function () {
                            tint.property(2).setValue(mix(cfg._cores.fundo, cfg._cores.destaque, 0.35));
                            tint.property(3).setValue(88);
                        });
                        prop(borda3d, "ADBE Opacity").setValue(96);
                    } catch (eEsp) {} }
                }
                var extra = camadas[v].verso ? 180 : 0;
                var base = "var c=thisComp.layer('CONTROLE');var r=c.effect('Raio')(1);" +
                    "var rot=c.effect('Rotacao')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1);" +
                    "var inc=c.effect('Inclinacao')(1);" +
                    "var a=degreesToRadians(rot+" + (i * passo + extra) + ");";
                if (vertical) {
                    try { prop(rig, "ADBE Position").expression = base +
                        "[thisComp.width/2,thisComp.height/2+Math.sin(a)*r,-Math.cos(a)*r];";
                    prop(rig, "ADBE Rotate X").expression = base + "-(rot+" + (i * passo + extra) + ");"; } catch (ePos) {}
                } else {
                    try { prop(rig, "ADBE Position").expression = base +
                        "[thisComp.width/2+Math.sin(a)*r,thisComp.height/2+inc*4,-Math.cos(a)*r];";
                    prop(rig, "ADBE Rotate Y").expression = base + "-(rot+" + (i * passo + extra) + ");"; } catch (ePos2) {}
                }
                try { prop(rig, "ADBE Scale").expression = base + entradaExpr(cfg, i) +
                    "var f=(Math.cos(a)+1)/2;var eg=c.effect('EscalaGlobal')(1);" +
                    "var ef=c.effect('EscalaFundo')(1);var ex=c.effect('Expoente')(1);" +
                    "var s=eg*(ef+(100-ef)*Math.pow(f,ex))/100" +
                    (premium(cfg).entrada ? "*sp" : "") + ";[s,s];"; } catch (eEsc) {}
                try { prop(rig, "ADBE Opacity").expression = base + (verso
                    ? "clamp(linear(Math.cos(a),-0.25,0.35,0,100),0,100);"
                    : "clamp(linear(Math.cos(a),-1,1,c.effect('OpacidadeFundo')(1),100),0,100);"); } catch (eOp) {}
            }
        }
        try { pRot = controle.property('ADBE Effect Parade').property('Rotacao').property(1); } catch (eR) {}
        keyframesGiro(cfg, pRot, dur, n, 360, -1);
        try { comp.openInViewer(); } catch (e2) {}
        return comp;
    }
    function criarLinear(cfg, itens, pasta, compExistente, exponencial) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, vertical = cfg.orientacao === "vertical";
        var tam = tamanhoCard(cfg);
        var passoBase = (vertical ? tam.h : tam.w) * 1.14 * (1 + (cfg.espacamento || 0));
        var eixo = vertical ? H : W, lado = vertical ? tam.h : tam.w;
        var passo = Math.max(passoBase, (eixo + lado * 1.2) / n);
        var total = passo * n;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        var pDesl = slider(controle, "Deslocamento", 0);
        slider(controle, "Espacamento", Math.round(passo));
        controlesComuns(controle, cfg);
        var camera = comp.layers.addCamera("Camera Carrossel", [W / 2, H / 2]);
        prop(camera, "ADBE Position").setValue([W / 2, H / 2, -Math.max(W, H) * 1.9]);
        try { prop(camera, "ADBE Anchor Point").setValue([W / 2, H / 2, 0]); } catch (e) {}
        if (!compExistente) {
            tentar(function () { luzesPremium(cfg, comp, W, H, dur, Math.max(W, H) * 0.4); });
            tentar(function () { chaoReflexo(cfg, comp, W, H, dur, H / 2 + tam.h * 0.62); });
        }
        tentar(function () { cameraPremium(cfg, camera, W, H, Math.max(W, H) * 1.9); });
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), true, cfg, dur);
            if (premium(cfg).ativo) { tentar(function () { material3D(rig, cfg); });
                tentar(function () { blurVelocidade(cfg, rig, "Deslocamento", 90); }); }
            var base = "var c=thisComp.layer('CONTROLE');" +
                "var d=c.effect('Deslocamento')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1);" +
                "var total=" + total + ";var x=((" + (i * passo) + "+d+total/2)%total+total)%total-total/2;";
            var eixoExpr = vertical ? "thisComp.height" : "thisComp.width";
            if (vertical) {
                try { prop(rig, "ADBE Position").expression = base +
                    "[thisComp.width/2,thisComp.height/2+x,-Math.abs(x)*0.22];";
                prop(rig, "ADBE Rotate X").expression =
                    "clamp(linear(position[1]-thisComp.height/2,-thisComp.height/2,thisComp.height/2,-26,26),-26,26);"; } catch (eLin) {}
            } else {
                try { prop(rig, "ADBE Position").expression = base +
                    "[thisComp.width/2+x,thisComp.height/2,-Math.abs(x)*0.22];";
                prop(rig, "ADBE Rotate Y").expression =
                    "clamp(linear(position[0]-thisComp.width/2,-thisComp.width/2,thisComp.width/2,26,-26),-26,26);"; } catch (eLin2) {}
            }
            if (exponencial) {
                prop(rig, "ADBE Scale").expression = base +
                    "var eg=c.effect('EscalaGlobal')(1);" +
                    "var s=clamp(eg*Math.pow(1.85,x/" + passo + "),14,210);[s,s];";
                prop(rig, "ADBE Opacity").expression = base +
                    "var of=c.effect('OpacidadeFundo')(1);" +
                    "clamp(linear(Math.abs(x),0," + eixo + "*0.62,100,of),of,100);";
            } else {
                prop(rig, "ADBE Scale").expression = base +
                    "var eg=c.effect('EscalaGlobal')(1);var ef=c.effect('EscalaFundo')(1);" +
                    "var ex=c.effect('Expoente')(1);" +
                    "var f=clamp(1-Math.abs(x)/(" + eixoExpr + "*0.55),0,1);" +
                    "var s=eg*(ef+(100-ef)*Math.pow(f,ex))/100;[s,s];";
                prop(rig, "ADBE Opacity").expression = base +
                    "var of=c.effect('OpacidadeFundo')(1);" +
                    "clamp(linear(Math.abs(x),0," + eixoExpr + "*0.6,100,of),of,100);";
            }
        }
        keyframesGiro(cfg, pDesl, dur, n, total, -1);
        try { comp.openInViewer(); } catch (e2) {}
        return comp;
    }
    function criarCircular2D(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length;
        var raio = Math.min(W, H) * 0.34 * (1 + (cfg.espacamento || 0));
        var av = cfg.avancado || {};
        var inicio = av.inicioPct == null ? 0 : av.inicioPct;
        var fim = av.fimPct == null ? 100 : av.fimPct;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        prop(controle, "ADBE Position").setValue([W / 2, H / 2]);
        slider(controle, "Raio", Math.round(raio));
        var pRot = slider(controle, "Rotacao", 0);
        slider(controle, "Inicio", inicio);
        slider(controle, "Fim", fim);
        controlesComuns(controle, cfg);
        var denom = (fim - inicio >= 99) ? n : Math.max(1, n - 1);
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var base = "var c=thisComp.layer('CONTROLE');var r=c.effect('Raio')(1);" +
                "var ini=c.effect('Inicio')(1)/100*360;var fim=c.effect('Fim')(1)/100*360;" +
                "var ang=c.effect('Rotacao')(1)+c.effect('DeslocamentoInicial')(1)+effect('Offset')(1)" +
                "+ini+(fim-ini)*" + i + "/" + denom + ";var a=degreesToRadians(ang);";
            prop(rig, "ADBE Position").expression = base +
                "[thisComp.width/2+Math.sin(a)*r,thisComp.height/2-Math.cos(a)*r];";
            if (cfg.opcoes && cfg.opcoes.alinharCentro) {
                prop(rig, "ADBE Rotate Z").expression = base + "ang;";
            }
            prop(rig, "ADBE Scale").expression =
                "var s=thisComp.layer('CONTROLE').effect('EscalaGlobal')(1);[s,s];";
        }
        try { pRot = controle.property('ADBE Effect Parade').property('Rotacao').property(1); } catch (eR2) {}
        keyframesGiro(cfg, pRot, dur, n, 360, 1);
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }
    function criarCaminho(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length, formaCaminho = cfg.caminhoForma || "s";
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        prop(controle, "ADBE Position").setValue([W / 2, H / 2]);
        var pProg = slider(controle, "Progresso", 0);
        slider(controle, "Amplitude", Math.round(H * 0.16));
        controlesComuns(controle, cfg);
        var rx = W * 0.36 * (1 + (cfg.espacamento || 0));
        var ry = formaCaminho === "circulo" ? Math.min(rx, H * 0.36) : H * 0.32;
        var hw = W * 0.34, hh = H * 0.3;
        var per = 2 * (2 * hw + 2 * hh);
        var f1 = (2 * hw) / per, f2 = f1 + (2 * hh) / per, f3 = f2 + (2 * hw) / per;
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var base = "var c=thisComp.layer('CONTROLE');" +
                "var u=((" + (i / n) + "+c.effect('Progresso')(1)" +
                "+c.effect('DeslocamentoInicial')(1)/360+effect('Offset')(1)/360)%1+1)%1;";
            if (formaCaminho === "s") {
                prop(rig, "ADBE Position").expression = base +
                    "var amp=c.effect('Amplitude')(1);" +
                    "[-" + Math.round(W * 0.18) + "+u*(thisComp.width+" + Math.round(W * 0.36) + ")," +
                    "thisComp.height/2+Math.sin(u*Math.PI*4)*amp];";
                prop(rig, "ADBE Rotate Z").expression = base +
                    "var amp=c.effect('Amplitude')(1);" +
                    "radiansToDegrees(Math.atan(Math.cos(u*Math.PI*4)*amp*Math.PI*4/thisComp.width));";
                prop(rig, "ADBE Opacity").expression = base +
                    "clamp(linear(Math.min(u,1-u),0,0.08,0,100),0,100);";
            } else if (formaCaminho === "quadrado") {
                prop(rig, "ADBE Position").expression = base +
                    "var hw=" + hw + ";var hh=" + hh + ";var cx=thisComp.width/2;var cy=thisComp.height/2;" +
                    "var x,y;" +
                    "if(u<" + f1 + "){x=cx-hw+u/" + f1 + "*2*hw;y=cy-hh;}" +
                    "else if(u<" + f2 + "){x=cx+hw;y=cy-hh+(u-" + f1 + ")/" + (f2 - f1) + "*2*hh;}" +
                    "else if(u<" + f3 + "){x=cx+hw-(u-" + f2 + ")/" + (f3 - f2) + "*2*hw;y=cy+hh;}" +
                    "else{x=cx-hw;y=cy+hh-(u-" + f3 + ")/" + (1 - f3) + "*2*hh;}[x,y];";
                prop(rig, "ADBE Rotate Z").expression = base +
                    "u<" + f1 + "?0:(u<" + f2 + "?90:(u<" + f3 + "?180:270));";
            } else {
                prop(rig, "ADBE Position").expression = base +
                    "var a=u*Math.PI*2;" +
                    "[thisComp.width/2+Math.sin(a)*" + rx + ",thisComp.height/2-Math.cos(a)*" + ry + "];";
                prop(rig, "ADBE Rotate Z").expression = base +
                    "var a=u*Math.PI*2;" +
                    "radiansToDegrees(Math.atan2(Math.sin(a)*" + ry + ",Math.cos(a)*" + rx + "));";
            }
            prop(rig, "ADBE Scale").expression =
                "var s=thisComp.layer('CONTROLE').effect('EscalaGlobal')(1);[s,s];";
        }
        keyframesGiro(cfg, pProg, dur, n, 1, 1);
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }

    // Modo Grade (inspirado no comportamento do Slides & Grids): fotos em
    // grade com entrada escalonada e flutuacao suave, controles no CONTROLE.
    function criarGrade(cfg, itens, pasta, compExistente) {
        var comp = compAlvo(cfg, pasta, compExistente);
        var W = comp.width, H = comp.height, dur = duracaoAlvo(cfg, comp, compExistente);
        var n = itens.length;
        var cols = Math.ceil(Math.sqrt(n * W / H));
        var rows = Math.ceil(n / cols);
        var margem = Math.min(W, H) * 0.07, gap = Math.min(W, H) * 0.025;
        var cellW = (W - margem * 2 - gap * (cols - 1)) / cols;
        var cellH = (H - margem * 2 - gap * (rows - 1)) / rows;
        var controle = comp.layers.addNull(dur);
        controle.name = "CONTROLE";
        slider(controle, "EscalaGlobal", 100);
        slider(controle, "Flutuacao", 8);
        slider(controle, "AtrasoEntrada", 12);
        for (var i = 0; i < n; i++) {
            var rig = camadaRig(comp, itens[i], "Card " + pad(i + 1), false, cfg, dur);
            var col = i % cols, row = Math.floor(i / cols);
            var cx = margem + col * (cellW + gap) + cellW / 2;
            var cy = margem + row * (cellH + gap) + cellH / 2;
            var tam = tamanhoCard(cfg);
            var escBase = Math.min(cellW / tam.w, cellH / tam.h) * 100;
            prop(rig, "ADBE Position").expression =
                "var c=thisComp.layer('CONTROLE');var f=c.effect('Flutuacao')(1);" +
                "[" + cx + "," + cy + "+Math.sin(time*1.4+" + (i * 0.7).toFixed(2) + ")*f];";
            prop(rig, "ADBE Scale").expression =
                "var c=thisComp.layer('CONTROLE');" +
                "var atraso=" + i + "*c.effect('AtrasoEntrada')(1)/100;" +
                "var e=clamp((time-atraso)/0.7,0,1);" +
                "var sp=1-Math.pow(1-e,3)+Math.sin(e*Math.PI)*0.06*(1-e);" +
                "var s=" + escBase.toFixed(2) + "*c.effect('EscalaGlobal')(1)/100*sp;[s,s];";
            prop(rig, "ADBE Opacity").expression =
                "var atraso=" + i + "*thisComp.layer('CONTROLE').effect('AtrasoEntrada')(1)/100;" +
                "clamp((time-atraso)/0.45,0,1)*100;";
            if (premium(cfg).ativo) tentar(function () { material3D(rig, cfg); });
        }
        try { comp.openInViewer(); } catch (e) {}
        return comp;
    }
    // Camadas selecionadas: precompa cada uma num card do tamanho certo
    // (encaixe cover) e monta o carrossel numa comp nova. Evita rigar camada
    // crua gigante (foto HEIC 4K) na comp ativa, que quebrava no AE novo.
    function precompSelecionadas(cfg, sel, pasta, avisos) {
        var tam = tamanhoCard(cfg), itens = [];
        for (var i = 0; i < sel.length; i++) {
            var camada = sel[i];
            var comp = app.project.items.addComp(
                "Card " + pad(i + 1) + " - " + slug(camada.name),
                tam.w, tam.h, 1, cfg.duracao, 30);
            if (pasta) comp.parentFolder = pasta;
            if (camada.source) {
                var nova = comp.layers.add(camada.source);
                nova.name = camada.name;
                encaixar(nova, camada.source, tam.w, tam.h, tam.w / 2, tam.h / 2, cfg.duracao);
            } else {
                forma(comp, "Fundo card", "retangulo", tam.w, tam.h, 24,
                      cfg._cores.fundo, 100, tam.w / 2, tam.h / 2);
                avisos.push("Camada '" + camada.name + "' sem fonte; virou card de cor.");
            }
            if (premium(cfg).ativo && cfg.opcoes && cfg.opcoes.moldura !== false) {
                var borda = forma(comp, "Moldura", "retangulo", tam.w - 4, tam.h - 4, 22,
                                  [1, 1, 1], 0, tam.w / 2, tam.h / 2);
                tentar(function () {
                    var conteudo = borda.grupo.property("ADBE Vectors Group");
                    var stroke = conteudo.addProperty("ADBE Vector Graphic - Stroke");
                    stroke.property("ADBE Vector Stroke Color").setValue(cfg._cores.destaque);
                    stroke.property("ADBE Vector Stroke Opacity").setValue(65);
                    stroke.property("ADBE Vector Stroke Width").setValue(3);
                });
            }
            itens.push({ comp: comp });
        }
        return itens;
    }
    function criarSlides(cfg, pasta, avisos) {
        var W = cfg.largura, H = cfg.altura;
        var durSlide = cfg.duracao >= 6 ? 4 : cfg.duracao;
        var comps = [], n = cfg.slides.length;
        for (var i = 0; i < n; i++) {
            var comp = criarCard(cfg, cfg.slides[i], i, n, W, H, durSlide, pasta, avisos, { animar: true });
            comp.name = nomeUnico("Slide " + pad(i + 1) + " - " + slug(cfg.slides[i].headline || ""));
            if (cfg.handle) {
                textoPonto(comp, "Handle", cfg.handle, W * 0.085, H * 0.055, cfg,
                    Math.max(26, W * 0.034), cfg._cores.texto, ParagraphJustification.LEFT_JUSTIFY);
            }
            if (cfg.opcoes.arrasta && i < n - 1) {
                var arr = textoPonto(comp, "Arrasta", "arrasta →", W * 0.915, H * 0.055, cfg,
                    Math.max(26, W * 0.034), cfg._cores.destaque, ParagraphJustification.RIGHT_JUSTIFY);
                prop(arr, "ADBE Opacity").setValueAtTime(0, 0);
                prop(arr, "ADBE Opacity").setValueAtTime(durSlide * 0.72, 0);
                prop(arr, "ADBE Opacity").setValueAtTime(durSlide * 0.82, 100);
            }
            if (cfg.opcoes.progresso) {
                var margem = W * 0.085, largura = W - margem * 2;
                var barra = forma(comp, "Progresso", "retangulo", largura, 8, 99,
                                  cfg._cores.destaque, 100, margem + largura / 2, H - 26);
                var rect = barra.shape.property("ADBE Vector Rect Size");
                var posGrupo = barra.grupo.property("ADBE Vector Transform Group")
                                          .property("ADBE Vector Position");
                var yRel = (H - 26) - H / 2;
                rect.setValueAtTime(0, [4, 8]);
                rect.setValueAtTime(durSlide, [largura, 8]);
                posGrupo.setValueAtTime(0, [margem + 2 - W / 2, yRel]);
                posGrupo.setValueAtTime(durSlide, [margem + largura / 2 - W / 2, yRel]);
            }
            comps.push(comp);
        }
        var master = app.project.items.addComp(nomeUnico("CARROSSEL - " + slug(cfg.titulo)),
                                               W, H, 1, durSlide * n, 30);
        master.parentFolder = pasta;
        for (var j = 0; j < n; j++) {
            var layer = master.layers.add(comps[j]);
            layer.name = "Slide " + pad(j + 1);
            layer.startTime = j * durSlide;
        }
        try { master.openInViewer(); } catch (e) {}
        return { master: master, slides: comps };
    }
    var passoAtual = "inicio";
    function criar(json) {
        var cfg = parse(json), avisos = [];
        var MAPA_MODOS = { coverflow: "linear", curvedwall: "cilindro", orbit: "circular2d",
                           stack: "slides", esfera: "circular2d", cccylinder: "cilindro", graderadial: "circular2d", grademorph: "slides", gradeesfera: "circular2d", screenwall: "grade", sequenciador: "slides", textcarousel: "texto3d" };
        if (MAPA_MODOS[cfg.modo]) {
            if (cfg.modo === "cccylinder") { cfg.opcoes = cfg.opcoes || {}; cfg.opcoes.curvatura = 100; }
            cfg.modoOriginal = cfg.modo; cfg.modo = MAPA_MODOS[cfg.modo];
        }
        passoAtual = "preparar dados";
        cacheMidia = {};
        cfg._cores = { fundo: hex(cfg.cores.fundo), texto: hex(cfg.cores.texto),
                       destaque: hex(cfg.cores.destaque) };
        var selecionadas = cfg.fonteItens === "selecionadas" && cfg.modo !== "slides";
        if (!selecionadas && (!cfg.slides || cfg.slides.length < 2)) {
            throw new Error("Preencha pelo menos 2 cards.");
        }
        app.beginUndoGroup("Criar carrossel animado");
        try {
            var renderComps = [], mensagem = "", pastaNome = "";
            if (selecionadas) {
                passoAtual = "ler camadas selecionadas";
                var compAtiva = app.project.activeItem;
                if (!compAtiva || !(compAtiva instanceof CompItem)) {
                    throw new Error("Abra uma composicao e selecione as camadas do carrossel.");
                }
                var sel = compAtiva.selectedLayers || [];
                if (sel.length < 2) {
                    throw new Error("Selecione pelo menos 2 camadas na comp ativa (Ctrl+clique).");
                }
                var pastaSel = app.project.items.addFolder(nomeUnico("Carrossel - " + slug(cfg.titulo)));
                pastaNome = pastaSel.name;
                passoAtual = "precompar camadas selecionadas";
                var pastaCardsSel = app.project.items.addFolder("Cards e midias");
                pastaCardsSel.parentFolder = pastaSel;
                var itensSel = precompSelecionadas(cfg, sel, pastaCardsSel, avisos);
                passoAtual = "montar carrossel (" + cfg.modo + ")";
                var mainSel;
                if (cfg.modo === "grade") {
                    mainSel = criarGrade(cfg, itensSel, pastaSel, null);
                } else if (cfg.modo === "linear" || cfg.modo === "exponencial") {
                    mainSel = criarLinear(cfg, itensSel, pastaSel, null, cfg.modo === "exponencial");
                } else if (cfg.modo === "circular2d") {
                    mainSel = criarCircular2D(cfg, itensSel, pastaSel, null);
                } else if (cfg.modo === "caminho") {
                    mainSel = criarCaminho(cfg, itensSel, pastaSel, null);
                } else {
                    var versoSel = (cfg.opcoes.verso && cfg.modo !== "texto3d")
                        ? criarVerso(cfg, tamanhoCard(cfg).w, tamanhoCard(cfg).h, cfg.duracao, pastaSel) : null;
                    mainSel = criarAnel(cfg, itensSel, versoSel, pastaSel, avisos, null);
                }
                renderComps.push(mainSel.name);
                passoAtual = "adicionar carrossel na sua composicao";
                tentar(function () {
                    var camadaCarrossel = compAtiva.layers.add(mainSel);
                    camadaCarrossel.name = "ORBE - " + mainSel.name;
                    var esc = Math.min(compAtiva.width / mainSel.width,
                                       compAtiva.height / mainSel.height) * 100;
                    camadaCarrossel.property("ADBE Transform Group")
                        .property("ADBE Scale").setValue([esc, esc]);
                    camadaCarrossel.property("ADBE Transform Group")
                        .property("ADBE Position").setValue([compAtiva.width / 2, compAtiva.height / 2]);
                    camadaCarrossel.moveToBeginning();
                });
                mensagem = "Pronto: " + sel.length + " fotos/videos viraram " + sel.length + " cards na sequencia exclusiva '" +
                    mainSel.name + "'. Ele ja entrou na sua composicao como camada no topo, e as fotos ficaram guardadas em Cards e midias.";
            } else {
                passoAtual = "criar pastas";
                var pasta = app.project.items.addFolder(nomeUnico("Carrossel - " + slug(cfg.titulo)));
                pastaNome = pasta.name;
                var pastaCards = app.project.items.addFolder("Cards e midias");
                pastaCards.parentFolder = pasta;
                if (cfg.modo === "slides") {
                    var r = criarSlides(cfg, pasta, avisos);
                    for (var s = 0; s < r.slides.length; s++) renderComps.push(r.slides[s].name);
                    mensagem = "Pronto: " + r.slides.length + " slides animados + comp master '" +
                               r.master.name + "'. Renderize os slides em ordem para postar o carrossel.";
                } else {
                    var tam = tamanhoCard(cfg), itens = [];
                    passoAtual = "criar cards";
                    for (var i = 0; i < cfg.slides.length; i++) {
                        itens.push({ comp: criarCard(cfg, cfg.slides[i], i, cfg.slides.length,
                            tam.w, tam.h, cfg.duracao, pastaCards, avisos,
                            { transparente: cfg.modo === "texto3d", animar: false }) });
                    }
                    var main;
                    passoAtual = "montar carrossel (" + cfg.modo + ")";
                    if (cfg.modo === "grade") {
                        main = criarGrade(cfg, itens, pasta, null);
                    } else if (cfg.modo === "linear" || cfg.modo === "exponencial") {
                        main = criarLinear(cfg, itens, pasta, null, cfg.modo === "exponencial");
                    } else if (cfg.modo === "circular2d") {
                        main = criarCircular2D(cfg, itens, pasta, null);
                    } else if (cfg.modo === "caminho") {
                        main = criarCaminho(cfg, itens, pasta, null);
                    } else {
                        var verso = (cfg.opcoes.verso && cfg.modo !== "texto3d")
                            ? criarVerso(cfg, tam.w, tam.h, cfg.duracao, pastaCards) : null;
                        main = criarAnel(cfg, itens, verso, pasta, avisos, null);
                    }
                    renderComps.push(main.name);
                    mensagem = "Pronto: comp '" + main.name + "' com " + itens.length +
                        " cards. Ajuste ao vivo na camada CONTROLE e troque imagens nas " +
                        "comps 'Midia 01...' ou pelo botao Atualizar midias.";
                }
            }
            app.endUndoGroup();
            if (avisos.length) mensagem += "\nAvisos: " + avisos.join(" | ");
            return stringify({ ok: true, message: mensagem, pasta: pastaNome, renderComps: renderComps });
        } catch (e) {
            try { app.endUndoGroup(); } catch (e2) {}
            throw new Error("[" + passoAtual + "] " + e.toString());
        }
    }
    function atualizarMidias(json) {
        var dados = parse(json), avisos = [], trocadas = 0;
        cacheMidia = {};
        var pasta = acharItem(dados.pasta);
        var pastaCards = pasta ? acharNaPasta(pasta, "Cards e midias") : null;
        app.beginUndoGroup("Atualizar midias do carrossel");
        try {
            for (var i = 0; i < dados.slides.length; i++) {
                var caminho = dados.slides[i].imagem;
                if (!caminho) continue;
                var comp = acharNaPasta(pastaCards, "Midia " + pad(i + 1));
                if (!comp) { avisos.push("Midia " + pad(i + 1) + " nao encontrada."); continue; }
                var item = importar(caminho, pastaCards, avisos);
                if (!item) continue;
                var camada = null;
                for (var j = 1; j <= comp.numLayers; j++) {
                    if (comp.layer(j).name === "MIDIA") { camada = comp.layer(j); break; }
                }
                if (camada && camada.source) {
                    camada.replaceSource(item, false);
                } else {
                    camada = comp.layers.add(item);
                    camada.name = "MIDIA";
                }
                encaixar(camada, item, comp.width, comp.height, comp.width / 2, comp.height / 2, comp.duration);
                trocadas++;
            }
            app.endUndoGroup();
        } catch (e) {
            try { app.endUndoGroup(); } catch (e2) {}
            throw e;
        }
        var msg = trocadas + " midia(s) atualizada(s) nos cards, sem refazer o carrossel.";
        if (avisos.length) msg += "\nAvisos: " + avisos.join(" | ");
        return stringify({ ok: trocadas > 0, message: msg });
    }
    function render(json) {
        var dados = parse(json);
        if (!dados.comps || !dados.comps.length) throw new Error("Crie o carrossel antes de renderizar.");
        var pastaSaida = Folder.selectDialog("Escolha a pasta para salvar os videos do carrossel");
        if (!pastaSaida) return stringify({ ok: false, message: "Render cancelado: nenhuma pasta escolhida." });
        var templates = ["H.264 - Match Render Settings - 15 Mbps",
                         "H.264 - Match Render Settings - 40 Mbps", "H.264"];
        var adicionadas = 0;
        for (var i = 0; i < dados.comps.length; i++) {
            var comp = acharItem(dados.comps[i]);
            if (!comp || !(comp instanceof CompItem)) continue;
            var item = app.project.renderQueue.items.add(comp);
            var saida = item.outputModule(1);
            var usouH264 = false;
            for (var t = 0; t < templates.length && !usouH264; t++) {
                try { saida.applyTemplate(templates[t]); usouH264 = true; } catch (e) {}
            }
            saida.file = new File(pastaSaida.fsName + "/" + slug(comp.name) + (usouH264 ? ".mp4" : ".mov"));
            adicionadas++;
        }
        return stringify({ ok: adicionadas > 0,
            message: adicionadas + " comp(s) na fila de render, saida em " + pastaSaida.fsName +
                     ". Confira a fila (Ctrl+Alt+0) e clique em Renderizar." });
    }
    // Preview animado REAL: renderiza N frames da comp em PNG (saveFrameToPng,
    // assincrono) numa pasta temporaria; o painel le os arquivos e anima.
    function preview(json) {
        var dados = parse(json);
        var comp = acharItem(dados.comp);
        if (!comp || !(comp instanceof CompItem)) {
            throw new Error("Crie o carrossel antes do preview.");
        }
        if (typeof comp.saveFrameToPng !== "function") {
            throw new Error("Esta versao do After Effects nao tem saveFrameToPng (precisa AE 2022+ atualizado).");
        }
        var frames = Math.max(8, Math.min(48, dados.frames || 24));
        var pasta = new Folder(Folder.temp.fsName + "/carrossel-preview-" + new Date().getTime());
        if (!pasta.exists) pasta.create();
        var arquivos = [], i;
        var fatorAnterior = null;
        tentar(function () { fatorAnterior = comp.resolutionFactor; comp.resolutionFactor = [2, 2]; });
        for (i = 0; i < frames; i++) {
            var t = comp.duration * i / frames;
            var arquivo = new File(pasta.fsName + "/frame-" + pad(i) + ".png");
            comp.saveFrameToPng(t, arquivo);
            arquivos.push(arquivo.fsName);
        }
        if (fatorAnterior) tentar(function () { comp.resolutionFactor = fatorAnterior; });
        return stringify({ ok: true, pasta: pasta.fsName, arquivos: arquivos,
                           duracao: comp.duration, frames: frames,
                           message: "Renderizando " + frames + " frames do preview..." });
    }
    return { criar: criar, atualizarMidias: atualizarMidias, render: render,
             preview: preview, stringify: stringify };
})();

function CARROSSEL_ping() {
    return CARROSSEL.stringify({ ok: true, versaoAE: app.version });
}
function CARROSSEL_escolherMidia() {
    var arquivo = File.openDialog("Escolha uma imagem ou video para o card",
        "Midia:*.png;*.jpg;*.jpeg;*.webp;*.mp4;*.mov;*.gif", false);
    if (!arquivo) return CARROSSEL.stringify({ ok: false, cancelado: true, message: "Cancelado." });
    return CARROSSEL.stringify({ ok: true, caminho: arquivo.fsName });
}
function CARROSSEL_criar(json) {
    try { return CARROSSEL.criar(json); }
    catch (e) { return CARROSSEL.stringify({ ok: false, message: "Erro ao criar: " + e.toString() }); }
}
function CARROSSEL_atualizarMidias(json) {
    try { return CARROSSEL.atualizarMidias(json); }
    catch (e) { return CARROSSEL.stringify({ ok: false, message: "Erro ao atualizar: " + e.toString() }); }
}
function CARROSSEL_render(json) {
    try { return CARROSSEL.render(json); }
    catch (e) { return CARROSSEL.stringify({ ok: false, message: "Erro no render: " + e.toString() }); }
}

function CARROSSEL_exportar3D(json) {
    var comp = app.project.activeItem;
    if (!comp || !(comp instanceof CompItem)) return JSON.stringify({ ok: false, message: "Abra a comp do carrossel." });
    var dados = { comp: comp.name, largura: comp.width, altura: comp.height, duracao: comp.duration, camadas: [] };
    for (var i = 1; i <= comp.numLayers; i++) {
        var l = comp.layer(i), item = { nome: l.name, tipo: l instanceof CameraLayer ? "camera" : (l.threeDLayer ? "3d" : "2d") };
        try { item.posicao = l.transform.position.value; } catch (e) {}
        try { item.rotacao = [l.transform.xRotation.value, l.transform.yRotation.value, l.transform.zRotation.value]; } catch (e2) {}
        dados.camadas.push(item);
    }
    var f = File.saveDialog("Exportar ponte 3D (JSON)", "*.json");
    if (!f) return JSON.stringify({ ok: false, cancelado: true });
    f.encoding = "UTF-8"; f.open("w"); f.write(JSON.stringify(dados, null, 2)); f.close();
    return JSON.stringify({ ok: true, arquivo: f.fsName, camadas: dados.camadas.length });
}
function CARROSSEL_preview(json) {
    try { return CARROSSEL.preview(json); }
    catch (e) { return CARROSSEL.stringify({ ok: false, message: "Erro no preview: " + e.toString() }); }
}

function CARROSSEL_selecao() {
    try {
        var comp = app.project.activeItem;
        if (!comp || !(comp instanceof CompItem)) return CARROSSEL.stringify({ ok: true, total: 0, nomes: [] });
        var sel = comp.selectedLayers || [], nomes = [];
        for (var i = 0; i < sel.length; i++) nomes.push(sel[i].name);
        return CARROSSEL.stringify({ ok: true, total: sel.length, nomes: nomes, comp: comp.name });
    } catch (e) { return CARROSSEL.stringify({ ok: false, total: 0, nomes: [] }); }
}
function CARROSSEL_importarCompAE(caminhoAep, nomeComp) {
    try {
        if (!app.project) throw new Error("Abra um projeto no Premiere primeiro.");
        var ok = false;
        try { ok = app.project.importAEComps(caminhoAep, [nomeComp]); } catch (e1) {}
        if (!ok) {
            try { ok = app.project.importFiles([caminhoAep], true, app.project.rootItem, false); }
            catch (e2) {}
        }
        if (!ok) throw new Error("Premiere nao importou a comp do After Effects.");
        return CARROSSEL.stringify({ ok: true, message: "Sequencia exclusiva '" + nomeComp +
            "' importada via Dynamic Link. Arraste p/ timeline; clique duplo abre no After Effects p/ editar." });
    } catch (e) {
        return CARROSSEL.stringify({ ok: false, message: "Erro no Dynamic Link: " + e.toString() });
    }
}
