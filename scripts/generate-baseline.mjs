import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Ecosystem, EVENTS } from "../src/simulation.js";

const here = dirname(fileURLToPath(import.meta.url));
const output = resolve(here, "../examples/baseline.json");
const world = new Ecosystem({ seed: "portfolio-baseline-20260718" });

world.step(120);
world.applyEvent(EVENTS.DROUGHT, 0.8);
world.step(45);
world.applyEvent(EVENTS.RAIN, 1.2);
world.step(75);

const payload = {
  generatedBy: "npm run baseline",
  narrative: [
    "120 natural ticks",
    "moderate drought",
    "45 adaptation ticks",
    "heavy rain",
    "75 recovery ticks",
  ],
  ...world.exportSummary(),
};

await mkdir(dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(`Baseline written to ${output}`);
console.log(JSON.stringify(payload.statistics, null, 2));
