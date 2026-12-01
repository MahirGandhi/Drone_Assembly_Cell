# Portfolio walkthrough

1. Open **Explode view** to see the 18 component groups, their quantities and what each does.
2. Select **Open the assembly line** and **Play shift**. Assemblies move from infeed through the five stations. At about 10 simulated minutes in the baseline, frame assembly has two waiting units and lower-frame preparation is blocked by the full queue.
3. Select **Frame assembly** on the floor, then **Watch a frame cycle**. The camera starts in the guarded cell, moves closer for fastening, and pulls back for output. The tabletop view shows joint-by-joint modeled feedback. This demonstration pauses the shift and uses its own cycle clock.
4. In **Edit assumptions**, select robotic fixture loading. Run the comparison. At 420 minutes and three assembly operators, the line model gives 111 good units with operator loading and 117 with robot loading. Both scenarios meet the 105-unit target.
5. Return to operator loading, enter a target of 160 and compare. The same five workstations still deliver 111. The bounded search proposes adding one frame workstation, one avionics workstation and one operator for a modeled total of 163. Apply the suggestion to update the replay and download both runs.
6. Open **Engineering basis & sources** for the proposed checks and their relationship to the product. The operating parameters are assumptions. The source register identifies the Holybro/PX4 references, the converted NVIDIA SimReady crate, the SimScript scheduler and the optional analog timing dataset.

The product view uses a fixed exploded pose and exposes all groups on one action. The shift replay places workpieces at benches, on queue racks and at accepted output using recorded simulation states. The transfer trays and their paths illustrate handoffs and add no modeled transport time. The close-up illustrates the frame-cell sequence. Physical clearance, robot motion and fastening limits remain qualification work.
