import type { PillarConceptId } from '../components/ConceptExplainer';

export interface SiggraphSotaSubtopic {
  subtopic: string;
  researchProblem: string;
  solutionApproaches: readonly string[];
  failureBoundary: string;
}

export interface SiggraphPillarSotaEntry {
  id: PillarConceptId;
  labId: string;
  slug: string;
  title: string;
  subtopics: readonly [
    SiggraphSotaSubtopic,
    SiggraphSotaSubtopic,
    SiggraphSotaSubtopic,
    SiggraphSotaSubtopic,
  ];
}

export const SIGGRAPH_SOTA_ATLAS: Record<PillarConceptId, SiggraphPillarSotaEntry> = {
  lab01: {
    id: 'lab01',
    labId: 'Lab 01',
    slug: 'geometry-and-surface-truth',
    title: 'Geometry & Surface Truth',
    subtopics: [
      {
        subtopic: 'Watertight Remeshing & Surface Smoothing',
        researchProblem:
          'Unconstrained mesh smoothing pulls vertices inward and shrinks thin walls. Messy scans and AI-generated triangle soups also contain open boundaries and self-intersections.',
        solutionApproaches: [
          'Discrete Laplacian + Neural SDF',
          'Differentiable Remeshing with Neural Shape Priors',
          'Strips as Tokens Native UV Segmentation',
          'Untangling Surfaces via Shape and Mesh Repulsion',
        ],
        failureBoundary:
          'Fails when non-manifold edges remain above zero, total mesh area drifts after smoothing, or sharp creases collapse under noisy scans.',
      },
      {
        subtopic: 'Exact GPU Distance Queries & Tetrahedral Meshing',
        researchProblem:
          'Priority-queue traversal stalls parallel GPU threads during surface distance checks. Sliver tetrahedra also invert under deformation and break downstream finite-element solvers.',
        solutionApproaches: [
          'PQ-Free HD (Priority-Queue-Free GPU Hausdorff Distance)',
          'Guaranteed-Convergence Tetrahedral Meshing',
          'Discrete Bending Models for Kirchhoff-Love Shells (Better Bending)',
        ],
        failureBoundary:
          'Fails when degenerate zero-area triangles or extreme aspect-ratio slivers cause floating-point tie-breaks to diverge.',
      },
      {
        subtopic: 'Parametric CAD, B-Rep & Implicit SDF Manufacturing',
        researchProblem:
          'Polygon booleans crash on dense aerospace lattices and lose editable engineering history. Raw triangle outputs from generative models also violate CNC and molding tolerances.',
        solutionApproaches: [
          'Implicit SDF Field-Driven Lattices (nTop)',
          'Parametric B-Rep Foundation Models (Autodesk Research)',
          'AtomSlicer Field-Aligned Non-Planar FFF Toolpaths',
          'Stress-Aware Freeform Surface Panelization',
        ],
        failureBoundary:
          'Fails when converting implicit SDF fields back into legacy B-Rep formats drops assembly clearances or violates exact CNC tolerances.',
      },
      {
        subtopic: 'Topology-Aware Vectorization & Occlusion-Safe 2D Layering',
        researchProblem:
          'Raster-to-vector tracing fragments smooth strokes into bloated control points. Automated 2D in-betweening also swaps overlapping strokes when hidden layers cross.',
        solutionApproaches: [
          'Bezier Stroke Fitting & Controllable Vector Diffusion (Adobe Research)',
          'LayerInbetween Occlusion-Aware Stroke Correspondence',
          'Mixwell Sharp 2D Physics-Based Fluid Brushes',
        ],
        failureBoundary:
          'Fails when dense overlapping linework creates ambiguous occlusion order or exceeds curve-parsimony limits on brand typography.',
      },
    ],
  },
  lab02: {
    id: 'lab02',
    labId: 'Lab 02',
    slug: 'physical-simulation-and-contact',
    title: 'Physical Simulation & Contact',
    subtopics: [
      {
        subtopic: 'Intersection-Free Contact & Differentiable GPU Physics',
        researchProblem:
          'Explicit time steps check collisions after surfaces already overlap. Late penalty forces then inject fake kinetic energy and cause stiff meshes to explode.',
        solutionApproaches: [
          'IPC Barrier + MPM Contact',
          'YASPS Symbolic High-Performance IPC Framework',
          'NVIDIA Warp & Newton Differentiable GPU Physics',
          'GMT Geometric Multigrid Transformer Homogenization',
        ],
        failureBoundary:
          'Fails when max penetration exceeds zero millimeters, energy drift exceeds 1.0%, or stiff multi-contact gradients turn noisy across thousands of collisions.',
      },
      {
        subtopic: 'Multi-Phase Fluids, Vorticity & Sparse Volumetric Grids',
        researchProblem:
          'Standard grid advection smears sharp vortices into dull blur over a few frames. Dense 3D fluid caches also exhaust GPU VRAM on high-resolution smoke and sand shots.',
        solutionApproaches: [
          'Volume-Preserving LBM-MPM Coupling (Air-Water-Sand)',
          'Flow-Map Advection & Kinetic Predicted-Moment Flux Reconstruction',
          'NeuralVDB Sparse Hash-Grid Volumetric Compression',
          'GPU Sparse Pyro / NanoVDB Solvers',
        ],
        failureBoundary:
          'Fails when high-frequency turbulence loses mass conservation across phase boundaries or neural cache encoding lags fast artist iteration.',
      },
      {
        subtopic: 'Yarn-Level Cloth, Strands & Neural Garment Correctives',
        researchProblem:
          'Triangle cloth proxies miss micro-scale knit stretch and tangle during fast body motion. Full strand-level hair and yarn contact solves take hours per frame offline.',
        solutionApproaches: [
          'Interactive Yarn-Level Knitwear (Nested Douglas-Rachford Splitting)',
          'Surface Power Diagrams for Knit Singularity Placement',
          'HairGPT Autoregressive Strand Synthesis',
          'Disney Neural Garment & Facial Deformers',
        ],
        failureBoundary:
          'Fails when learned cloth correctives face extreme unseen poses, sudden prop collisions, or tight self-intersections outside training trajectories.',
      },
      {
        subtopic: 'Wave-Based Room Acoustics & Multisensory Haptic Proxies',
        researchProblem:
          'Ray-only audio misses low-frequency wave diffraction around doorways and obstacles. Virtual objects also feel weightless when XR visuals lack matching physical resistance.',
        solutionApproaches: [
          'Precomputed & Neural Wave-Based Room Acoustics (Microsoft Research)',
          'Modal Impact Audio Coupled to Deformable Physics',
          'ProXeek Real-World Haptic Proxies via Multimodal Reasoning',
          'Neural Wrist EMG & Spatial Acoustic Rendering (Meta Reality Labs)',
        ],
        failureBoundary:
          'Fails when dynamic destructible walls invalidate precomputed acoustic wave fields or fingertip surface detail exceeds wrist-haptic bandwidth.',
      },
    ],
  },
  lab03: {
    id: 'lab03',
    labId: 'Lab 03',
    slug: 'light-transport-and-gpu-shading',
    title: 'Light Transport & GPU Shading',
    subtopics: [
      {
        subtopic: 'Real-Time Path Tracing & Guided Importance Sampling',
        researchProblem:
          'Uniform random rays waste a 16.6 ms frame budget sampling dark walls. Sparse samples per pixel leave heavy Monte Carlo noise on indirect bounces and glossy reflections.',
        solutionApproaches: [
          'ReSTIR + Neural Radiance Caching (NRC)',
          'Defensive Mixture Importance Sampling',
          'Neural Ray Reconstruction & Multi-Frame Generation',
          'RenderMan XPU Unified CPU+GPU Path Tracing',
        ],
        failureBoundary:
          'Fails when frame time exceeds 16.6 ms, flux error exceeds 2.0%, or fast non-rigid motion causes temporal denoiser ghosting.',
      },
      {
        subtopic: 'Ray-Traced Gaussian Primitives & Volumetric Level-of-Detail',
        researchProblem:
          'Rasterized 3D Gaussian splats cannot cast true secondary shadows or handle curved fisheye lenses. Distant volumetric assets also alias when micro-structures lose directional structure.',
        solutionApproaches: [
          'Ray-Traced & Unscented Gaussian Splatting (3DGRT / 3DGUT)',
          'Bounding Stratified Bernoulli Impulses for GP Implicit Surfaces',
          'Orientation-Selective Volumetric LoD',
          'ILM StageCraft Neural Set Relighting',
        ],
        failureBoundary:
          'Fails when per-frame ray-Gaussian intersection cost exceeds mobile GPU budgets or LED-wall spectra mismatch physical camera color spaces.',
      },
      {
        subtopic: 'Sharp Neural Implicit Fields & Adaptive Evaluation',
        researchProblem:
          'Standard multilayer perceptrons smooth away sharp geometric creases and corners. Evaluating deep neural fields at every ray-marching step also stalls GPU memory bandwidth.',
        solutionApproaches: [
          'SharpNet Controlled Non-Differentiable MLPs',
          'SAND Spatially Adaptive Network Depth for Neural Implicit Surfaces',
          'Hybrid Sparse Hash-Grid Neural Fields (NeuralVDB / Instant-NGP)',
        ],
        failureBoundary:
          'Fails when thin geometric features fall below hash-grid voxel resolution or rapid scene edits exceed neural field encoding budgets.',
      },
      {
        subtopic: 'Inline Neural Shaders & Verified GPU Resource Contracts',
        researchProblem:
          'Fetching multi-gigabyte film textures saturates GPU memory buses before shaders finish math. Unchecked heterogeneous shader pipelines also crash or leak memory across vendor drivers.',
        solutionApproaches: [
          'RTX Neural Shaders & Vulkan/DirectX Cooperative Vectors',
          'RCGP Resource Contracts for Graphics Programming',
          'WebGPU Compute Shaders & GPU Resident Draw-Call Batching',
        ],
        failureBoundary:
          'Fails when vendor-specific tensor instructions break cross-GPU shader portability or per-pixel neural weights exceed L1 cache budgets.',
      },
    ],
  },
  lab04: {
    id: 'lab04',
    labId: 'Lab 04',
    slug: 'inverse-capture-and-materials',
    title: 'Inverse Capture & Materials',
    subtopics: [
      {
        subtopic: 'SVBRDF Inverse Capture & OpenPBR Standardization',
        researchProblem:
          'A single photo cannot separate dark matte paint from bright metal sitting in shadow. Unconstrained material fits also reflect more light than arrives and fail under new lamps.',
        solutionApproaches: [
          'Differentiable OpenPBR Inverse Capture',
          'MaterialX & OpenPBR Surface Standardization (ASWF)',
          'Fiber-Level Woven Fabric Capture from Single Microscopic Image',
          'Adobe Substance Material Capture & Neural-Compressed Materials',
        ],
        failureBoundary:
          'Fails when fitted BRDF energy exceeds 1.0, roughness calibration drifts under novel lamp angles, or real-time rasterizers drop offline OpenPBR lobes.',
      },
      {
        subtopic: 'Computational Photography, SPADs & Time-Resolved Imaging',
        researchProblem:
          'Conventional rolling-shutter cameras clip bright highlights and lose photon arrival time in low light. Static image sensors also flatten depth and angular light-field cues.',
        solutionApproaches: [
          'GenPIE Time-Resolved Plenoptic Imager',
          'Lucky High Dynamic Range Smartphone Imaging',
          'Single-Photon (SPAD) Hyperspectral & Burst HDR Pipelines',
          'Pixels2Peaks Terrain-to-Heightmap Reconstruction',
        ],
        failureBoundary:
          'Fails when severe scene motion outpaces burst alignment windows or optical stray light corrupts high-index waveguide and sensor reads.',
      },
      {
        subtopic: 'Boundary-Aware Differentiable Rendering & Dynamic Splats',
        researchProblem:
          'Visibility discontinuities at silhouettes break standard gradient descent during inverse scene capture. Long volumetric video captures also balloon storage and flicker across frames.',
        solutionApproaches: [
          'Kernel-Density Estimation for Boundary Path Integrals',
          'ATGS Anchored Temporal Gaussian Splatting for Volumetric Video',
          'Gabor Fields Orientation-Selective Volume Rendering',
          '3DGRT / 3DGUT Ray-Traced Gaussian Splatting',
        ],
        failureBoundary:
          'Fails when occluded silhouettes receive zero gradient signal or non-rigid motion breaks temporal Gaussian anchors over long clips.',
      },
      {
        subtopic: 'Relightable Avatars & Persistent 3D World Lifting',
        researchProblem:
          'Multi-view captures bake studio lights directly into surface colors, blocking relighting in new scenes. Lifting one photo into 3D also leaves empty holes behind foreground objects.',
        solutionApproaches: [
          'Relightable Codec Avatars from Headset Cameras (Meta Reality Labs)',
          'StageCraft Camera-Tracked Gaussian Set Extensions & Neural Relighting',
          'Large World Models for Persistent 3D Scene Generation (World Labs)',
        ],
        failureBoundary:
          'Fails when single-phone scans lack multi-angle parallax for clean relighting or lifted 3D worlds lack collision-ready meshes for downstream engines.',
      },
    ],
  },
  lab05: {
    id: 'lab05',
    labId: 'Lab 05',
    slug: 'generative-3d-and-world-models',
    title: 'Generative 3D & World Models',
    subtopics: [
      {
        subtopic: 'Native 3D Latent Diffusion & Production Quad Topology',
        researchProblem:
          'Per-asset multi-view score distillation takes minutes and outputs messy triangle soups with torn seams. Assets cannot deform cleanly during rigging.',
        solutionApproaches: [
          'Native 3D Latent Diffusion & Cumulative Flow Maps (Hunyuan3D / Trellis / Edify)',
          'Chart Distance Field Quad Layout Generation (SQuadGen)',
          'Aligned PBR Albedo, Roughness & Metallic Texture Synthesis',
        ],
        failureBoundary:
          'Breaks when hero assets need artist-grade quad edge-flow around bending joints, separated moving parts, or exact UV seam placement.',
      },
      {
        subtopic: 'Persistent 3D Memory & Camera-Loop World Models',
        researchProblem:
          'Frame-by-frame video generators forget rooms and doorways once they leave the short context window. Turning the camera 360 degrees produces drifted walls.',
        solutionApproaches: [
          '3D-Memory World Models (World Labs / DeepMind Genie Lineage)',
          'Camera-Loop Anchoring & Depth-Aware Persistent Scene Lifting',
          'Compact Spatial DAG Representation (SCom DAG)',
        ],
        failureBoundary:
          'Breaks when long-horizon camera revisits drift out of loop closure or exported meshes lack collision-ready watertight surfaces.',
      },
      {
        subtopic: 'Procedural CSG & Editable Part-Structured Generation',
        researchProblem:
          'Raw mesh generators bake parts into one rigid shell with no mate graph or edit history. Changing one fastener forces full regeneration.',
        solutionApproaches: [
          'Procedural CSG + DuetCrafter + 3D World Models',
          'AST-Safe Parametric CSG with Typed Assembly Mates (ADR-004)',
          'Controllable Vector Diffusion & Calibrated Substance PBR Layers',
        ],
        failureBoundary:
          'Breaks when a generated mate graph disconnects sub-assemblies, creates non-manifold edges, or leaves roughness maps physically uncalibrated.',
      },
      {
        subtopic: 'Camera-Controlled 4D Rollouts & Physical Causality',
        researchProblem:
          'Unconditioned video diffusion breaks contact physics and light direction during long rollouts. Objects pass through surfaces, drift off camera paths, or shift shadows.',
        solutionApproaches: [
          'Physical World Foundation Models (NVIDIA Cosmos)',
          'Camera-Trajectory & Skeletal-Pose Conditioned 4D Synthesis (ByteDance)',
          'Diffusion Portrait Relighting (Pixel Cube) & Spatiotemporal FLIP',
        ],
        failureBoundary:
          'Breaks during complex multi-step manipulation contacts or when interactive latency budgets fall below frame-generation time.',
      },
    ],
  },
  lab06: {
    id: 'lab06',
    labId: 'Lab 06',
    slug: 'character-motion-and-avatars',
    title: 'Character Motion & Avatars',
    subtopics: [
      {
        subtopic: 'Physics-Constrained Retargeting & Floor-Contact Locking',
        researchProblem:
          'Copying joint angles onto a taller or shorter skeleton amplifies limb-length gaps down the chain. Feet slide across floors or sink into terrain.',
        solutionApproaches: [
          'Physics-Constrained Character Motion & Humanoid RL Controllers',
          'Motion Diffusion Priors with Balance & Terrain Contact Constraints',
          'Learned Motion Matching & Neural IK with Floor-Lock Bounds',
        ],
        failureBoundary:
          'Breaks when foot-skate velocity exceeds 15.0 mm/s, joint limits are violated, or frame-exact gameplay combat overrides learned locomotion.',
      },
      {
        subtopic: 'Neural Garment & Soft-Tissue Secondary Deformers',
        researchProblem:
          'Offline cloth and soft-tissue solvers run too slowly for live posing. Animators cannot see wrinkle bunching or garment collisions until overnight batch renders finish.',
        solutionApproaches: [
          'Compact Neural Garment & Facial Corrective Deformers (Disney Research)',
          'DCT + Motion-Compensated Implicit Surface Compression',
          'Offline-Physics-Supervised Real-Time Wrinkle Approximators',
        ],
        failureBoundary:
          'Breaks when a character enters extreme unseen poses or sudden prop contacts outside the offline simulation training set.',
      },
      {
        subtopic: 'Relightable Neural Head & Egocentric XR Avatars',
        researchProblem:
          'Baked lighting in neural avatars looks pasted onto virtual rooms when lamps move. Downward headset cameras also view the face from steep, occluded angles.',
        solutionApproaches: [
          'Egocentric Capture & Illumination Recovery (EgoRelight)',
          'Relightable Codec Avatars from Headset Cameras (Meta Reality Labs)',
          'Hybrid Gaussian & Blendshape Rigs (MetaHuman Animator / visionOS Spatial Personas)',
        ],
        failureBoundary:
          'Breaks when personal avatar capture is reduced from multi-camera domes or calibrated headsets to a single uncalibrated phone scan.',
      },
      {
        subtopic: 'Multi-View Pose Subspaces & Strand-Level Hair Synthesis',
        researchProblem:
          'Generic skeleton trackers lose joint accuracy under self-occlusion. Shell-based hair meshes clump into rigid helmets instead of parting and flowing by strand.',
        solutionApproaches: [
          'Person-Specific Multi-View 3D Pose Subspaces (TwinPose)',
          'Strand-as-Language Autoregressive 3D Hair Modeling (HairGPT)',
          'Occlusion-Aware Stroke Correspondence & Layering (LayerInbetween)',
        ],
        failureBoundary:
          'Breaks under heavy multi-person limb occlusion or when dense translucent hair strands exceed GPU VRAM and 60 fps frame budgets.',
      },
    ],
  },
  lab07: {
    id: 'lab07',
    labId: 'Lab 07',
    slug: 'displays-perception-and-standards',
    title: 'Displays, Perception & Standards',
    subtopics: [
      {
        subtopic: 'Perceptual Color Metrics, HDR Tone Mapping & Adaptive Sampling',
        researchProblem:
          'Uniform pixel error averages hide color shifts near gaze while wasting path-tracing rays on flat edge pixels the eye cannot resolve.',
        solutionApproaches: [
          'Perceptual ΔE2000 + HDR Tone Mapping (<= 2.0 JND Gate)',
          'Adaptive Path-Tracing Sampling over Uniform Superresolution',
          'Perceptually-Aware Holographic Color Management (PAColorHolo)',
        ],
        failureBoundary:
          'Breaks when perceptual color difference exceeds ΔE2000 > 2.0 or wide-gamut HDR primaries clip under display tone mapping.',
      },
      {
        subtopic: 'Eye-Tracked Foveated Rendering & Compact Holographic Optics',
        researchProblem:
          'Full-resolution stereo rendering at headset frame rates exhausts mobile thermal and battery budgets. Thin eyeglass waveguides lose light and cause rainbow stray-light glare.',
        solutionApproaches: [
          'Eye-Tracked Dynamic Foveated Micro-OLED Rendering (visionOS / Unity XR)',
          'Wave Path Tracing for Holography (HoloPathTracer)',
          'High-Index Silicon-Carbide Waveguides & Neural Phase Retrieval (Orion Lineage)',
        ],
        failureBoundary:
          'Breaks when eye-tracking latency lags rapid saccades or waveguide optical loss and thermal limits cap sustained headset brightness.',
      },
      {
        subtopic: 'Non-Destructive Layered Scenes via OpenUSD & Hydra',
        researchProblem:
          'Destructive mesh exports flatten edits between layout, lighting, and simulation tools. Updating one asset forces artists to re-import files and rebuild lost overrides.',
        solutionApproaches: [
          'AOUSD OpenUSD Core & Physics/Material Layer Schemas',
          'OpenUSD & Hydra Live Pipeline Composition (Blender / Studio DCCs)',
          'Explicit GPU Resource Contracts (RCGP)',
        ],
        failureBoundary:
          'Breaks when tool-specific schema extensions silently drop layered material overrides or diverge across studio exporters.',
      },
      {
        subtopic: 'Portable OpenPBR Materials & Cross-Platform GPU Compute',
        researchProblem:
          'Proprietary shader graphs render differently across studio engines. Look-dev teams must rebuild paints, metals, and roughness maps for each target renderer.',
        solutionApproaches: [
          'ASWF MaterialX & OpenPBR Unified Surface Standard',
          'WebGPU Native Browser Compute & Path-Tracing Pipelines',
          'Vulkan Cooperative Vectors for Neural Matrix Ops in Shaders',
        ],
        failureBoundary:
          'Breaks when offline path-traced OpenPBR features lack parity in real-time rasterizers or mobile GPU drivers fragment WebGPU feature flags.',
      },
    ],
  },
  lab08: {
    id: 'lab08',
    labId: 'Lab 08',
    slug: 'digital-twins-and-sim-to-real',
    title: 'Digital Twins & Sim-to-Real',
    subtopics: [
      {
        subtopic: 'OpenUSD Digital Twins & Verified Cross-System Interop',
        researchProblem:
          'Factory twins split geometry, physics, and vision sensor logs across mismatched formats. Downstream teams cannot prove simulated assets match deployed factory scenes.',
        solutionApproaches: [
          'OpenUSD Digital Twins + Sightline Interop (Canonical SHA-256 Bundles)',
          'AOUSD Core Physics & Material Schemas for Factory Twins',
          'GPU Priority-Queue-Free Hausdorff Mesh Distance Checks (PQ-Free HD)',
        ],
        failureBoundary:
          'Breaks when peer bundle SHA-256 hashes mismatch, custom USD schemas drop overrides, or twin geometry drifts past tolerance.',
      },
      {
        subtopic: 'Differentiable GPU Physics & Contact Gradient Calibration',
        researchProblem:
          'Hand-tuned simulator friction and stiffness miss real hardware wear. Stiff rigid-body impacts create sharp derivative jumps that destabilize gradient-based parameter fitting.',
        solutionApproaches: [
          'Differentiable GPU Physics Kernels (NVIDIA Warp & Newton)',
          'Controlled Non-Differentiable Neural Representations (SharpNet)',
          'End-to-End Cloth, Rigid-Body & Fluid Parameter Optimization',
        ],
        failureBoundary:
          'Breaks when stiff multi-body collisions generate noisy, exploding contact gradients across thousands of simultaneous impacts.',
      },
      {
        subtopic: 'Domain Randomization & Physical World-Model Rollouts',
        researchProblem:
          'Policies trained in one clean virtual room fail on factory floors. Real glare, dust, sensor noise, and floor friction fall outside narrow synthetic samples.',
        solutionApproaches: [
          'Calibrated Lighting, Friction & Sensor Domain Randomization',
          'Photoreal LiDAR, Radar & RGB Sensor Simulation (Omniverse / Isaac Lab)',
          'Physical World Foundation Models for Synthetic Rollouts (NVIDIA Cosmos)',
        ],
        failureBoundary:
          'Breaks when real-world glare, dust, or floor friction shifts outside the calibrated transfer envelope or long-horizon manipulation contacts drift.',
      },
      {
        subtopic: 'Parametric B-Rep CAD Reconstruction & Exact Surface Intersections',
        researchProblem:
          'Triangle-mesh reconstructions drop exact holes, fillets, and CNC tolerances. Tangent NURBS intersections spawn tiny loops that corrupt solid CAD boolean operations.',
        solutionApproaches: [
          'Parametric CAD Sketch & B-Rep Solid Foundation Models (Autodesk Research)',
          'Exact NURBS Surface Intersection for Small Loops & Tangencies',
          'Neural-to-B-Rep Reconstruction for Manufacturable Assemblies',
        ],
        failureBoundary:
          'Breaks when generated parts violate engineering assembly clearances, CNC/molding draft limits, or degenerate tangent surface intersections.',
      },
    ],
  },
};
