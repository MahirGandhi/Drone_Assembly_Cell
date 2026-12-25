# Change log and rollback

This release brings the reviewed assembly simulator branch onto `main` and adds four portfolio changes. Git history records each change separately.

- Previous production branch head: `631003cc92f68c1c509121178fd0ad3fa4dce553`.
- Reviewed starting point for the four portfolio commits: `24c490d8b6184a75cf14bfb7e1856cb9fc45c1e2`.
- [GitHub compare, previous production to this release](https://github.com/MahirGandhi/Drone_Assembly_Cell/compare/631003c...main).
- [Verification notes](docs/reviews/portfolio-release.md).

| Cycle | GitHub commit | Change |
| --- | --- | --- |
| 1 | [`6b9eef3`](https://github.com/MahirGandhi/Drone_Assembly_Cell/commit/6b9eef3cfbcbe8da074a589a666c1896b0e15599) | One-tap exploded view, complete parts list and fallback images. |
| 2 | [`a9815c7`](https://github.com/MahirGandhi/Drone_Assembly_Cell/commit/a9815c790f51d3b2a8b97f25a5cdeee880df1c0b) | Trace-driven line replay, visible queues and frame-cell close-up. |
| 3 | [`0644100`](https://github.com/MahirGandhi/Drone_Assembly_Cell/commit/06441006cd63f23b1ae701b73491e61e6697d493) | Shift comparison, editable parameters, suggested layouts and export. |
| 4 | [`Document the engineering basis and verify the portfolio walkthrough`](https://github.com/MahirGandhi/Drone_Assembly_Cell/commits/main/) | Engineering notes, portfolio copy, presentation refinements and this log. |

## Isometric workcell follow-up

Restored the full guarded frame cell as the default manufacturing view. The line replay shows stage-specific workpieces at benches and waiting racks, and the planner uses a light surface with dark labels.

To undo this follow-up on its own, revert the commit titled **Restore the isometric workcell and clarify the line planner**.

## Assembly animation review

The assembly line is the default simulation view. It shows workpieces moving between stations, queue racks and output, with clickable labels on the floor. The frame-cycle demonstration adds a moving close-up camera, staged part handling and fastening feedback. The replay still uses the existing line model and the frame demonstration runs the existing cell sequence.

Revert **Animate assembly flow and the frame workcell** to undo this review pass.

## Lower-frame preparation animation

The first kit now travels on a lift pallet from pickup through prep to the frame input buffer. The replay shows the operator placing the lower-frame components and seating the driver on a power-board fastener. To undo this pass, revert the commit titled **Rebuild the lower-frame preparation cycle**. [Verification notes](docs/reviews/portfolio-release.md#lower-frame-preparation-motion)

## Guided frame replay and shift comparison

The first screen links to one recorded frame handoff and a three-setup shift comparison. The comparison now supports a shared production pause. How shows the fixture and its CAD findings. Revert **Lead with the frame handoff and shift decision** to undo this pass. [Verification notes](docs/reviews/portfolio-release.md#follow-one-frame-and-compare-setups)

## Interface typography and colour

The project uses a white and slate palette, a comparison table and simpler prose. The guided frame tour was removed. Revert **Simplify the project interface and remove the guided frame tour** to undo this pass.

## Exploded-view labels and spacing

Part labels now appear automatically after the reveal. The desktop intro uses a narrower column. Revert **Show exploded-view labels automatically and tighten intro spacing** to undo this pass.

The live reveal starts as soon as the renderer is ready. The static image is reserved for fallback. Revert **Remove the static frame before the drone reveal** to undo this fix.

Exploded-view labels again show the assembly station alongside the part name. On narrow screens, labels follow the assembly sequence. Revert **Restore assembly stages on exploded-view labels** to undo this change.

## Assembly process flow on How

How traces incoming kits through the operations, the frame release decision, the avionics buffer, and accepted output. Processing times and the loading comparison use the existing simulation. Revert **Show the manufacturing process flow on How** to undo this change. [Verification notes](docs/reviews/portfolio-release.md#assembly-process-flow-on-how)

## Simulator appearance

The top-right sun and moon button switches between light and dark modes on Project, How, and the simulator controls. The first visit follows the browser preference. The site remembers a manual selection. Revert **Add a light and dark mode toggle to the simulator** to undo this change.

## Reverse selected changes

Create a rollback branch from an up-to-date `main`. Use `git revert <commit>` to create a new commit that reverses a selected change. Start with newer commits when reversing multiple cycles. Cycles 2–4 share interface elements, so undoing an earlier cycle independently can require conflict resolution or a compatibility fix. Run `npm test` and `npm run build` before merging the rollback branch through GitHub.

## Restore the entire project to its previous production version

Run this in a clean checkout from the repository root. The restore makes a new commit, preserving the release history.

```sh
git fetch origin main
git switch -c rollback/previous-production origin/main
git restore --source=631003cc92f68c1c509121178fd0ad3fa4dce553 --staged --worktree -- .
git diff --cached --stat
git commit -m "Restore X500 project to the previous production version"
git diff --exit-code 631003cc92f68c1c509121178fd0ad3fa4dce553 HEAD
```

Push the rollback branch and merge it into `main` through GitHub. To restore the reviewed simulator immediately before the four portfolio changes, use `24c490d8b6184a75cf14bfb7e1856cb9fc45c1e2` as the restore source instead. A Vercel rollback changes the served deployment. The Git restore also changes the source that future builds use.
