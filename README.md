# Micro Ecosystem Lab

An interactive, deterministic predator-prey world built with browser-native
JavaScript and Canvas. Plants respond to climate and soil, grazers seek food,
hunters track prey, and offspring inherit mutable traits. You can pause time,
inject environmental events, inspect individual habitat cells, export a complete
snapshot, and replay the same world from its seed.

## Highlights

- seeded simulation: every random decision is reproducible;
- agent genetics for speed, vision, efficiency, and fertility;
- logistic plant growth controlled by moisture, nutrients, and temperature;
- energy budgets, aging, reproduction, predation, and nutrient recycling;
- drought, heavy rain, nutrient bloom, migration, and spreading wildfire events;
- real-time Canvas rendering and population history chart;
- import/export snapshots including the random generator state;
- explainable 0–100 ecosystem health diagnostics and collapse-risk warnings;
- species richness, Simpson diversity, evenness, and dominance diagnostics;
- four reproducible experiment presets for drought, predation, bottlenecks, and balance;
- zero runtime dependencies and 17 Node-native tests.

## What's new in v1.2.0

The lab now acts as an early-warning observatory instead of only displaying raw
population counts. A transparent health model scores vegetation buffer,
food-web balance, genetic resilience, population viability, habitat safety, and
recent trends. Each penalty produces an actionable warning, so the score can be
audited rather than trusted as a black box. See [`CHANGELOG.md`](CHANGELOG.md)
for the maintenance history.

## Run locally

ES modules should be served over HTTP:

```bash
python -m http.server 4173
```

Then open <http://127.0.0.1:4173>.

## Test the engine

Node.js 20 or newer is sufficient:

```bash
npm test
```

Create the checked-in 240-tick baseline scenario:

```bash
npm run baseline
```

The baseline runs a natural phase, drought, adaptation period, heavy rain, and
recovery. Its summary and complete history are stored in
[`examples/baseline.json`](examples/baseline.json).

## Project structure

```text
src/simulation.js       deterministic model with no DOM dependencies
src/app.js              Canvas renderer and browser interaction layer
tests/                  Node test suite
scripts/                reproducible baseline generator
docs/model.md           rules, assumptions, and limitations
```

The model is an educational artificial-life system, not a scientific prediction.
See [the model notes](docs/model.md) for the equations and trade-offs.

Created with AI assistance as a transparent daily creative-coding project.
