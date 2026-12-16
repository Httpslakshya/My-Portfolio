"""
Generate crisp 2D textures (desk mat, Cosmo LD badge, vinyl label, wood grain,
floor planks, and stylized comic/anime posters) into scripts/blender/generated_textures/.
Runs inside Blender's Python 3.13 + NumPy.
"""

import os
import math
import numpy as np
import bpy


def _save_rgba(name: str, rgba: np.ndarray, out_dir: str) -> str:
    """Save an (H, W, 4) float32 [0..1] RGBA array as a PNG via Blender Image."""
    h, w, _ = rgba.shape
    path = os.path.join(out_dir, name)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=True)
    # Blender expects bottom-to-top flattened RGBA float32
    flipped = np.flipud(rgba).astype(np.float32)
    img.pixels.foreach_set(flipped.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return path


def _draw_rect(buf: np.ndarray, x0: int, y0: int, x1: int, y1: int, color):
    h, w, _ = buf.shape
    xa, xb = max(0, min(x0, x1)), min(w, max(x0, x1))
    ya, yb = max(0, min(y0, y1)), min(h, max(y0, y1))
    buf[ya:yb, xa:xb] = color


def _draw_circle(buf: np.ndarray, cx: float, cy: float, r: float, color, thickness: float = 0.0):
    h, w, _ = buf.shape
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    if thickness <= 0:
        mask = dist <= r
    else:
        mask = (dist >= r - thickness * 0.5) & (dist <= r + thickness * 0.5)
    buf[mask] = color


def _draw_line(buf: np.ndarray, x0: float, y0: float, x1: float, y1: float, color, width: float = 2.0):
    h, w, _ = buf.shape
    steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 1.5) + 1
    xs = np.linspace(x0, x1, steps)
    ys = np.linspace(y0, y1, steps)
    r = max(1, int(math.ceil(width * 0.5)))
    for x, y in zip(xs, ys):
        xi, yi = int(round(x)), int(round(y))
        xa, xb = max(0, xi - r), min(w, xi + r + 1)
        ya, yb = max(0, yi - r), min(h, yi + r + 1)
        buf[ya:yb, xa:xb] = color


def make_desk_mat(out_dir: str) -> str:
    w, h = 1024, 512
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = [0.075, 0.09, 0.125, 1.0]

    # Subtle dot/line blueprint grid
    grid_col = [0.13, 0.22, 0.28, 1.0]
    for x in range(32, w, 64):
        _draw_rect(buf, x, 24, x + 1, h - 24, grid_col)
    for y in range(32, h, 64):
        _draw_rect(buf, 24, y, w - 24, y + 1, grid_col)

    # Border frame in cyan + phosphor accents
    cyan = [0.22, 0.88, 0.96, 1.0]
    phos = [0.77, 0.98, 0.42, 1.0]
    mag = [0.92, 0.22, 0.78, 1.0]
    _draw_rect(buf, 18, 18, w - 18, 22, cyan)
    _draw_rect(buf, 18, h - 22, w - 18, h - 18, cyan)
    _draw_rect(buf, 18, 18, 22, h - 18, cyan)
    _draw_rect(buf, w - 22, 18, w - 18, h - 18, cyan)

    # Geometric perspective lines (inspired by reference desk mat)
    cx, cy = w * 0.5, h * 0.52
    for angle_deg in range(-65, 70, 15):
        rad = math.radians(angle_deg)
        _draw_line(
            buf,
            cx,
            h - 24,
            cx + math.sin(rad) * 520,
            h - 24 - math.cos(rad) * 440,
            [0.16, 0.34, 0.42, 1.0],
            1.5,
        )

    # Center target circle & crosshair
    _draw_circle(buf, cx, cy, 110, [0.18, 0.48, 0.56, 1.0], thickness=2.0)
    _draw_circle(buf, cx, cy, 62, phos, thickness=2.0)

    # Tech corner blocks
    _draw_rect(buf, 42, 42, 130, 54, phos)
    _draw_rect(buf, 42, 62, 95, 68, [0.55, 0.65, 0.72, 1.0])
    _draw_rect(buf, w - 140, h - 62, w - 42, h - 46, mag)
    _draw_rect(buf, w - 110, 44, w - 42, 52, cyan)

    return _save_rgba("desk_mat_tex.png", buf, out_dir)


def make_cosmo_chest(out_dir: str) -> str:
    w, h = 512, 512
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = [0.02, 0.03, 0.025, 1.0]

    glow = [0.77, 0.98, 0.42, 1.0]
    core = [0.92, 1.0, 0.72, 1.0]

    # Outer bezel line
    _draw_rect(buf, 28, 28, w - 28, 42, [0.22, 0.42, 0.16, 1.0])
    _draw_rect(buf, 28, h - 42, w - 28, h - 28, [0.22, 0.42, 0.16, 1.0])
    _draw_rect(buf, 28, 28, 42, h - 28, [0.22, 0.42, 0.16, 1.0])
    _draw_rect(buf, w - 42, 28, w - 28, h - 28, [0.22, 0.42, 0.16, 1.0])

    # Crisp blocky "L" on left half
    _draw_rect(buf, 86, 120, 136, 392, glow)
    _draw_rect(buf, 86, 342, 232, 392, glow)
    _draw_rect(buf, 98, 132, 124, 380, core)
    _draw_rect(buf, 98, 354, 220, 380, core)

    # Crisp blocky "D" on right half
    _draw_rect(buf, 276, 120, 326, 392, glow)
    _draw_rect(buf, 276, 120, 398, 170, glow)
    _draw_rect(buf, 276, 342, 398, 392, glow)
    _draw_rect(buf, 378, 152, 428, 360, glow)
    _draw_rect(buf, 288, 132, 314, 380, core)
    _draw_rect(buf, 288, 132, 388, 158, core)
    _draw_rect(buf, 288, 354, 388, 380, core)
    _draw_rect(buf, 390, 162, 416, 350, core)

    return _save_rgba("cosmo_chest_tex.png", buf, out_dir)


def make_gramophone_label(out_dir: str) -> str:
    w, h = 512, 512
    buf = np.zeros((h, w, 4), dtype=np.float32)
    buf[:, :] = [0.04, 0.04, 0.045, 1.0]

    cx, cy = 256.0, 256.0
    yy, xx = np.ogrid[:h, :w]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)

    # Vinyl subtle groove rings
    for r in range(110, 250, 4):
        ring = (dist >= r - 0.8) & (dist <= r + 0.8)
        shade = 0.07 + 0.02 * math.sin(r * 0.6)
        buf[ring] = [shade, shade, shade + 0.01, 1.0]

    # Crimson & gold center label
    buf[dist <= 95] = [0.68, 0.11, 0.10, 1.0]
    _draw_circle(buf, cx, cy, 92, [0.85, 0.66, 0.25, 1.0], thickness=3.0)
    _draw_circle(buf, cx, cy, 78, [0.85, 0.66, 0.25, 1.0], thickness=1.5)
    _draw_circle(buf, cx, cy, 26, [0.85, 0.66, 0.25, 1.0], thickness=2.0)
    # Spindle hole
    buf[dist <= 10] = [0.02, 0.02, 0.02, 1.0]

    return _save_rgba("gramophone_label_tex.png", buf, out_dir)


def make_wood_walnut(out_dir: str) -> str:
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = xx / w
    ny = yy / h

    # Multi-frequency wood grain streaks
    grain = (
        0.55 * np.sin(nx * 48.0 + 1.8 * np.sin(ny * 7.0 + nx * 5.0))
        + 0.30 * np.sin(nx * 125.0 + 2.5 * np.cos(ny * 12.0))
        + 0.15 * np.sin(nx * 290.0 + ny * 19.0)
    )
    grain = (grain + 1.0) * 0.5
    rng = np.random.default_rng(42)
    noise = rng.normal(0.0, 0.025, (h, w)).astype(np.float32)
    val = np.clip(grain * 0.65 + 0.2 + noise, 0.0, 1.0)

    rgba = np.zeros((h, w, 4), dtype=np.float32)
    rgba[..., 0] = 0.055 + val * 0.115  # dark warm walnut R
    rgba[..., 1] = 0.035 + val * 0.072  # G
    rgba[..., 2] = 0.025 + val * 0.048  # B
    rgba[..., 3] = 1.0
    return _save_rgba("wood_walnut_tex.png", rgba, out_dir)


def make_floor_planks(out_dir: str) -> str:
    w, h = 1024, 1024
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rng = np.random.default_rng(108)

    plank_w = 128
    plank_idx = (xx // plank_w).astype(np.int32)
    row_shift = (plank_idx % 2) * 256
    seam_x = (xx % plank_w) < 3
    seam_y = ((yy + row_shift) % 512) < 3

    # Subtle per-plank tint + fine dark grain
    plank_tint = ((plank_idx * 37 + ((yy + row_shift) // 512).astype(np.int32) * 19) % 7) * 0.004
    grain = 0.5 + 0.5 * np.sin((xx * 0.45) + 2.0 * np.sin(yy * 0.03))
    noise = rng.normal(0.0, 0.008, (h, w)).astype(np.float32)

    base = 0.032 + plank_tint + grain * 0.014 + noise
    rgba = np.zeros((h, w, 4), dtype=np.float32)
    rgba[..., 0] = np.clip(base * 0.92, 0.01, 0.2)
    rgba[..., 1] = np.clip(base * 1.02, 0.01, 0.2)
    rgba[..., 2] = np.clip(base * 1.38, 0.015, 0.25)  # cool navy-slate dark tone
    rgba[seam_x | seam_y] = [0.012, 0.015, 0.024, 1.0]
    rgba[..., 3] = 1.0
    return _save_rgba("floor_planks_tex.png", rgba, out_dir)


def make_posters(out_dir: str) -> list[str]:
    """Generate 6 stylized pop-art/anime/comic poster PNGs inspired by the user's wall references."""
    w, h = 384, 512
    paths = []

    def new_poster(bg):
        b = np.zeros((h, w, 4), dtype=np.float32)
        b[:, :] = bg
        # Dark outer frame border + crisp cream mat
        _draw_rect(b, 0, 0, w, 14, [0.04, 0.04, 0.05, 1.0])
        _draw_rect(b, 0, h - 14, w, h, [0.04, 0.04, 0.05, 1.0])
        _draw_rect(b, 0, 0, 14, h, [0.04, 0.04, 0.05, 1.0])
        _draw_rect(b, w - 14, 0, w, h, [0.04, 0.04, 0.05, 1.0])
        _draw_rect(b, 14, 14, w - 14, 34, [0.85, 0.84, 0.80, 1.0])
        _draw_rect(b, 14, h - 34, w - 14, h - 14, [0.85, 0.84, 0.80, 1.0])
        _draw_rect(b, 14, 14, 34, h - 14, [0.85, 0.84, 0.80, 1.0])
        _draw_rect(b, w - 34, 14, w - 14, h - 14, [0.85, 0.84, 0.80, 1.0])
        return b

    # 1. Crimson Moon / Shinobi silhouette (inspired by Itachi poster)
    p1 = new_poster([0.78, 0.11, 0.10, 1.0])
    _draw_circle(p1, w * 0.5, h * 0.36, 95, [0.96, 0.94, 0.90, 1.0])
    _draw_rect(p1, 145, 220, 240, 478, [0.08, 0.08, 0.11, 1.0])
    _draw_circle(p1, 192, 195, 36, [0.08, 0.08, 0.11, 1.0])
    _draw_line(p1, 90, 478, 125, 160, [0.05, 0.05, 0.07, 1.0], 4.0)
    _draw_line(p1, 95, 220, 160, 220, [0.05, 0.05, 0.07, 1.0], 3.0)
    paths.append(_save_rgba("poster_0.png", p1, out_dir))

    # 2. Crimson & Gold Duo (inspired by Deadpool & Wolverine)
    p2 = new_poster([0.12, 0.06, 0.07, 1.0])
    _draw_circle(p2, w * 0.5, h * 0.33, 72, [0.78, 0.12, 0.12, 1.0])
    _draw_circle(p2, w * 0.5, h * 0.62, 66, [0.92, 0.72, 0.14, 1.0])
    _draw_line(p2, 95, 95, 290, 320, [0.75, 0.78, 0.82, 1.0], 6.0)
    _draw_line(p2, 290, 95, 95, 320, [0.75, 0.78, 0.82, 1.0], 6.0)
    _draw_rect(p2, 64, 418, w - 64, 454, [0.82, 0.14, 0.14, 1.0])
    paths.append(_save_rgba("poster_1.png", p2, out_dir))

    # 3. Cosmic Portal Sorcerer (inspired by Dr. Strange)
    p3 = new_poster([0.07, 0.11, 0.24, 1.0])
    _draw_circle(p3, w * 0.5, h * 0.50, 122, [0.96, 0.54, 0.12, 1.0], thickness=8.0)
    _draw_circle(p3, w * 0.5, h * 0.50, 96, [0.98, 0.78, 0.28, 1.0], thickness=4.0)
    _draw_rect(p3, 160, 210, 224, 370, [0.16, 0.28, 0.62, 1.0])
    _draw_rect(p3, 145, 200, 240, 250, [0.75, 0.12, 0.14, 1.0])
    paths.append(_save_rgba("poster_2.png", p3, out_dir))

    # 4. Crescent Silver Knight (inspired by Moon Knight)
    p4 = new_poster([0.08, 0.09, 0.14, 1.0])
    _draw_circle(p4, w * 0.5, h * 0.44, 110, [0.92, 0.92, 0.95, 1.0])
    _draw_circle(p4, w * 0.57, h * 0.41, 88, [0.08, 0.09, 0.14, 1.0])
    _draw_rect(p4, 72, 62, w - 72, 108, [0.92, 0.76, 0.18, 1.0])
    paths.append(_save_rgba("poster_3.png", p4, out_dir))

    # 5. Pink Guard Geometric Triad (inspired by Squid Game)
    p5 = new_poster([0.14, 0.34, 0.32, 1.0])
    _draw_circle(p5, w * 0.5, h * 0.35, 58, [0.85, 0.22, 0.44, 1.0])
    _draw_circle(p5, w * 0.34, h * 0.56, 48, [0.85, 0.22, 0.44, 1.0])
    _draw_circle(p5, w * 0.66, h * 0.56, 48, [0.85, 0.22, 0.44, 1.0])
    _draw_rect(p5, int(w * 0.5 - 18), int(h * 0.35 - 18), int(w * 0.5 + 18), int(h * 0.35 + 18), [0.96, 0.96, 0.98, 1.0])
    _draw_circle(p5, w * 0.34, h * 0.56, 18, [0.96, 0.96, 0.98, 1.0], thickness=4.0)
    paths.append(_save_rgba("poster_4.png", p5, out_dir))

    # 6. Ronin Monochrome / Crimson Sun (inspired by Last Ronin / Wanted Star-Lord)
    p6 = new_poster([0.10, 0.10, 0.12, 1.0])
    _draw_circle(p6, w * 0.5, h * 0.35, 86, [0.82, 0.16, 0.14, 1.0])
    _draw_rect(p6, 152, 220, 232, 460, [0.18, 0.18, 0.22, 1.0])
    _draw_rect(p6, 70, 56, w - 70, 102, [0.92, 0.92, 0.92, 1.0])
    paths.append(_save_rgba("poster_5.png", p6, out_dir))

    return paths


def make_bed_tapestry(src_path: str, out_dir: str) -> str:
    """Load the user's celestial sun/moon painting, crop off top UI icons, and save PNG."""
    if not os.path.exists(src_path):
        # Fallback black/white celestial graphic if source missing
        buf = np.zeros((512, 768, 4), dtype=np.float32)
        buf[:, :] = [0.05, 0.05, 0.06, 1.0]
        _draw_circle(buf, 384, 256, 120, [0.92, 0.92, 0.90, 1.0], thickness=6.0)
        return _save_rgba("bed_tapestry_tex.png", buf, out_dir)

    img = bpy.data.images.load(os.path.abspath(src_path), check_existing=True)
    w, h = img.size[0], img.size[1]
    arr = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, 4))
    # Blender pixels are bottom-to-top; trim top 8% (icons) & 2% side margins
    top_end = int(h * 0.915)
    bot_start = int(h * 0.02)
    left_start = int(w * 0.02)
    right_end = int(w * 0.98)
    cropped = arr[bot_start:top_end, left_start:right_end, :]
    # Convert back to top-to-bottom for _save_rgba (which flips vertically)
    top_down = np.flipud(cropped)
    bpy.data.images.remove(img)
    return _save_rgba("bed_tapestry_tex.png", top_down, out_dir)


def generate_all(out_dir: str, tapestry_src: str = "") -> dict:
    os.makedirs(out_dir, exist_ok=True)
    return {
        "desk_mat": make_desk_mat(out_dir),
        "cosmo_chest": make_cosmo_chest(out_dir),
        "gramophone_label": make_gramophone_label(out_dir),
        "wood_walnut": make_wood_walnut(out_dir),
        "floor_planks": make_floor_planks(out_dir),
        "posters": make_posters(out_dir),
        "bed_tapestry": make_bed_tapestry(tapestry_src, out_dir),
    }
