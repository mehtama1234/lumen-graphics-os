"""Offline pinned SIGGRAPH 2026 research traceability, SHA-256 receipts, and 5-Rung Why-Ladders.

All hashes are pinned verbatim from siggraph-2026-analysis HEAD da4445c86c0ed38207c59758b89bd2410ed05119.
Every draft retains review_status='draft_awaiting_meaning_review' and claims_allowed=False.
"""

from __future__ import annotations

from packages.core.models import (
    ProductName,
    ResearchPillar,
    ResearchTraceResponse,
    SiggraphTrace,
    WhyLadder,
)

UPSTREAM_COMMIT_SHA = "da4445c86c0ed38207c59758b89bd2410ed05119"

PRODUCT_SIGGRAPH_TRACES: dict[ProductName, SiggraphTrace] = {
    "surface": SiggraphTrace(
        pillar="geometry-and-surface-truth + inverse-capture-and-materials",
        subtheme="Area-Locked Laplacian Meshing & Multi-Angle OpenPBR SVBRDF Separation",
        lab_receipt="lab01_geometry_and_surface_truth.py + lab04_inverse_capture_and_materials.py",
        source_sha256="e61374c1cc6cc9009207e5020f5a90c3e9be0c31f02f23b61df710fee92715a8",
    ),
    "contact": SiggraphTrace(
        pillar="physical-simulation-and-contact",
        subtheme="Incremental Potential Contact (IPC) Barriers & Symplectic Damped Stepping",
        lab_receipt="lab02_physical_simulation_and_contact.py",
        source_sha256="3cbff6e102f0df396fd6b9b62c19b29e0aeed2a5e879bfd9e4acd70a5144a9fd",
    ),
    "shader": SiggraphTrace(
        pillar="light-transport-and-gpu-shading",
        subtheme="Defensive Mixture Importance Sampling & Neural Radiance Caching",
        lab_receipt="lab03_light_transport_and_gpu_shading.py",
        source_sha256="fcb1d3ddf2e85f4c0f2390014373a190bac35d3d6cc39e8bf1b6e8bb83aa34c2",
    ),
    "motion": SiggraphTrace(
        pillar="character-motion-and-avatars + generative-3d-and-world-models",
        subtheme="Floor-Locked FK Retargeting & 3D-Memory Camera-Loop Anchoring",
        lab_receipt="lab06_character_motion_and_avatars.py + lab05_generative_3d_and_world_models.py",
        source_sha256="bf96ab9be1aa64b940f47d4c3f848bda0a264fca769fe37dd0487732b2cf116c",
    ),
    "twin": SiggraphTrace(
        pillar="digital-twins-and-sim-to-real + displays-perception-and-standards",
        subtheme="OpenUSD Non-Destructive Composition, Foveated Shading & Sim-to-Real Domain Randomization",
        lab_receipt="lab08_digital_twins_and_sim_to_real.py + lab07_displays_perception_and_standards.py",
        source_sha256="e54a2d0afe26cca395ec234ef6bc5ef79e025de99a368900963effccc337e88c",
    ),
}

PINNED_RESEARCH_TRACES: dict[ProductName, ResearchTraceResponse] = {
    "surface": ResearchTraceResponse(
        product="surface",
        binding_fundamental_limit="information",
        pillars=[
            ResearchPillar(
                pillar="inverse-capture-and-materials",
                lab_id="lab04",
                fundamental_limit="information",
                survey_path="research/deep-surveys/inverse-capture-and-materials.md",
                survey_sha256="e61374c1cc6cc9009207e5020f5a90c3e9be0c31f02f23b61df710fee92715a8",
                lab_path="labs/lab04_inverse_capture_and_materials.py",
                lab_sha256="959916a34cc88e066a9683f99b9bce9ee2522ec6cf86012d261793f580c244e2",
                mml_path="mml/inverse-capture-and-materials.json",
                mml_sha256="eea01b7c3ee435f4b35376eaeb5a69e897fd78fa405ceb8f83937a41f0da13c0",
                subtheme="SVBRDF & Inverse Material Capture, SPADs & Ray-Traced Gaussian Splatting",
                key_papers=[
                    "The PhaseTree: Multiphase Signed Distance Fields",
                    "GenPIE: A Time-Resolved Plenoptic Imager",
                    "ATGS: Anchored Temporal Gaussian Splatting for Long Volumetric Video Representation",
                    "Fiber-level Woven Fabric Capture from a Single Microscopic Image",
                ],
            ),
            ResearchPillar(
                pillar="geometry-and-surface-truth",
                lab_id="lab01",
                fundamental_limit="boundary_constraint",
                survey_path="research/deep-surveys/geometry-and-surface-truth.md",
                survey_sha256="4a38390d6a920b02700f78953b7f43d9f17c75edb2199dea6119af0baed82dbb",
                lab_path="labs/lab01_geometry_and_surface_truth.py",
                lab_sha256="8eb734f02d7f76055379276a0faad59406e850478e99c4221fde128c8b4ac282",
                mml_path="mml/geometry-and-surface-truth.json",
                mml_sha256="78a7fa69bbdffefd1662f72e172d1320a62a12d6495c4c62e75fcac923126d0f",
                subtheme="Discrete Laplacian Area Preservation & Watertight Geometry Processing",
                key_papers=[
                    "PQ-Free HD: Priority-Queue-Free Hausdorff Distance for Triangle Meshes on GPU",
                    "Strips as Tokens: Artist Mesh Generation with Native UV Segmentation",
                    "Untangling Surfaces via Shape and Mesh Repulsion",
                    "AtomSlicer: Constant-Thickness Field-Aligned Non-Planar Slicing and Continuous Toolpaths for FFF",
                ],
            ),
        ],
        why_ladder=WhyLadder(
            what_changed=(
                "SIGGRAPH 2026 imaging, material, and geometry papers pair multi-angle inverse capture "
                "with area-locked surface cleanup to separate true reflectance from baked lighting while "
                "keeping meshes watertight."
            ),
            why_it_helps=(
                "Capturing independent viewpoints breaks the tie between dark paint and shadowed metal, "
                "while projecting area bounds during smoothing stops vertices from shrinking volume or tearing seams."
            ),
            why_that_matters=(
                "A single 2D camera image suffers an information bottleneck: infinitely many combinations "
                "of shape, light, and material produce the exact same pixel brightness."
            ),
            fundamental_limit="information",
            simple_picture=(
                "Imagine seeing one black-and-white shadow on a wall and trying to guess whether the object "
                "casting it is painted charcoal or white chalk sitting in dim light."
            ),
            disproof_test=(
                "If a single uncalibrated RGB photo uniquely determined true surface roughness, albedo, "
                "and watertight 3D geometry under arbitrary new lighting, multi-view capture and area locks would be redundant."
            ),
        ),
        everyday_words=["clue", "shadow", "shine", "angle", "gap"],
        review_status="draft_awaiting_meaning_review",
        claims_allowed=False,
    ),
    "contact": ResearchTraceResponse(
        product="contact",
        binding_fundamental_limit="boundary_constraint",
        pillars=[
            ResearchPillar(
                pillar="physical-simulation-and-contact",
                lab_id="lab02",
                fundamental_limit="feedback_or_delay",
                survey_path="research/deep-surveys/physical-simulation-and-contact.md",
                survey_sha256="3cbff6e102f0df396fd6b9b62c19b29e0aeed2a5e879bfd9e4acd70a5144a9fd",
                lab_path="labs/lab02_physical_simulation_and_contact.py",
                lab_sha256="e73bf35650c13e8de1bec3a1b4fd9e9683603d1cc95158b7779548f58d535ea6",
                mml_path="mml/physical-simulation-and-contact.json",
                mml_sha256="a22635102b2b1c48537bbfbf760e4b3b5eab74415909c62ac9cd74742431eac3",
                subtheme="Incremental Potential Contact (IPC) Barriers & Symplectic Damped Time-Stepping",
                key_papers=[
                    "YASPS: A Symbolic Framework for Extensible, High-Performance IPC Simulation",
                    "Volume-Preserving LBM-MPM Coupling for Air-Water-Sand Mixtures",
                    "Better Bending: Analysis, Construction and Verification of Discrete Bending Models for Kirchhoff-Love Shells",
                    "Interactive Yarn-level Knitwear with Nested Douglas-Rachford Splitting",
                ],
            ),
        ],
        why_ladder=WhyLadder(
            what_changed=(
                "SIGGRAPH 2026 physics, fluid, cloth, and acoustic papers pair barrier-based contact solvers, "
                "reduced modal bases, and damped implicit time-stepping so coupled materials stay intersection-free."
            ),
            why_it_helps=(
                "Activating smooth repulsive barriers before surfaces cross and damping velocity overshoot "
                "stops tiny position errors from feeding back into explosive forces on the next step."
            ),
            why_that_matters=(
                "Colliding solids obey a hard boundary constraint in coupled time feedback: delayed explicit "
                "corrections act on stale positions, turning minor overlap into runaway energy and broken motion."
            ),
            fundamental_limit="boundary_constraint",
            simple_picture=(
                "Imagine steering a fast boat with a two-second rudder delay — every late turn overshoots "
                "the channel and swings you wider left and right."
            ),
            disproof_test=(
                "If explicit large-step updates without contact barriers or damping kept stiff cloth and "
                "colliding solids intersection-free across long animations, barriers and implicit stepping would be unnecessary."
            ),
        ),
        everyday_words=["step", "push", "delay", "drift", "steady"],
        review_status="draft_awaiting_meaning_review",
        claims_allowed=False,
    ),
    "shader": ResearchTraceResponse(
        product="shader",
        binding_fundamental_limit="waiting_or_movement",
        pillars=[
            ResearchPillar(
                pillar="light-transport-and-gpu-shading",
                lab_id="lab03",
                fundamental_limit="waiting_or_movement",
                survey_path="research/deep-surveys/light-transport-and-gpu-shading.md",
                survey_sha256="fcb1d3ddf2e85f4c0f2390014373a190bac35d3d6cc39e8bf1b6e8bb83aa34c2",
                lab_path="labs/lab03_light_transport_and_gpu_shading.py",
                lab_sha256="3ce82a2acd0481700134de18b328c225f7303bdd2635212761a9329cc7890770",
                mml_path="mml/light-transport-and-gpu-shading.json",
                mml_sha256="b966f85b3af89d6ebe9c1576a3b4759e8f18206815031b5e495373f9f93545ba",
                subtheme="Defensive Mixture Importance Sampling, Neural Shaders & Radiance Caching",
                key_papers=[
                    "RCGP: Resource Contracts for Graphics Programming",
                    "Bounding Stratified Bernoulli Impulses for Ray Marching Gaussian Process Implicit Surfaces",
                    "SAND: Spatially Adaptive Network Depth for Fast Sampling of Neural Implicit Surfaces",
                    "Gabor Fields: Orientation-Selective Level-of-Detail for Volume Rendering",
                ],
            ),
        ],
        why_ladder=WhyLadder(
            what_changed=(
                "SIGGRAPH 2026 rendering and GPU shading work combines defensive importance sampling, "
                "orientation-selective volumetric detail, and compact neural light caches running directly inside shaders."
            ),
            why_it_helps=(
                "Concentrating ray samples on high-contribution directions and reading pre-fitted local light "
                "tables cuts the number of ray bounces needed per pixel before speckle disappears."
            ),
            why_that_matters=(
                "Every frame has a hard waiting and data-movement budget on graphics hardware; spending memory "
                "reads and ray steps on dark empty space starves the paths that actually form the image."
            ),
            fundamental_limit="waiting_or_movement",
            simple_picture=(
                "Imagine a search team looking for a lost hiker by checking main trails and river crossings "
                "first instead of stepping on every square foot of empty forest."
            ),
            disproof_test=(
                "If uniform random rays with zero caching or importance guiding produced noise-free indoor "
                "reflections inside a 16.6-millisecond frame budget, skipping and caching would not be needed."
            ),
        ),
        everyday_words=["ray", "skip", "cache", "budget", "glow"],
        review_status="draft_awaiting_meaning_review",
        claims_allowed=False,
    ),
    "motion": ResearchTraceResponse(
        product="motion",
        binding_fundamental_limit="feedback_or_delay",
        pillars=[
            ResearchPillar(
                pillar="character-motion-and-avatars",
                lab_id="lab06",
                fundamental_limit="feedback_or_delay",
                survey_path="research/deep-surveys/character-motion-and-avatars.md",
                survey_sha256="bf96ab9be1aa64b940f47d4c3f848bda0a264fca769fe37dd0487732b2cf116c",
                lab_path="labs/lab06_character_motion_and_avatars.py",
                lab_sha256="98f18000e3f85bcc52c00bcd23c86f54a86cd5afd71bba3242313e7f28bed1a6",
                mml_path="mml/character-motion-and-avatars.json",
                mml_sha256="d1cfeeb01e281ac1c7c808ff029a07e3abdc8477bf4291e743b5c9d915a06d1e",
                subtheme="Floor-Locked Forward Kinematics Retargeting & Physics-Constrained Avatars",
                key_papers=[
                    "EgoRelight: Egocentric Human Capture and Illumination Recovery for Relightable and Photoreal Avatar Rendering",
                    "TwinPose: Person-Specific Subspaces for Multi-View 3D Pose Estimation",
                    "HairGPT: Strand-as-Language Autoregressive Modeling for Realistic 3D Hairstyle Synthesis",
                ],
            ),
            ResearchPillar(
                pillar="generative-3d-and-world-models",
                lab_id="lab05",
                fundamental_limit="sample_support",
                survey_path="research/deep-surveys/generative-3d-and-world-models.md",
                survey_sha256="722bd8702d873383cf60abbaca48e3c734634cd9b81e3b8d965a1425cc5f9b75",
                lab_path="labs/lab05_generative_3d_and_world_models.py",
                lab_sha256="e7f60a705685f41a0b68f25f76514ef35aa505620b161d4f84ffa98af0955f8c",
                mml_path="mml/generative-3d-and-world-models.json",
                mml_sha256="b1ace630176f59ce9efc1b07ae4747de21e6347575545bca1878952cc36adff0",
                subtheme="3D-Memory Camera-Loop Anchoring & Interactive 4D World Models",
                key_papers=[
                    "A Few-Step Generative Model on Cumulative Flow Maps",
                    "SQuadGen: Generating Simple Quad Layouts via Chart Distance Fields",
                    "SCom DAG: compact representation of spatial data for real-time rendering",
                ],
            ),
        ],
        why_ladder=WhyLadder(
            what_changed=(
                "SIGGRAPH 2026 animation, avatar, and world-model papers pair learned motion priors "
                "with explicit floor-contact locks, joint-limit clamps, and camera-conditioned 3D memory."
            ),
            why_it_helps=(
                "Enforcing foot-plant and joint bounds inside each frame update stops proportion differences "
                "from turning clean joint angles into sliding feet, while 3D coordinate anchors stop loop drift."
            ),
            why_that_matters=(
                "Human eyes spot tiny timing and contact mismatches instantly: because limbs form a coupled "
                "chain moving through time, uncorrected step errors compound across the whole stride."
            ),
            fundamental_limit="feedback_or_delay",
            simple_picture=(
                "Imagine a tall adult trying to match a child's exact leg swing angles on a painted hopscotch "
                "grid — their feet land outside every box unless they adjust each step to the floor marks."
            ),
            disproof_test=(
                "If raw joint-angle retargeting without floor constraints kept feet planted with zero skating "
                "across 0.7x to 1.4x body scales, contact feedback would be unnecessary."
            ),
        ),
        everyday_words=["joint", "scale", "floor", "slide", "match"],
        review_status="draft_awaiting_meaning_review",
        claims_allowed=False,
    ),
    "twin": ResearchTraceResponse(
        product="twin",
        binding_fundamental_limit="incentive_or_proxy_gap",
        pillars=[
            ResearchPillar(
                pillar="displays-perception-and-standards",
                lab_id="lab07",
                fundamental_limit="incentive_or_proxy_gap",
                survey_path="research/deep-surveys/displays-perception-and-standards.md",
                survey_sha256="e54a2d0afe26cca395ec234ef6bc5ef79e025de99a368900963effccc337e88c",
                lab_path="labs/lab07_displays_perception_and_standards.py",
                lab_sha256="9387464562fd996b103dfbb7ab851284272666f08ca3d8de01396c0f515a0d31",
                mml_path="mml/displays-perception-and-standards.json",
                mml_sha256="c00b89458e27f3383b3979ee92fa7a4fbeed91a88121fc846ce9375c203a005b",
                subtheme="Gaze-Contingent Foveated Shading, OpenUSD Layers & OpenPBR Standards",
                key_papers=[
                    "Forget Superresolution, Sample Adaptively (when Path Tracing)",
                    "HoloPathTracer: Fast and Accurate Wave Path Tracing for Holography",
                    "PAColorHolo: A Perceptually-Aware Color Management Framework for Holographic Displays",
                ],
            ),
            ResearchPillar(
                pillar="digital-twins-and-sim-to-real",
                lab_id="lab08",
                fundamental_limit="sample_support",
                survey_path="research/deep-surveys/digital-twins-and-sim-to-real.md",
                survey_sha256="c54a30ada3a5639e7b5d42a5d96efbd481ce1edb33ae54f71787fbf5db04c8dd",
                lab_path="labs/lab08_digital_twins_and_sim_to_real.py",
                lab_sha256="d371291757341bd800ae1b9d6ea1d05effb56cb7c280b2050736ddda3da6e786",
                mml_path="mml/digital-twins-and-sim-to-real.json",
                mml_sha256="201ed1a8ba03f07d146d76e154514970cfe5862442f3d49056f3e7d28f52c121",
                subtheme="Domain Randomization & Sim-to-Real Transfer Envelopes",
                key_papers=[
                    "PQ-Free HD: Priority-Queue-Free Hausdorff Distance for Triangle Meshes on GPU",
                    "A Robust and Efficient Intersection Algorithm for NURBS Surfaces: Handling Small Loops and Tangent Intersections",
                ],
            ),
        ],
        why_ladder=WhyLadder(
            what_changed=(
                "Display papers, OpenUSD/OpenPBR standards, and digital-twin pipelines replace uniform pixel "
                "budgets and narrow nominal simulators with gaze-driven perceptual shading, non-destructive "
                "layered scenes, and domain-randomized physical envelopes."
            ),
            why_it_helps=(
                "Spending shading detail inside the viewer's gaze cone cuts wasted pixel work, layered opinion "
                "composition preserves shared material overrides, and randomized friction/mass envelopes cover real factory variation."
            ),
            why_that_matters=(
                "Easy proxy metrics (uniform pixel error or single-app export formats) diverge from what human "
                "eyes and multi-studio pipelines actually need, creating perceptual drift and broken handoffs."
            ),
            fundamental_limit="incentive_or_proxy_gap",
            simple_picture=(
                "Imagine printing a highway billboard with microscope-tiny text in every corner while two sign "
                "painters argue using different color charts that never match."
            ),
            disproof_test=(
                "If uniform full-screen pixel error predicted human visual fidelity perfectly and legacy destructive "
                "exports preserved every material override across engines, perceptual gates and OpenUSD layers would add no benefit."
            ),
        ),
        everyday_words=["eye", "focus", "layer", "score", "shared"],
        review_status="draft_awaiting_meaning_review",
        claims_allowed=False,
    ),
}


def get_research_trace(product: str) -> ResearchTraceResponse | None:
    """Return the pinned SIGGRAPH 2026 research trace for a product, or None if unknown."""
    if product in PINNED_RESEARCH_TRACES:
        return PINNED_RESEARCH_TRACES[product]  # type: ignore[index]
    return None
