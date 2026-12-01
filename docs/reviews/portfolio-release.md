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
