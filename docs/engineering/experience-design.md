# Portfolio walkthrough

1. Open **Explode view** to see the 18 component groups, their quantities and what each does.
2. Select **See the assembly cell** and **Start cycle**. The isometric view shows operator access, the fixture, robotic fastening and joint acceptance. The single-cycle view is illustrative and uses its own clock.
3. Select **Design the assembly line**. The operator-loaded baseline starts paused at 10 simulated minutes. Frame assembly has two assemblies queued. Lower-frame preparation is blocked because the next station has no space.
4. In **Edit assumptions**, select robotic fixture loading. Run the comparison. At 420 minutes and three assembly operators, the line model gives 111 good units with operator loading and 117 with robot loading. Both scenarios meet the 105-unit target.
5. Return to operator loading, enter a target of 160 and compare. The same five workstations still deliver 111. The bounded search proposes adding one frame workstation, one avionics workstation and one operator for a modeled total of 163. Apply the suggestion to update the replay and download both runs.
6. Open **Engineering basis & sources** for the proposed checks and their relationship to the product. The operating parameters are assumptions. The source register identifies the Holybro/PX4 references, the converted NVIDIA SimReady crate, the SimScript scheduler and the optional analog timing dataset.

The product view uses a fixed exploded pose and exposes all groups on one action. The shift replay places workpieces at benches and on queue racks using recorded simulation states. Visual handoffs add no modeled transport time. The close-up illustrates the frame-cell sequence. Physical clearance, robot motion and fastening limits remain qualification work.
