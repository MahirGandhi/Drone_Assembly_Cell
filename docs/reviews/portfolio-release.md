# Portfolio release verification

- The landing page keyboard check revealed the 18 component groups with Enter. A reviewer flagged shared station overlay styles and touch scrolling over the drone. The shared styles were restored and the canvas now allows vertical touch scrolling.
- The paused replay at 10 minutes showed two units waiting for frame assembly, lower-frame preparation blocked and zero accepted units. The close-up paused and resumed in the browser and reached 16 accepted joints. A reviewer flagged restart authorization in the automatic-work row. It now appears in the operator row.
- The browser showed 111 modeled good units with operator loading, 117 with robotic loading, and 111 against the higher target of 160. The 20-candidate layout search proposed four operators and two additional workstations. The applied replay reached 163 accepted units and 15 WIP. A reviewer flagged an outdated-result label that persisted after recalculation. It now clears with each successful comparison.
- The verification uses synthetic operating assumptions. Physical cycle times, failure rates, robot paths and fastening remain unqualified.
- Final browser checks covered the 18 callouts and engineering evidence rows, About, the comparison download event, and the parts reveal and recalculation in a 390 px iframe (375 px content width after the scrollbar). This was a browser width check. Physical touch input, GPU rendering, and forced renderer failure were not tested in the cloud browser.
- All 23 automated tests, the checked production build, and the Git whitespace check passed. The build reports a bundle-size advisory.
- Exploded-view callouts now use the settled pose. Repeated keyboard expand and collapse checks produced identical positions and cleared the overlay on collapse in the SVG preview. Code review covered interruption, resize and reduced motion. Hardware WebGL was not available in the preview.

## Isometric workcell follow-up

- [Open Industry Project](https://www.openindustryproject.org/) informed the line overview. [Onur Rauf Bingol’s Omniverse workcell](https://onurraufbingol.com/projects/omniverse/) informed the close-up. The site reuses its existing cell model and has no new assets or dependencies.
- The desktop SVG preview opened on the guarded isometric cell. Start advanced the cycle to 18.0 simulated seconds and pause held it there. Switching to the line showed dark labels on an off-white planner.
- A read-only review flagged workpieces intersecting benches and queue racks, and pale fault instructions on the light controls. Both were corrected. The SVG preview shows the process states, and hardware WebGL interpolation remains unverified.

## Assembly animation preview

- The desktop SVG preview opened on the full line. During replay the frame assembly queue reached two units. Clicking its floor label focused the camera on that station and showed the active assembly and queue in the inspector.
- Seeking to the end while replaying paused the clock at 420 minutes with 111 accepted and eight in process. Seeking back and opening the frame-cycle demonstration paused the line and started the separate cell clock.
- The frame-cycle camera moved in for the first joint and returned to the isometric view for unload. The browser showed 16 accepted joints and one good frame after 220.6 modeled seconds. No application console errors were recorded in this check.
- Applying the suggested layout for a 160-unit target drew two frame and two avionics workstations on the same floor. The revised replay ended with 163 accepted and 15 in process.
- Scoped review caught two interactions between replay and input edits: transfers continued after an edit stopped the clock, and pausing could overwrite a requested seek. Both were corrected. The seek was checked in the browser.
- All 23 tests, the checked production build, and the Git whitespace check passed. Hardware WebGL motion has not been visually verified. Transfer paths and workcell movement are illustrative and remain unqualified for physical use.

## Gate and robot motion correction

- The gate motion regression test samples entry and both exit starting points. It verifies the gate is fully open while the operator crosses the opening.
- The browser preview showed the entry status, readable legend text and no duplicate status bar. The rendered pose changed between screwdriver acquisition and joint approach. The pause held the cell clock and a complete run accepted 16 joints and produced one good frame.
- The line view now reuses the frame workcell arm animation during captured automatic-work intervals. The frame workcell still parks the robot during operator access. The motion illustrates the modeled operations and has not been checked against physical robot geometry or clearances.
- All 24 tests and the checked production build passed. Browser verification used SVG, so WebGL smoothness on the user's hardware remains unverified.

## Exploded view stability

- In the desktop WebGL preview, the original layout moved the toggle upward by about 172 px when the parts list opened. After the fix, the viewer and toggle held their positions and the page kept its scroll offset.
- Reversing the transition in quick succession produced the same 18 distinct callout positions. At a 375 px viewport, the toggle and model held their positions and all 18 callouts appeared.
- The frame cell still started and paused in WebGL with no application console errors in the observed run. The workcell renderer skips draws while its viewport is off-screen.
- All 24 tests and the production build passed. Scoped review found no blockers.

## Autoplay and Why page

- The WebGL preview revealed all 18 callouts without a click. The loop returned to the assembled pose and revealed the callouts again. Manual Assemble stopped the loop and closed the parts list.
- Why displays the five-station route, the fastening pass/fail decision and a zero-based baseline comparison. Re-running the two loading scenarios with three operators and 420 minutes confirmed 111 and 117 accepted assemblies against the 105-unit target.
- The About dialog now contains two paragraphs on project motivation. All 24 tests and the production build passed.

## Direct component labels, How and production dashboard

- The automatic reveal stages separation over 1.55 seconds and holds the exploded pose. Seven labeled groups show where the main parts enter the assembly route. The WebGL desktop preview rendered directly attached callouts.
- How connects the reference design to the station route, modeled labor and equipment time, and discrete events. The default trace follows assembly 5. Its completed kit blocks prep for 141.2 seconds before the frame buffer can accept it.
- The production dashboard separates replay counts from the full-shift forecast and shows cumulative accepted assemblies against target pace. Blocked transfer is reported in workstation-minutes per station for the full nominal shift. [GSK’s published AnyLogic case study](https://www.anylogic.com/resources/case-studies/manufacturing-decision-support-for-new-pharma-facility/) informed station-level line-loss reporting.
- Browser checks reached 111 accepted assemblies at 420 minutes against a target of 105. Entering 130 raised an input-change notice, and recalculation replaced the forecast comparison with 111 against 130. The scoped review confirmed the trace and identified keyboard focus and chart line styling fixes.

## Factory floor, assembly replay and engineering walkthrough

- The isometric floor and production dashboard now share the primary view. After a 160-unit request, the applied layout still forecasts 111. Previewing the proposal shows two frame and two avionics workstations, four operators, and 163 forecast accepts. Applying it and seeking to shift end gives 163 accepted. The current and proposed layouts use the same camera and time, and added resource pads are highlighted.
- In the line overview, assemblies occupy their trace-defined supports. No physical travel time is modeled between stations. The frame close-up follows a serialized assembly from the selected shift with a 1× clock and operation stepping. It uses the guarded recipe poses for operator handling, tool contact and unloading. Other stations show illustrative operator reaches and equipment states. The frame close-up depicts the nominal recipe while the shift simulation assigns station-level loss and recovery.
- The How page links CAD evidence and material flow to the operator-loading recipe, whose 220.6-second total includes 105.6 seconds of fastening. The paired shift runs produce 111 and 117 accepted assemblies against 105. The timing assumptions and unqualified physical motions are identified in the project.
- The browser QA pass exercised frame stepping through nut loading, rundown and tightening at J01, checked a fixed pause time, verified both applied and proposed workstations, and matched the 111 accepted and eight in-process baseline at shift end. The targeted regression test covers backward seek, the blocked-transfer end time and horizon behavior. All 25 tests and the production build passed. No physical trials or device frame-rate measurements were performed.
- The [Open Industry Project](https://www.openindustryproject.org/) and [Onur Bingol’s workcells](https://onurraufbingol.com/projects/omniverse/) informed shared event timing and visible part support. [Li et al.](https://www.mdpi.com/2075-1702/10/7/508) informed operation-level timing. The [Three.js QA and debugging guidance](https://github.com/majidmanzarpour/threejs-game-skills) and [Web Quality Skills](https://github.com/addyosmani/web-quality-skills) informed browser verification, motion checks, and focus handling.

## Contact animation and concise How page

- [NVIDIA's SimReady Central pick-and-place example](https://huggingface.co/blog/nvidia/simready-assets-robot-pick-and-place) uses the same Hugging Face asset ecosystem. Its approach, grasp, lift, transfer, and release checkpoints informed the browser motion. [Isaac Sim's manipulator tutorial](https://docs.isaacsim.omniverse.nvidia.com/6.0.1/robot_setup_tutorials/tutorial_pickplace_example.html) provides a runnable Cartesian target example. The portfolio uses deterministic Three.js poses and the existing converted NVIDIA crate. Native Isaac Sim contact dynamics and real hardware remain outside this verification.
- The guarded bays on the floor and the frame close-up use the same workpiece, fixture, operator, and tool poses. The camera-independent shift trace gives their time and preserves the last in-progress pose through modeled waits. Bench actions use supported display proxies for the entered aggregate times.
- The scoped review found two unreachable rear tray slots and a lifted foot at operation boundaries. The near tray staging and gait envelope restore reach and neutral feet. Motion tests sample 600 frames for support and release and 480 samples per operator pickup for reach.
- In browser QA, stepping Seat arm 1 advanced from 95.000 to 95.017 seconds, and stepping back returned to 95.000. The base-plate carry was visually inspected mid-transfer. The How summary ends within 612 px at the tested 936 px-high desktop viewport. Its methodology and data are available in collapsed sections.

## Continuous line motion

- Removed the duplicate dashboard link under the landing model. The line replay opens at 5×. Selecting 1× makes 1/60-second stepping available in the whole line as well as the frame view.
- The shift trace now explicitly records material loading and interstation transfer. A reserved rack slot or output position keeps each assembly at one physical location. The receiving operator waits for delivery. Carrier motion uses each route’s length, an assumed 1.5 m/s peak speed, and a 3-second dock allowance. Carriers are independently available in the model. The source resource remains reserved through transfer to prevent overlapping departures and arrivals. These modeled delays change the 420-minute baseline to 94 accepted with operator handling and 105 with robot handling.
- Station 1 uses a single tool stroke located on the lower plate. It remains idle when the assembly is in transit. Carrier paths follow the aisle and approach a parallel frame bay from outside its neighbours' fences. Forks enter the open nest at the dock rather than passing through a solid surface. The geometry remains conceptual and lacks physical clearance qualification.
- Browser checks viewed the inbound kit at 3 seconds, the receiving bench at 7 seconds, the operating tool at 38 seconds, and the vacated bench and loaded carrier at 90 seconds. The last receiving sample at 13.983 seconds was followed by the first work sample at 14.000 seconds. Station 1 switched from working at 88.983 seconds to transfer at 89.000 seconds, and a later frame showed the loaded carrier in the aisle. The deterministic sweeps sample up to 720 poses and check position continuity, tool contact, parallel-bay routing, and that no receiving operator works during a handoff.
- [Open Industry Project](https://www.openindustryproject.org/) provides a published conveyor and downstream blocking reference. [NVIDIA's SimReady example](https://huggingface.co/blog/nvidia/simready-assets-robot-pick-and-place) provides the contact-first motion reference. Browser checks followed the [Three.js QA release workflow](https://github.com/majidmanzarpour/threejs-game-skills/blob/main/skills/threejs-qa-release/SKILL.md).

## Line setup controls

- Run current setup updates the forecast and replay using the entered settings. Editing an input hides the layout search until the run is current.
- Test alternative layouts appears beside the shortfall. The proposal identifies the equipment or staffing change and its forecast. Preview on floor is reversible. Apply layout commits the proposal to the current form and replay.
- Browser QA on a 109-unit target confirmed a forecast of 94 after running, and 113 when previewing the extra frame workstation. Closing the preview restored 94. Applying the proposal made 113 the current forecast and cleared the shortfall action. All 34 tests and the production build passed.

## Short How page

- The first view keeps the five modeled station times, the 16-joint release rule, and the modeled 94-versus-105 loading comparison. One disclosure contains the operation timings, calculations, engineering evidence, and source credits.
- [DÜRR’s virtual factory study](https://www.durr-consulting.com/en/market-insights/case-studies/virtual-factory-planning) uses a visual station sequence. [KONE’s assembly study](https://www.visualcomponents.com/case-studies/elevating-assembly-planning-for-elevator-button-panels-at-kone-with-3d-simulation/) and [FiRAC’s fastening study](https://www.visualcomponents.com/case-studies/firac-case-study-automation-of-a-manual-sub-assembly-process-in-a-car-manufacturing-plant/) explain a concrete configuration decision through comparable results. [Onur Bingol’s workcell portfolio](https://onurraufbingol.com/projects/omniverse/) places detailed implementation information under a disclosure.
- Browser checks confirmed the entire summary and its controls fit within the first 500 pixels of the tested 936-pixel desktop viewport. Opening Model notes and sources revealed the fastening breakdown, guide credit, and CAD reference. All 34 tests and the production build passed.

## Lower-frame preparation motion

- The first material route uses a differential-drive lift cart and open pallet stands. The cart lifts before moving, backs out square to the stand, turns at a stop, and lowers the pallet onto the next stand. The wheel travel comes from that same motion. The modeled transfer duration comes from route distance, turning and docking.
- The prep replay places two rails, two landing-gear assemblies and the power board, then seats the driver on a power-board fastener. The job and its pallet stay docked during operator work. The 75-second baseline stays an aggregate modeling input. The six animation segments do not represent measured elemental times or validated tooling.
- The default first kit reaches the prep bench at 27 s, leaves at 102 s, and reaches the frame input buffer at 125 s. Frame-by-frame geometry checks sample the three prep transfers at 60 Hz for the baseline and alternate buffer and station counts. A separate check evaluates the actual rendered wrist transforms through all 4,500 poses of the baseline operator work. The largest wrist-to-grip target error while the hand is fully engaged was below 0.03 mm in scene units. The modeled driver tip meets the modeled fastener during rundown. These checks establish visual alignment within the browser scene.
- The reviewed motion ends at the frame input buffer. Subsequent transfers, hardware clearances and actual carrier traffic are outside this check.
- The pickup, transfer and release checkpoints follow [NVIDIA's SimReady example](https://huggingface.co/blog/nvidia/simready-assets-robot-pick-and-place). The browser QA follows the [Three.js release verification workflow](https://github.com/majidmanzarpour/threejs-game-skills/blob/main/skills/threejs-qa-release/SKILL.md).

## Follow one frame and compare setups

- The landing page links directly to a single recorded assembly and to three comparable 420-minute setups. Part callouts explain where selected hardware is installed and open the corresponding station.
- The guided baseline follows assembly 5 through prep, its 125.2-second wait for frame-buffer space, pallet transfer, fastening and modeled release. The floor tag, operation readout and joint count use that same assembly's trace.
- The comparison keeps three operators and the target of 105. Nominal simulated outputs are 94 with operator loading, 105 with robot loading and 112 with a second frame workstation. A ten-minute scheduled pause halfway through gives 91, 103 and 110. The pause is applied to work for all three setups. These are model outcomes under the same planning assumptions.
- How surfaces a drawing based on the nominal X500 joint map and a separately labeled fixture sketch. The original access study still reports the four upper-plate overlaps and the limits of the simplified driver checks. The missing-nut example uses the existing hold and recovery logic.
- Verification exercised the guided handoff, example setup import, editable pause, direct How link, mobile layout and protection of the active fault run. See the automated guide and reference-setup checks.

## Interface typography, colour and comparison tables

- The Project and How pages use white surfaces, graphite text, slate controls and navy links. The setup comparison is a table, and the station sequence and dashboard figures use ruled rows. The line accounts for workstation time in a labeled monochrome chart. Equipment markings in the 3D simulation still correspond to the cell legend.
- Removed the guided single-frame tour, including its controls and marker. Shift playback and the frame close-up continue to use the existing trace. How describes the fixture, nominal CAD findings and the planned physical check in ordinary prose.

## Assembly process flow on How

- The drawing uses [ASQ's flowchart conventions](https://asq.org/quality-resources/flowchart) for operations, decisions, direction of flow, and start and end points. [GSK Parma](https://www.anylogic.com/resources/case-studies/manufacturing-decision-support-for-new-pharma-facility/) informed the concise process view, [Bryden Wood](https://www.anylogic.com/upload/pdf/alc-2022/bryden-wood-presentation.pdf#page=13) the material handoff, and the [Ilmenau assembly simulation](https://informs-sim.org/wsc23papers/113.pdf#page=6) the explicit rework loop.
- The frame release check illustrates the nominal joint record gate. The notes explain operation-level faults separately from the shift model's station rework and scrap. The flow includes the purchased arm-module feed, prepared lower-plate handoff, and blocking at the avionics buffer.
- An independent review flagged the distinction between release and operation faults, and the risk of overlapping feed labels on narrow screens. The revised diagram puts the mobile inputs on different sides of the connection and states where the detailed cell resumes following correction.
- Chromium checks passed from 320 to 1,440 px. The displayed processing times, 220.6-second breakdown, and 94-versus-105 simulated results matched the baseline. The direct How link, simulator and missing-nut buttons, disclosure, and heading focus were checked. All 38 tests and the production build passed.
