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

## Known limitations

- One tick has no fixed real-world duration.
- Animals reproduce without mates; traits clone and mutate from one parent.
- The model has two animal trophic levels and one abstract plant pool.
- Parameter values are tuned for interesting dynamics rather than fitted data.
