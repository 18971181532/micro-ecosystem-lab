import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_CONFIG,
  EVENTS,
  Ecosystem,
  SeededRandom,
  SPECIES,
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
