"""Draws icon.png, the plugin's logo: a chat bubble with a sparkle, for
"your AI agent". Deliberately not muse.ai's own logo or mascot, since the
plugin is unofficial. Drawn at 4x and scaled down for smooth edges.

    python3 scripts/icon.py      (needs Pillow)
"""
from PIL import Image, ImageDraw

SIZE, SCALE = 512, 4
S = SIZE * SCALE
TOP, BOTTOM = (99, 102, 241), (168, 85, 247)  # indigo to violet


def gradient():
    img = Image.new("RGB", (S, S))
    px = img.load()
    for y in range(S):
        t = y / (S - 1)
        row = tuple(round(a + (b - a) * t) for a, b in zip(TOP, BOTTOM))
        for x in range(S):
            px[x, y] = row
    return img


def sparkle(draw, cx, cy, r, fill):
    # A four-pointed star: long points on the axes, a narrow waist.
    w = r * 0.28
    pts = [(cx, cy - r), (cx + w, cy - w), (cx + r, cy), (cx + w, cy + w),
           (cx, cy + r), (cx - w, cy + w), (cx - r, cy), (cx - w, cy - w)]
    draw.polygon(pts, fill=fill)


def main():
    u = S / 512
    img = gradient()
    # Rounded-square tile: the corners outside it go white so the logo
    # reads on any background (the app masks its own shape).
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=112 * u, fill=255)
    tile = Image.new("RGB", (S, S), (255, 255, 255))
    tile.paste(img, mask=mask)

    d = ImageDraw.Draw(tile)
    white = (255, 255, 255)
    # Chat bubble with a tail at the lower left.
    d.rounded_rectangle([96 * u, 112 * u, 416 * u, 352 * u], radius=72 * u, fill=white)
    d.polygon([(150 * u, 330 * u), (128 * u, 420 * u), (230 * u, 346 * u)], fill=white)
    # Sparkles inside the bubble, in the tile's colours.
    sparkle(d, 256 * u, 232 * u, 78 * u, (124, 92, 245))
    sparkle(d, 340 * u, 170 * u, 30 * u, (150, 90, 246))
    sparkle(d, 176 * u, 292 * u, 22 * u, (110, 98, 243))

    tile.resize((SIZE, SIZE), Image.LANCZOS).save("icon.png", optimize=True)


if __name__ == "__main__":
    main()
