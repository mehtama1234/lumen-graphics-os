"""Worker interfaces, Zero-GPU MockGraphicsWorker, GPU seam, and environment factory."""

from packages.workers.base import GraphicsWorker, WorkerRequest, WorkerResult
from packages.workers.factory import create_worker, get_worker_mode
from packages.workers.gpu_worker import GPU_BACKEND_MAP, GpuGraphicsWorker
from packages.workers.mock_worker import MockGraphicsWorker

__all__ = [
    "GPU_BACKEND_MAP",
    "GpuGraphicsWorker",
    "GraphicsWorker",
    "MockGraphicsWorker",
    "WorkerRequest",
    "WorkerResult",
    "create_worker",
    "get_worker_mode",
]
