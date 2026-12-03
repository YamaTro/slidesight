"use strict";

const assert = require("node:assert/strict");
const vision = require("../js/vision.js");

function check(name, test) {
  try {
    test();
    console.log("PASS " + name);
  } catch (error) {
    console.error("FAIL " + name + " — " + error.message);
    process.exitCode = 1;
  }
}

check("sRGB round-trip", () => {
  for (let i = 0; i <= 255; i++) {
    const channel = i / 255;
    assert.ok(Math.abs(vision.linearToSrgb(vision.srgbToLinear(channel)) - channel) < 1e-12,
      "round-trip drift for byte " + i);
  }
});

check("black/white contrast = 21.0:1", () => {
  assert.equal(vision.contrastRatio(Uint8ClampedArray.of(0, 0, 0), Uint8ClampedArray.of(255, 255, 255)), 21);
});

check("red/green convergence under Deuteranopia", () => {
  const swatches = Uint8ClampedArray.of(255, 0, 0, 255, 0, 255, 0, 255);
  const simulated = vision.transform(swatches, "deuteranopia");
  const distance = (pixels) => Math.hypot(pixels[0] - pixels[4], pixels[1] - pixels[5], pixels[2] - pixels[6]);
  assert.ok(distance(simulated) < distance(swatches) / 2, "red and green stayed too far apart");
  assert.deepEqual(swatches, Uint8ClampedArray.of(255, 0, 0, 255, 0, 255, 0, 255));
});

const width = 48;
const height = 32;
const pixels = new Uint8ClampedArray(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4;
    const value = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0 ? 16 : 245;
    pixels.set([value, value, value, 255], index);
  }
}

const analysis = vision.prepare(pixels, width, height);

check("washout monotonicity", () => {
  const settings = ["dark", "lit", "glare"];
  const contrast = settings.map((projector) => vision.globalContrast(vision.transform(pixels, "normal", projector)));
  assert.ok(contrast[0] > contrast[1] && contrast[1] > contrast[2], "contrast by preset: " + contrast);
  const survival = settings.map((projector) => vision.simulate(analysis, { projector }).contrastScore);
  assert.ok(survival[0] > survival[1] && survival[1] > survival[2], "contrast survival by preset: " + survival);
});

check("blur monotonicity", () => {
  const variants = [pixels, vision.boxBlur(pixels, width, height, 1), vision.boxBlur(pixels, width, height, 4)];
  const detail = variants.map((variant) => vision.detail(variant, width));
  assert.ok(detail[0] > detail[1] && detail[1] > detail[2], "detail by preset: " + detail);
  const scores = ["front", "mid", "back"].map((distance) => vision.simulate(analysis, { distance }).distanceScore);
  assert.ok(scores[0] > scores[1] && scores[1] > scores[2], "detail retention by preset: " + scores);
  const contrast = variants.map(vision.globalContrast);
  assert.ok(contrast[0] >= contrast[1] && contrast[1] >= contrast[2], "blur raised contrast: " + contrast);
});

check("score within 0–100", () => {
  const settings = { vision: "deuteranopia", projector: "lit", distance: "mid" };
  const baseline = vision.simulate(analysis);
  const stressed = vision.simulate(analysis, settings);
  const flat = vision.prepare(Uint8ClampedArray.of(42, 42, 42, 255), 1, 1);
  for (const result of [baseline, stressed, vision.simulate(flat, settings)]) {
    for (const key of ["score", "contrastScore", "colorScore", "distanceScore"]) {
      assert.ok(Number.isInteger(result[key]) && result[key] >= 0 && result[key] <= 100, key + " is out of bounds");
    }
  }
  assert.ok(stressed.score < baseline.score, "stressed score should fall");
  assert.deepEqual(vision.simulate(analysis, settings), stressed, "identical settings should give identical results");
});

check("risk heatmap marks affected edges and leaves flat areas clear", () => {
  const size = 24;
  const image = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = x < 12 ? 145 : 220;
      image.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  const source = vision.prepare(image, size, size);
  const glare = vision.simulate(source, { projector: "glare" });
  const risk = vision.riskMap(source, glare.pixels);
  const alpha = (x, y) => risk[(y * size + x) * 4 + 3];
  assert.ok(alpha(11, 12) > 0, "lost contrast should highlight the edge");
  assert.equal(alpha(1, 12), 0, "flat background should stay clear");
  assert.equal(alpha(22, 12), 0, "flat background should stay clear");
  assert.ok(vision.riskMap(source, image).every((value) => value === 0), "unchanged pixels should stay clear");
});
