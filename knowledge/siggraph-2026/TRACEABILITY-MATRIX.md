# SIGGRAPH 2026 Research Traceability Matrix — Lumen Graphics OS

> **Upstream Repository (read-only):** `mehtama1234/siggraph-2026-analysis` (`/home/antigravity/mehtama1234/siggraph-2026-analysis`)
> **Pinned Git Commit:** `da4445c86c0ed38207c59758b89bd2410ed05119`
> **Inspection Scope:** `complete_source_read` (all 8 deep surveys, 8 Zero-GPU labs + runner, 8 MML JSON packets, and 8 rendered MML briefs)
> **Human-Review Lock:** `review_status: "draft_awaiting_meaning_review"` | `claims_allowed: false`

---

## 1. Product-to-Pillar & Fundamental-Limit Reconciliation

Every Lumen product pins **both** its product-level binding fundamental limit (`LONG-TERM-GOAL.md`) and the exact upstream `fundamental_limit` declared inside each SIGGRAPH 2026 pillar's MML JSON packet (`mml/<pillar>.json`).

| Lumen Product | Binding Product Limit (`LONG-TERM-GOAL.md`) | Mapped SIGGRAPH 2026 Pillars | Upstream MML Limit(s) | Non-Compensatory Gate |
|---|---|---|---|---|
| **Lumen Surface** (`surface`) | `information` | `geometry-and-surface-truth` (`lab01`), `inverse-capture-and-materials` (`lab04`) | `boundary_constraint` (`lab01`), `information` (`lab04`) | **Invariant 2:** `non_manifold_edges == 0` & `brdf_energy_max <= 1.0` |
| **Lumen Contact** (`contact`) | `boundary_constraint` | `physical-simulation-and-contact` (`lab02`) | `feedback_or_delay` (`lab02`) | **Invariant 3:** `max_penetration_mm == 0.0` & `energy_drift_pct <= 1.0` |
| **Lumen Shader** (`shader`) | `waiting_or_movement` | `light-transport-and-gpu-shading` (`lab03`) | `waiting_or_movement` (`lab03`) | **Invariant 4:** `frame_time_ms <= 16.6` & `flux_error_pct <= 2.0` |
| **Lumen Motion** (`motion`) | `feedback_or_delay` | `character-motion-and-avatars` (`lab06`), `generative-3d-and-world-models` (`lab05`) | `feedback_or_delay` (`lab06`), `sample_support` (`lab05`) | **Invariant 5:** `foot_skate_mm_s <= 15.0` & `joint_violations == 0` |
| **Lumen Twin** (`twin`) | `incentive_or_proxy_gap` | `digital-twins-and-sim-to-real` (`lab08`), `displays-perception-and-standards` (`lab07`) | `sample_support` (`lab08`), `incentive_or_proxy_gap` (`lab07`) | **Invariant 6:** `delta_e2000 <= 2.0`, offline Zero-GPU & `@layer sd.components` isolation |

---

## 2. Complete Pinned SHA-256 Registry (All 33 Canonical Upstream Files)

Verified against `siggraph-2026-analysis` at commit `da4445c86c0ed38207c59758b89bd2410ed05119`:

| Product | Pillar | Upstream Relative Path | `source_sha256` |
|---|---|---|---|
| `surface` | `geometry-and-surface-truth` (`lab01`) | `research/deep-surveys/geometry-and-surface-truth.md` | `4a38390d6a920b02700f78953b7f43d9f17c75edb2199dea6119af0baed82dbb` |
| `surface` | `geometry-and-surface-truth` (`lab01`) | `labs/lab01_geometry_and_surface_truth.py` | `8eb734f02d7f76055379276a0faad59406e850478e99c4221fde128c8b4ac282` |
| `surface` | `geometry-and-surface-truth` (`lab01`) | `mml/geometry-and-surface-truth.json` | `78a7fa69bbdffefd1662f72e172d1320a62a12d6495c4c62e75fcac923126d0f` |
| `surface` | `geometry-and-surface-truth` (`lab01`) | `mml/geometry-and-surface-truth.md` | `6f9c5858328219fcc3ab87271249f4c97b0a72079b740469aecd5740b4540b99` |
| `surface` | `inverse-capture-and-materials` (`lab04`) | `research/deep-surveys/inverse-capture-and-materials.md` | `e61374c1cc6cc9009207e5020f5a90c3e9be0c31f02f23b61df710fee92715a8` |
| `surface` | `inverse-capture-and-materials` (`lab04`) | `labs/lab04_inverse_capture_and_materials.py` | `959916a34cc88e066a9683f99b9bce9ee2522ec6cf86012d261793f580c244e2` |
| `surface` | `inverse-capture-and-materials` (`lab04`) | `mml/inverse-capture-and-materials.json` | `eea01b7c3ee435f4b35376eaeb5a69e897fd78fa405ceb8f83937a41f0da13c0` |
| `surface` | `inverse-capture-and-materials` (`lab04`) | `mml/inverse-capture-and-materials.md` | `3c5021ef59863ffce412ed1bb9aa3e8b6e720e9133f26cb3fb008cade4386827` |
| `contact` | `physical-simulation-and-contact` (`lab02`) | `research/deep-surveys/physical-simulation-and-contact.md` | `3cbff6e102f0df396fd6b9b62c19b29e0aeed2a5e879bfd9e4acd70a5144a9fd` |
| `contact` | `physical-simulation-and-contact` (`lab02`) | `labs/lab02_physical_simulation_and_contact.py` | `e73bf35650c13e8de1bec3a1b4fd9e9683603d1cc95158b7779548f58d535ea6` |
| `contact` | `physical-simulation-and-contact` (`lab02`) | `mml/physical-simulation-and-contact.json` | `a22635102b2b1c48537bbfbf760e4b3b5eab74415909c62ac9cd74742431eac3` |
| `contact` | `physical-simulation-and-contact` (`lab02`) | `mml/physical-simulation-and-contact.md` | `3c0205b7f3da8d4637f274951d1e6b8bfa546005e27ce84b3df5bcf3efad1261` |
| `shader` | `light-transport-and-gpu-shading` (`lab03`) | `research/deep-surveys/light-transport-and-gpu-shading.md` | `fcb1d3ddf2e85f4c0f2390014373a190bac35d3d6cc39e8bf1b6e8bb83aa34c2` |
| `shader` | `light-transport-and-gpu-shading` (`lab03`) | `labs/lab03_light_transport_and_gpu_shading.py` | `3ce82a2acd0481700134de18b328c225f7303bdd2635212761a9329cc7890770` |
| `shader` | `light-transport-and-gpu-shading` (`lab03`) | `mml/light-transport-and-gpu-shading.json` | `b966f85b3af89d6ebe9c1576a3b4759e8f18206815031b5e495373f9f93545ba` |
| `shader` | `light-transport-and-gpu-shading` (`lab03`) | `mml/light-transport-and-gpu-shading.md` | `78ccd89797745959ff089279537632ca73beeac9597e0ac6bc2689b5dc62fc61` |
| `motion` | `character-motion-and-avatars` (`lab06`) | `research/deep-surveys/character-motion-and-avatars.md` | `bf96ab9be1aa64b940f47d4c3f848bda0a264fca769fe37dd0487732b2cf116c` |
| `motion` | `character-motion-and-avatars` (`lab06`) | `labs/lab06_character_motion_and_avatars.py` | `98f18000e3f85bcc52c00bcd23c86f54a86cd5afd71bba3242313e7f28bed1a6` |
| `motion` | `character-motion-and-avatars` (`lab06`) | `mml/character-motion-and-avatars.json` | `d1cfeeb01e281ac1c7c808ff029a07e3abdc8477bf4291e743b5c9d915a06d1e` |
| `motion` | `character-motion-and-avatars` (`lab06`) | `mml/character-motion-and-avatars.md` | `8eb494a158be24e6afef30f0c57c3ff2e1f42dd317d391c930fca6d2b29d7d59` |
| `motion` | `generative-3d-and-world-models` (`lab05`) | `research/deep-surveys/generative-3d-and-world-models.md` | `722bd8702d873383cf60abbaca48e3c734634cd9b81e3b8d965a1425cc5f9b75` |
| `motion` | `generative-3d-and-world-models` (`lab05`) | `labs/lab05_generative_3d_and_world_models.py` | `e7f60a705685f41a0b68f25f76514ef35aa505620b161d4f84ffa98af0955f8c` |
| `motion` | `generative-3d-and-world-models` (`lab05`) | `mml/generative-3d-and-world-models.json` | `b1ace630176f59ce9efc1b07ae4747de21e6347575545bca1878952cc36adff0` |
| `motion` | `generative-3d-and-world-models` (`lab05`) | `mml/generative-3d-and-world-models.md` | `24a7d04ab8b67c07a6cec22c607da79801963abee955755ca1182b62f20f0a00` |
| `twin` | `digital-twins-and-sim-to-real` (`lab08`) | `research/deep-surveys/digital-twins-and-sim-to-real.md` | `c54a30ada3a5639e7b5d42a5d96efbd481ce1edb33ae54f71787fbf5db04c8dd` |
| `twin` | `digital-twins-and-sim-to-real` (`lab08`) | `labs/lab08_digital_twins_and_sim_to_real.py` | `d371291757341bd800ae1b9d6ea1d05effb56cb7c280b2050736ddda3da6e786` |
| `twin` | `digital-twins-and-sim-to-real` (`lab08`) | `mml/digital-twins-and-sim-to-real.json` | `201ed1a8ba03f07d146d76e154514970cfe5862442f3d49056f3e7d28f52c121` |
| `twin` | `digital-twins-and-sim-to-real` (`lab08`) | `mml/digital-twins-and-sim-to-real.md` | `5b4d2fa071b351443014b8e835492ee63daf4d62e384c4a93fe89890e6d14b02` |
| `twin` | `displays-perception-and-standards` (`lab07`) | `research/deep-surveys/displays-perception-and-standards.md` | `e54a2d0afe26cca395ec234ef6bc5ef79e025de99a368900963effccc337e88c` |
| `twin` | `displays-perception-and-standards` (`lab07`) | `labs/lab07_displays_perception_and_standards.py` | `9387464562fd996b103dfbb7ab851284272666f08ca3d8de01396c0f515a0d31` |
| `twin` | `displays-perception-and-standards` (`lab07`) | `mml/displays-perception-and-standards.json` | `c00b89458e27f3383b3979ee92fa7a4fbeed91a88121fc846ce9375c203a005b` |
| `twin` | `displays-perception-and-standards` (`lab07`) | `mml/displays-perception-and-standards.md` | `86f48131df56a27050c6b04a9c943bebd70419aecc6d0372bf7c338944d1caf6` |
| *(all)* | Zero-GPU Lab Runner | `labs/run_all_labs.py` | `31f3c91121214707fb120e4a24f9893162db30a1fdca8a3017c31248c07c0c43` |

---

## 3. Product-by-Product 5-Rung Why-Ladders & Deterministic Lab Receipts

### 3.1 Lumen Surface (`surface`)
- **Binding Product Limit:** `information`
- **Primary MML Pillars:** `inverse-capture-and-materials` (`information`, `lab04`) + `geometry-and-surface-truth` (`boundary_constraint`, `lab01`)
- **Everyday Words:** `["clue", "shadow", "shine", "angle", "gap"]` / `["shape", "edge", "fit", "rule", "check"]`
- **5-Rung Why-Ladder (`inverse-capture-and-materials`):**
  1. **`what_changed`:** SIGGRAPH 2026 imaging, material, and neural-rendering papers pair novel sensors (SPADs, asymmetric apertures), ray-traced splats, and inverse fitting to separate true surface reflectance from baked lighting.
  2. **`why_it_helps`:** Capturing extra viewpoints, polarization, exposure bursts, or photon arrival times adds independent measurements that break the tie between dark paint and shadowed metal.
  3. **`why_that_matters` (`information`):** A single 2D camera image suffers an information bottleneck: infinitely many combinations of shape, light, and material produce the exact same pixel brightness.
  4. **`simple_picture`:** Imagine seeing one black-and-white shadow on a wall and trying to guess whether the object casting it is painted charcoal or white chalk sitting in dim light.
  5. **`disproof_test`:** If a single uncalibrated RGB photo uniquely determined true surface roughness, subsurface scattering, and 3D geometry under arbitrary new lighting, multi-view and active-sensor capture would be redundant.
- **Secondary 5-Rung Why-Ladder (`geometry-and-surface-truth`):**
  1. **`what_changed`:** SIGGRAPH 2026 geometry, sketching, and fabrication papers embed exact surface-connection, tetrahedral angle, overhang, and wall-thickness checks directly into shape cleanup and toolpath generation.
  2. **`why_it_helps`:** Enforcing exact local angle, distance, and connection bounds during each update stops smoothing and remeshing steps from shrinking volume, tearing seams, or creating unprintable overhangs.
  3. **`why_that_matters` (`boundary_constraint`):** Physical objects and downstream engines obey strict boundary constraints: a shell with inverted faces, drifting seams, or sub-millimeter walls fails to print, deform, or collide honestly.
  4. **`simple_picture`:** Imagine a carpenter using a fast sander to smooth a wooden chair joint while clamping a steel template over the tenon so the joint still fits tight.
  5. **`disproof_test`:** If unconstrained vertex averaging and raw triangle exports routinely printed without structural collapse and deformed cleanly without self-intersection, boundary checks would be unnecessary.
- **Verified Zero-GPU Lab Receipts:**
  - `lab01`: `original_roughness=0.1766`, `constrained_roughness=0.0151`, `naive_area_ratio=0.7253`, `constrained_area_ratio=1.0`.
  - `lab04`: `single_view_parameter_error=0.525`, `multi_lighting_parameter_error=0.0`, `recovered_albedo=0.45`, `recovered_specular=0.35`.

### 3.2 Lumen Contact (`contact`)
- **Binding Product Limit:** `boundary_constraint`
- **Upstream MML Pillar:** `physical-simulation-and-contact` (`feedback_or_delay`, `lab02`)
- **Everyday Words:** `["step", "push", "delay", "drift", "steady"]`
- **5-Rung Why-Ladder (`physical-simulation-and-contact`):**
  1. **`what_changed`:** SIGGRAPH 2026 physics, fluid, cloth, and acoustic papers pair barrier-based contact solvers, reduced modal bases, and damped time-stepping so coupled materials stay intersection-free at interactive rates.
  2. **`why_it_helps`:** Activating smooth repulsive barriers before surfaces cross and damping velocity overshoot stops tiny position errors from feeding back into explosive forces on the next step.
  3. **`why_that_matters` (`feedback_or_delay` / enforced as `boundary_constraint`):** Moving matter operates in a coupled feedback loop through time: delayed corrections act on stale positions, turning minor contact overlap into runaway energy and broken motion.
  4. **`simple_picture`:** Imagine steering a fast boat with a two-second rudder delay — every late turn overshoots the channel and swings you wider left and right.
  5. **`disproof_test`:** If explicit large-step updates without contact barriers or damping kept stiff cloth and colliding solids intersection-free across long animations, feedback delay would not limit simulation.
- **Verified Zero-GPU Lab Receipt (`lab02`):** `naive_explicit_max_displacement=729129174.94`, `implicit_barrier_max_displacement=0.2624`, `implicit_barrier_min_contact_gap=0.05`, `step_dt=0.22`.

### 3.3 Lumen Shader (`shader`)
- **Binding Product Limit:** `waiting_or_movement`
- **Upstream MML Pillar:** `light-transport-and-gpu-shading` (`waiting_or_movement`, `lab03`)
- **Everyday Words:** `["ray", "skip", "cache", "budget", "glow"]`
- **5-Rung Why-Ladder (`light-transport-and-gpu-shading`):**
  1. **`what_changed`:** SIGGRAPH 2026 rendering and GPU shading work combines nested low-discrepancy sampling, orientation-selective volumetric detail, and compact neural light caches running directly inside GPU shaders.
  2. **`why_it_helps`:** Concentrating ray samples on high-contribution directions and reading pre-fitted local light tables cuts the number of ray bounces needed per pixel before speckle disappears.
  3. **`why_that_matters` (`waiting_or_movement`):** Every frame has a hard waiting and data-movement budget on graphics hardware; spending memory reads and ray steps on dark empty space starves the paths that actually form the image.
  4. **`simple_picture`:** Imagine a search team looking for a lost hiker by checking main trails and river crossings first instead of stepping on every square foot of empty forest.
  5. **`disproof_test`:** If uniform random rays with zero caching or importance guiding produced noise-free indoor reflections inside a 16-millisecond frame budget, skipping and caching would not be needed.
- **Verified Zero-GPU Lab Receipt (`lab03`):** `exact_integral=0.10027`, `uniform_rmse=0.03177`, `guided_rmse=0.0125`, `equivalent_sample_speedup_x=6.46`.

### 3.4 Lumen Motion (`motion`)
- **Binding Product Limit:** `feedback_or_delay`
- **Upstream MML Pillars:** `character-motion-and-avatars` (`feedback_or_delay`, `lab06`) + `generative-3d-and-world-models` (`sample_support`, `lab05`)
- **Everyday Words:** `["joint", "scale", "floor", "slide", "match"]` / `["slice", "memory", "guess", "turn", "drift"]`
- **5-Rung Why-Ladder (`character-motion-and-avatars`):**
  1. **`what_changed`:** SIGGRAPH 2026 animation and avatar papers pair learned motion priors and photoreal facial rigs with explicit floor-contact, hand-object, and physics-feedback constraints.
  2. **`why_it_helps`:** Enforcing foot-plant and balance constraints inside each frame update stops proportion differences from turning clean joint angles into sliding feet or floating grasps.
  3. **`why_that_matters` (`feedback_or_delay`):** Human eyes spot tiny timing and contact mismatches instantly: because limbs form a coupled chain moving through time, uncorrected step errors compound across the whole stride.
  4. **`simple_picture`:** Imagine a tall adult trying to match a child's exact leg swing angles on a painted hopscotch grid — their feet land outside every box unless they adjust each step to the floor marks.
  5. **`disproof_test`:** If raw joint-angle retargeting without inverse-kinematics floor constraints kept feet planted with zero skating across 0.7x to 1.4x body scales, contact feedback would be unnecessary.
- **Secondary 5-Rung Why-Ladder (`generative-3d-and-world-models`):**
  1. **`what_changed`:** SIGGRAPH 2026 generative 3D papers and industrial world-model labs moved from unconstrained image-to-3D guesses to native 3D part-aware diffusion and camera-conditioned 3D memory.
  2. **`why_it_helps`:** Binding generated shapes and frames to an explicit 3D coordinate anchor stops small view-to-view hallucinations from drifting apart when the camera revisits a spot.
  3. **`why_that_matters` (`sample_support`):** No training dataset contains every possible camera loop and part layout; without geometric memory, extrapolating beyond finite sample support causes objects to morph or vanish.
  4. **`simple_picture`:** Imagine sketching a room from memory while spinning in a chair with your eyes closed — without a floor plan pinned to the table, the doorway shifts every time you face it again.
  5. **`disproof_test`:** If pure 2D video generators with zero 3D memory maintained exact millimeter loop closure across 360-degree room tours on unseen layouts, sample-support drift would not bind world models.
- **Verified Zero-GPU Lab Receipts:**
  - `lab06`: `source_foot_y=503.3`, `naive_scaled_foot_y=605.16`, `unconstrained_floor_penetration_px=125.16`, `constrained_floor_penetration_px=0.0`.
  - `lab05`: `unanchored_loop_drift=0.6574`, `anchored_3d_loop_drift=0.0526`, `drift_reduction_pct=92.0`.

### 3.5 Lumen Twin (`twin`)
- **Binding Product Limit:** `incentive_or_proxy_gap`
- **Upstream MML Pillars:** `displays-perception-and-standards` (`incentive_or_proxy_gap`, `lab07`) + `digital-twins-and-sim-to-real` (`sample_support`, `lab08`)
- **Everyday Words:** `["eye", "focus", "layer", "score", "shared"]` / `["twin", "range", "gap", "real", "cover"]`
- **5-Rung Why-Ladder (`displays-perception-and-standards`):**
  1. **`what_changed`:** Display papers and industry alliances (AOUSD OpenUSD, ASWF MaterialX/OpenPBR, Khronos WebGPU) replace uniform pixel budgets and proprietary exports with gaze-driven perceptual rendering and non-destructive shared scene layers.
  2. **`why_it_helps`:** Spending shading detail only inside the viewer's narrow gaze cone cuts wasted pixel work, while layered opinion composition lets look-dev and lighting teams edit one shared asset without overwriting each other.
  3. **`why_that_matters` (`incentive_or_proxy_gap`):** Easy proxy metrics (uniform pixel error or single-app export formats) diverge from what human eyes and multi-studio pipelines actually need, creating thermal bottlenecks and broken handoffs.
  4. **`simple_picture`:** Imagine printing a highway billboard with microscope-tiny text in every corner while two sign painters argue using different color charts that never match.
  5. **`disproof_test`:** If uniform full-screen pixel error predicted human VR comfort perfectly and legacy destructive exports preserved every material override across engines, perceptual models and OpenUSD layers would add no benefit.
- **Secondary 5-Rung Why-Ladder (`digital-twins-and-sim-to-real`):**
  1. **`what_changed`:** Digital-twin and sim-to-real pipelines pair photoreal sensor simulation with wide physical domain randomization.
  2. **`why_it_helps`:** Training across randomized friction, mass, lighting, and sensor-noise envelopes forces policies to rely on physical cues that survive real factory variation rather than memorizing one narrow simulator.
  3. **`why_that_matters` (`sample_support`):** A single fixed simulation provides zero sample support for slightly slipperier floors, heavier payloads, or dustier lenses, causing brittle failure at deployment.
  4. **`simple_picture`:** Imagine training a delivery van driver only on a dry indoor test track at one fixed cargo weight, then sending them onto wet gravel hills with shifting boxes.
  5. **`disproof_test`:** If policies trained on one fixed nominal friction and mass transferred with 100% success across varied real-world surfaces without randomization or calibration, sample-support coverage would not limit sim-to-real.
- **Verified Zero-GPU Lab Receipts:**
  - `lab07`: `uniform_pixel_samples=10000`, `foveated_pixel_samples=2323.9`, `shading_work_saved_pct=76.8`, `usd_non_destructive_overrides=2`.
  - `lab08`: `narrow_sim_mean_gap=0.2546`, `narrow_sim_transfer_rate=0.2`, `randomized_mean_gap=0.0`, `randomized_transfer_rate=1.0`.
