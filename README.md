# SlideSight

**Live demo: https://yamatro.github.io/slidesight/**

Stress-test any presentation slide, chart, or poster against colorblindness, washed-out classroom projectors, and back-of-room viewing distance — right in your browser.

How it works, in four steps:

- **Simulate vision** — sRGB → linear RGB → Viénot/Brettel color-vision deficiency matrices → sRGB (Protanopia, Deuteranopia, Tritanopia, Achromatopsia)
- **Simulate the room** — projector washout (black-level lift + contrast compression) and viewing-distance blur
- **Measure** — WCAG 2.1 contrast survival, color distinctness retention, and distance detail retention
- **Score** — a deterministic Room Readiness Score (0–100) with concrete fix hints, a Risk Heatmap, a 2-Point Eyedropper, and a one-click Audit Card PNG

Works with PowerPoint, Google Slides, Keynote, or Canva — just export a slide as PNG/JPG (or drop in a screenshot). Everything runs 100% locally in your browser; your slides never leave your device.

## Run locally

Open `index.html` in a browser using `file://`, or serve this folder:

```sh
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). SlideSight runs on Canvas 2D and JavaScript with no dependencies or build step. Image processing is local.

Choose a sample, upload a PNG, JPG, or WebP, or drop an image onto the preview. Change the viewing conditions or choose **Worst-Case Classroom**. Drag the split divider, or focus it and use the Left and Right arrow keys. The scorecard reports how much contrast, color distinction, and detail survived, and suggests changes when it detects significant loss.

- Turn on **Risk Heatmap** to highlight problem edges in the simulated view. Amber marks edges that lose contrast and fall below 3:1. Red marks more severe contrast loss or color distinctions that collapse.
- Turn on **2-Point Eyedropper** and click a text pixel and a background pixel. The probe reads those coordinates in both views and shows the sampled colors, contrast, and WCAG AA and AAA results for normal text. [WCAG 2.1 contrast thresholds](https://www.w3.org/TR/WCAG21/#contrast-minimum)
- **Download Audit Card PNG** saves both slide thumbnails, the active conditions, the score, and any fix hints. SlideSight remembers the last-used viewing conditions when browser storage is available.

Uploaded images are resized proportionally to a maximum of 960 pixels wide and 4,096 pixels tall. Transparent pixels are composited on white.

## Simulation and scoring

- SlideSight converts sRGB pixels to linear RGB, applies the vision matrix, and converts back to sRGB. Protanopia and deuteranopia use the Viénot 1999 method. Tritanopia uses the Brettel 1997 two-plane method. Achromatopsia uses the relative luminance of each pixel. [Viénot, Brettel, and Mollon 1999](https://vision.psychol.cam.ac.uk/jdmollon/papers/colourmaps.pdf), [Brettel, Viénot, and Mollon 1997](https://vision.psychol.cam.ac.uk/jdmollon/papers/Dichromatsimulation.pdf), [DaltonLens coefficients](https://github.com/DaltonLens/libDaltonLens/blob/master/svg/cvd_svg_filters.html)
- Projector washout raises the black level, compresses the tone range, and applies a slight gamma shift. Viewing distance uses a horizontal and vertical box blur with reflected edges.
- The Room Readiness Score averages three relative measures. Contrast survival compares [WCAG 2.1 luminance contrast](https://www.w3.org/TR/WCAG21/#dfn-relative-luminance) at original edges before and after the vision and projector transforms. Color retention compares distances between prominent saturated colors before and after the vision transform. Distance detail retention compares neighboring pixel differences before and after blur. A score of 100 represents full measured retention for the chosen conditions. The score depends on the content of the uploaded image and the selected presets.

Run the deterministic math checks:

```sh
node tests/verify.js
```

## AI assistance

AI assistance: This project was designed and built with AI assistance. Idea selection and design advice came from Google's Gemini AI model; the code was written by Codex, an AI coding agent; project coordination, testing, and verification were assisted by Muse, an AI assistant. The participant defined the problem, reviewed and signed off on the verification results, and is responsible for the final submission. All AI assistance is credited here in accordance with the hackathon's submission requirements.

## License

MIT — see [LICENSE](LICENSE).
