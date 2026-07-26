import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_CONFIG,
  EVENTS,
  EXPERIMENT_PRESETS,
  Ecosystem,
  SeededRandom,
  SPECIES,
  calculateDiversity,
  hashSeed,
  validateConfig,
} from "../src/simulation.js";

function compactWorld(seed = "test-world", options = {}) {
  return new Ecosystem({
    ...DEFAULT_CONFIG,
    width: 14,
    height: 10,
    seed,
    initialHerbivores: 12,
    initialPredators: 3,
    historyLimit: 80,
    ...options,
  });
}

test("seed hashing and random sequences are deterministic", () => {
  assert.equal(hashSeed("alpha"), hashSeed("alpha"));
  assert.notEqual(hashSeed("alpha"), hashSeed("beta"));
  const first = new SeededRandom("same-seed");
  const second = new SeededRandom("same-seed");
  const left = Array.from({ length: 20 }, () => first.next());
  const right = Array.from({ length: 20 }, () => second.next());
  assert.deepEqual(left, right);
  assert.ok(left.every((value) => value >= 0 && value < 1));
});

test("diversity profile separates richness, evenness, and dominance", () => {
  assert.deepEqual(calculateDiversity([0, 0]), {
    richness: 0,
    shannon: 0,
    simpson: 0,
    evenness: 0,
    dominance: 0,
  });
  const balanced = calculateDiversity([10, 10]);
  assert.equal(balanced.richness, 2);
  assert.equal(balanced.shannon, 1);
  assert.equal(balanced.simpson, 0.5);
  assert.equal(balanced.evenness, 1);
  assert.equal(balanced.dominance, 0.5);
  const dominated = calculateDiversity([19, 1]);
  assert.ok(dominated.evenness < balanced.evenness);
  assert.equal(dominated.dominance, 0.95);
});

test("world statistics expose bounded trophic diversity metrics", () => {
  const statistics = compactWorld("diversity").currentStatistics();
  for (const key of ["speciesDiversity", "speciesEvenness", "speciesDominance"]) {
    assert.ok(statistics[key] >= 0 && statistics[key] <= 1);
  }
  assert.equal(Number((statistics.herbivores / statistics.totalAnimals).toFixed(4)), statistics.speciesDominance);
});

test("two worlds with the same seed evolve identically", () => {
  const first = compactWorld("mirrored");
  const second = compactWorld("mirrored");
  first.step(90);
  second.step(90);
  assert.deepEqual(first.exportSummary(), second.exportSummary());
});

test("different seeds produce different habitats", () => {
  const first = compactWorld("north");
  const second = compactWorld("south");
  assert.notDeepEqual(first.cells.slice(0, 12), second.cells.slice(0, 12));
});

test("toroidal geometry wraps cells and chooses short distances", () => {
  const world = compactWorld("geometry", { initialHerbivores: 0, initialPredators: 0 });
  assert.equal(world.cellAt(-1, 0), world.cellAt(world.config.width - 1, 0));
  assert.equal(1, world.distance(0, 4, world.config.width - 1, 4));
  assert.equal(2, world.distance(0, 0, world.config.width - 1, world.config.height - 1));
});

test("herbivores convert local plant biomass into energy", () => {
  const world = compactWorld("feeding", { initialHerbivores: 0, initialPredators: 0 });
  for (const cell of world.cells) cell.plant = 0;
  const grazer = world.createAgent(SPECIES.HERBIVORE, {
    x: 4,
    y: 4,
    age: 20,
    energy: 20,
    genes: { speed: 0.55, efficiency: 1.2, vision: 1, fertility: 0.45 },
  });
  world.agents.push(grazer);
  world.cellAt(4, 4).plant = 90;
  const beforePlant = world.cellAt(4, 4).plant;
  world.step();
  assert.ok(grazer.energy > 20);
  assert.ok(world.cellAt(4, 4).plant < beforePlant);
});

test("snapshot restoration preserves future random decisions", () => {
  const original = compactWorld("time-capsule");
  original.step(35);
  const restored = Ecosystem.fromSnapshot(original.snapshot());
  original.applyEvent(EVENTS.RAIN);
  restored.applyEvent(EVENTS.RAIN);
  original.step(45);
  restored.step(45);
  assert.deepEqual(original.snapshot(), restored.snapshot());
});

test("environmental events have measurable effects", () => {
  const world = compactWorld("events");
  const moistureBefore = world.cells.reduce((sum, cell) => sum + cell.moisture, 0);
  world.applyEvent(EVENTS.DROUGHT);
  const moistureAfter = world.cells.reduce((sum, cell) => sum + cell.moisture, 0);
  assert.ok(moistureAfter < moistureBefore);

  const animalsBefore = world.agents.length;
  world.applyEvent(EVENTS.MIGRATION);
  assert.equal(animalsBefore + 12, world.agents.length);

  world.applyEvent(EVENTS.WILDFIRE);
  assert.ok(world.cells.some((cell) => cell.fire > 0));
});

test("wildfire consumes plant biomass and eventually expires", () => {
  const world = compactWorld("fire", { initialHerbivores: 0, initialPredators: 0 });
  for (const cell of world.cells) {
    cell.plant = 70;
    cell.moisture = 0.9;
  }
  world.cellAt(2, 2).fire = 3;
  const before = world.cellAt(2, 2).plant;
  world.step(4);
  assert.ok(world.cellAt(2, 2).plant < before * 0.1);
  assert.equal(0, world.cellAt(2, 2).fire);
});

test("statistics expose bounded coverage and diversity", () => {
  const world = compactWorld("statistics");
  world.step(20);
  const statistics = world.currentStatistics();
  assert.ok(statistics.plantCoverage >= 0 && statistics.plantCoverage <= 1);
  assert.ok(statistics.geneticDiversity >= 0 && statistics.geneticDiversity <= 3);
  assert.equal(statistics.totalAnimals, statistics.herbivores + statistics.predators);
  assert.equal(20, statistics.tick);
});

test("history is capped without affecting the world clock", () => {
  const world = compactWorld("history", { historyLimit: 12 });
  world.step(40);
  assert.equal(12, world.history.length);
  assert.equal(40, world.tick);
  assert.equal(40, world.history.at(-1).tick);
});

test("all evolved genes remain within biological limits", () => {
  const world = compactWorld("mutations", {
    initialHerbivores: 34,
    initialPredators: 0,
    mutationRate: 1,
    herbivoreCapacity: 180,
  });
  for (const cell of world.cells) cell.plant = 100;
  world.step(140);
  assert.ok(world.cumulative.births > 0);
  for (const agent of world.agents) {
    assert.ok(agent.genes.speed >= 0.55 && agent.genes.speed <= 1.85);
    assert.ok(agent.genes.efficiency >= 0.55 && agent.genes.efficiency <= 1.65);
    assert.ok(agent.genes.vision >= 1 && agent.genes.vision <= 6);
    assert.ok(agent.genes.fertility >= 0.45 && agent.genes.fertility <= 1.7);
  }
});

test("configuration and event validation fail clearly", () => {
  assert.throws(
    () => validateConfig({ ...DEFAULT_CONFIG, width: 2 }),
    /width must be an integer/,
  );
  const world = compactWorld("validation");
  assert.throws(() => world.applyEvent("meteor"), /unknown event/);
  assert.throws(() => world.step(0), /step count/);
});

test("experiment presets are complete, valid, and reproducible", () => {
  assert.deepEqual(Object.keys(EXPERIMENT_PRESETS), ["balanced", "drought", "predation", "bottleneck"]);
  for (const preset of Object.values(EXPERIMENT_PRESETS)) {
    const config = validateConfig({ ...DEFAULT_CONFIG, ...preset.config });
    const first = new Ecosystem(config);
    const second = new Ecosystem(config);
    first.step(25);
    second.step(25);
    assert.deepEqual(first.exportSummary(), second.exportSummary());
  }
});

test("health assessment is bounded and exposes explainable factors", () => {
  const world = compactWorld("health-score");
  world.step(30);
  const assessment = world.healthAssessment();
  assert.ok(assessment.score >= 0 && assessment.score <= 100);
  assert.match(assessment.status, /^(thriving|stable|stressed|critical|collapsed)$/);
  assert.deepEqual(Object.keys(assessment.factors), [
    "vegetationBuffer",
    "foodWebBalance",
    "geneticResilience",
    "populationViability",
    "habitatSafety",
  ]);
  assert.ok(Object.values(assessment.factors).every((value) => value >= 0 && value <= 1));
});

test("diagnostics flag faunal collapse and force its score to zero", () => {
  const world = compactWorld("empty-world", { initialHerbivores: 0, initialPredators: 0 });
  const assessment = world.healthAssessment();
  assert.equal(assessment.score, 0);
  assert.equal(assessment.status, "collapsed");
  assert.ok(assessment.warnings.some((warning) => warning.code === "faunal-collapse"));
});

test("diagnostics detect vegetation loss and excessive predator pressure", () => {
  const world = compactWorld("warning-signals", { initialHerbivores: 0, initialPredators: 0 });
  for (const cell of world.cells) cell.plant = 0;
  world.agents.push(world.createAgent(SPECIES.HERBIVORE));
  for (let index = 0; index < 4; index += 1) world.agents.push(world.createAgent(SPECIES.PREDATOR));
  const warningCodes = world.healthAssessment().warnings.map((warning) => warning.code);
  assert.ok(warningCodes.includes("vegetation-crash"));
  assert.ok(warningCodes.includes("predator-imbalance"));
});

test("health trends distinguish sustained growth from decline", () => {
  const growing = compactWorld("growing-trend");
  const declining = compactWorld("declining-trend");
  growing.history = Array.from({ length: 20 }, (_, tick) => ({ herbivores: 10 + tick, predators: 3, plantCoverage: 0.5 }));
  declining.history = Array.from({ length: 20 }, (_, tick) => ({ herbivores: 40 - tick, predators: 3, plantCoverage: 0.5 }));
  assert.ok(growing.healthAssessment().trends.herbivores > 0.5);
  assert.ok(declining.healthAssessment().trends.herbivores < -0.3);
});
