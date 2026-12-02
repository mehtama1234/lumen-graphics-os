# Product Portfolio — The 5 North-Star Graphics Products

Each product in **Lumen Graphics OS** pairs one or two pinned SIGGRAPH 2026 research pillars with a deterministic Zero-GPU kernel, a FastAPI contract, a non-compensatory Invariant Gate, and an interactive view in **Lumen Studio**.

---

## 1. Lumen Surface (`/surface`)

- **SIGGRAPH 2026 Pillars:** `geometry-and-surface-truth` (`lab01`, `boundary_constraint`) + `inverse-capture-and-materials` (`lab04`, `information`)
- **Binding Product Limit:** `information`
- **Plain-Language Job:** Reconstruct watertight meshes / SDFs and physically plausible OpenPBR materials from multi-view scans without losing volume or confusing dark paint with shadowed metal.
- **Deterministic Kernel:** Combines `lab01` area-locked Laplacian smoothing on a closed 36-vertex polygon (`area_ratio == 1.0`, roughness reduced from `0.1766` to `0.0151`) with `lab04` multi-angle reflectance separation (`I(g) = rho_d + g * rho_s`, recovering exact `albedo = 0.45`, `specular = 0.35`, parameter error `0.0`).
- **Invariant 2 Gate:** `non_manifold_edges == 0` AND `brdf_energy_max <= 1.0`.
- **API & UI:** `POST /v1/surface/reconstruct`; interactive mesh/SDF contour + BRDF energy visualizer with `area_lock`, `views`, `smoothing_iterations`, and `albedo_gain` controls.

---

## 2. Lumen Contact (`/contact`)

- **SIGGRAPH 2026 Pillar:** `physical-simulation-and-contact` (`lab02`, upstream `feedback_or_delay`)
- **Binding Product Limit:** `boundary_constraint`
- **Plain-Language Job:** Simulate stiff cloth, soft-body, and rigid-body contact with differentiable IPC/MPM barriers so colliding surfaces never interpenetrate or explode under large time steps.
- **Deterministic Kernel:** Implements `lab02` stiff oscillator (`k = 60.0`) comparing unstable explicit Euler against symplectic implicit-damped stepping with an IPC repulsive contact barrier (`x_min = 0.05`, zero penetration, bounded energy drift).
- **Invariant 3 Gate:** `max_penetration_mm == 0.0` AND `energy_drift_pct <= 1.0`.
- **API & UI:** `POST /v1/contact/simulate` + **60 Hz WebSocket `WS /v1/contact/stream`** (`ws-render-telemetry.schema.json`); live 60 Hz contact oscilloscope with interactive IPC barrier toggle, stiffness, and `dt` controls.

---

## 3. Lumen Shader (`/shader`)

- **SIGGRAPH 2026 Pillar:** `light-transport-and-gpu-shading` (`lab03`, `waiting_or_movement`)
- **Binding Product Limit:** `waiting_or_movement`
- **Plain-Language Job:** Render and relight scenes in real time inside a 60 FPS frame budget using neural radiance caching and defensive mixture importance sampling without energy bias.
- **Deterministic Kernel:** Implements `lab03` Monte Carlo integration of a narrow Gaussian lamp (`L(x) = exp(-(x - 0.75)^2 / (2 * 0.04^2))`, exact integral `0.10027`) comparing uniform sampling vs. 80/20 defensive mixture importance sampling (`6.46x` equivalent sample speedup).
- **Invariant 4 Gate:** `frame_time_ms <= 16.6` AND `flux_error_pct <= 2.0`.
- **API & UI:** **SSE `POST /v1/shader/relight`** (`text/event-stream` progressive passes) + `POST /v1/shader/evaluate`; progressive relighting scrubber, light azimuth/elevation controls, importance-sampling toggle, and live flux/frame-time gauges.

---

## 4. Lumen Motion (`/motion`)

- **SIGGRAPH 2026 Pillars:** `character-motion-and-avatars` (`lab06`, `feedback_or_delay`) + `generative-3d-and-world-models` (`lab05`, `sample_support`)
- **Binding Product Limit:** `feedback_or_delay`
- **Plain-Language Job:** Retarget character/avatar motion across body scales with floor-contact and joint-limit locks while anchoring 3D world-model camera rollouts against loop drift.
- **Deterministic Kernel:** Combines `lab06` 5-bone 2D forward-kinematics retargeting (`1.32x` scale with floor-contact clamp eliminating `125.16 px` penetration) with `lab05` 360-degree camera-loop landmark anchoring (`memory_weight = 0.92`, cutting loop drift by `92.0%` from `0.6574` to `0.0526`).
- **Invariant 5 Gate:** `foot_skate_mm_s <= 15.0` AND `joint_violations == 0`.
- **API & UI:** `POST /v1/motion/retarget`; interactive 5-bone FK skeleton & 3D world-model loop-drift visualizer with `target_scale`, `floor_lock`, `joint_limit_clamp`, and `memory_weight` controls.

---

## 5. Lumen Twin (`/twin`)

- **SIGGRAPH 2026 Pillars:** `digital-twins-and-sim-to-real` (`lab08`, `sample_support`) + `displays-perception-and-standards` (`lab07`, `incentive_or_proxy_gap`)
- **Binding Product Limit:** `incentive_or_proxy_gap`
- **Plain-Language Job:** Verify OpenUSD/OpenPBR digital twins for sim-to-real transfer coverage, perceptual display fidelity (CIE ΔE2000), gaze-contingent foveated rendering savings, and cross-platform Sightline Vision OS interop.
- **Deterministic Kernel:** Combines `lab08` domain-randomized physical envelope (`friction in [0.25, 0.80]`, `mass in [0.80, 1.50]`, `transfer_rate = 1.0` vs. `0.2` narrow nominal) with `lab07` foveated shading (`76.8%` pixel work saved on `100x100` grid) and non-destructive OpenUSD layer overrides (`OpenPBR_Ceramic` over `LegacyDiffuse`).
- **Invariant 6 Gate:** `delta_e2000 <= 2.0` AND deterministic offline Zero-GPU execution AND `@layer sd.components` UI isolation (0 hardcoded hex colors).
- **API & UI:** `POST /v1/twin/verify`; interactive OpenUSD layer stack, foveated gaze map, ΔE2000 color-difference scorecard, and Sightline `bundle_sha256` interop verifier.
