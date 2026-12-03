# Measure map shapes before choosing the renderer

Read PROJECT.md, AGENTS.md, plan section 5 Phase 3, decision 16 and the previous p53 map study. Use the current full release and actual predicted coordinates. Work in a private local v2 clone. The lead integrates and pushes.

1. Compare the point baseline with batched WebGL2 lines or strips at two reductions on a repeatable camera path at 1440 × 900. Include a stress pass for all eligible placed single models, plus a legible neighbourhood. State machine, browser, GPU/backend, loads, timings including slow frames, draw calls, buffers and measured limitations. No fabricated or joined structures.
2. Measure transfer and geometric loss for at least two representations. Test a crowding rule against p53, RELA and RELB. Record tradeoffs about orientation, gaps and colour. Supply a runnable harness and before image if possible.
3. Send early results to the lead, then commit a report at docs/build/reports/map-shape-spike.md. No production renderer yet. Keep temporary inputs and large outputs out of git. Do not run the full rebuild, install global tools or push.
