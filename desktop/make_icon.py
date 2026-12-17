#!/usr/bin/env python3
"""Cut the app icon out of the README banner: the pixel-art city on its navy window.

    uv run --with pillow desktop/make_icon.py     # writes desktop/icon.ico and desktop/icon.png
"""
from pathlib import Path

from PIL import Image, ImageDraw

here = Path(__file__).resolve().parent
banner = Image.open(here.parent / ".github" / "banner.png").convert("RGBA")

city = banner.crop((100, 118, 550, 362))          # the isometric block, without the window's title bar
size = 512
navy = banner.getpixel((70, 200))
icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
mask = Image.new("L", (size, size), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=88, fill=255)
icon.paste(Image.new("RGBA", (size, size), navy), (0, 0), mask)

scale = (size - 24) / city.width
art = city.resize((round(city.width * scale), round(city.height * scale)), Image.NEAREST)
icon.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2 + 6))
icon.putalpha(mask)

icon.save(here / "icon.png")
icon.save(here / "icon.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
print("wrote", here / "icon.ico", here / "icon.png")
