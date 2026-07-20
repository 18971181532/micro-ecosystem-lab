# Simulation model

Micro Ecosystem Lab is an agent-based model on a toroidal two-dimensional grid.
It is designed for exploration and software demonstrations, not biological
forecasting.

## Habitat cells

Each cell stores four state variables:

- **plant biomass** grows logistically toward a moisture- and nutrient-dependent
  carrying capacity;
- **moisture** slowly approaches the current seasonal rainfall level;
- **nutrients** are consumed by plant growth and restored by animal death or
  burnt biomass;
- **fire lifetime** temporarily suppresses growth, dries soil, harms animals,
  and can spread to adjacent dry, vegetated cells.

The seasonal cycle drives rainfall and temperature. Small seeded variations
avoid perfectly uniform terrain while keeping runs reproducible.

## Animals and energy

Grazers score nearby cells using food, moisture, distance, crowding, and fire.
They move toward the best option and convert plants to energy. Hunters scan for
nearby grazers, move toward the closest target, and attempt a probabilistic hunt.

All animals continuously spend energy. Starvation, old age, hunting, and fire
return nutrients to the local habitat. Reproduction splits parent energy, so a
birth always has an immediate cost.

## Genetics

Four bounded traits are inherited:

| Trait | Effect |
|---|---|
| Speed | chance of taking a second movement step, plus metabolic cost |
| Efficiency | plant digestion or hunting success |
| Vision | Manhattan search radius |
| Fertility | reproduction probability multiplier |

Each trait mutates independently. Values are clamped to biologically plausible
model bounds, preventing numerical runaway.

## Determinism

`SeededRandom` is the only source of randomness. The snapshot includes the PRNG
state, cells, agents, history, counters, and climate, so restoring a snapshot
reproduces future decisions exactly. The test suite verifies this property.

## Health assessment

Version 1.1 adds an explainable early-warning layer. It is a heuristic for
comparing simulation states, not a biological forecast. The 0–100 score is a
weighted combination of:

| Factor | Weight | Interpretation |
|---|---:|---|
| Vegetation buffer | 24% | plant cover available above a minimal recovery floor |
| Food-web balance | 22% | proximity to a sustainable hunter-to-grazer ratio |
| Population viability | 20% | each trophic level compared with its starting population |
| Genetic resilience | 16% | Shannon entropy of the population's speed-trait bins |
| Habitat safety | 10% | fraction of habitat not exposed to active fire |
| Trend momentum | 8% | recent grazer, hunter, and vegetation direction |

Recent trends compare the first and last quartiles of a rolling 60-tick window.
Warnings are rule-based and independently reported for extinctions, vegetation
loss, predator imbalance, low diversity, rapid decline, and widespread fire.
Complete faunal collapse forces the score to zero, while grazer extinction caps
it at 18 because the hunter food source cannot renew.

The dashboard exposes every normalized factor and warning. This makes the
diagnostic auditable: users can inspect why the score changed and disagree with
the assumptions without reverse-engineering a black-box model.

## Known limitations

- One tick has no fixed real-world duration.
- Animals reproduce without mates; traits clone and mutate from one parent.
- The model has two animal trophic levels and one abstract plant pool.
- Parameter values are tuned for interesting dynamics rather than fitted data.
- Health thresholds and weights are educational heuristics, not calibrated
  conservation indicators.
