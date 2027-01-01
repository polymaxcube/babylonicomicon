"""
Babylonicomicon — Pro 2D/2.5D Character Sprite Sheet Extractor & Baseline-Locked Atlas Packer.

Converts a raw chroma-key green (#00FF00) 4x4 character sprite sheet into a game-ready,
zero-halo, ground-baseline-locked, torso-centered RGBA PNG atlas + dark-background QA sheet.

Usage (Python 3 with numpy; supports Pillow if installed or raw RGBA buffer fallback):
  python scripts/process-spritesheet.py --input raw.png --output public/textures/hero.png --qa qa_grid.png
"""
import argparse
import os
import struct
import zlib
import numpy as np


def write_png_rgba(path: str, rgba: np.ndarray) -> None:
    h, w, c = rgba.shape
    assert c == 4 and rgba.dtype == np.uint8

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    for y in range(h):
        row = rgba[y]
        raw.append(1)  # PNG Sub filter
        prev = np.zeros((1, 4), dtype=np.int16)
        cur = row.astype(np.int16)
        shifted = np.vstack([prev, cur[:-1]])
        diff = ((cur - shifted) & 0xFF).astype(np.uint8)
        raw.extend(diff.tobytes())

    compressed = zlib.compress(bytes(raw), level=9)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)


def load_rgba(input_path: str, raw_size: tuple[int, int] | None) -> np.ndarray:
    if raw_size is not None:
        w, h = raw_size
        return np.frombuffer(open(input_path, "rb").read(), dtype=np.uint8).reshape((h, w, 4)).copy()
    from PIL import Image  # optional when passing JPG/PNG directly
    return np.array(Image.open(input_path).convert("RGBA"))


def remove_chroma_green_and_despill(rgba: np.ndarray) -> np.ndarray:
    r = rgba[:, :, 0].astype(np.float32)
    g = rgba[:, :, 1].astype(np.float32)
    b = rgba[:, :, 2].astype(np.float32)

    max_rb = np.maximum(r, b)
    greenness = g - max_rb

    chroma_candidate = g > 95.0
    alpha = np.where(chroma_candidate, np.clip((68.0 - greenness) / (68.0 - 22.0), 0.0, 1.0), 1.0)
    alpha[(greenness > 56.0) & (g > 105.0)] = 0.0
    alpha = np.where(alpha < 0.28, 0.0, alpha)
    alpha = np.where(alpha > 0.86, 1.0, alpha)

    near_bg = alpha <= 0.0
    for _ in range(2):
        p = np.pad(near_bg, 1, mode="constant", constant_values=True)
        near_bg = (
            p[1:-1, 1:-1]
            | p[:-2, 1:-1]
            | p[2:, 1:-1]
            | p[1:-1, :-2]
            | p[1:-1, 2:]
            | p[:-2, :-2]
            | p[:-2, 2:]
            | p[2:, :-2]
            | p[2:, 2:]
        )

    out = rgba.copy().astype(np.float32)
    despill = near_bg | (greenness > 10.0)
    new_g = np.where(despill, np.minimum(g, max_rb), g)
    out[:, :, 1] = new_g

    fringe = near_bg & (alpha > 0.0) & (greenness > 8.0) & (alpha < 0.99)
    out[:, :, 0] = np.where(fringe, r * 0.84, out[:, :, 0])
    out[:, :, 1] = np.where(fringe, new_g * 0.84, out[:, :, 1])
    out[:, :, 2] = np.where(fringe, b * 0.90, out[:, :, 2])
    out[:, :, 3] = np.clip(alpha * 255.0, 0.0, 255.0)

    zero_a = out[:, :, 3] == 0
    out[zero_a, :3] = 0
    return out.astype(np.uint8)


def find_connected_components(mask: np.ndarray, dilate_px: int = 3, min_area: int = 1200):
    m = mask.copy()
    for _ in range(dilate_px):
        p = np.pad(m, 1, mode="constant", constant_values=False)
        m = p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]

    h, w = m.shape
    visited = np.zeros((h, w), dtype=bool)
    boxes = []
    ys, xs = np.where(m)
    for y0, x0 in zip(ys, xs):
        if visited[y0, x0]:
            continue
        stack = [(int(y0), int(x0))]
        visited[y0, x0] = True
        min_x = max_x = int(x0)
        min_y = max_y = int(y0)
        area = 0
        while stack:
            cy, cx = stack.pop()
            area += 1
            min_x, max_x = min(min_x, cx), max(max_x, cx)
            min_y, max_y = min(min_y, cy), max(max_y, cy)
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    stack.append((ny, nx))
        if area >= min_area:
            boxes.append((min_x, min_y, max_x + 1, max_y + 1))
    return boxes


def tighten_box(alpha: np.ndarray, box):
    x0, y0, x1, y1 = box
    ys, xs = np.where(alpha[y0:y1, x0:x1] > 16)
    if len(xs) == 0:
        return box
    return (x0 + int(xs.min()), y0 + int(ys.min()), x0 + int(xs.max()) + 1, y0 + int(ys.max()) + 1)


def resize_premult_bilinear(src: np.ndarray, new_w: int, new_h: int) -> np.ndarray:
    sh, sw = src.shape[:2]
    if sw == new_w and sh == new_h:
        return src.copy()
    f = src.astype(np.float32)
    a = f[:, :, 3:4] / 255.0
    pm = np.concatenate([f[:, :, :3] * a, f[:, :, 3:4]], axis=2)

    ys = np.clip((np.arange(new_h, dtype=np.float32) + 0.5) * (sh / new_h) - 0.5, 0.0, sh - 1.0)
    xs = np.clip((np.arange(new_w, dtype=np.float32) + 0.5) * (sw / new_w) - 0.5, 0.0, sw - 1.0)
    y0, x0 = np.floor(ys).astype(np.int32), np.floor(xs).astype(np.int32)
    y1, x1 = np.minimum(y0 + 1, sh - 1), np.minimum(x0 + 1, sw - 1)
    wy, wx = (ys - y0)[:, None, None], (xs - x0)[None, :, None]

    interp = (pm[y0][:, x0] * (1.0 - wx) + pm[y0][:, x1] * wx) * (1.0 - wy) + (
        pm[y1][:, x0] * (1.0 - wx) + pm[y1][:, x1] * wx
    ) * wy
    out_a = interp[:, :, 3:4]
    safe_a = np.where(out_a > 1e-3, out_a / 255.0, 1.0)
    rgb = np.where(out_a > 24.0, np.clip(interp[:, :, :3] / safe_a, 0.0, 255.0), 0.0)
    final_a = np.where(out_a > 24.0, np.clip(out_a, 0.0, 255.0), 0.0)
    return np.concatenate([rgb, final_a], axis=2).astype(np.uint8)


def torso_center_x(crop_alpha: np.ndarray) -> float:
    h, w = crop_alpha.shape
    y_a, y_b = int(h * 0.25), max(int(h * 0.25) + 1, int(h * 0.68))
    _, xs = np.where(crop_alpha[y_a:y_b, :] > 64)
    return float(np.median(xs)) if len(xs) > 0 else w * 0.5


def main() -> None:
    parser = argparse.ArgumentParser(description="Chroma-despill & baseline-align a character sprite sheet.")
    parser.add_argument("--input", required=True, help="Raw chroma-green sheet (PNG/JPG, or raw RGBA with --raw-size)")
    parser.add_argument("--output", required=True, help="Output aligned transparent RGBA PNG atlas")
    parser.add_argument("--qa", default="", help="Optional dark-background QA contact sheet PNG")
    parser.add_argument("--cols", type=int, default=4)
    parser.add_argument("--rows", type=int, default=4)
    parser.add_argument("--cell", type=int, default=256)
    parser.add_argument("--pad-bottom", type=int, default=10)
    parser.add_argument("--airborne-row", type=int, default=2, help="Row index centered mid-air (-1 to disable)")
    parser.add_argument("--raw-size", nargs=2, type=int, default=None, metavar=("W", "H"))
    args = parser.parse_args()

    arr = load_rgba(args.input, tuple(args.raw_size) if args.raw_size else None)
    clean = remove_chroma_green_and_despill(arr)
    boxes = find_connected_components(clean[:, :, 3] > 32)
    expected = args.cols * args.rows
    if len(boxes) != expected:
        raise RuntimeError(f"Expected {expected} sprite frames, found {len(boxes)}")

    tight = [tighten_box(clean[:, :, 3], b) for b in boxes]
    tight.sort(key=lambda b: (b[1] + b[3]) * 0.5)

    crops = []
    max_w = max_h = 0
    for r in range(args.rows):
        row = sorted(tight[r * args.cols : (r + 1) * args.cols], key=lambda b: (b[0] + b[2]) * 0.5)
        row_crops = []
        for x0, y0, x1, y1 in row:
            c = clean[y0:y1, x0:x1].copy()
            max_h, max_w = max(max_h, c.shape[0]), max(max_w, c.shape[1])
            row_crops.append(c)
        crops.append(row_crops)

    pad_side = 12
    pad_top = 12
    scale = min(1.0, (args.cell - 2 * pad_side) / max_w, (args.cell - pad_top - args.pad_bottom) / max_h)
    baseline_y = args.cell - args.pad_bottom
    idle_mid_y = baseline_y - int(round(crops[0][0].shape[0] * scale)) * 0.5

    atlas = np.zeros((args.cell * args.rows, args.cell * args.cols, 4), dtype=np.uint8)
    for r in range(args.rows):
        for c in range(args.cols):
            crop = crops[r][c]
            nw, nh = max(1, int(round(crop.shape[1] * scale))), max(1, int(round(crop.shape[0] * scale)))
            resized = resize_premult_bilinear(crop, nw, nh)
            tx = torso_center_x(resized[:, :, 3])
            px = max(pad_side // 2, min(args.cell - nw - pad_side // 2, int(round(args.cell * 0.5 - tx))))
            if r == args.airborne_row:
                py = max(pad_top // 2, min(baseline_y - nh, int(round(idle_mid_y - nh * 0.5 - 6))))
            else:
                py = baseline_y - nh
            atlas[r * args.cell + py : r * args.cell + py + nh, c * args.cell + px : c * args.cell + px + nw] = resized

    write_png_rgba(args.output, atlas)
    print(f"[OK] Packed {args.cols}x{args.rows} atlas -> {args.output} ({args.cell*args.cols}x{args.cell*args.rows})")

    if args.qa:
        qa = np.full((args.cell * args.rows, args.cell * args.cols, 4), [22, 26, 38, 255], dtype=np.uint8)
        for r in range(args.rows):
            for c in range(args.cols):
                x0, y0 = c * args.cell, r * args.cell
                qa[y0 + baseline_y : y0 + args.cell - 2, x0 + 8 : x0 + args.cell - 8] = [42, 74, 66, 255]
                qa[y0 : y0 + args.cell, x0 + args.cell // 2] = [70, 140, 255, 255]
                qa[y0 + baseline_y : y0 + baseline_y + 2, x0 : x0 + args.cell] = [255, 80, 80, 255]
        sa = atlas[:, :, 3:4].astype(np.float32) / 255.0
        qa[:, :, :3] = np.clip(atlas[:, :, :3] * sa + qa[:, :, :3] * (1.0 - sa), 0, 255).astype(np.uint8)
        write_png_rgba(args.qa, qa)
        print(f"[OK] Saved QA contact sheet -> {args.qa}")


if __name__ == "__main__":
    main()
