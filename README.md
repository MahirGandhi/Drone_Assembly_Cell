# X500 Drone Assembly Line

An interactive study of a five-station assembly line for the X500 drone. The model compares fixture loading, staffing, workstation count, and production losses. The frame cell shows how the line holds and recovers a frame when a fastening operation fails.

[Open the live simulator](https://drone-assembly-cell.vercel.app/) · [See the assembly process flow](https://drone-assembly-cell.vercel.app/#how)

## What the model shows

Each setup uses three operators, a 420-minute shift, and a target of 105 accepted assemblies. Both loading methods use robotic fastening.

| Setup | Accepted assemblies, no pause | Accepted assemblies, 10-minute pause | Workstations | Equipment footprint |
| --- | ---: | ---: | ---: | ---: |
| Operator loading | 94 | 91 | 5 | 46 m² |
| Robot loading | 105 | 103 | 5 | 46 m² |
| Operator loading with an extra frame workstation | 112 | 110 | 6 | 76 m² |

Robot loading reaches the target in the baseline. With a ten-minute pause halfway through the shift, it falls two units short. The extra frame workstation stays above target and takes 30 m² more equipment space.

## Explore the study

1. **Project** opens with the exploded drone and shows where components enter the assembly sequence.
2. **Compare line setups** lets you apply a scheduled pause to all three scenarios. Select **Open in simulator** to load a setup into the 3D line and production dashboard.
3. In **Line settings**, edit the shift, staffing, or assumptions and select **Run current setup**. When a setup falls short, **Test alternative layouts** compares operator and workstation counts. **Play shift** and the time slider show accepted output, work in process, and station activity at the replay time.
4. **How** shows the material flow, the 16-joint release check, and the frame timing breakdown. **Simulate a missing nut** loads a frame-cell fault you can run and recover.

## Model scope

SimScript schedules station work, shared resources, finite buffers, downtime, rework, and scrap. The browser study includes modeled carrier transfer times and assumes a carrier is available for each transfer. Three.js replays the simulation. NVIDIA SimReady supplies the converted crate asset.

The figures are simulated planning results. Equipment footprint excludes aisles and installation clearance. Physical cycle times, tool access, and production readiness still require validation.

- [Portfolio walkthrough](docs/engineering/experience-design.md)
- [Vercel deployment history](https://vercel.com/gandhim3-5976s-projects/drone-assembly-cell)
- [Change log and rollback](CHANGELOG.md)
- [Line model and KPI definitions](docs/engineering/line-model.md)
- [Engineering definition](docs/engineering/station-contract.md)
- [Source register](docs/sources/register.json)

## Run the virtual prototype

```sh
npm ci
npm test
npm run dev
```

[Prototype coverage and engineering limits](docs/engineering/virtual-prototype.md).

## Native asset reproduction

Install usd-core 26.11 in an isolated Python environment and use Blender 4.3.2 for the recorded export. Run python scripts/native_asset.py, then npm run check:assets.

The script fetches only the pinned crate package, verifies each file against its published BOM, composes a metric root-referenced stage and records dependencies and static clearance controls. Vendor files and the generated station USD stay in ignored assets/local-source/simready-crate/. The report and browser mesh are versioned. The export rotates native Z-up geometry into Y-up and checks simplified bounds within 2 mm of the native envelope.

NVIDIA profile validation, contact simulation, current-kit fit, tooling qualification and physical production measurements remain open. The on-screen evidence panel and data/acceptance-matrix.json distinguish software checks from physical qualification.
