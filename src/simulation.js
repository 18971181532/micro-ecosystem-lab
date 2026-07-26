/**
 * Deterministic predator-prey ecosystem model.
 *
 * The engine has no DOM dependencies: it can run in a browser, Node tests, or a
 * batch script. Every stochastic decision comes from SeededRandom, including
 * climate noise, movement ties, reproduction, mutation, and fire spread.
 */

export const SPECIES = Object.freeze({
  HERBIVORE: "herbivore",
  PREDATOR: "predator",
});

export const EVENTS = Object.freeze({
  BLOOM: "bloom",
  DROUGHT: "drought",
  MIGRATION: "migration",
  WILDFIRE: "wildfire",
  RAIN: "rain",
});

export const DEFAULT_CONFIG = Object.freeze({
  width: 42,
  height: 28,
  seed: "verdant-2026",
  initialHerbivores: 58,
  initialPredators: 9,
  initialPlantCoverage: 0.58,
  plantGrowthRate: 0.072,
  plantCapacity: 100,
  herbivoreCapacity: 240,
  predatorCapacity: 80,
  historyLimit: 720,
  seasonLength: 360,
  mutationRate: 0.12,
});

export const EXPERIMENT_PRESETS = Object.freeze({
  balanced: Object.freeze({
    name: "Balanced meadow",
    description: "A resilient food web with moderate plant growth and predator pressure.",
    config: Object.freeze({
      seed: "verdant-2026",
      initialHerbivores: 58,
      initialPredators: 9,
      initialPlantCoverage: 0.58,
      plantGrowthRate: 0.072,
      mutationRate: 0.12,
    }),
  }),
  drought: Object.freeze({
    name: "Drought frontier",
    description: "Sparse vegetation tests whether efficient grazers can bridge a dry season.",
    config: Object.freeze({
      seed: "dust-basin-41",
      initialHerbivores: 44,
      initialPredators: 6,
      initialPlantCoverage: 0.29,
      plantGrowthRate: 0.041,
      mutationRate: 0.2,
    }),
  }),
  predation: Object.freeze({
    name: "Predator pressure",
    description: "An unusually dense hunter population exposes trophic cascade risk.",
    config: Object.freeze({
      seed: "red-moon-17",
      initialHerbivores: 72,
      initialPredators: 24,
      initialPlantCoverage: 0.68,
      plantGrowthRate: 0.08,
      mutationRate: 0.1,
    }),
  }),
  bottleneck: Object.freeze({
    name: "Genetic bottleneck",
    description: "A tiny founder population explores drift, recovery, and extinction risk.",
    config: Object.freeze({
      seed: "island-founders",
      initialHerbivores: 12,
      initialPredators: 2,
      initialPlantCoverage: 0.76,
      plantGrowthRate: 0.065,
      mutationRate: 0.035,
    }),
  }),
});

const GENE_LIMITS = Object.freeze({
  speed: [0.55, 1.85],
  efficiency: [0.55, 1.65],
  vision: [1, 6],
  fertility: [0.45, 1.7],
});

const SPECIES_RULES = Object.freeze({
  [SPECIES.HERBIVORE]: {
    initialEnergy: [24, 38],
    metabolism: 0.62,
    maturity: 10,
    reproductionEnergy: 46,
    reproductionChance: 0.046,
    maxAge: 270,
  },
  [SPECIES.PREDATOR]: {
    initialEnergy: [38, 58],
    metabolism: 1.08,
    maturity: 16,
    reproductionEnergy: 78,
    reproductionChance: 0.012,
    maxAge: 340,
  },
});

export function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function hashSeed(seed) {
  const text = String(seed ?? "ecosystem");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export class SeededRandom {
  constructor(seed = "ecosystem") {
    this.state = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  between(minimum, maximum) {
    return minimum + (maximum - minimum) * this.next();
  }

  integer(minimum, maximumExclusive) {
    return Math.floor(this.between(minimum, maximumExclusive));
  }

  chance(probability) {
    return this.next() < clamp(probability, 0, 1);
  }

  pick(items) {
    if (!items.length) return undefined;
    return items[this.integer(0, items.length)];
  }

  shuffle(items) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const other = this.integer(0, index + 1);
      [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
  }

  snapshot() {
    return this.state >>> 0;
  }

  restore(state) {
    this.state = state >>> 0;
  }
}

function validateInteger(name, value, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
}

export function validateConfig(config) {
  validateInteger("width", config.width, 8, 160);
  validateInteger("height", config.height, 8, 120);
  validateInteger("initialHerbivores", config.initialHerbivores, 0, 2000);
  validateInteger("initialPredators", config.initialPredators, 0, 1000);
  if (config.initialHerbivores + config.initialPredators > config.width * config.height * 2) {
    throw new RangeError("initial population is too large for this world");
  }
  for (const key of ["initialPlantCoverage", "plantGrowthRate", "mutationRate"]) {
    if (!Number.isFinite(config[key]) || config[key] < 0 || config[key] > 1) {
      throw new RangeError(`${key} must be between 0 and 1`);
    }
  }
  return config;
}

function createGenes(random, species) {
  const predatorBias = species === SPECIES.PREDATOR ? 0.12 : 0;
  return {
    speed: clamp(random.between(0.82, 1.22) + predatorBias, ...GENE_LIMITS.speed),
    efficiency: clamp(random.between(0.82, 1.18), ...GENE_LIMITS.efficiency),
    vision: clamp(Math.round(random.between(2, species === SPECIES.PREDATOR ? 5.5 : 4.5)), ...GENE_LIMITS.vision),
    fertility: clamp(random.between(0.78, 1.22), ...GENE_LIMITS.fertility),
  };
}

function mutateGenes(parent, random, mutationRate) {
  const child = {};
  for (const [name, value] of Object.entries(parent)) {
    const [minimum, maximum] = GENE_LIMITS[name];
    if (!random.chance(mutationRate)) {
      child[name] = value;
      continue;
    }
    const scale = name === "vision" ? 1 : (maximum - minimum) * 0.075;
    const mutated = value + random.between(-scale, scale);
    child[name] = name === "vision"
      ? clamp(Math.round(mutated), minimum, maximum)
      : clamp(mutated, minimum, maximum);
  }
  return child;
}

function cloneAgent(agent) {
  return { ...agent, genes: { ...agent.genes } };
}

function makeCell(random, config) {
  const vegetated = random.chance(config.initialPlantCoverage);
  const moisture = random.between(0.3, 0.88);
  return {
    plant: vegetated ? random.between(16, config.plantCapacity * moisture) : random.between(0, 5),
    moisture,
    nutrients: random.between(0.35, 0.92),
    fire: 0,
  };
}

export function calculateDiversity(values) {
  if (!Array.isArray(values) || values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new TypeError("diversity counts must be non-negative finite numbers");
  }
  const total = values.reduce((sum, value) => sum + value, 0);
  if (!total) {
    return { richness: 0, shannon: 0, simpson: 0, evenness: 0, dominance: 0 };
  }
  const positive = values.filter((value) => value > 0);
  const shannon = -positive.reduce((entropy, value) => {
    const probability = value / total;
    return entropy + probability * Math.log2(probability);
  }, 0);
  const simpson = 1 - positive.reduce((sum, value) => sum + (value / total) ** 2, 0);
  return {
    richness: positive.length,
    shannon: Number(shannon.toFixed(4)),
    simpson: Number(simpson.toFixed(4)),
    evenness: positive.length > 1 ? Number((shannon / Math.log2(positive.length)).toFixed(4)) : 0,
    dominance: Number((Math.max(...positive) / total).toFixed(4)),
  };
}

function relativeTrend(history, key, windowSize = 60) {
  const sample = history.slice(-windowSize);
  if (sample.length < 6) return 0;
  const segmentSize = Math.max(2, Math.floor(sample.length / 4));
  const average = (entries) => entries.reduce((sum, entry) => sum + Number(entry[key] ?? 0), 0) / entries.length;
  const start = average(sample.slice(0, segmentSize));
  const end = average(sample.slice(-segmentSize));
  return clamp((end - start) / Math.max(1, Math.abs(start)), -1, 1);
}

/**
 * Convert a world state into an explainable 0-100 ecological health score.
 * The diagnostic is deliberately transparent: every component and warning is
 * returned so callers can show why a score changed instead of treating it as
 * an opaque prediction.
 */
export function assessEcosystemHealth(statistics, history, config) {
  const safeHistory = Array.isArray(history) ? history : [];
  const herbivoreTrend = relativeTrend(safeHistory, "herbivores");
  const predatorTrend = relativeTrend(safeHistory, "predators");
  const vegetationTrend = relativeTrend(safeHistory, "plantCoverage");
  const predatorRatio = statistics.herbivores > 0
    ? statistics.predators / statistics.herbivores
    : statistics.predators > 0 ? 1 : 0;

  const factors = {
    vegetationBuffer: clamp((statistics.plantCoverage - 0.08) / 0.52, 0, 1),
    foodWebBalance: statistics.herbivores === 0
      ? 0
      : statistics.predators === 0
        ? 0.52
        : clamp(1 - Math.abs(predatorRatio - 0.14) / 0.28, 0, 1),
    geneticResilience: clamp(statistics.geneticDiversity / 2.35, 0, 1),
    populationViability: clamp(
      Math.min(statistics.herbivores / Math.max(10, config.initialHerbivores * 0.35), 1) * 0.68
        + Math.min(statistics.predators / Math.max(2, config.initialPredators * 0.3), 1) * 0.32,
      0,
      1,
    ),
    habitatSafety: clamp(1 - statistics.burningCells / Math.max(1, config.width * config.height * 0.08), 0, 1),
  };

  const trendMomentum = clamp((herbivoreTrend * 0.45 + vegetationTrend * 0.35 + predatorTrend * 0.2 + 1) / 2, 0, 1);
  let score = (
    factors.vegetationBuffer * 0.24
    + factors.foodWebBalance * 0.22
    + factors.geneticResilience * 0.16
    + factors.populationViability * 0.2
    + factors.habitatSafety * 0.1
    + trendMomentum * 0.08
  ) * 100;

  const warnings = [];
  const warn = (code, severity, message) => warnings.push({ code, severity, message });
  if (statistics.totalAnimals === 0) warn("faunal-collapse", "critical", "No animals remain; the food web has collapsed.");
  else if (statistics.herbivores === 0) warn("grazer-extinction", "critical", "Grazers are extinct, leaving hunters without renewable prey.");
  if (statistics.predators === 0 && config.initialPredators > 0) warn("hunter-extinction", "high", "Hunters are extinct; grazer overshoot may follow.");
  if (statistics.plantCoverage < 0.12) warn("vegetation-crash", "high", "Plant cover is below the recovery buffer.");
  else if (statistics.plantCoverage < 0.25) warn("vegetation-stress", "medium", "Plant cover is thin and vulnerable to another disturbance.");
  if (predatorRatio > 0.34) warn("predator-imbalance", "high", "Hunter pressure is too high for the current grazer population.");
    if (statistics.totalAnimals >= 12 && statistics.geneticDiversity < 0.7) warn("low-diversity", "medium", "Low genetic diversity reduces adaptive capacity.");
    if (statistics.totalAnimals >= 12 && statistics.speciesDominance > 0.93) warn("species-dominance", "medium", "One animal guild dominates more than 93% of the food web.");
  if (herbivoreTrend < -0.35) warn("grazer-decline", "high", "Grazer abundance is falling rapidly across the recent window.");
  if (vegetationTrend < -0.35) warn("plant-decline", "high", "Vegetation is contracting rapidly across the recent window.");
  if (statistics.burningCells > config.width * config.height * 0.01) warn("active-fire", "high", "Active fire affects more than one percent of the habitat.");

  if (statistics.totalAnimals === 0) score = 0;
  else if (statistics.herbivores === 0) score = Math.min(score, 18);
  score = Math.round(clamp(score, 0, 100));
  const status = score >= 80 ? "thriving" : score >= 60 ? "stable" : score >= 35 ? "stressed" : score > 0 ? "critical" : "collapsed";

  return {
    score,
    status,
    factors: Object.fromEntries(Object.entries(factors).map(([key, value]) => [key, Number(value.toFixed(3))])),
    trends: {
      herbivores: Number(herbivoreTrend.toFixed(3)),
      predators: Number(predatorTrend.toFixed(3)),
      vegetation: Number(vegetationTrend.toFixed(3)),
    },
    warnings,
  };
}

export class Ecosystem {
  constructor(options = {}) {
    this.config = validateConfig({ ...DEFAULT_CONFIG, ...options });
    this.random = new SeededRandom(this.config.seed);
    this.tick = 0;
    this.nextAgentId = 1;
    this.cells = Array.from(
      { length: this.config.width * this.config.height },
      () => makeCell(this.random, this.config),
    );
    this.agents = [];
    this.history = [];
    this.eventLog = [];
    this.lastStep = { births: 0, deaths: 0, hunts: 0, mutations: 0 };
    this.cumulative = { births: 0, deaths: 0, hunts: 0, events: 0 };
    this.climate = { season: 0, rainfall: 0.55, temperature: 0.58 };
    this.#seedPopulation(SPECIES.HERBIVORE, this.config.initialHerbivores);
    this.#seedPopulation(SPECIES.PREDATOR, this.config.initialPredators);
    this.recordStatistics();
  }

  index(x, y) {
    const wrappedX = ((x % this.config.width) + this.config.width) % this.config.width;
    const wrappedY = ((y % this.config.height) + this.config.height) % this.config.height;
    return wrappedY * this.config.width + wrappedX;
  }

  coordinates(index) {
    return { x: index % this.config.width, y: Math.floor(index / this.config.width) };
  }

  cellAt(x, y) {
    return this.cells[this.index(x, y)];
  }

  agentsAt(x, y, species = null) {
    return this.agents.filter(
      (agent) => agent.alive !== false && agent.x === x && agent.y === y && (!species || agent.species === species),
    );
  }

  #seedPopulation(species, count) {
    for (let index = 0; index < count; index += 1) {
      this.agents.push(this.createAgent(species));
    }
  }

  createAgent(species, overrides = {}) {
    if (!SPECIES_RULES[species]) throw new TypeError(`unknown species: ${species}`);
    const [minimumEnergy, maximumEnergy] = SPECIES_RULES[species].initialEnergy;
    const baseGenes = createGenes(this.random, species);
    return {
      id: this.nextAgentId++,
      species,
      x: this.random.integer(0, this.config.width),
      y: this.random.integer(0, this.config.height),
      energy: this.random.between(minimumEnergy, maximumEnergy),
      age: this.random.integer(0, 14),
      cooldown: 0,
      alive: true,
      genes: baseGenes,
      ...overrides,
      genes: { ...baseGenes, ...(overrides.genes ?? {}) },
    };
  }

  toroidalDelta(origin, target, size) {
    const direct = target - origin;
    const wrapped = direct > 0 ? direct - size : direct + size;
    return Math.abs(direct) <= Math.abs(wrapped) ? direct : wrapped;
  }

  distance(x1, y1, x2, y2) {
    const dx = this.toroidalDelta(x1, x2, this.config.width);
    const dy = this.toroidalDelta(y1, y2, this.config.height);
    return Math.abs(dx) + Math.abs(dy);
  }

  cellsInRadius(x, y, radius) {
    const found = [];
    for (let offsetY = -radius; offsetY <= radius; offsetY += 1) {
      for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
        if (Math.abs(offsetX) + Math.abs(offsetY) > radius) continue;
        const targetX = ((x + offsetX) % this.config.width + this.config.width) % this.config.width;
        const targetY = ((y + offsetY) % this.config.height + this.config.height) % this.config.height;
        found.push({
          x: targetX,
          y: targetY,
          distance: Math.abs(offsetX) + Math.abs(offsetY),
          cell: this.cellAt(targetX, targetY),
        });
      }
    }
    return found;
  }

  #chooseHerbivoreTarget(agent) {
    const candidates = this.cellsInRadius(agent.x, agent.y, agent.genes.vision);
    let bestScore = -Infinity;
    let best = { x: agent.x, y: agent.y };
    for (const candidate of candidates) {
      const crowd = this.agentsAt(candidate.x, candidate.y, SPECIES.HERBIVORE).length;
      const firePenalty = candidate.cell.fire > 0 ? 120 : 0;
      const score = candidate.cell.plant * 0.8 + candidate.cell.moisture * 8
        - candidate.distance * 2.2 - crowd * 2.5 - firePenalty + this.random.next() * 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }

  #choosePredatorTarget(agent) {
    let best = null;
    let bestDistance = Infinity;
    for (const prey of this.agents) {
      if (!prey.alive || prey.species !== SPECIES.HERBIVORE) continue;
      const distance = this.distance(agent.x, agent.y, prey.x, prey.y);
      if (distance <= agent.genes.vision && distance < bestDistance) {
        bestDistance = distance;
        best = prey;
      }
    }
    if (best) return best;
    return {
      x: agent.x + this.random.integer(-1, 2),
      y: agent.y + this.random.integer(-1, 2),
    };
  }

  #moveToward(agent, target) {
    const moves = agent.genes.speed > 1.35 && this.random.chance(agent.genes.speed - 1.2) ? 2 : 1;
    for (let move = 0; move < moves; move += 1) {
      const dx = this.toroidalDelta(agent.x, target.x, this.config.width);
      const dy = this.toroidalDelta(agent.y, target.y, this.config.height);
      if (dx === 0 && dy === 0) break;
      const moveHorizontal = dx !== 0 && (dy === 0 || this.random.chance(Math.abs(dx) / (Math.abs(dx) + Math.abs(dy))));
      if (moveHorizontal) agent.x = (agent.x + Math.sign(dx) + this.config.width) % this.config.width;
      else agent.y = (agent.y + Math.sign(dy) + this.config.height) % this.config.height;
    }
  }

  #updateClimate() {
    const angle = (this.tick / this.config.seasonLength) * Math.PI * 2;
    const season = (Math.sin(angle - Math.PI / 2) + 1) / 2;
    const rainfallNoise = this.random.between(-0.04, 0.04);
    this.climate = {
      season,
      rainfall: clamp(0.38 + season * 0.38 + rainfallNoise, 0.08, 0.94),
      temperature: clamp(0.77 - season * 0.34 + this.random.between(-0.02, 0.02), 0.18, 0.92),
    };
  }

  #updateCells() {
    const ignitions = [];
    for (let index = 0; index < this.cells.length; index += 1) {
      const cell = this.cells[index];
      const localRain = clamp(this.climate.rainfall + this.random.between(-0.06, 0.06), 0, 1);
      cell.moisture = clamp(cell.moisture * 0.965 + localRain * 0.035, 0, 1);
      cell.nutrients = clamp(cell.nutrients * 0.999, 0.05, 1);
      if (cell.fire > 0) {
        cell.plant *= 0.31;
        cell.moisture *= 0.77;
        cell.fire -= 1;
        cell.nutrients = clamp(cell.nutrients + 0.035, 0, 1);
        if (cell.fire > 0) {
          const { x, y } = this.coordinates(index);
          for (const neighbor of this.cellsInRadius(x, y, 1)) {
            if (neighbor.distance !== 1 || neighbor.cell.fire > 0) continue;
            const spreadChance = 0.09 + (1 - neighbor.cell.moisture) * 0.3 + neighbor.cell.plant / 600;
            if (this.random.chance(spreadChance)) ignitions.push(this.index(neighbor.x, neighbor.y));
          }
        }
        continue;
      }
      const carryingCapacity = this.config.plantCapacity * (0.22 + 0.78 * cell.moisture) * (0.38 + 0.62 * cell.nutrients);
      const temperatureFactor = 1 - Math.abs(this.climate.temperature - 0.58) * 0.72;
      const growth = this.config.plantGrowthRate * temperatureFactor * cell.plant
        * (1 - cell.plant / Math.max(1, carryingCapacity));
      cell.plant = clamp(cell.plant + growth + localRain * 0.035, 0, this.config.plantCapacity);
    }
    for (const index of ignitions) this.cells[index].fire = Math.max(this.cells[index].fire, 4);
  }

  #feedHerbivore(agent) {
    const cell = this.cellAt(agent.x, agent.y);
    const bite = Math.min(cell.plant, 7.5 * agent.genes.efficiency);
    cell.plant -= bite;
    cell.nutrients = clamp(cell.nutrients - bite / 900, 0.04, 1);
    agent.energy += bite * (0.68 + agent.genes.efficiency * 0.18);
  }

  #hunt(agent) {
    const prey = this.agentsAt(agent.x, agent.y, SPECIES.HERBIVORE);
    if (!prey.length) return;
    const target = this.random.pick(prey);
    const probability = 0.22 + agent.genes.efficiency * 0.17 - target.genes.speed * 0.075;
    if (this.random.chance(probability)) {
      target.alive = false;
      agent.energy += 22 + target.energy * 0.28;
      this.lastStep.hunts += 1;
      this.lastStep.deaths += 1;
      this.cumulative.hunts += 1;
      this.cumulative.deaths += 1;
      this.cellAt(target.x, target.y).nutrients = clamp(this.cellAt(target.x, target.y).nutrients + 0.08, 0, 1);
    }
  }

  #attemptReproduction(agent, newborns) {
    const rules = SPECIES_RULES[agent.species];
    const speciesCount = this.agents.filter((candidate) => candidate.alive && candidate.species === agent.species).length + newborns.filter((candidate) => candidate.species === agent.species).length;
    const capacity = agent.species === SPECIES.HERBIVORE ? this.config.herbivoreCapacity : this.config.predatorCapacity;
    if (
      agent.age < rules.maturity
      || agent.cooldown > 0
      || agent.energy < rules.reproductionEnergy
      || speciesCount >= capacity
    ) return;
    const densityPressure = clamp(1 - speciesCount / capacity, 0.08, 1);
    const preyPressure = agent.species === SPECIES.PREDATOR
      ? clamp(
        this.agents.filter((candidate) => candidate.alive && candidate.species === SPECIES.HERBIVORE).length
          / Math.max(1, speciesCount * 4),
        0,
        1,
      )
      : 1;
    if (!this.random.chance(rules.reproductionChance * agent.genes.fertility * densityPressure * preyPressure)) return;
    const energyShare = agent.energy * 0.38;
    agent.energy -= energyShare;
    agent.cooldown = agent.species === SPECIES.HERBIVORE ? 8 : 13;
    const genes = mutateGenes(agent.genes, this.random, this.config.mutationRate);
    const mutated = Object.keys(genes).some((name) => genes[name] !== agent.genes[name]);
    if (mutated) this.lastStep.mutations += 1;
    newborns.push(this.createAgent(agent.species, {
      x: agent.x,
      y: agent.y,
      age: 0,
      energy: energyShare,
      cooldown: 4,
      genes,
    }));
    this.lastStep.births += 1;
    this.cumulative.births += 1;
  }

  #processAgent(agent, newborns) {
    if (!agent.alive) return;
    const rules = SPECIES_RULES[agent.species];
    agent.age += 1;
    agent.cooldown = Math.max(0, agent.cooldown - 1);
    agent.energy -= rules.metabolism * (0.68 + agent.genes.speed * 0.27);

    if (agent.species === SPECIES.PREDATOR) {
      const preyCount = this.agents.filter(
        (candidate) => candidate.alive && candidate.species === SPECIES.HERBIVORE,
      ).length;
      const predatorCount = this.agents.filter(
        (candidate) => candidate.alive && candidate.species === SPECIES.PREDATOR,
      ).length;
      const scarcity = clamp(1 - preyCount / Math.max(1, predatorCount * 4), 0, 1);
      agent.energy -= scarcity * 2.2;
    }

    if (agent.species === SPECIES.HERBIVORE) {
      this.#moveToward(agent, this.#chooseHerbivoreTarget(agent));
      this.#feedHerbivore(agent);
    } else {
      this.#moveToward(agent, this.#choosePredatorTarget(agent));
      this.#hunt(agent);
    }

    const cell = this.cellAt(agent.x, agent.y);
    if (cell.fire > 0) agent.energy -= 10 + cell.fire * 3;
    if (agent.energy <= 0 || agent.age > rules.maxAge) {
      agent.alive = false;
      cell.nutrients = clamp(cell.nutrients + 0.045, 0, 1);
      this.lastStep.deaths += 1;
      this.cumulative.deaths += 1;
      return;
    }
    agent.energy = Math.min(agent.energy, agent.species === SPECIES.PREDATOR ? 120 : 85);
    this.#attemptReproduction(agent, newborns);
  }

  #stepOnce() {
    this.tick += 1;
    this.lastStep = { births: 0, deaths: 0, hunts: 0, mutations: 0 };
    this.#updateClimate();
    this.#updateCells();
    const newborns = [];
    for (const agent of this.random.shuffle(this.agents)) this.#processAgent(agent, newborns);
    this.agents = this.agents.filter((agent) => agent.alive);
    this.agents.push(...newborns);
    this.recordStatistics();
  }

  step(count = 1) {
    validateInteger("step count", count, 1, 100000);
    for (let index = 0; index < count; index += 1) this.#stepOnce();
    return this.currentStatistics();
  }

  applyEvent(type, strength = 1) {
    if (!Object.values(EVENTS).includes(type)) throw new TypeError(`unknown event: ${type}`);
    const intensity = clamp(Number(strength) || 1, 0.2, 3);
    if (type === EVENTS.BLOOM) {
      for (const cell of this.cells) {
        if (this.random.chance(0.42 * intensity)) cell.plant = clamp(cell.plant + this.random.between(18, 42) * intensity, 0, this.config.plantCapacity);
      }
    } else if (type === EVENTS.DROUGHT) {
      for (const cell of this.cells) cell.moisture = clamp(cell.moisture - this.random.between(0.16, 0.36) * intensity, 0.02, 1);
    } else if (type === EVENTS.RAIN) {
      for (const cell of this.cells) cell.moisture = clamp(cell.moisture + this.random.between(0.18, 0.38) * intensity, 0, 1);
    } else if (type === EVENTS.MIGRATION) {
      const count = Math.round(12 * intensity);
      for (let index = 0; index < count; index += 1) this.agents.push(this.createAgent(SPECIES.HERBIVORE, { age: this.random.integer(5, 35) }));
    } else if (type === EVENTS.WILDFIRE) {
      const candidates = this.cells
        .map((cell, index) => ({ cell, index }))
        .sort((left, right) => left.cell.moisture - right.cell.moisture || right.cell.plant - left.cell.plant);
      for (const candidate of candidates.slice(0, Math.max(1, Math.round(3 * intensity)))) candidate.cell.fire = 6;
    }
    this.cumulative.events += 1;
    this.eventLog.push({ tick: this.tick, type, strength: intensity });
    this.eventLog = this.eventLog.slice(-80);
    return this.currentStatistics();
  }

  currentStatistics() {
    const herbivores = this.agents.filter((agent) => agent.species === SPECIES.HERBIVORE);
    const predators = this.agents.filter((agent) => agent.species === SPECIES.PREDATOR);
    const plantBiomass = this.cells.reduce((sum, cell) => sum + cell.plant, 0);
    const burningCells = this.cells.filter((cell) => cell.fire > 0).length;
    const occupiedBins = new Array(8).fill(0);
    for (const agent of this.agents) {
      const [minimum, maximum] = GENE_LIMITS.speed;
      const bin = clamp(Math.floor(((agent.genes.speed - minimum) / (maximum - minimum)) * occupiedBins.length), 0, occupiedBins.length - 1);
      occupiedBins[bin] += 1;
    }
    const geneticProfile = calculateDiversity(occupiedBins);
    const speciesProfile = calculateDiversity([herbivores.length, predators.length]);
    return {
      tick: this.tick,
      herbivores: herbivores.length,
      predators: predators.length,
      totalAnimals: this.agents.length,
      plantBiomass: Number(plantBiomass.toFixed(2)),
      plantCoverage: Number((this.cells.filter((cell) => cell.plant >= 12).length / this.cells.length).toFixed(4)),
      meanEnergy: Number((this.agents.length ? this.agents.reduce((sum, agent) => sum + agent.energy, 0) / this.agents.length : 0).toFixed(2)),
      geneticDiversity: Number(geneticProfile.shannon.toFixed(3)),
      speciesDiversity: speciesProfile.simpson,
      speciesEvenness: speciesProfile.evenness,
      speciesDominance: speciesProfile.dominance,
      burningCells,
      births: this.lastStep.births,
      deaths: this.lastStep.deaths,
      hunts: this.lastStep.hunts,
      mutations: this.lastStep.mutations,
      season: Number(this.climate.season.toFixed(4)),
      rainfall: Number(this.climate.rainfall.toFixed(4)),
      temperature: Number(this.climate.temperature.toFixed(4)),
    };
  }

  recordStatistics() {
    this.history.push(this.currentStatistics());
    if (this.history.length > this.config.historyLimit) {
      this.history.splice(0, this.history.length - this.config.historyLimit);
    }
  }

  healthAssessment() {
    return assessEcosystemHealth(this.currentStatistics(), this.history, this.config);
  }

  snapshot({ includeHistory = true } = {}) {
    return {
      version: 1,
      config: { ...this.config },
      tick: this.tick,
      randomState: this.random.snapshot(),
      nextAgentId: this.nextAgentId,
      climate: { ...this.climate },
      cells: this.cells.map((cell) => ({ ...cell })),
      agents: this.agents.map(cloneAgent),
      history: includeHistory ? this.history.map((entry) => ({ ...entry })) : [],
      eventLog: this.eventLog.map((entry) => ({ ...entry })),
      lastStep: { ...this.lastStep },
      cumulative: { ...this.cumulative },
    };
  }

  static fromSnapshot(snapshot) {
    if (!snapshot || snapshot.version !== 1) throw new TypeError("unsupported ecosystem snapshot");
    const ecosystem = new Ecosystem(snapshot.config);
    ecosystem.config = validateConfig({ ...DEFAULT_CONFIG, ...snapshot.config });
    ecosystem.random.restore(snapshot.randomState);
    ecosystem.tick = snapshot.tick;
    ecosystem.nextAgentId = snapshot.nextAgentId;
    ecosystem.climate = { ...snapshot.climate };
    ecosystem.cells = snapshot.cells.map((cell) => ({ ...cell }));
    ecosystem.agents = snapshot.agents.map(cloneAgent);
    ecosystem.history = (snapshot.history ?? []).map((entry) => ({ ...entry }));
    ecosystem.eventLog = (snapshot.eventLog ?? []).map((entry) => ({ ...entry }));
    ecosystem.lastStep = { ...snapshot.lastStep };
    ecosystem.cumulative = { ...snapshot.cumulative };
    return ecosystem;
  }

  exportSummary() {
    const statistics = this.currentStatistics();
    const speciesGenes = {};
    for (const species of Object.values(SPECIES)) {
      const population = this.agents.filter((agent) => agent.species === species);
      speciesGenes[species] = Object.fromEntries(
        Object.keys(GENE_LIMITS).map((gene) => [
          gene,
          Number((population.length ? population.reduce((sum, agent) => sum + agent.genes[gene], 0) / population.length : 0).toFixed(4)),
        ]),
      );
    }
    return {
      seed: this.config.seed,
      config: { ...this.config },
      statistics,
      health: this.healthAssessment(),
      cumulative: { ...this.cumulative },
      averageGenes: speciesGenes,
      recentEvents: this.eventLog.slice(-12),
      history: this.history.map((entry) => ({ ...entry })),
    };
  }
}
