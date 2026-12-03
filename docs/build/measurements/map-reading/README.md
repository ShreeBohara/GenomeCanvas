# Full-edition camera and cold reading measurements

The two camera controls hold the app, backend and drawing code constant. The first follows the p53 focus camera. The second holds the verified shape ranges while running the comparison camera, then runs that same path after the shapes arrive. Every interval in the three passes is in the [frame data](frame-intervals.csv). The motion is deterministic, returning to its starting camera each time. Synchronous pixel readback waits for the GPU. It measures drawing plus the wait, separately from display cadence. The stress test of all 20,075 shapes used a different prototype and is documented in the [spike](../../reports/map-shape-spike.md).

The reading test used the real local full-edition Worker and production assets. Each page had a fresh Chromium context, a 1440 × 900 viewport, device pixel ratio two, reduced motion and an emulated 50 Mbit/s connection with 20 ms latency. The first pair warmed the server. Five further pairs are in the [cold measurements](cold-reading.csv). The earlier build was `4e8339c`. The map mark follows the first draw. The record heading is observed over two animation frames. First contentful paint is the browser metric. Function and shape arrival include observation by the test. Absolute timings on a shared computer vary.

| Median of five | Earlier full edition | With shapes and curated records |
|---|---:|---:|
| First map data, encoded body bytes | 222,290 | 190,291 |
| First map draw | 312.2 ms | 314.3 ms |
| Record first contentful paint | 180 ms | 188 ms |
| Record heading | 443.7 ms | 450.9 ms |
| p53 function visible | — | 669.4 ms |
| Compare shapes to first observed shape | — | 210.1 ms |

The 190,291 bytes comprise a 30,383-byte manifest and 159,908 bytes of compressed points. The separate 200,000-byte budget covers release data for the first map frame. JavaScript, CSS and the lazy engine transfer separately. The first map draw occurred before any shape request. The first annotation request started after the heading paint observation in each measured run. The earlier and current cold median times differ by 2–8 ms. A cold comparison needed about 210 ms for verified shapes to arrive, above the 100 ms interaction aspiration. Points are available while the request completes. A local production browser test under simulated slow 4G measured 6.17 s to the map and 9.42 s to searchable names.

## Fixed camera on the M3 Pro

Chrome 158.0.8127.107 used WebGL2 on the native ANGLE Metal backend of an 18 GB M3 Pro. The canvas ran at 1440 × 900, DPR 1. Each pass measured 360 frames. The two repeat runs started after the full builds ended. The Mac reported 62% CPU idle just before those repeats and continued running other projects. The first run started at about 59% idle. Phone captures use simulated viewports, and the reference M1 Air was unavailable.

| Loaded p53 neighbourhood | Median interval | 99th percentile | Slowest 1% (fps) | Worst frame | Median draw plus GPU wait |
|---|---:|---:|---:|---:|---:|
| Run 1 | 16.7 ms | 16.8 ms | 59.52 | 16.8 ms | 2.6 ms |
| Run 2 | 16.7 ms | 16.8 ms | 59.52 | 16.8 ms | 2.5 ms |
| Run 3 | 16.7 ms | 16.8 ms | 47.73 | 33.4 ms | 1.6 ms |

The median corresponds to 59.9 fps on the 60 Hz path. Each run exceeded the 45 fps target for the slowest 1%. The third run includes a missed refresh. The same comparison camera with shapes temporarily held submitted 20,324 points in one draw, used 182,976 input bytes and sustained 59.52 fps at the 1% low in all three runs. Loaded shapes required 189,651 input bytes and two draws. Driver memory and render targets are outside the reported input-byte count. [Engine measurements](../../../../packages/engine/src/atlas.ts) · [Command](../../../commands.md#check-map-shapes-and-protein-reading)

Across the three loaded-shape passes, 1076 of 1,077 measured intervals were under 17 ms, 0 were between 17 and 25 ms, and 1 reached 25 ms or more.
