# ADR-004: Agentic Procedural CSG & Hybrid Geometric-Tool Synthesis in Lumen Surface/Shader

- **Status:** Proposed (Stage A Extension Blueprint)
- **Date:** 2026-12-04
- **Research Grounding:** `arXiv:2608.26238` (*Procedura*), `arXiv:2612.06105` (*DuetCrafter*), `arXiv:2612.06322` (*Agentic Geometric Perception*), `arXiv:2606.01057` (*3DCodeBench*), and `mehtama1234/cv-conference-analysis/research/deep-surveys/09-cross-field-agentic-procedure-search.md`.

## Context
Direct continuous mesh/splat generation produces soft edges and non-editable geometry, while fixed reconstruction pipelines struggle with reflective or low-overlap scans. Meanwhile, 2026 agentic 3D-code systems (*Procedura*, *DuetCrafter*, *Agentic Geometric Perception*) show that letting a frozen coding agent emit parametric CSG assemblies with typed machine-checkable mates—or synthesize per-sample geometric procedures—yields sharp, part-editable geometry verified by compiler and render critics.

## Decision
1. **Parametric CSG & Typed-Mate Lane in Lumen Surface:**
   - Support an optional `procedural_csg` authoring mode alongside scan-based reconstruction where every part commit is machine-checked for manifoldness (`non_manifold_edges == 0`), mate connectivity, and BRDF energy conservation (`brdf_energy_max <= 1.0`, **Invariant 2**).
2. **Real-Time Separation for Lumen Contact & Shader:**
   - Agentic code synthesis executes strictly in authoring/offline refinement loops; runtime **Lumen Contact** (`max_penetration_mm == 0.0`) and **Lumen Shader** (`<= 16.6 ms` / 60 FPS) execute only compiled, invariant-verified assets.
3. **Provenance Lock:**
   - Every synthesized CSG/shader script is SHA-256 hashed inside the canonical **Evidence Bundle** (`Invariant 1`) for full reproducibility and Sightline Vision OS interop.
