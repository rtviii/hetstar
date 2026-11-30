import { FIGURES } from "../src/docs/figures/registry";

// Every figure of the docs, computed without a browser and printed: the facts under each
// box, the chart series, the table and the readout. The figures are plain data until Mol*
// draws them, so this is the way to see what numbers a change to hetkit or to the toy
// crystal puts on the pages.
//
//   npx tsx scripts/print-docs-figures.ts            (from app/; all figures)
//   npx tsx scripts/print-docs-figures.ts rscc-masks (one figure)

const only = process.argv[2];
for (const [id, def] of Object.entries(FIGURES)) {
  if (only && id !== only) continue;
  const choices = "options" in def && def.options ? def.options.choices.map((choice) => choice.id) : [""];
  for (const choice of choices) {
    const started = Date.now();
    const data = def.build(choice);
    console.log(`\n### ${id}${choice ? ` [${choice}]` : ""}: ${def.title} (${Date.now() - started} ms)`);
    for (const pane of data.panes) {
      const balls = pane.scene.layers.reduce((n, layer) => n + layer.balls.length, 0);
      const sticks = pane.scene.layers.reduce((n, layer) => n + layer.sticks.length, 0);
      console.log(`  [${pane.title}${pane.subtitle ? ` | ${pane.subtitle}` : ""}] ${balls} spheres, ${sticks} sticks, ${pane.scene.surfaces.length} surfaces`);
      for (const fact of pane.facts ?? []) console.log(`      ${fact.label}: ${fact.value}`);
    }
    for (const chart of data.charts ?? []) {
      console.log(`  chart: ${chart.title}`);
      for (const series of chart.series) {
        const shown = series.points.slice(0, 4).map((p) => `(${p[0].toFixed(2)}, ${p[1].toFixed(3)})`).join(" ");
        console.log(`      ${series.label}: ${series.points.length} points ${shown}${series.points.length > 4 ? " ..." : ""}`);
      }
    }
    if (data.table) {
      console.log(`  table: ${data.table.head.join(" | ")}`);
      for (const row of data.table.rows) console.log(`      ${row.join(" | ")}`);
    }
    for (const line of data.readout ?? []) console.log(`  > ${line}`);
  }
}
