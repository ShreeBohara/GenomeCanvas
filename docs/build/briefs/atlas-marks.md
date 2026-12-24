# Work order · Readable map points

Read PROJECT.md, AGENTS.md, plan §3.6, the 2E report and packages/engine. The full map paints over twenty thousand symbols with a constant five-pixel radius. At a whole-map zoom the outline and overdraw obscure the distribution. The much sparser sample still needs visible points.

Own only packages/engine and docs/build/reports/atlas-marks.md. Design and implement point sizing appropriate to the visible density, available map area and zoom. Preserve category colours including at small radii, a clear focus highlight, practical picking targets, a single draw call and the one-instance-per-placed-row contract. Keep the data, positions, command vocabulary and rendering backend intact. No dependencies. The app worker owns labels and layout.

Done when:

1. Full-map points at fitted zoom take less space on desktop and phone. Sparse samples remain legible. A closer zoom makes individual marks easier to distinguish within bounds.
2. Unit coverage checks representative sparse and dense views, bounds and response to zoom. See a relevant mutation fail and restore it.
3. Type, lint and relevant unit checks pass. Record the method, checks, limits and any visual verification still owed by the lead.
4. Commit changes and your own report on v2 in the assigned isolated clone. The lead visually verifies the integrated views and one-draw-call behaviour on real data, runs the full suite and pushes.

Cut additional shader embellishments first. Keep density handling, picking and the truthful map.
