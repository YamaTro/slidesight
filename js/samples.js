(function () {
  "use strict";

  const width = 960;
  const height = 540;

  function text(ctx, content, x, y, size, color, weight = 500) {
    ctx.font = weight + " " + size + "px system-ui, sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(content, x, y);
  }

  function fill(ctx, color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function chart(ctx) {
    const ink = "#20263b";
    const muted = "#555d70";
    const red = "#d84044";
    const green = "#3f9640";
    fill(ctx, "#fffdf8", 0, 0, width, height);
    fill(ctx, "#f1f2f3", 596, 0, 364, height);
    fill(ctx, ink, 62, 86, 32, 4);
    text(ctx, "Weekly club attendance", 62, 139, 32, ink, 780);
    text(ctx, "Students per session", 62, 168, 16, muted);

    const baseline = 445;
    for (let value = 0; value <= 60; value += 15) {
      const y = baseline - value * 3.5;
      fill(ctx, value === 0 ? "#7a8190" : "#e4e6e9", 109, y, 431, 1);
      text(ctx, String(value), 69, y + 5, 14, muted);
    }
    const days = [["Mon", 32, 42], ["Tue", 44, 35], ["Wed", 40, 52], ["Thu", 54, 46]];
    days.forEach(([day, first, second], i) => {
      const x = 136 + i * 105;
      fill(ctx, red, x, baseline - first * 3.5, 28, first * 3.5);
      fill(ctx, green, x + 34, baseline - second * 3.5, 28, second * 3.5);
      text(ctx, day, x + 14, 474, 15, muted, 680);
    });

    text(ctx, "After-school clubs", 635, 136, 22, ink, 760);
    fill(ctx, red, 635, 163, 23, 20);
    text(ctx, "Robotics", 672, 179, 18, ink, 650);
    fill(ctx, green, 635, 200, 23, 20);
    text(ctx, "Design", 672, 216, 18, ink, 650);
    fill(ctx, "#d2d6de", 635, 254, 240, 1);
    text(ctx, "Thursday drew the largest", 635, 291, 16, muted);
    text(ctx, "combined turnout.", 635, 316, 16, muted);
    text(ctx, "Student activities · Spring term", 635, 462, 13, muted);
  }

  function lecture(ctx) {
    const ink = "#56516d";
    const muted = "#77738c";
    const faint = "#87839c";
    fill(ctx, "#fbf6fd", 0, 0, width, height);
    fill(ctx, "#eee8fa", 0, 0, width, 190);
    text(ctx, "INTRODUCTION TO ECOLOGY", 62, 80, 14, muted, 720);
    text(ctx, "How forests recover", 62, 133, 43, ink, 750);
    text(ctx, "Three stages of ecological succession", 64, 163, 18, faint);

    const stages = [
      { title: "Pioneer species", lines: ["Grasses and lichens", "establish on open ground."], fill: "#f0e9f9", color: "#8e7da7" },
      { title: "Young woodland", lines: ["Shrubs and young trees", "increase shade and cover."], fill: "#e6f1ec", color: "#6e927e" },
      { title: "Mature forest", lines: ["A layered canopy shelters", "a wider range of species."], fill: "#f7ece9", color: "#a38177" }
    ];
    stages.forEach((stage, i) => {
      const x = 62 + i * 285;
      fill(ctx, stage.fill, x, 227, 266, 211);
      fill(ctx, stage.color, x + 21, 251, 28 + i * 13, 5);
      text(ctx, stage.title, x + 21, 303, 21, stage.color, 700);
      text(ctx, stage.lines[0], x + 21, 342, 17, stage.color);
      text(ctx, stage.lines[1], x + 21, 367, 17, stage.color);
    });
    text(ctx, "Discussion: What would slow down recovery after a fire?", 62, 490, 17, faint, 650);
  }

  function poster(ctx) {
    const ink = "#1e333d";
    const accent = "#005e68";
    fill(ctx, "#f6f6ee", 0, 0, width, height);
    fill(ctx, ink, 0, 0, width, 119);
    text(ctx, "Mapping heat across campus", 44, 62, 39, "#fff9e8", 760);
    text(ctx, "Environmental Science Lab · Field survey of six outdoor locations", 47, 91, 17, "#d7ece6");
    const sections = [
      ["Research question", "Which campus surfaces stayed", "coolest in midday conditions?"],
      ["Observations", "The courtyard reached 39°C.", "Shaded sites stayed below 30°C."],
      ["Recommendations", "Expand tree cover near paths.", "Trial lighter paving materials."]
    ];
    sections.forEach(([title, first, second], i) => {
      const x = 44 + 298 * i;
      fill(ctx, "#fffdf4", x, 151, 276, 320);
      fill(ctx, accent, x + 14, 169, 248, 2);
      text(ctx, title, x + 14, 197, 22, accent, 740);
      text(ctx, first, x + 14, 222, 13, ink);
      text(ctx, second, x + 14, 241, 13, ink);
      for (let j = 0; j < 6; j++) {
        const y = 274 + j * 24;
        fill(ctx, j % 2 ? "#e9efeb" : "#f3f1e6", x + 14, y - 10, 248, 23);
        const labels = [
          ["North lawn", "Courtyard", "Library walk", "Bus stop", "Garden", "Bike racks"],
          ["24.6°C", "39.0°C", "28.4°C", "31.1°C", "27.5°C", "32.0°C"],
          ["Keep tree canopy", "Add shade sails", "Replace dark paving", "Plant street trees", "Protect garden beds", "Measure after retrofit"]
        ];
        text(ctx, labels[i][j], x + 20, y + 4, 11, ink, 580);
        if (i < 2) {
          const bar = [44, 116, 71, 85, 68, 96][j];
          fill(ctx, i === 0 ? "#287c78" : "#c1743a", x + 113, y - 2, bar, 6);
        }
      }
    });
    text(ctx, "Surface temperatures recorded with a handheld infrared meter on a clear afternoon.", 44, 509, 11, ink);
  }

  const samples = {
    chart: { name: "Red-Green Chart", draw: chart },
    lecture: { name: "Pastel Lecture Slide", draw: lecture },
    poster: { name: "Crowded Poster", draw: poster }
  };

  function create(key) {
    const sample = samples[key];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    sample.draw(canvas.getContext("2d", { alpha: false }));
    return { canvas, name: sample.name };
  }

  window.SlideSightSamples = { create };
})();
