from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "extension" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

def make(size):
    scale = 8
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(s * 0.22)
    # dark blue rounded square
    d.rounded_rectangle((0, 0, s - 1, s - 1), radius=r, fill=(15, 23, 42, 255))
    # gold inner border
    d.rounded_rectangle(
        (int(s * 0.06), int(s * 0.06), s - int(s * 0.06) - 1, s - int(s * 0.06) - 1),
        radius=int(r * 0.8),
        outline=(214, 181, 108, 255),
        width=max(1, int(s * 0.018)),
    )
    # gold check mark
    w = max(2, int(s * 0.085))
    d.line(
        [(int(s * 0.25), int(s * 0.52)), (int(s * 0.43), int(s * 0.70)), (int(s * 0.77), int(s * 0.30))],
        fill=(243, 223, 164, 255),
        width=w,
        joint="curve",
    )
    # small gold diamond / star at top right
    cx, cy, rr = int(s * 0.76), int(s * 0.24), int(s * 0.055)
    d.polygon([(cx, cy - rr), (cx + rr, cy), (cx, cy + rr), (cx - rr, cy)], fill=(214, 181, 108, 255))
    return img.resize((size, size), Image.LANCZOS)

for size in (16, 32, 48, 128):
    make(size).save(OUT / f"icon{size}.png")
    print("wrote", size)
