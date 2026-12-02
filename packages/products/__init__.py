"""Five North-Star Lumen Graphics OS product pipelines and offline SIGGRAPH 2026 research traceability."""

from packages.products.contact.pipeline import run_contact_pipeline
from packages.products.motion.pipeline import run_motion_pipeline
from packages.products.research_trace import (
    PINNED_RESEARCH_TRACES,
    PRODUCT_SIGGRAPH_TRACES,
    get_research_trace,
)
from packages.products.shader.pipeline import run_shader_pipeline
from packages.products.surface.pipeline import run_surface_pipeline
from packages.products.twin.pipeline import run_twin_pipeline

__all__ = [
    "PINNED_RESEARCH_TRACES",
    "PRODUCT_SIGGRAPH_TRACES",
    "get_research_trace",
    "run_contact_pipeline",
    "run_motion_pipeline",
    "run_shader_pipeline",
    "run_surface_pipeline",
    "run_twin_pipeline",
]
