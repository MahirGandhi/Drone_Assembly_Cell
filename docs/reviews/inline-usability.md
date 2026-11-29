# Inline product and planning usability

Replaced the editorial introduction with a plain project title. The assembled, rotating solid model now sits on the landing page before the planner; a model tap or keyboard button separates it. Part selection, isolation and camera reset reuse the existing geometry and Three.js controls. No dotted treatment or department labels were introduced. About describes the user's learning goals and explains the model in plain language. Engineering basis, sources, KPI definitions and qualification limits have a separate header tab.

The primary workflow is target/shift/operator inputs, calculated forecast, then clearly labeled shift replay. Advanced station/loss/priority inputs stay available. Editing inputs pauses and invalidates replay/export until recalculation. The suggested-plan comparison preserves entered values. Stable station buttons focus the schematic, and the monitor no longer dictates an oversized grid row.

## Patterns reviewed

- [AnyLogic compare-runs example](https://www.anylogic.help/anylogic/experiments/compare-runs-experiment.html): distinguish entered parameters, saved run results and comparisons.
- [Google model-viewer staging examples](https://modelviewer.dev/examples/stagingandcameras/index.html): explicit interaction prompts, camera controls and recentering.
- [Autodesk FlexSim primer](https://files.upskill-dev.autodesk.com/public/learn-one/FlexSim/discrete-event-simulation/FlexSim-primer-2025-compressed.pdf): resource-state and utilization summaries for understanding production losses.

These informed interaction patterns; those products' source code, branding and simulation engines were not substituted into this project.

Two bounded workstreams handled the viewer and planning interface. A separate integration pass found no blockers. Browser checks confirmed model rotation, tap-to-explode in the SVG fallback, About copy and separate sources navigation. Engine mathematics remains unchanged. Responsive rules are included; no physical-device test is claimed.
