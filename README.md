# ACEEZ Zone Simulator

An interactive 3D web simulation of **ACEEZ (Airport Community Economic Empowerment Zones)**: an 18-month pilot that links Malaysia's airport investment programme to local jobs, SMEs and community income around an expanding airport.

**Live site:** [aceez.netlify.app](https://aceez.netlify.app) · [sifunizam.github.io/aceez-zone-simulator](https://sifunizam.github.io/aceez-zone-simulator/)

![ACEEZ Zone Simulator live view at Month 12 of the Penang pilot](docs/screenshot-live.jpg)

Built for **TPT600 Transport Mini Project (Phase 3)**, Faculty of Business and Management, Universiti Teknologi MARA (UiTM) Puncak Alam.

## What it does

ACEEZ is a small coordination unit, not a new agency or fund. It runs three mechanisms within a 10 km zone around an airport:

1. **SME procurement channels:** a local SME registry, a tender-readiness module, contract lots under RM500,000 and joint bidding.
2. **Vocational fast-track:** 8 to 12 week certified courses funded through the HRD Corp levy and MySTEP.
3. **Local value capture:** supplier mapping, a local-content indicator and supplier fairs.

The simulator runs that pilot month by month and shows the result live:

- **3D zone map** of any of 3,253 commercial airports (or any point you click), with real coastlines, roads and runways. It shows residents coloured by stage (registered, training, certified, placed), SMEs as columns that grow with the contract value they win, contract awards as arcs, commutes, and simulated flights.
- **29 adjustable inputs.** Eleven come from the proposal and eighteen are stated modelling assumptions; each is tagged on screen. Moving a slider re-runs the whole pilot immediately.
- **Decision gates** at Months 6, 12 and 18, the four dashboard indicators, an event log, and a projected verdict (scale up, redesign or stop) with its odds from 150 runs.
- **Validation tab:** Monte Carlo testing (100 to 1,000 runs per scenario), range charts, score distributions, scenario comparison, one-at-a-time sensitivity, the month-by-month data and the assumption register, each copyable as CSV.
- **Intro story** for presentations, a **Method** page explaining the model, and a phone layout.

![Validation view](docs/screenshot-validation.jpg)

## Headline results (Penang, baseline inputs, 1,000 runs)

| Measure at Month 18 | Target | Median (P10 to P90) |
| --- | --- | --- |
| Residents placed in airport jobs | 70 | 88 (74 to 101) |
| SME share of qualifying contract value | 10% | 13.3% (11.0% to 15.6%) |
| Runs reaching a scale-up verdict | | 98% |

Under pessimistic inputs, no run reaches scale-up. The outcome is most sensitive to zone radius, the SME win rate and the share of packages split into SME-sized lots. These are simulated results based on stated assumptions, not observations: see the Method page and the limitations in the report.

## Run it

The site is plain static files: no build step, no server code, no API keys.

**Online:** open either live link above.

**On your own computer** (works offline after the first font load):

```bash
git clone https://github.com/sifunizam/aceez-zone-simulator.git
cd aceez-zone-simulator
python -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` by double-click does not work, because browsers block the map data files on `file://` pages. Use a local server as above, or the VS Code "Live Server" extension.

**Deploy your own copy:** fork the repo and turn on GitHub Pages (Settings → Pages → Deploy from a branch → `main`, `/ (root)`), or drag the folder into Netlify.

## Repository layout

| Path | What it is |
| --- | --- |
| `index.html` | Page layout and styles |
| `app.js` | Map, live playback, panels, intro, validation and method views |
| `sim.js` | The simulation engine: a pure JavaScript model with no dependencies |
| `airports.json` | 3,253 commercial airports with runway positions |
| `tiles/` | Coastline, road, urban-area and place-name data in 20° tiles |
| `land_world.json` | Low-resolution world land for zoomed-out views |
| `vendor/` | deck.gl and Apache ECharts builds, with their licences in `vendor/licenses/` |
| `tools/build_data.py` | Rebuilds `airports.json` and `tiles/` from the source datasets |
| `tools/test_sim.js` | Runs the engine and prints baseline, scenario and sensitivity results |
| `tools/report_numbers.js` | Reproduces the figures used in the final report |

Reproduce the model results with Node.js:

```bash
node tools/test_sim.js
node tools/report_numbers.js > results.json
```

## How the model works

Each run steps through 18 months. Every month it works through six linked stages: partnership (MoU), registry, training, jobs, procurement and value capture. Random draws for the MoU date, registrations, certification, hiring and contract awards represent real-world uncertainty. The Method page in the simulator and Section 3 of the report give the full logic and equations.

## Team

- Muhammad Othman bin Ali Sabri
- Muhammad Adam Hakimi bin Mohd Zam Sairon
- Afif Aiman bin Zainuddin
- Muhammad Nizamuddin bin Abu Kassim

Lecturer: Ts. Tengku Nurul Aishah binti Tengku Aziz

## Licence and credits

The simulator's own code (`index.html`, `app.js`, `sim.js`, `tools/`) is released under the [MIT Licence](LICENSE): free for anyone to use, copy, modify and share, including commercially, as long as the copyright notice is kept.

Third-party libraries, datasets and fonts keep their own licences. See [ACKNOWLEDGEMENTS.md](ACKNOWLEDGEMENTS.md) for the full list and credits.
