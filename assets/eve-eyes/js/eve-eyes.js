/* eve-eyes.js — generado por tools/build.py. Sin dependencias.
   EveEyes.mount(el, {variant:"full"|"notch", expression:"normal", autoBlink:true, breathing:true}) */
(function (global) {
  "use strict";
  var EXPRESSIONS = ["normal", "feliz", "muy-feliz", "curiosa", "pensando", "escuchando", "hablando", "dormida", "triste", "sorprendida"], VIEWBOX = {"full": "0 0 200 120", "notch": "14 12 172 84"}, GLOW = {"full": 0.8, "notch": 0.6}, TEMPLATE = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"__VB__\" aria-hidden=\"true\" focusable=\"false\"><defs><filter id=\"__ID__\" filterUnits=\"userSpaceOnUse\" x=\"-4\" y=\"-4\" width=\"208\" height=\"128\"><feGaussianBlur in=\"SourceGraphic\" stdDeviation=\"__SD__\" result=\"b\"/><feComponentTransfer in=\"b\" result=\"h\"><feFuncA type=\"linear\" slope=\"0.5\"/></feComponentTransfer><feMerge><feMergeNode in=\"h\"/><feMergeNode in=\"SourceGraphic\"/></feMerge></filter></defs><g filter=\"url(#__ID__)\"><g class=\"e-eye e-eye-l\" transform=\"translate(62 60)\"><g class=\"e-breath\"><g class=\"e-shape\"><g class=\"e-open\"><ellipse class=\"e-layer e-stroke l-ring\" rx=\"22\" ry=\"20\"/><circle class=\"e-layer e-fill l-dot\" cx=\"9.5\" cy=\"-12\" r=\"2.8\"/></g><path class=\"e-layer e-stroke l-up\" d=\"M-19,6 A19,15 0 0 1 19,6\"/><path class=\"e-layer e-stroke l-sleep\" d=\"M-19,-3 A19,8 0 0 0 19,-3\"/><path class=\"e-layer e-stroke l-sad\" d=\"M-19,-4 A19,12 0 0 0 19,-4\" transform=\"rotate(-12)\"/><path class=\"e-layer e-stroke l-lid\" d=\"M-20,-8 H20 A20,17 0 0 1 -20,-8 Z\"/></g></g></g><g class=\"e-eye e-eye-r\" transform=\"translate(138 60)\"><g class=\"e-breath\"><g class=\"e-shape\"><g class=\"e-open\"><ellipse class=\"e-layer e-stroke l-ring\" rx=\"22\" ry=\"20\"/><circle class=\"e-layer e-fill l-dot\" cx=\"9.5\" cy=\"-12\" r=\"2.8\"/></g><path class=\"e-layer e-stroke l-up\" d=\"M-19,6 A19,15 0 0 1 19,6\"/><path class=\"e-layer e-stroke l-sleep\" d=\"M-19,-3 A19,8 0 0 0 19,-3\"/><path class=\"e-layer e-stroke l-sad\" d=\"M-19,-4 A19,12 0 0 0 19,-4\" transform=\"rotate(12)\"/><path class=\"e-layer e-stroke l-lid\" d=\"M-20,-8 H20 A20,17 0 0 1 -20,-8 Z\"/></g></g></g><g class=\"e-layer l-rays-l\"><line class=\"e-stroke e-ray\" x1=\"31.19\" y1=\"45.63\" x2=\"23.94\" y2=\"42.25\"/><line class=\"e-stroke e-ray\" x1=\"40.15\" y1=\"33.95\" x2=\"35\" y2=\"27.83\"/><line class=\"e-stroke e-ray\" x1=\"53.2\" y1=\"27.16\" x2=\"51.13\" y2=\"19.43\"/></g><g class=\"e-layer l-rays-r\"><line class=\"e-stroke e-ray\" x1=\"168.81\" y1=\"45.63\" x2=\"176.06\" y2=\"42.25\"/><line class=\"e-stroke e-ray\" x1=\"159.85\" y1=\"33.95\" x2=\"165\" y2=\"27.83\"/><line class=\"e-stroke e-ray\" x1=\"146.8\" y1=\"27.16\" x2=\"148.87\" y2=\"19.43\"/></g><g class=\"e-layer e-stroke l-zz\"><path d=\"M0,0 H11 L0,13 H11\" transform=\"translate(150 26)\"/><path d=\"M0,0 H11 L0,13 H11\" transform=\"translate(166 15) scale(.62)\"/></g><g class=\"e-layer l-bars\"><rect class=\"e-fill e-bar\" x=\"90.9\" y=\"74\" width=\"3.2\" height=\"14\" rx=\"1.6\"/><rect class=\"e-fill e-bar\" x=\"95.9\" y=\"74\" width=\"3.2\" height=\"14\" rx=\"1.6\"/><rect class=\"e-fill e-bar\" x=\"100.9\" y=\"74\" width=\"3.2\" height=\"14\" rx=\"1.6\"/><rect class=\"e-fill e-bar\" x=\"105.9\" y=\"74\" width=\"3.2\" height=\"14\" rx=\"1.6\"/></g></g></svg>", uid = 0;

  function EveEyes(el, opts) {
    opts = opts || {};
    this.el = el;
    this.variant = opts.variant === "notch" ? "notch" : "full";
    this.expression = null; this._before = null; this._timer = null;
    var id = "eve-glow-" + (++uid);
    el.classList.add("eve-eyes");
    el.setAttribute("data-variant", this.variant);
    el.innerHTML = TEMPLATE.replace(/__ID__/g, id).replace(/__VB__/g, VIEWBOX[this.variant]).replace(/__SD__/g, GLOW[this.variant]);
    this.set(opts.expression || "normal");
    this.setBreathing(!!opts.breathing);
    this.setAutoBlink(!!opts.autoBlink);
  }
  EveEyes.prototype.set = function (name) {
    if (EXPRESSIONS.indexOf(name) < 0) { console.warn("EveEyes: expresión desconocida «" + name + "»"); return this; }
    this.expression = name;
    this.el.setAttribute("data-expression", name);
    this.el.dispatchEvent(new CustomEvent("eve:expression", { detail: { expression: name } }));
    return this;
  };
  EveEyes.prototype.speak = function (on) {            // on=true: «hablando»; on=false: vuelve a la expresión previa
    if (on) { if (this.expression !== "hablando") this._before = this.expression; this.set("hablando"); }
    else if (this.expression === "hablando") this.set(this._before || "normal");
    return this;
  };
  EveEyes.prototype.blink = function () {
    var el = this.el;
    el.classList.remove("is-blinking"); void el.offsetWidth; el.classList.add("is-blinking");
    setTimeout(function () { el.classList.remove("is-blinking"); }, 240);
    return this;
  };
  EveEyes.prototype.setBreathing = function (on) { this.el.classList.toggle("is-breathing", !!on); return this; };
  EveEyes.prototype.setAutoBlink = function (on, minMs, maxMs) {
    var self = this; minMs = minMs || 2800; maxMs = maxMs || 6500;
    clearTimeout(this._timer);
    if (!on) return this;
    (function next() {
      self._timer = setTimeout(function () {
        if (!document.hidden) self.blink();
        next();
      }, minMs + Math.random() * (maxMs - minMs));
    })();
    return this;
  };
  EveEyes.prototype.destroy = function () { clearTimeout(this._timer); this.el.innerHTML = ""; };

  EveEyes.mount = function (el, opts) { return new EveEyes(el, opts); };
  EveEyes.EXPRESSIONS = EXPRESSIONS.slice();
  if (typeof module !== "undefined" && module.exports) module.exports = EveEyes;
  global.EveEyes = EveEyes;
})(typeof window !== "undefined" ? window : this);
