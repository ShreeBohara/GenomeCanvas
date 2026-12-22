# The map screen, first version

Taken from the full edition with the computer's own graphics, reduced motion on, at 1440 × 900 (`desktop`) and 375 × 812 (`phone`, two pixels per point), in both themes.

| Picture | What it shows |
|---|---|
| `first-view-*` | The map with nothing selected |
| `p53-*` | p53 selected, opened from `?focus=P04637` |
| `role-filter-*` | "Channel or transporter" chosen in the key |
| `*-before` | The same state at commit `13cdcc5`, before this step. The old key could not filter, so the role filter has none |

Share of the screen where the map is what a pointer touches, sampled every 5 px (names and callouts that stand on the map count as map):

| Screen | Nothing, before | Nothing, now | p53, before | p53, now |
|---|---|---|---|---|
| 360 × 640 | 56.6% | 80.8% | 18.7% | 80.1% |
| 375 × 812 | 68.2% | 85.7% | 27.8% | 84.2% |
| 768 × 1024 | 47.9% | 93.9% | 47.3% | 80.6% |
| 1440 × 900 | 58.6% | 85.8% | 58.2% | 80.6% |
| 2560 × 1440 | 70.2% | 95.0% | 70.1% | 89.0% |
