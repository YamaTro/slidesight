(function () {
  "use strict";

  const vision = window.SlideSightVision;
  const byId = (id) => document.getElementById(id);
  const preview = byId("preview");
  const previewCtx = preview.getContext("2d", { alpha: false });
  const comparison = byId("comparison");
  const slider = byId("split-slider");
  const stage = byId("stage");
  const status = byId("image-status");
  const fileInput = byId("file-input");
  const controls = ["vision", "projector", "distance"].map(byId);
  const samples = [...document.querySelectorAll("[data-sample]")];
  const simCanvas = document.createElement("canvas");
  const simCtx = simCanvas.getContext("2d", { alpha: false });
  const heatCanvas = document.createElement("canvas");
  const heatCtx = heatCanvas.getContext("2d");
  const heatToggle = byId("heatmap-toggle");
  const probeToggle = byId("probe-toggle");
  const exportButton = byId("export-audit");
  const storageKey = "slidesight.conditions";
  const markers = ["A", "B"].map((label) => {
    const marker = document.createElement("span");
    marker.className = "probe-point";
    marker.textContent = label;
    marker.hidden = true;
    marker.setAttribute("aria-hidden", "true");
    comparison.append(marker);
    return marker;
  });

  let original;
  let imageName;
  let analysis;
  let result;
  let heatmap = false;
  let probing = false;
  let points = [];
  let split = 50;
  let renderFrame = 0;
  let uploadVersion = 0;

  function settings() {
    return Object.fromEntries(controls.map((control) => [control.id, control.value]));
  }

  function restoreSettings() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      for (const control of controls) {
        if ([...control.options].some((option) => option.value === saved?.[control.id])) {
          control.value = saved[control.id];
        }
      }
    } catch {
      // Storage may be blocked or unavailable for file URLs.
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(settings()));
    } catch {
      // The controls still work for the current tab.
    }
    updateSimulation();
  }

  function draw() {
    const width = preview.width;
    const height = preview.height;
    const boundary = Math.round(width * split / 100);
    if (boundary > 0) {
      previewCtx.drawImage(original, 0, 0, boundary, height, 0, 0, boundary, height);
    }
    if (boundary < width) {
      const right = width - boundary;
      previewCtx.drawImage(simCanvas, boundary, 0, right, height, boundary, 0, right, height);
      if (heatmap) previewCtx.drawImage(heatCanvas, boundary, 0, right, height, boundary, 0, right, height);
    }
  }

  function requestDraw() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      draw();
    });
  }

  function moveSplit(value) {
    split = Math.max(0, Math.min(100, value));
    comparison.style.setProperty("--split", split + "%");
    slider.dataset.edge = split <= 2 ? "left" : split >= 98 ? "right" : "";
    slider.setAttribute("aria-valuenow", Math.round(split));
    slider.setAttribute("aria-valuetext", Math.round(split) + "% original");
    requestDraw();
  }

  function scorecard() {
    byId("score").textContent = result.score;
    byId("score-dial").style.setProperty("--value", result.score + "%");
    for (const name of ["contrast", "color", "distance"]) {
      const value = result[name + "Score"];
      byId(name + "-value").textContent = value + "%";
      byId(name + "-bar").value = value;
    }
    byId("fix-hints").replaceChildren(...result.hints.map((hint) => {
      const li = document.createElement("li");
      li.textContent = hint;
      return li;
    }));
    byId("no-hints").hidden = result.hints.length > 0;
  }

  function updateSimulation() {
    result = vision.simulate(analysis, settings());
    simCtx.putImageData(new ImageData(result.pixels, analysis.width, analysis.height), 0, 0);
    scorecard();
    if (heatmap) updateHeatmap();
    if (probing) updateProbe();
    requestDraw();
  }

  function updateHeatmap() {
    const { width, height } = analysis;
    const overlay = vision.riskMap(analysis, result.pixels, byId("vision").value);
    heatCtx.putImageData(new ImageData(overlay, width, height), 0, 0);
  }

  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }

  function showImage(canvas, name, sampleKey) {
    original = canvas;
    imageName = name;
    const { width, height } = canvas;
    preview.width = simCanvas.width = heatCanvas.width = width;
    preview.height = simCanvas.height = heatCanvas.height = height;
    comparison.style.setProperty("--canvas-max", (width / height * 48) + "vh");
    const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
    analysis = vision.prepare(pixels, width, height);
    for (const sample of samples) {
      sample.setAttribute("aria-pressed", String(sample.dataset.sample === sampleKey));
    }
    points = [];
    message(name + " · " + width + " × " + height + " px");
    updateSimulation();
  }

  function showSample(key) {
    uploadVersion++;
    const { canvas, name } = window.SlideSightSamples.create(key);
    showImage(canvas, name, key);
  }

  function loadFile(file) {
    if (!file) return;
    const version = ++uploadVersion;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) &&
        !(!file.type && /\.(png|jpe?g|webp)$/i.test(file.name))) {
      message("Choose a PNG, JPG, or WebP image.", true);
      return;
    }

    const reader = new FileReader();
    const fail = () => {
      if (version === uploadVersion) message("This image could not be opened. Try another PNG, JPG, or WebP.", true);
    };
    reader.addEventListener("error", fail);
    reader.addEventListener("load", () => {
      if (version !== uploadVersion) return;
      const image = new Image();
      image.addEventListener("error", fail);
      image.addEventListener("load", () => {
        if (version !== uploadVersion) return;
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 960 / image.naturalWidth, 4096 / image.naturalHeight);
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        showImage(canvas, file.name);
      });
      image.src = reader.result;
    });
    message("Opening " + file.name + "…");
    reader.readAsDataURL(file);
  }

  function sampleAt(pixels, point) {
    const offset = (point.y * analysis.width + point.x) * 4;
    return pixels.subarray(offset, offset + 3);
  }

  function swatch(cell, rgb) {
    const hex = "#" + Array.from(rgb, (channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase();
    const wrapper = document.createElement("span");
    const chip = document.createElement("span");
    wrapper.className = "swatch";
    chip.className = "swatch-chip";
    chip.style.backgroundColor = hex;
    chip.setAttribute("aria-hidden", "true");
    wrapper.append(chip, hex);
    cell.replaceChildren(wrapper);
  }

  function probeRow(view, pixels) {
    const first = sampleAt(pixels, points[0]);
    const second = sampleAt(pixels, points[1]);
    const ratio = vision.contrastRatio(first, second);
    swatch(byId(view + "-a"), first);
    swatch(byId(view + "-b"), second);
    const summary = document.createElement("span");
    summary.className = "probe-ratio";
    summary.append(ratio.toFixed(1) + ":1");
    for (const [level, minimum] of [["AA", 4.5], ["AAA", 7]]) {
      const passes = ratio >= minimum;
      const badge = document.createElement("span");
      badge.className = "wcag-result " + (passes ? "pass" : "fail");
      badge.textContent = level + (passes ? " pass" : " fail");
      summary.append(badge);
    }
    byId(view + "-ratio").replaceChildren(summary);
  }

  function updateProbe() {
    for (const [i, marker] of markers.entries()) {
      const point = points[i];
      marker.hidden = !probing || !point;
      if (marker.hidden) continue;
      marker.style.left = 100 * (point.x + 0.5) / analysis.width + "%";
      marker.style.top = 100 * (point.y + 0.5) / analysis.height + "%";
    }
    const complete = points.length === 2;
    byId("reset-probe").disabled = !points.length;
    byId("probe-results").hidden = !complete;
    byId("probe-instructions").textContent = [
      "Click the preview to place Point A.",
      "Click the preview to place Point B.",
      "Click the preview again to start a new pair."
    ][points.length];
    if (!complete || !probing) return;
    probeRow("original", analysis.pixels);
    probeRow("simulated", result.pixels);
  }

  function collectProbePoint(event) {
    if (!probing) return;
    const bounds = preview.getBoundingClientRect();
    const x = Math.floor((event.clientX - bounds.left) * analysis.width / bounds.width);
    const y = Math.floor((event.clientY - bounds.top) * analysis.height / bounds.height);
    if (x < 0 || y < 0 || x >= analysis.width || y >= analysis.height) return;
    if (points.length === 2) points = [];
    points.push({ x, y });
    updateProbe();
  }

  function makeAuditCard() {
    const card = document.createElement("canvas");
    card.width = 960;
    card.height = 580 + (result.hints.length ? 30 + result.hints.length * 24 : 0);
    const ctx = card.getContext("2d", { alpha: false });
    const ink = "#20232c";
    const muted = "#575d68";
    const accent = "#9c3c24";

    function write(value, x, y, size, color = ink, weight = 600, maxWidth = 880) {
      ctx.font = weight + " " + size + "px system-ui, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, maxWidth);
    }

    function thumbnail(source, x, label) {
      write(label, x, 185, 18);
      const scale = Math.min(430 / source.width, 242 / source.height);
      const w = source.width * scale;
      const h = source.height * scale;
      ctx.fillStyle = "#252934";
      ctx.fillRect(x, 198, 430, 242);
      ctx.drawImage(source, x + (430 - w) / 2, 198 + (242 - h) / 2, w, h);
    }

    ctx.fillStyle = "#f7f7f3";
    ctx.fillRect(0, 0, card.width, card.height);
    write("SlideSight", 40, 45, 18, accent, 800);
    write("Classroom Audit", 40, 85, 34, ink, 800);
    const name = imageName.length > 90 ? imageName.slice(0, 89) + "…" : imageName;
    write(name, 40, 114, 17, muted);
    let tagX = 40;
    for (const control of controls) {
      const label = control.selectedOptions[0].textContent;
      ctx.font = "600 15px system-ui, sans-serif";
      const tagWidth = Math.ceil(ctx.measureText(label).width) + 24;
      ctx.fillStyle = "#fce9df";
      ctx.fillRect(tagX, 128, tagWidth, 26);
      write(label, tagX + 12, 147, 15, accent);
      tagX += tagWidth + 8;
    }
    thumbnail(original, 40, "Original");
    thumbnail(simCanvas, 490, "Simulated");
    write("Room Readiness Score", 40, 475, 19, ink, 750);
    write(result.score + " / 100", 40, 530, 43, accent, 800);
    for (const [i, [label, score]] of [
      ["Contrast Survival", result.contrastScore],
      ["Color Distinctness Retention", result.colorScore],
      ["Distance Detail Retention", result.distanceScore]
    ].entries()) {
      write(label, 490, 477 + i * 29, 16, muted);
      write(score + "%", 863, 477 + i * 29, 16, ink, 750);
    }
    if (result.hints.length) {
      write("Fix hints", 40, 580, 19, ink, 750);
      result.hints.forEach((hint, i) => write("•  " + hint, 40, 605 + 24 * i, 16, muted));
    }
    return card;
  }

  function exportAudit() {
    const status = byId("export-status");
    status.hidden = true;
    exportButton.disabled = true;
    makeAuditCard().toBlob((blob) => {
      exportButton.disabled = false;
      if (!blob) {
        status.textContent = "The Audit Card could not be exported. Try again.";
        status.hidden = false;
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "slidesight-audit-card.png";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, "image/png");
  }

  for (const sample of samples) {
    sample.addEventListener("click", () => showSample(sample.dataset.sample));
  }
  for (const control of controls) {
    control.addEventListener("change", saveSettings);
  }
  byId("worst-case").addEventListener("click", () => {
    const preset = ["deuteranopia", "lit", "mid"];
    controls.forEach((control, i) => { control.value = preset[i]; });
    saveSettings();
  });

  heatToggle.addEventListener("click", () => {
    heatmap = !heatmap;
    heatToggle.setAttribute("aria-pressed", String(heatmap));
    byId("heatmap-legend").hidden = !heatmap;
    if (heatmap) updateHeatmap();
    requestDraw();
  });
  probeToggle.addEventListener("click", () => {
    probing = !probing;
    probeToggle.setAttribute("aria-pressed", String(probing));
    byId("probe-panel").hidden = !probing;
    comparison.classList.toggle("probing", probing);
    updateProbe();
  });
  byId("reset-probe").addEventListener("click", () => {
    points = [];
    updateProbe();
  });
  preview.addEventListener("click", collectProbePoint);
  exportButton.addEventListener("click", exportAudit);

  fileInput.addEventListener("change", () => {
    loadFile(fileInput.files[0]);
    fileInput.value = "";
  });
  stage.addEventListener("dragover", (event) => {
    event.preventDefault();
    stage.classList.add("dragging");
    event.dataTransfer.dropEffect = "copy";
  });
  stage.addEventListener("dragleave", (event) => {
    if (!stage.contains(event.relatedTarget)) stage.classList.remove("dragging");
  });
  stage.addEventListener("drop", (event) => {
    event.preventDefault();
    stage.classList.remove("dragging");
    loadFile(event.dataTransfer.files[0]);
  });

  let pointerOffset;
  slider.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const bounds = comparison.getBoundingClientRect();
    pointerOffset = event.clientX - bounds.left - bounds.width * split / 100;
    slider.setPointerCapture(event.pointerId);
    slider.focus({ preventScroll: true });
  });
  slider.addEventListener("pointermove", (event) => {
    if (!slider.hasPointerCapture(event.pointerId)) return;
    const bounds = comparison.getBoundingClientRect();
    moveSplit(100 * (event.clientX - bounds.left - pointerOffset) / bounds.width);
  });
  slider.addEventListener("keydown", (event) => {
    const keys = { ArrowLeft: split - 2, ArrowRight: split + 2, Home: 0, End: 100 };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    moveSplit(keys[event.key]);
  });

  document.querySelector(".help-link").addEventListener("click", () => { byId("about").open = true; });
  restoreSettings();
  showSample("chart");
})();
