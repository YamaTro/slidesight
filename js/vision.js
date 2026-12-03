(function () {
  "use strict";

  // Viénot 1999 (protan/deutan) and Brettel 1997 (tritan), in linear sRGB.
  const matrices = {
    protanopia: [0.10889, 0.89111, 0, 0.10889, 0.89111, 0, 0.00447, -0.00447, 1],
    deuteranopia: [0.29031, 0.70969, 0, 0.29031, 0.70969, 0, -0.02197, 0.02197, 1],
    tritanopia: [1.01354, 0.14268, -0.15622, -0.01181, 0.87561, 0.13619, 0.07707, 0.81208, 0.11085],
    achromatopsia: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]
  };
  const tritanSecond = [0.93337, 0.19999, -0.13336, 0.05809, 0.82565, 0.11626, -0.37923, 1.13825, 0.24098];
  const washout = {
    dark: { black: 0, white: 1, gamma: 1 },
    lit: { black: 0.10, white: 0.88, gamma: 0.95 },
    glare: { black: 0.26, white: 0.81, gamma: 0.90 }
  };
  const radii = { front: 0, mid: 1, back: 4 };

  function srgbToLinear(value) {
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }

  function linearToSrgb(value) {
    return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
  }

  const linear = Float64Array.from({ length: 256 }, (_, i) => srgbToLinear(i / 255));
  const transferSteps = 8192;
  const projectorTables = Object.fromEntries(Object.entries(washout).map(([name, preset]) => [
    name, Uint8ClampedArray.from({ length: transferSteps + 1 }, (_, i) => {
      const tone = preset.black + (preset.white - preset.black) * (i / transferSteps) ** preset.gamma;
      return 255 * linearToSrgb(tone);
    })
  ]));
  const projectorBytes = Object.fromEntries(Object.entries(projectorTables).map(([name, table]) => [
    name, Uint8ClampedArray.from(linear, (value) => table[Math.round(value * transferSteps)])
  ]));

  function transform(pixels, vision = "normal", projector = "dark") {
    if (vision === "normal" && projector === "dark") return pixels.slice();

    const output = new Uint8ClampedArray(pixels.length);
    const table = projectorTables[projector];
    const matrix = matrices[vision];
    if (!matrix) {
      const lookup = projectorBytes[projector];
      for (let i = 0; i < pixels.length; i += 4) {
        output[i] = lookup[pixels[i]];
        output[i + 1] = lookup[pixels[i + 1]];
        output[i + 2] = lookup[pixels[i + 2]];
        output[i + 3] = pixels[i + 3];
      }
      return output;
    }

    const tritan = vision === "tritanopia";
    let previous = -1;
    let red = 0;
    let green = 0;
    let blue = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r8 = pixels[i];
      const g8 = pixels[i + 1];
      const b8 = pixels[i + 2];
      const key = (r8 << 16) | (g8 << 8) | b8;
      if (key !== previous) {
        const r = linear[r8];
        const g = linear[g8];
        const b = linear[b8];
        const m = tritan && 0.03901 * r - 0.02788 * g - 0.01113 * b < 0 ? tritanSecond : matrix;
        red = table[transferIndex(m[0] * r + m[1] * g + m[2] * b)];
        green = table[transferIndex(m[3] * r + m[4] * g + m[5] * b)];
        blue = table[transferIndex(m[6] * r + m[7] * g + m[8] * b)];
        previous = key;
      }
      output[i] = red;
      output[i + 1] = green;
      output[i + 2] = blue;
      output[i + 3] = pixels[i + 3];
    }
    return output;
  }

  function transferIndex(value) {
    return Math.round(Math.min(1, Math.max(0, value)) * transferSteps);
  }

  function reflectedIndex(index, size) {
    if (index < 0) return -index - 1;
    if (index >= size) return 2 * size - index - 1;
    return index;
  }

  function blurPass(source, target, length, lines, step, lineStep, radius) {
    const divisor = 1 / (2 * radius + 1);
    const entering = Int32Array.from({ length }, (_, i) => reflectedIndex(i + radius + 1, length) * step);
    const leaving = Int32Array.from({ length }, (_, i) => reflectedIndex(i - radius, length) * step);

    for (let line = 0; line < lines; line++) {
      const start = line * lineStep;
      let red = 0;
      let green = 0;
      let blue = 0;
      for (let offset = -radius; offset <= radius; offset++) {
        const i = start + reflectedIndex(offset, length) * step;
        red += source[i];
        green += source[i + 1];
        blue += source[i + 2];
      }

      let i = start;
      for (let position = 0; position < length; position++, i += step) {
        target[i] = red * divisor;
        target[i + 1] = green * divisor;
        target[i + 2] = blue * divisor;
        target[i + 3] = source[i + 3];
        const add = start + entering[position];
        const remove = start + leaving[position];
        red += source[add] - source[remove];
        green += source[add + 1] - source[remove + 1];
        blue += source[add + 2] - source[remove + 2];
      }
    }
  }

  function boxBlur(pixels, width, height, radius) {
    if (!radius) return pixels.slice();
    const horizontal = new Uint8ClampedArray(pixels.length);
    const output = new Uint8ClampedArray(pixels.length);
    const stride = width * 4;
    blurPass(pixels, horizontal, width, height, 4, stride, Math.min(width - 1, radius));
    blurPass(horizontal, output, height, width, stride, 4, Math.min(height - 1, radius));
    return output;
  }

  function luminance(r, g, b) {
    return 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
  }

  function luminanceAt(pixels, index) {
    return luminance(pixels[index], pixels[index + 1], pixels[index + 2]);
  }

  function contrast(lighter, darker) {
    return (Math.max(lighter, darker) + 0.05) / (Math.min(lighter, darker) + 0.05);
  }

  function contrastRatio(first, second) {
    return contrast(luminanceAt(first, 0), luminanceAt(second, 0));
  }

  function edgeStrength(pixels, a, b) {
    return Math.max(
      Math.abs(pixels[a] - pixels[b]),
      Math.abs(pixels[a + 1] - pixels[b + 1]),
      Math.abs(pixels[a + 2] - pixels[b + 2])
    );
  }

  function colorDistanceSquared(pixels, a, b) {
    const red = pixels[a] - pixels[b];
    const green = pixels[a + 1] - pixels[b + 1];
    const blue = pixels[a + 2] - pixels[b + 2];
    return red * red + green * green + blue * blue;
  }

  function paletteKey(r, g, b) {
    return ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
  }

  function prepare(pixels, width, height) {
    const edges = [];
    const bins = new Map();
    const stride = width * 4;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const a = y * stride + x * 4;
        if ((x + y) % 2 === 0) {
          if (x + 1 < width && edgeStrength(pixels, a, a + 4) >= 14) edges.push(a, a + 4);
          if (y + 1 < height && edgeStrength(pixels, a, a + stride) >= 14) edges.push(a, a + stride);
        }
        if (x % 3 !== 0 || y % 3 !== 0) continue;

        const r = pixels[a];
        const g = pixels[a + 1];
        const b = pixels[a + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) < 32) continue;
        const key = paletteKey(r, g, b);
        const bin = bins.get(key) || { r: 0, g: 0, b: 0, count: 0 };
        bin.r += r;
        bin.g += g;
        bin.b += b;
        bin.count++;
        bins.set(key, bin);
      }
    }

    const palette = Uint8ClampedArray.from([...bins.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
      .flatMap(({ r, g, b, count }) => [r / count, g / count, b / count, 255]));
    const pairs = Int32Array.from(edges);
    const edgeContrast = new Float64Array(pairs.length / 2);
    for (let i = 0; i < pairs.length; i += 2) {
      edgeContrast[i / 2] = contrast(luminanceAt(pixels, pairs[i]), luminanceAt(pixels, pairs[i + 1]));
    }
    return { pixels, width, height, pairs, edgeContrast, palette };
  }

  function globalContrast(pixels) {
    let low = 1;
    let high = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const value = luminanceAt(pixels, i);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    return contrast(high, low);
  }

  function detail(pixels, width) {
    let total = 0;
    const stride = width * 4;
    for (let row = 0; row < pixels.length; row += stride) {
      for (let i = row; i < row + stride; i += 4) {
        if (i > row) total += channelDifference(pixels, i, i - 4);
        if (row > 0) total += channelDifference(pixels, i, i - stride);
      }
    }
    return total;
  }

  function channelDifference(pixels, a, b) {
    return Math.abs(pixels[a] - pixels[b]) + Math.abs(pixels[a + 1] - pixels[b + 1])
      + Math.abs(pixels[a + 2] - pixels[b + 2]);
  }

  function retention(before, after) {
    return before === 0 ? 100 : Math.round(Math.min(1, after / before) * 100);
  }

  function contrastSurvival(analysis, projected) {
    let originalTotal = 0;
    let projectedTotal = 0;
    for (let i = 0; i < analysis.pairs.length; i += 2) {
      const original = analysis.edgeContrast[i / 2] - 1;
      if (original < 0.15) continue;
      const a = analysis.pairs[i];
      const b = analysis.pairs[i + 1];
      const measured = contrast(luminanceAt(projected, a), luminanceAt(projected, b)) - 1;
      originalTotal += original;
      projectedTotal += Math.min(original, measured);
    }
    return retention(originalTotal, projectedTotal);
  }

  function colorRetention(palette, vision) {
    if (vision === "normal") return 100;
    const result = transform(palette, vision);
    let originalTotal = 0;
    let simulatedTotal = 0;
    for (let a = 0; a < palette.length; a += 4) {
      for (let b = a + 4; b < palette.length; b += 4) {
        const original = Math.sqrt(colorDistanceSquared(palette, a, b));
        if (original < 60) continue;
        originalTotal += original;
        simulatedTotal += Math.min(original, Math.sqrt(colorDistanceSquared(result, a, b)));
      }
    }
    return retention(originalTotal, simulatedTotal);
  }

  function fixHints(contrastScore, colorScore, distanceScore) {
    const fixes = [];
    if (contrastScore < 85) fixes.push([
      "Use darker text on light backgrounds.",
      "Replace pale fills with a higher-contrast palette."
    ]);
    if (colorScore < 85) fixes.push([
      "Label chart series directly so viewers can identify each group.",
      "Use hatching or distinct shapes to distinguish similar colors."
    ]);
    if (distanceScore < 97) fixes.push([
      "Enlarge small labels and use heavier strokes.",
      "Remove low-priority detail that competes with the main message."
    ]);
    return fixes.length === 1 ? fixes[0] : fixes.map(([primary]) => primary);
  }

  function simulate(analysis, { vision = "normal", projector = "dark", distance = "front" } = {}) {
    const { pixels, width, height, palette } = analysis;
    const projected = transform(pixels, vision, projector);
    const radius = radii[distance];
    const simulated = radius ? boxBlur(projected, width, height, radius) : projected;
    const contrastScore = vision === "normal" && projector === "dark" ? 100 : contrastSurvival(analysis, projected);
    const colorScore = colorRetention(palette, vision);
    const distanceScore = radius ? retention(detail(projected, width), detail(simulated, width)) : 100;
    const score = Math.round((contrastScore + colorScore + distanceScore) / 3);
    return { pixels: simulated, score, contrastScore, colorScore, distanceScore,
      hints: fixHints(contrastScore, colorScore, distanceScore) };
  }

  function collapsedColors(palette, vision) {
    const cvd = transform(palette, vision);
    const collapsed = new Uint8ClampedArray(512);
    for (let a = 0; a < palette.length; a += 4) {
      for (let b = a + 4; b < palette.length; b += 4) {
        if (!colorsCollide(colorDistanceSquared(palette, a, b), colorDistanceSquared(cvd, a, b))) continue;
        collapsed[paletteKey(palette[a], palette[a + 1], palette[a + 2])] = 1;
        collapsed[paletteKey(palette[b], palette[b + 1], palette[b + 2])] = 1;
      }
    }
    return collapsed;
  }

  function colorsCollide(before, after) {
    return before >= 48 ** 2 && after < 30 ** 2 && after < before * 0.4 ** 2;
  }

  function riskMap(analysis, simulated, vision = "normal") {
    const { pixels, width, height, pairs, edgeContrast, palette } = analysis;
    const cvd = vision === "normal" ? null : transform(pixels, vision);
    const collapsed = cvd ? collapsedColors(palette, vision) : null;
    const tileSize = 4;
    const columns = Math.ceil(width / tileSize);
    const tiles = new Uint8ClampedArray(columns * Math.ceil(height / tileSize));

    for (let i = 0; i < pairs.length; i += 2) {
      const a = pairs[i];
      const b = pairs[i + 1];
      const after = contrast(luminanceAt(simulated, a), luminanceAt(simulated, b));
      const before = edgeContrast[i / 2];
      const contrastLoss = after < 3 && before - after > 0.04;
      const colorLoss = cvd && (
        collapsed[paletteKey(pixels[a], pixels[a + 1], pixels[a + 2])] ||
        collapsed[paletteKey(pixels[b], pixels[b + 1], pixels[b + 2])] ||
        colorsCollide(colorDistanceSquared(pixels, a, b), colorDistanceSquared(cvd, a, b))
      );
      if (!contrastLoss && !colorLoss) continue;

      const pixel = a / 4;
      const x = Math.floor((pixel % width) / tileSize);
      const y = Math.floor(Math.floor(pixel / width) / tileSize);
      const tile = y * columns + x;
      const severity = colorLoss || (before >= 3 && after < 2) ? 2 : 1;
      tiles[tile] = Math.max(tiles[tile], severity);
    }

    // Give the edge enough screen area to remain visible on a scaled preview.
    const overlay = new Uint8ClampedArray(pixels.length);
    for (let tile = 0; tile < tiles.length; tile++) {
      const severity = tiles[tile];
      if (!severity) continue;
      const x = (tile % columns) * tileSize;
      const y = Math.floor(tile / columns) * tileSize;
      for (let row = Math.max(0, y - 2); row < Math.min(height, y + tileSize + 2); row++) {
        for (let col = Math.max(0, x - 2); col < Math.min(width, x + tileSize + 2); col++) {
          const index = (row * width + col) * 4;
          const alpha = severity === 2 ? 180 : 155;
          if (overlay[index + 3] >= alpha) continue;
          overlay[index] = severity === 2 ? 229 : 255;
          overlay[index + 1] = severity === 2 ? 54 : 167;
          overlay[index + 2] = severity === 2 ? 43 : 13;
          overlay[index + 3] = alpha;
        }
      }
    }
    return overlay;
  }

  const api = { srgbToLinear, linearToSrgb, contrastRatio, transform, boxBlur, globalContrast, detail, prepare, simulate, riskMap };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.SlideSightVision = api;
})();
