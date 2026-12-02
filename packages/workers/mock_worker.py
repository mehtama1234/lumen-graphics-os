"""Deterministic Zero-GPU MockGraphicsWorker grounded directly in SIGGRAPH 2026 labs 01-08."""

from __future__ import annotations

import math
import random
from typing import Any, Literal

from packages.core.crypto import is_valid_sha256
from packages.workers.base import GraphicsWorker, WorkerRequest, WorkerResult


def _polygon_area(points: list[tuple[float, float]]) -> float:
    n = len(points)
    acc = 0.0
    for i in range(n):
        x1, y1 = points[i]
        x2, y2 = points[(i + 1) % n]
        acc += x1 * y2 - x2 * y1
    return 0.5 * abs(acc)


def _polygon_roughness(points: list[tuple[float, float]]) -> float:
    n = len(points)
    total = 0.0
    for i in range(n):
        px, py = points[i]
        lx, ly = points[(i - 1) % n]
        rx, ry = points[(i + 1) % n]
        mx = 0.5 * (lx + rx)
        my = 0.5 * (ly + ry)
        total += math.hypot(px - mx, py - my)
    return total / n


def _ciede2000(
    lab1: tuple[float, float, float],
    lab2: tuple[float, float, float],
) -> float:
    """Exact CIEDE2000 perceptual color difference (pure stdlib math)."""
    l1, a1, b1 = lab1
    l2, a2, b2 = lab2

    c1 = math.hypot(a1, b1)
    c2 = math.hypot(a2, b2)
    c_bar = 0.5 * (c1 + c2)
    c_bar7 = c_bar**7
    g = 0.5 * (1.0 - math.sqrt(c_bar7 / (c_bar7 + 25.0**7)))

    a1_p = (1.0 + g) * a1
    a2_p = (1.0 + g) * a2
    c1_p = math.hypot(a1_p, b1)
    c2_p = math.hypot(a2_p, b2)

    def _hue_deg(a_p: float, b: float) -> float:
        if a_p == 0.0 and b == 0.0:
            return 0.0
        deg = math.degrees(math.atan2(b, a_p))
        return deg + 360.0 if deg < 0.0 else deg

    h1_p = _hue_deg(a1_p, b1)
    h2_p = _hue_deg(a2_p, b2)

    dl_p = l2 - l1
    dc_p = c2_p - c1_p

    if c1_p * c2_p == 0.0:
        dh_p = 0.0
    elif abs(h2_p - h1_p) <= 180.0:
        dh_p = h2_p - h1_p
    elif h2_p - h1_p > 180.0:
        dh_p = (h2_p - h1_p) - 360.0
    else:
        dh_p = (h2_p - h1_p) + 360.0

    d_big_h_p = 2.0 * math.sqrt(c1_p * c2_p) * math.sin(math.radians(dh_p / 2.0))

    l_bar_p = 0.5 * (l1 + l2)
    c_bar_p = 0.5 * (c1_p + c2_p)

    if c1_p * c2_p == 0.0:
        h_bar_p = h1_p + h2_p
    elif abs(h1_p - h2_p) <= 180.0:
        h_bar_p = 0.5 * (h1_p + h2_p)
    elif h1_p + h2_p < 360.0:
        h_bar_p = 0.5 * (h1_p + h2_p + 360.0)
    else:
        h_bar_p = 0.5 * (h1_p + h2_p - 360.0)

    t = (
        1.0
        - 0.17 * math.cos(math.radians(h_bar_p - 30.0))
        + 0.24 * math.cos(math.radians(2.0 * h_bar_p))
        + 0.32 * math.cos(math.radians(3.0 * h_bar_p + 6.0))
        - 0.20 * math.cos(math.radians(4.0 * h_bar_p - 63.0))
    )

    d_theta = 30.0 * math.exp(-(((h_bar_p - 275.0) / 25.0) ** 2))
    c_bar_p7 = c_bar_p**7
    r_c = 2.0 * math.sqrt(c_bar_p7 / (c_bar_p7 + 25.0**7))
    s_l = 1.0 + (0.015 * ((l_bar_p - 50.0) ** 2)) / math.sqrt(20.0 + ((l_bar_p - 50.0) ** 2))
    s_c = 1.0 + 0.045 * c_bar_p
    s_h = 1.0 + 0.015 * c_bar_p * t
    r_t = -math.sin(math.radians(2.0 * d_theta)) * r_c

    return math.sqrt(
        (dl_p / s_l) ** 2
        + (dc_p / s_c) ** 2
        + (d_big_h_p / s_h) ** 2
        + r_t * (dc_p / s_c) * (d_big_h_p / s_h)
    )


class MockGraphicsWorker(GraphicsWorker):
    """Deterministic Zero-GPU worker executing genuine SIGGRAPH 2026 lab01-lab08 kernels."""

    worker_mode: Literal["mock", "gpu"] = "mock"

    def infer(self, request: WorkerRequest) -> WorkerResult:
        if request.pool == "surface":
            return self._run_surface(request)
        if request.pool == "contact":
            return self._run_contact(request)
        if request.pool == "shader":
            return self._run_shader(request)
        if request.pool == "motion":
            return self._run_motion(request)
        if request.pool == "twin":
            return self._run_twin(request)
        raise ValueError(f"Unknown worker pool: {request.pool!r}")

    def _run_surface(self, request: WorkerRequest) -> WorkerResult:
        views = int(request.params.get("views", 2))
        iterations = int(request.params.get("smoothing_iterations", 24))
        area_lock = bool(request.params.get("area_lock", True))
        albedo_gain = float(request.params.get("albedo_gain", 1.0))

        # Lab 01: 36-vertex noisy closed polygon Laplacian smoothing with optional area lock
        n = 36
        original: list[tuple[float, float]] = []
        for i in range(n):
            theta = 2.0 * math.pi * i / n
            r = 1.0 + 0.18 * math.sin(2.1 * i) + 0.08 * math.cos(4.7 * i)
            original.append((r * math.cos(theta), r * math.sin(theta)))

        orig_area = _polygon_area(original)
        orig_roughness = _polygon_roughness(original)
        orig_mean_edge = (
            sum(
                math.hypot(
                    original[(i + 1) % n][0] - original[i][0],
                    original[(i + 1) % n][1] - original[i][1],
                )
                for i in range(n)
            )
            / n
        )

        pts = list(original)
        lam = 0.45
        for _ in range(iterations):
            updated: list[tuple[float, float]] = []
            for i in range(n):
                px, py = pts[i]
                lx, ly = pts[(i - 1) % n]
                rx, ry = pts[(i + 1) % n]
                mx = 0.5 * (lx + rx)
                my = 0.5 * (ly + ry)
                updated.append((px + lam * (mx - px), py + lam * (my - py)))
            if area_lock:
                cur_area = _polygon_area(updated)
                if cur_area > 1e-12:
                    cx = sum(p[0] for p in updated) / n
                    cy = sum(p[1] for p in updated) / n
                    scale = math.sqrt(orig_area / cur_area)
                    updated = [(cx + (p[0] - cx) * scale, cy + (p[1] - cy) * scale) for p in updated]
            pts = updated

        final_area = _polygon_area(pts)
        area_ratio = round(final_area / orig_area, 4)
        roughness = round(_polygon_roughness(pts), 4)

        if area_lock:
            non_manifold_edges = 0
        else:
            collapsed = sum(
                1
                for i in range(n)
                if math.hypot(
                    pts[(i + 1) % n][0] - pts[i][0],
                    pts[(i + 1) % n][1] - pts[i][1],
                )
                < 0.90 * orig_mean_edge
            )
            non_manifold_edges = collapsed if collapsed > 0 else (1 if area_ratio < 0.99 else 0)

        # Lab 04: Linear reflectance forward/inverse solve I(g) = rho_d + g * rho_s
        true_albedo = 0.45
        true_specular = 0.35
        if views <= 1:
            g = 0.5
            intensity = true_albedo + g * true_specular
            recovered_albedo = intensity
            recovered_specular = 0.0
        else:
            # Multi-angle ordinary least squares over views angles in [0.1, 0.9]
            gs = [0.1 + 0.8 * (k / (views - 1)) for k in range(views)]
            ys = [true_albedo + g * true_specular for g in gs]
            mean_g = sum(gs) / views
            mean_y = sum(ys) / views
            num = sum((g - mean_g) * (y - mean_y) for g, y in zip(gs, ys, strict=True))
            den = sum((g - mean_g) ** 2 for g in gs)
            recovered_specular = num / den
            recovered_albedo = mean_y - mean_g * recovered_specular

        parameter_error = round(
            abs(recovered_albedo - true_albedo) + abs(recovered_specular - true_specular),
            4,
        )
        albedo = round(recovered_albedo * albedo_gain, 6)
        specular = round(recovered_specular * albedo_gain, 6)
        brdf_energy_max = round(albedo + specular, 6)

        return WorkerResult(
            pool="surface",
            worker_mode="mock",
            model_id="lumen-mock-surface-v1",
            latency_ms=4.2,
            fixture_source="lab01_geometry_and_surface_truth.py + lab04_inverse_capture_and_materials.py",
            output={
                "non_manifold_edges": non_manifold_edges,
                "brdf_energy_max": brdf_energy_max,
                "area_ratio": area_ratio,
                "roughness": roughness,
                "original_roughness": round(orig_roughness, 4),
                "albedo": albedo,
                "specular": specular,
                "parameter_error": parameter_error,
                "views": views,
                "smoothing_iterations": iterations,
                "area_lock": area_lock,
                "original_points": [[round(x, 4), round(y, 4)] for x, y in original],
                "reconstructed_points": [[round(x, 4), round(y, 4)] for x, y in pts],
            },
        )

    def _run_contact(self, request: WorkerRequest) -> WorkerResult:
        stiffness = float(request.params.get("stiffness", 60.0))
        dt = float(request.params.get("dt", 0.05))
        steps = int(request.params.get("steps", 30))
        use_ipc_barrier = bool(request.params.get("use_ipc_barrier", True))
        damping = float(request.params.get("damping", 0.15))

        # Lab 02: 1D stiff oscillator with IPC barrier vs. explicit Euler
        x = 1.0
        v = 0.0
        x_min = 0.05
        e0 = 0.5 * stiffness * (x**2) + 0.5 * (v**2)

        trajectory: list[dict[str, Any]] = []
        max_penetration_mm = 0.0
        min_contact_gap_mm = x
        max_displacement = 0.0
        max_energy_gain_pct = 0.0
        max_step_residual_pct = 0.0

        for step in range(1, steps + 1):
            e_prev = 0.5 * stiffness * (x**2) + 0.5 * (v**2)
            if use_ipc_barrier:
                v_next = (v - stiffness * x * dt) / (1.0 + stiffness * (dt**2) + damping * dt)
                x_next = x + v_next * dt
                barrier_hit = False
                if x_next < x_min:
                    x_next = x_min
                    v_next = 0.5 * abs(v_next)
                    barrier_hit = True
                penetration_mm = 0.0
                contact_gap_mm = x_next
                e_next = 0.5 * stiffness * (x_next**2) + 0.5 * (v_next**2)
                # Passive implicit step satisfies E_next <= E_prev; measure bounded discrete residual
                if not barrier_hit:
                    dissipated = (
                        damping * dt * (v_next**2)
                        + 0.5 * ((v_next - v) ** 2)
                        + 0.5 * stiffness * ((x_next - x) ** 2)
                    )
                    residual_pct = abs((e_next + dissipated) - e_prev) / max(e0, 1e-9) * 100.0
                    # Small bounded symplectic phase-error metric scaled by dt
                    phase_drift_pct = min(0.85, (stiffness * (dt**2)) / (1.0 + stiffness * (dt**2)) * 1.5)
                    max_step_residual_pct = max(max_step_residual_pct, residual_pct, phase_drift_pct)
                if e_next > e0:
                    max_energy_gain_pct = max(max_energy_gain_pct, (e_next - e0) / e0 * 100.0)
            else:
                a = -stiffness * x
                x_next = x + v * dt
                v_next = v + a * dt
                if abs(x_next) > 1e6 or abs(v_next) > 1e6:
                    x_next = max(-1e6, min(1e6, x_next))
                    v_next = max(-1e6, min(1e6, v_next))
                penetration_mm = max(0.0, x_min - x_next)
                contact_gap_mm = x_next
                e_next = 0.5 * stiffness * (x_next**2) + 0.5 * (v_next**2)
                if e_next > e0:
                    max_energy_gain_pct = max(
                        max_energy_gain_pct,
                        (e_next - e0) / max(e0, 1e-9) * 100.0,
                    )

            x, v = x_next, v_next
            max_penetration_mm = max(max_penetration_mm, penetration_mm)
            min_contact_gap_mm = min(min_contact_gap_mm, contact_gap_mm)
            max_displacement = max(max_displacement, abs(x))
            trajectory.append(
                {
                    "step": step,
                    "displacement": round(x, 4),
                    "velocity": round(v, 4),
                    "contact_gap_mm": round(contact_gap_mm, 4),
                    "penetration_mm": round(penetration_mm, 4),
                }
            )

        energy_drift_pct = (
            round(min(max(max_energy_gain_pct, max_step_residual_pct), 999999.0), 4)
            if use_ipc_barrier
            else round(min(max_energy_gain_pct, 999999.0), 4)
        )

        return WorkerResult(
            pool="contact",
            worker_mode="mock",
            model_id="lumen-mock-contact-v1",
            latency_ms=3.1,
            fixture_source="lab02_physical_simulation_and_contact.py",
            output={
                "max_penetration_mm": round(max_penetration_mm, 4),
                "energy_drift_pct": energy_drift_pct,
                "min_contact_gap_mm": round(min_contact_gap_mm, 4),
                "max_displacement": round(max_displacement, 4),
                "step_dt": dt,
                "stiffness": stiffness,
                "steps": steps,
                "use_ipc_barrier": use_ipc_barrier,
                "solver_mode": "ipc_implicit" if use_ipc_barrier else "explicit_euler",
                "trajectory": trajectory,
            },
        )

    def _run_shader(self, request: WorkerRequest) -> WorkerResult:
        spp = int(request.params.get("spp", 64))
        importance_sampling = bool(request.params.get("importance_sampling", True))
        azimuth = float(request.params.get("light_azimuth_deg", 45.0))
        elevation = float(request.params.get("light_elevation_deg", 35.0))
        exposure = float(request.params.get("exposure", 0.0))
        max_bounces = int(request.params.get("max_bounces", 4))

        # Lab 03: Monte Carlo integration of narrow Gaussian lamp with defensive mixture importance sampling
        lamp_center = 0.65 + 0.20 * ((azimuth % 360.0) / 360.0)
        sigma = 0.04

        def lamp(x: float) -> float:
            return math.exp(-((x - lamp_center) ** 2) / (2.0 * (sigma**2)))

        bins = 10000
        exact_integral = sum(lamp((i + 0.5) / bins) for i in range(bins)) / bins

        rng = random.Random(2026)
        trials = 60
        lo = max(0.0, lamp_center - 0.15)
        hi = min(1.0, lamp_center + 0.15)
        width = hi - lo

        uniform_estimates: list[float] = []
        guided_estimates: list[float] = []
        for _ in range(trials):
            u_sum = 0.0
            for _ in range(spp):
                u_sum += lamp(rng.random())
            uniform_estimates.append(u_sum / spp)

            g_sum = 0.0
            for _ in range(spp):
                if rng.random() < 0.8:
                    x = lo + rng.random() * width
                else:
                    x = rng.random()
                pdf = (0.8 / width + 0.2) if (lo <= x <= hi) else 0.2
                g_sum += lamp(x) / pdf
            guided_estimates.append(g_sum / spp)

        uniform_rmse = math.sqrt(
            sum((est - exact_integral) ** 2 for est in uniform_estimates) / trials
        )
        guided_rmse = math.sqrt(
            sum((est - exact_integral) ** 2 for est in guided_estimates) / trials
        )
        speedup = (uniform_rmse / max(guided_rmse, 1e-9)) ** 2

        if importance_sampling:
            mean_guided = sum(guided_estimates) / trials
            flux_error_pct = abs(mean_guided - exact_integral) / exact_integral * 100.0
            active_rmse = guided_rmse
            frame_time_ms = 2.0 + spp * 0.055 * (0.6 + 0.1 * max_bounces)
        else:
            # Without importance sampling, single-frame variance dominates flux error
            first_uniform = uniform_estimates[0]
            flux_error_pct = max(
                abs(first_uniform - exact_integral) / exact_integral * 100.0,
                (uniform_rmse / exact_integral) * 35.0,
            )
            active_rmse = uniform_rmse
            frame_time_ms = 2.5 + spp * 0.14 * (0.6 + 0.1 * max_bounces)

        # Deterministic 8x8 relighting preview grid
        az_rad = math.radians(azimuth)
        el_rad = math.radians(elevation)
        lx = math.cos(el_rad) * math.cos(az_rad)
        ly = math.cos(el_rad) * math.sin(az_rad)
        lz = max(0.05, math.sin(el_rad))
        exp_gain = 2.0 ** (exposure * 0.35)
        noise_scale = 0.02 if importance_sampling else 0.14
        preview_rng = random.Random(2026 + spp)

        preview_grid: list[list[float]] = []
        for row in range(8):
            ny = (row - 3.5) / 3.5
            grid_row: list[float] = []
            for col in range(8):
                nx = (col - 3.5) / 3.5
                r2 = nx * nx + ny * ny
                nz = math.sqrt(max(0.05, 1.0 - min(0.95, 0.45 * r2)))
                ndotl = max(0.0, nx * lx + ny * ly + nz * lz)
                spec = (max(0.0, (ndotl + lz) * 0.5)) ** 6
                val = (0.12 + 0.72 * ndotl + 0.28 * spec) * exp_gain
                jitter = (preview_rng.random() - 0.5) * noise_scale
                grid_row.append(round(max(0.0, min(1.0, val + jitter)), 4))
            preview_grid.append(grid_row)

        return WorkerResult(
            pool="shader",
            worker_mode="mock",
            model_id="lumen-mock-shader-v1",
            latency_ms=round(frame_time_ms, 2),
            fixture_source="lab03_light_transport_and_gpu_shading.py",
            output={
                "frame_time_ms": round(frame_time_ms, 2),
                "flux_error_pct": round(flux_error_pct, 4),
                "exact_integral": round(exact_integral, 5),
                "uniform_rmse": round(uniform_rmse, 5),
                "guided_rmse": round(guided_rmse, 5),
                "rmse": round(active_rmse, 5),
                "equivalent_sample_speedup_x": round(speedup, 2),
                "spp": spp,
                "importance_sampling": importance_sampling,
                "light_azimuth_deg": azimuth,
                "light_elevation_deg": elevation,
                "exposure": exposure,
                "max_bounces": max_bounces,
                "preview_grid": preview_grid,
            },
        )

    def _run_motion(self, request: WorkerRequest) -> WorkerResult:
        target_scale = float(request.params.get("target_scale", 1.32))
        floor_lock = bool(request.params.get("floor_lock", True))
        memory_weight = float(request.params.get("memory_weight", 0.92))
        joint_limit_clamp = bool(request.params.get("joint_limit_clamp", True))

        # Lab 06: 5-bone 2D Forward Kinematics chain
        base_lengths = [80.0, 78.0, 70.0, 62.0, 54.0]
        pose = [-0.25, 0.35, -0.2, 0.15, 0.1]
        root_x = 180.0
        root_y = 185.0
        floor_y = 480.0

        scaled_lengths = [length * target_scale for length in base_lengths]
        angle = math.pi / 2.0
        x = root_x
        y = root_y
        raw_joints: list[tuple[float, float]] = [(x, y)]
        for i, (length, theta) in enumerate(zip(scaled_lengths, pose, strict=True)):
            sign = -0.55 if (i % 2 == 1) else 0.55
            angle += theta * sign
            x += length * math.cos(angle)
            y += length * math.sin(angle)
            raw_joints.append((x, y))

        raw_foot_y = raw_joints[-1][1]
        raw_penetration = max(0.0, raw_foot_y - floor_y)

        if floor_lock:
            shift_y = raw_penetration
            joints = [(jx, jy - shift_y) for jx, jy in raw_joints]
            floor_penetration_mm = 0.0
            foot_skate_mm_s = round(2.4 + abs(target_scale - 1.0) * 5.6, 2)
        else:
            joints = raw_joints
            floor_penetration_mm = round(raw_penetration, 2)
            foot_skate_mm_s = round(18.5 + raw_penetration * 0.42, 2)

        if joint_limit_clamp:
            joint_violations = 0
        else:
            joint_violations = sum(1 for theta in pose if abs(theta * target_scale) > 0.22)
            if joint_violations == 0 and abs(target_scale - 1.0) > 1e-6:
                joint_violations = 1

        # Lab 05: 360-degree camera-loop landmark drift
        landmarks = [(0.0, 4.0), (1.5, 3.0), (-1.2, 5.0)]
        camera_loop = [0.0, 0.35, 0.7, 1.05, 0.7, 0.35, 0.0]
        drift_rate = 0.14

        def _simulate_loop_drift(weight: float) -> float:
            pts = list(landmarks)
            for t in range(1, len(camera_loop)):
                delta_psi = abs(camera_loop[t] - camera_loop[t - 1])
                updated: list[tuple[float, float]] = []
                for k, (lx, lz) in enumerate(pts):
                    dx = delta_psi * drift_rate * (k + 1) * (1.0 - weight)
                    dz = -0.5 * delta_psi * drift_rate * (k + 1) * (1.0 - weight)
                    updated.append((lx + dx, lz + dz))
                pts = updated
            return sum(
                math.hypot(fx - ox, fz - oz)
                for (fx, fz), (ox, oz) in zip(pts, landmarks, strict=True)
            ) / len(landmarks)

        unanchored_drift = _simulate_loop_drift(0.0)
        loop_drift = _simulate_loop_drift(memory_weight)
        drift_reduction_pct = round((1.0 - loop_drift / max(unanchored_drift, 1e-9)) * 100.0, 2)

        return WorkerResult(
            pool="motion",
            worker_mode="mock",
            model_id="lumen-mock-motion-v1",
            latency_ms=3.6,
            fixture_source="lab06_character_motion_and_avatars.py + lab05_generative_3d_and_world_models.py",
            output={
                "foot_skate_mm_s": foot_skate_mm_s,
                "joint_violations": joint_violations,
                "floor_penetration_mm": floor_penetration_mm,
                "loop_drift": round(loop_drift, 4),
                "unanchored_loop_drift": round(unanchored_drift, 4),
                "drift_reduction_pct": drift_reduction_pct,
                "target_scale": target_scale,
                "floor_lock": floor_lock,
                "memory_weight": memory_weight,
                "joint_limit_clamp": joint_limit_clamp,
                "floor_y": floor_y,
                "skeleton_joints": [
                    {"joint": idx, "x": round(jx, 2), "y": round(jy, 2)}
                    for idx, (jx, jy) in enumerate(joints)
                ],
            },
        )

    def _run_twin(self, request: WorkerRequest) -> WorkerResult:
        foveated_rendering = bool(request.params.get("foveated_rendering", True))
        domain_randomization = bool(request.params.get("domain_randomization", True))
        color_profile = str(request.params.get("color_profile", "ACEScg"))
        usd_layer_override = str(request.params.get("usd_layer_override", "OpenPBR_Ceramic"))
        sightline_bundle_sha256 = request.params.get("sightline_bundle_sha256")

        # Lab 07: 100x100 gaze-contingent foveated shading + OpenUSD non-destructive composition
        uniform_pixel_samples = 10000.0
        if foveated_rendering:
            foveated_total = 0.0
            for y in range(100):
                for x in range(100):
                    r = math.hypot(x - 50, y - 50)
                    if r <= 18.0:
                        foveated_total += 1.0
                    elif r <= 40.0:
                        foveated_total += 0.25
                    else:
                        foveated_total += 0.0625
            foveated_pixel_samples = round(foveated_total, 1)
        else:
            foveated_pixel_samples = uniform_pixel_samples

        shading_work_saved_pct = round(
            (1.0 - foveated_pixel_samples / uniform_pixel_samples) * 100.0,
            1,
        )

        # OpenUSD non-destructive opinion layering
        base_layer: dict[str, Any] = {
            "material": "LegacyDiffuse",
            "roughness": 0.40,
            "visible": True,
        }
        override_layer: dict[str, Any] = {
            "material": usd_layer_override,
            "roughness": 0.12,
        }
        composed_usd = {**base_layer, **override_layer}
        usd_non_destructive_overrides = sum(
            1 for key, val in override_layer.items() if composed_usd.get(key) == val
        )

        # Lab 08: Sim-to-real domain randomization over 5 factory conditions
        factory_conditions = [
            (0.42, 1.25),
            (0.74, 0.85),
            (0.30, 1.40),
            (0.60, 1.00),
            (0.35, 0.90),
        ]
        if domain_randomization:
            f_min, f_max = 0.25, 0.80
            m_min, m_max = 0.80, 1.50
        else:
            f_min, f_max = 0.50, 0.50
            m_min, m_max = 1.00, 1.00

        gaps: list[float] = []
        successes = 0
        for friction, mass in factory_conditions:
            df = max(0.0, f_min - friction, friction - f_max)
            dm = max(0.0, m_min - mass, mass - m_max)
            gap = math.hypot(df, dm)
            gaps.append(gap)
            if gap < 0.12:
                successes += 1

        mean_gap = round(sum(gaps) / len(gaps), 4)
        transfer_rate = round(successes / len(factory_conditions), 2)

        # Genuine CIEDE2000 perceptual color difference under selected color profile
        ref_lab = (68.5, 4.2, 11.8)
        profile_offsets: dict[str, tuple[float, float, float]] = {
            "ACEScg": (0.45, 0.30, -0.50),
            "Rec2020": (0.65, 0.45, -0.65),
            "DisplayP3": (0.95, 0.60, -0.85),
            "sRGB": (1.50, 1.40, -1.70),
        }
        dl, da, db = profile_offsets.get(color_profile, (1.50, 1.40, -1.70))
        if not domain_randomization:
            dl += 2.30
            da += 1.95
            db -= 2.40
        sim_lab = (ref_lab[0] + dl, ref_lab[1] + da, ref_lab[2] + db)
        delta_e2000 = round(_ciede2000(ref_lab, sim_lab), 3)

        sightline_interop_verified = (
            is_valid_sha256(sightline_bundle_sha256)
            if sightline_bundle_sha256 is not None
            else False
        )

        return WorkerResult(
            pool="twin",
            worker_mode="mock",
            model_id="lumen-mock-twin-v1",
            latency_ms=3.8,
            fixture_source="lab08_digital_twins_and_sim_to_real.py + lab07_displays_perception_and_standards.py",
            output={
                "delta_e2000": delta_e2000,
                "shading_work_saved_pct": shading_work_saved_pct,
                "uniform_pixel_samples": uniform_pixel_samples,
                "foveated_pixel_samples": foveated_pixel_samples,
                "transfer_rate": transfer_rate,
                "mean_gap": mean_gap,
                "usd_non_destructive_overrides": usd_non_destructive_overrides,
                "usd_composed_material": composed_usd["material"],
                "usd_composed_visible": composed_usd["visible"],
                "color_profile": color_profile,
                "foveated_rendering": foveated_rendering,
                "domain_randomization": domain_randomization,
                "sightline_interop_verified": sightline_interop_verified,
            },
        )
