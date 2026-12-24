STATUS: DONE
Exit criteria: 4 of 4 passed for the worker. Integrated visual verification remains with the lead.

The engine sizes marks to 28% of the average spacing implied by the projected map bounds and placed count, with a radius from 0.85 to 5 CSS pixels. Fitting to the uncovered viewport naturally reduces the projected footprint on a phone. With a fixed zoom the estimate stays stable as the reader pans. It describes average spacing across the map, so local clusters can still overlap. The fragment shader leaves small marks in their category colour, gradually adds a rim for larger marks, and keeps the focused point at a 9 CSS pixel radius with a contrasting ring and depth priority. Picking retains the 15 CSS pixel default tolerance and any explicit override.

| Local release | Placed rows | View | Fitted radius | 2× fitted | 6× fitted |
|---|---:|---|---:|---:|---:|
| Full | 20,324 | Desktop | 1.614 px | 3.228 px | 5.000 px |
| Full | 20,324 | Phone | 0.850 px | 1.072 px | 3.217 px |
| Sample | 195 | Desktop | 5.000 px | 5.000 px | 5.000 px |
| Sample | 195 | Phone | 5.000 px | 5.000 px | 5.000 px |

The radii come from decoding the local points files and passing their finite positions to the built engine. The representative desktop view was 1440×900 with a 360 px right inset. The phone was 375×812 with 100 px top and 230 px bottom insets.

- `corepack pnpm --filter @genomecanvas/engine test` reported 46 passing tests across eight files. Replacing computed radii with a constant 5 px failed three of the four new tests. All tests passed after restoration.
- Engine `typecheck` and `build`, Biome lint and format on `packages/engine`, and `git diff --check` exited zero.
- An isolated Chromium/SwiftShader run loaded the actual full-release positions with a test palette at 2× device pixel ratio. It counted 20,324 instances, one draw call and 40,648 triangles on desktop, on phone and after focus on phone, with zero WebGL errors or browser errors. The first row's screen position picked row 0. Frame readback found coloured pixels at both fitted sizes and 342 opaque white pixels in the phone focus ring.
- The implementation is committed as `c34c600` on the isolated `v2` checkout. The lead owns integrated visual inspection at both sizes and in both themes, the full suite, and the push.
