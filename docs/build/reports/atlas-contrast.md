STATUS: DONE
Exit criteria: 2 of 2 passed.

## Light-theme palette

| Class | Candidate | Atlas contrast | Legend contrast | CIELAB chroma |
|---|---|---:|---:|---:|
| Signalling molecule | `#6d6e0e` | 4.9836 | 5.3536 | 48.9561 |
| Channel transporter | `#11561d` | 8.1642 | 8.7703 | 43.2570 |
| Receptor | `#aa8912` | 3.0766 | 3.3050 | 60.1815 |
| Immune | `#c95551` | 3.9519 | 4.2453 | 52.6077 |
| Gene regulation | `#a22951` | 6.5173 | 7.0011 | 52.0299 |
| Enzyme | `#298df1` | 3.1373 | 3.3702 | 58.4711 |
| RNA translation | `#349771` | 3.3335 | 3.5809 | 39.7837 |
| Structural | `#5857b4` | 5.6356 | 6.0540 | 56.0276 |
| Other | `#676f6d` | 4.7579 | 5.1112 | 3.4578 |
| Not classified | `#898d93` | 3.0772 | 3.3057 | 3.7011 |

An independent Python script computed WCAG contrast from the eight-bit sRGB channels for each class against `#f6f6f1` and `#fffefa`. All twenty comparisons cleared 3:1. These ratios apply to fully opaque category colours. The shader softens the edges of small marks.

## Colour-vision separation

| Vision | Closest classes | CIEDE2000 |
|---|---|---:|
| Normal | Other and Not classified | 13.3785 |
| Protanopia | Immune and Other | 11.4794 |
| Deuteranopia | Receptor and Immune | 10.4251 |
| Tritanopia | Enzyme and RNA translation | 10.7136 |

The UI package compiled with `corepack pnpm exec tsc -p packages/ui/tsconfig.build.json`. A fresh Node invocation imported the compiled `closestPairs` and `chroma`, checked all four distances against 10, confirmed ten distinct values and verified the chroma thresholds of over 25 for the eight hues and under 6 for the two greys.

The search sampled sRGB values within the existing hue families, then used seeded simulated annealing to penalize CIEDE2000 values below 10.25 and distance from the previous light palette. The search required at least 3.06:1 contrast against each surface. It kept gold lighter than olive and let Not classified remain the lighter grey. The shell worker owns token edits and coverage.
