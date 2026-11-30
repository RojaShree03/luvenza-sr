"""Run a single local inference. Express owns authentication, storage and errors."""
import sys
import warnings
import hashlib
import tempfile
from pathlib import Path

def load_rgb(filename):
    from PIL import Image, ImageOps
    Image.MAX_IMAGE_PIXELS = 16_000_000
    warnings.simplefilter("error", Image.DecompressionBombWarning)
    with Image.open(filename, formats=("JPEG", "PNG", "WEBP")) as image:
        if min(image.size) < 32 or max(image.size) > 8192 or image.width * image.height > Image.MAX_IMAGE_PIXELS:
            raise ValueError("Invalid dimensions")
        if getattr(image, "is_animated", False):
            raise ValueError("Animated images are unsupported")
        image.thumbnail((1536, 1536))
        return ImageOps.exif_transpose(image).convert("RGB")

def run():
    person_path, garment_path, output, weights, category, device = sys.argv[1:]
    if category not in {"tops", "bottoms", "one-pieces"} or device not in {"cpu", "cuda"}:
        return 2
    from PIL import Image
    try:
        person = load_rgb(person_path)
        garment = load_rgb(garment_path)
    except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        return 2
    import torch
    from fashn_vton import TryOnPipeline
    torch.set_num_threads(min(4, torch.get_num_threads()))
    if device == "cuda" and not torch.cuda.is_available():
        device = "cpu"
    # The OS releases this lock if the parent terminates a timed-out worker.
    lock_name = hashlib.sha256(str(Path(weights).resolve()).encode()).hexdigest()[:16]
    lock_path = Path(tempfile.gettempdir()) / f"luvenza-vton-{lock_name}.lock"
    with lock_path.open("a+b") as lock:
        try:
            if sys.platform == "win32":
                import msvcrt
                lock.seek(0)
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return 4
        try:
            with torch.inference_mode():
                pipeline = TryOnPipeline(weights_dir=weights, device=device)
                result = pipeline(person_image=person, garment_image=garment, category=category,
                                  num_samples=1, num_timesteps=4 if device == "cpu" else 20,
                                  garment_photo_type="flat-lay")
                result.images[0].convert("RGB").save(output, "JPEG", quality=88)
        except (torch.OutOfMemoryError, MemoryError):
            return 3
    return 0

if __name__ == "__main__":
    sys.exit(run())
