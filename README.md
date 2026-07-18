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
- zero runtime dependencies and 12 Node-native tests.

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
