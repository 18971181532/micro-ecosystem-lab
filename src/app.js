import { DEFAULT_CONFIG, EVENTS, EXPERIMENT_PRESETS, Ecosystem, SPECIES, hashSeed } from "./simulation.js";

const $ = (selector) => document.querySelector(selector);
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

const COLORS = Object.freeze({
  background: "#071511",
  grid: "rgba(167, 243, 208, 0.055)",
  herbivore: "#f6c453",
  predator: "#ff6b6b",
  fire: "#ff7a18",
  chartPlant: "#62d39f",
  chartHerbivore: "#f6c453",
  chartPredator: "#ff6b6b",
});

class EcosystemRenderer {
  constructor(canvas, chartCanvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.chartCanvas = chartCanvas;
    this.chartContext = chartCanvas.getContext("2d");
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resizeObserver.observe(chartCanvas.parentElement);
  }

  resizeCanvas(canvas, context) {
    const bounds = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width * this.pixelRatio));
    const height = Math.max(1, Math.round(bounds.height * this.pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    }
  }

  resize() {
    this.resizeCanvas(this.canvas, this.context);
    this.resizeCanvas(this.chartCanvas, this.chartContext);
  }

  plantColor(cell, temperature) {
    const plant = clamp(cell.plant / 100, 0, 1);
    const moisture = clamp(cell.moisture, 0, 1);
    const red = Math.round(9 + plant * 18 + (1 - moisture) * 28 + temperature * 5);
    const green = Math.round(24 + plant * 116 + moisture * 20);
    const blue = Math.round(20 + moisture * 48 - plant * 8);
    return `rgb(${red}, ${green}, ${blue})`;
  }

  drawWorld(ecosystem) {
    const bounds = this.canvas.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    const context = this.context;
    const cellWidth = width / ecosystem.config.width;
    const cellHeight = height / ecosystem.config.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle = COLORS.background;
    context.fillRect(0, 0, width, height);

    for (let y = 0; y < ecosystem.config.height; y += 1) {
      for (let x = 0; x < ecosystem.config.width; x += 1) {
        const cell = ecosystem.cellAt(x, y);
        const left = x * cellWidth;
        const top = y * cellHeight;
        context.fillStyle = this.plantColor(cell, ecosystem.climate.temperature);
        context.fillRect(left, top, Math.ceil(cellWidth + 0.3), Math.ceil(cellHeight + 0.3));
        if (cell.fire > 0) {
          const pulse = 0.62 + Math.sin(ecosystem.tick * 0.9 + x * 2 + y) * 0.22;
          context.fillStyle = `rgba(255, 92, 20, ${pulse})`;
          context.beginPath();
          context.arc(left + cellWidth / 2, top + cellHeight / 2, Math.max(2, Math.min(cellWidth, cellHeight) * 0.48), 0, Math.PI * 2);
          context.fill();
        }
      }
    }

    if (cellWidth > 11 && cellHeight > 11) {
      context.strokeStyle = COLORS.grid;
      context.lineWidth = 1;
      context.beginPath();
      for (let x = 1; x < ecosystem.config.width; x += 1) {
        context.moveTo(x * cellWidth, 0);
        context.lineTo(x * cellWidth, height);
      }
      for (let y = 1; y < ecosystem.config.height; y += 1) {
        context.moveTo(0, y * cellHeight);
        context.lineTo(width, y * cellHeight);
      }
      context.stroke();
    }

    const grouped = new Map();
    for (const agent of ecosystem.agents) {
      const key = `${agent.x}:${agent.y}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(agent);
    }
    for (const agents of grouped.values()) {
      agents.forEach((agent, index) => {
        const count = agents.length;
        const angle = count === 1 ? 0 : (index / count) * Math.PI * 2;
        const spread = Math.min(cellWidth, cellHeight) * (count === 1 ? 0 : 0.23);
        const centerX = (agent.x + 0.5) * cellWidth + Math.cos(angle) * spread;
        const centerY = (agent.y + 0.5) * cellHeight + Math.sin(angle) * spread;
        const radius = clamp(Math.min(cellWidth, cellHeight) * 0.34, 2.2, 6.6);
        if (agent.species === SPECIES.HERBIVORE) this.drawHerbivore(context, centerX, centerY, radius, agent);
        else this.drawPredator(context, centerX, centerY, radius, agent);
      });
    }
  }

  drawHerbivore(context, x, y, radius, agent) {
    const lightness = clamp(56 + (agent.genes.efficiency - 1) * 18, 40, 72);
    context.fillStyle = `hsl(43 88% ${lightness}%)`;
    context.strokeStyle = "rgba(25, 18, 4, .75)";
    context.lineWidth = 1.1;
    context.beginPath();
    context.ellipse(x, y, radius * 1.08, radius * 0.78, -0.2, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(x - radius * 0.55, y - radius * 0.55);
    context.lineTo(x - radius * 0.78, y - radius * 1.08);
    context.lineTo(x - radius * 0.14, y - radius * 0.67);
    context.fill();
  }

  drawPredator(context, x, y, radius, agent) {
    const hue = clamp(4 + (agent.genes.speed - 1) * 18, 0, 18);
    context.fillStyle = `hsl(${hue} 88% 63%)`;
    context.strokeStyle = "rgba(50, 4, 4, .82)";
    context.lineWidth = 1.15;
    context.beginPath();
    context.moveTo(x, y - radius * 1.12);
    context.lineTo(x + radius, y + radius * 0.86);
    context.lineTo(x, y + radius * 0.5);
    context.lineTo(x - radius, y + radius * 0.86);
    context.closePath();
    context.fill();
    context.stroke();
  }

  drawChart(history) {
    const bounds = this.chartCanvas.getBoundingClientRect();
    const width = bounds.width;
    const height = bounds.height;
    const context = this.chartContext;
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#091710";
    context.fillRect(0, 0, width, height);
    if (history.length < 2) return;

    const visible = history.slice(-240);
    const maximumAnimals = Math.max(10, ...visible.map((entry) => Math.max(entry.herbivores, entry.predators * 4)));
    const maximumPlants = Math.max(100, ...visible.map((entry) => entry.plantBiomass));
    context.strokeStyle = "rgba(166, 214, 193, .1)";
    context.lineWidth = 1;
    for (let row = 1; row < 4; row += 1) {
      context.beginPath();
      context.moveTo(0, (height / 4) * row);
      context.lineTo(width, (height / 4) * row);
      context.stroke();
    }

    const drawLine = (selector, maximum, color, multiplier = 1) => {
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.beginPath();
      visible.forEach((entry, index) => {
        const x = (index / (visible.length - 1)) * width;
        const y = height - clamp((selector(entry) * multiplier) / maximum, 0, 1) * (height - 8) - 4;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    };
    drawLine((entry) => entry.plantBiomass, maximumPlants, COLORS.chartPlant);
    drawLine((entry) => entry.herbivores, maximumAnimals, COLORS.chartHerbivore);
    drawLine((entry) => entry.predators, maximumAnimals, COLORS.chartPredator, 4);
  }
}

class EcosystemApp {
  constructor() {
    this.canvas = $("#world");
    this.chartCanvas = $("#population-chart");
    this.renderer = new EcosystemRenderer(this.canvas, this.chartCanvas);
    this.running = true;
    this.stepsPerSecond = Number($("#speed").value);
    this.accumulator = 0;
    this.lastFrame = performance.now();
    this.lastUiUpdate = 0;
    this.selectedCell = null;
    this.presetKey = "balanced";
    this.ecosystem = this.createFromControls();
    this.bindControls();
    this.updateAll();
    requestAnimationFrame((time) => this.frame(time));
  }

  createFromControls() {
    const preset = EXPERIMENT_PRESETS[this.presetKey] ?? EXPERIMENT_PRESETS.balanced;
    return new Ecosystem({
      ...DEFAULT_CONFIG,
      ...preset.config,
      seed: $("#seed").value.trim() || DEFAULT_CONFIG.seed,
      initialHerbivores: Number($("#herbivores").value),
      initialPredators: Number($("#predators").value),
    });
  }

  bindControls() {
    $("#toggle").addEventListener("click", () => {
      this.running = !this.running;
      this.updateRunButton();
    });
    $("#step").addEventListener("click", () => {
      this.running = false;
      this.ecosystem.step();
      this.updateAll();
      this.updateRunButton();
    });
    $("#reset").addEventListener("click", () => this.reset());
    $("#random-seed").addEventListener("click", () => {
      $("#seed").value = Math.random().toString(36).slice(2, 10);
      this.reset();
    });
    $("#preset").addEventListener("change", (event) => this.previewPreset(event.target.value));
    $("#load-preset").addEventListener("click", () => this.loadPreset($("#preset").value));
    $("#speed").addEventListener("input", (event) => {
      this.stepsPerSecond = Number(event.target.value);
      $("#speed-value").textContent = `${this.stepsPerSecond}×`;
    });
    document.querySelectorAll("[data-event]").forEach((button) => {
      button.addEventListener("click", () => {
        this.ecosystem.applyEvent(button.dataset.event);
        this.flashEvent(button.dataset.event);
        this.updateAll();
      });
    });
    $("#export").addEventListener("click", () => this.exportSnapshot());
    $("#import-file").addEventListener("change", (event) => this.importSnapshot(event));
    this.canvas.addEventListener("click", (event) => this.inspectCell(event));
    window.addEventListener("keydown", (event) => {
      if (event.target.matches("input")) return;
      if (event.code === "Space") {
        event.preventDefault();
        $("#toggle").click();
      } else if (event.key.toLowerCase() === "n") {
        $("#step").click();
      }
    });
  }

  previewPreset(key) {
    const preset = EXPERIMENT_PRESETS[key];
    if (!preset) return;
    $("#preset-description").textContent = preset.description;
  }

  loadPreset(key) {
    const preset = EXPERIMENT_PRESETS[key];
    if (!preset) return;
    this.presetKey = key;
    $("#seed").value = preset.config.seed;
    $("#seed").dispatchEvent(new Event("input"));
    $("#herbivores").value = preset.config.initialHerbivores;
    $("#predators").value = preset.config.initialPredators;
    this.reset();
    this.showToast(`${preset.name} experiment loaded`);
  }

  reset() {
    try {
      this.ecosystem = this.createFromControls();
      this.selectedCell = null;
      this.running = true;
      this.accumulator = 0;
      this.updateAll();
      this.updateRunButton();
      this.showToast(`World reset · seed ${this.ecosystem.config.seed}`);
    } catch (error) {
      this.showToast(error.message, true);
    }
  }

  frame(time) {
    const elapsed = Math.min(250, time - this.lastFrame);
    this.lastFrame = time;
    if (this.running) {
      this.accumulator += elapsed;
      const interval = 1000 / this.stepsPerSecond;
      let steps = 0;
      while (this.accumulator >= interval && steps < 12) {
        this.ecosystem.step();
        this.accumulator -= interval;
        steps += 1;
      }
    }
    this.renderer.drawWorld(this.ecosystem);
    if (time - this.lastUiUpdate > 180) {
      this.renderer.drawChart(this.ecosystem.history);
      this.updateStatistics();
      this.updateInspector();
      this.lastUiUpdate = time;
    }
    requestAnimationFrame((nextTime) => this.frame(nextTime));
  }

  updateAll() {
    this.renderer.resize();
    this.renderer.drawWorld(this.ecosystem);
    this.renderer.drawChart(this.ecosystem.history);
    this.updateStatistics();
    this.updateInspector();
    this.updateRunButton();
  }

  updateRunButton() {
    $("#toggle").textContent = this.running ? "Pause" : "Resume";
    $("#toggle").setAttribute("aria-pressed", String(!this.running));
    $("#status-dot").classList.toggle("paused", !this.running);
    $("#status-text").textContent = this.running ? "Ecosystem running" : "Simulation paused";
  }

  updateStatistics() {
    const statistics = this.ecosystem.currentStatistics();
    const values = {
      tick: statistics.tick.toLocaleString(),
      herbivore: statistics.herbivores.toLocaleString(),
      predator: statistics.predators.toLocaleString(),
      plants: Math.round(statistics.plantBiomass).toLocaleString(),
      diversity: statistics.geneticDiversity.toFixed(2),
      evenness: `${Math.round(statistics.speciesEvenness * 100)}%`,
      coverage: `${Math.round(statistics.plantCoverage * 100)}%`,
    };
    for (const [name, value] of Object.entries(values)) $(`[data-stat="${name}"]`).textContent = value;
    $("#climate-season").style.setProperty("--progress", `${statistics.season * 100}%`);
    $("#rainfall").textContent = `${Math.round(statistics.rainfall * 100)}% rain`;
    $("#temperature").textContent = `${Math.round(statistics.temperature * 40)}°C`;
    const totalAnimals = Math.max(1, statistics.totalAnimals);
    $("#herbivore-share").style.width = `${(statistics.herbivores / totalAnimals) * 100}%`;
    $("#predator-share").style.width = `${(statistics.predators / totalAnimals) * 100}%`;
    this.updateHealthAssessment();
  }

  updateHealthAssessment() {
    const assessment = this.ecosystem.healthAssessment();
    const status = $("#health-status");
    status.textContent = assessment.status;
    status.className = `health-status ${assessment.status}`;
    $("#health-score").textContent = assessment.score;
    $("#health-gauge").style.setProperty("--health-score", `${assessment.score * 3.6}deg`);
    const labels = {
      vegetationBuffer: "Vegetation buffer",
      foodWebBalance: "Food-web balance",
      geneticResilience: "Genetic resilience",
      populationViability: "Population viability",
      habitatSafety: "Habitat safety",
    };
    $("#health-factors").innerHTML = Object.entries(assessment.factors)
      .map(([key, value]) => `<div><span>${labels[key]}</span><i><b style="width:${Math.round(value * 100)}%"></b></i><strong>${Math.round(value * 100)}</strong></div>`)
      .join("");
    const trend = assessment.trends.herbivores;
    $("#health-trend").textContent = `${trend >= 0 ? "+" : ""}${Math.round(trend * 100)}% grazer trend`;
    $("#health-trend").className = trend < -0.2 ? "negative" : trend > 0.2 ? "positive" : "neutral";
    $("#health-warnings").innerHTML = assessment.warnings.length
      ? assessment.warnings.map((warning) => `<li class="${warning.severity}"><b>${warning.severity}</b><span>${warning.message}</span></li>`).join("")
      : "<li class=\"clear\"><b>clear</b><span>No immediate collapse signals detected.</span></li>";
  }

  inspectCell(event) {
    const bounds = this.canvas.getBoundingClientRect();
    const x = clamp(Math.floor(((event.clientX - bounds.left) / bounds.width) * this.ecosystem.config.width), 0, this.ecosystem.config.width - 1);
    const y = clamp(Math.floor(((event.clientY - bounds.top) / bounds.height) * this.ecosystem.config.height), 0, this.ecosystem.config.height - 1);
    this.selectedCell = { x, y };
    this.updateInspector();
  }

  updateInspector() {
    const panel = $("#inspector");
    if (!this.selectedCell) {
      panel.innerHTML = "<p>Click any habitat cell to inspect its resources and residents.</p>";
      return;
    }
    const { x, y } = this.selectedCell;
    const cell = this.ecosystem.cellAt(x, y);
    const agents = this.ecosystem.agentsAt(x, y);
    const residents = agents.length
      ? agents.map((agent) => `<span class="resident ${agent.species}">${agent.species === SPECIES.HERBIVORE ? "grazer" : "hunter"} · E${agent.energy.toFixed(0)} · age ${agent.age}</span>`).join("")
      : '<span class="resident empty">no animals</span>';
    panel.innerHTML = `
      <div class="cell-title"><strong>Cell ${x}, ${y}</strong><span>${cell.fire ? "🔥 burning" : "stable"}</span></div>
      <dl><div><dt>Plants</dt><dd>${cell.plant.toFixed(1)}</dd></div><div><dt>Moisture</dt><dd>${Math.round(cell.moisture * 100)}%</dd></div><div><dt>Nutrients</dt><dd>${Math.round(cell.nutrients * 100)}%</dd></div></dl>
      <div class="residents">${residents}</div>`;
  }

  flashEvent(type) {
    const labels = {
      [EVENTS.BLOOM]: "A nutrient bloom sweeps through the habitat",
      [EVENTS.DROUGHT]: "A dry front drains soil moisture",
      [EVENTS.MIGRATION]: "A grazer herd enters the ecosystem",
      [EVENTS.WILDFIRE]: "Wildfire ignites the driest cells",
      [EVENTS.RAIN]: "Heavy rain restores soil moisture",
    };
    this.showToast(labels[type]);
  }

  exportSnapshot() {
    const payload = {
      kind: "micro-ecosystem-snapshot",
      exportedAt: new Date().toISOString(),
      world: this.ecosystem.snapshot(),
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `ecosystem-${this.ecosystem.config.seed}-tick-${this.ecosystem.tick}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    this.showToast("Snapshot exported");
  }

  async importSnapshot(event) {
    const [file] = event.target.files;
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const snapshot = payload.kind === "micro-ecosystem-snapshot" ? payload.world : payload;
      this.ecosystem = Ecosystem.fromSnapshot(snapshot);
      $("#seed").value = this.ecosystem.config.seed;
      $("#herbivores").value = this.ecosystem.config.initialHerbivores;
      $("#predators").value = this.ecosystem.config.initialPredators;
      this.running = false;
      this.updateAll();
      this.showToast(`Snapshot loaded · tick ${this.ecosystem.tick}`);
    } catch (error) {
      this.showToast(`Could not load snapshot: ${error.message}`, true);
    } finally {
      event.target.value = "";
    }
  }

  showToast(message, error = false) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.toggle("error", error);
    toast.classList.add("visible");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  $("#seed-hash").textContent = hashSeed($("#seed").value).toString(16).padStart(8, "0");
  $("#seed").addEventListener("input", (event) => {
    $("#seed-hash").textContent = hashSeed(event.target.value).toString(16).padStart(8, "0");
  });
  new EcosystemApp();
});
