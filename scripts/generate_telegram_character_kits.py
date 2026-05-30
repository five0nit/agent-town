from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "characters"
OUT = SRC / "telegram-cast"
OUT.mkdir(parents=True, exist_ok=True)

# Exact palette swaps tuned per source sheet to create themed variants that better
# match the Telegram profile avatars already used in the HUD.
VARIANTS = [
    {
        "key": "telegram-cast-superhero",
        "source": "Premade_Character_48x48_09.png",
        "palette": {
            (121, 116, 111): (42, 93, 196),
            (112, 102, 99): (27, 63, 143),
            (70, 70, 94): (165, 39, 48),
            (58, 58, 80): (110, 19, 30),
            (86, 89, 114): (214, 171, 48),
            (120, 125, 147): (244, 211, 74),
            (137, 129, 113): (61, 118, 219),
            (202, 170, 0): (255, 226, 108),
        },
    },
    {
        "key": "telegram-cast-astronaut-cyan",
        "source": "Premade_Character_48x48_05.png",
        "palette": {
            (58, 58, 80): (41, 64, 88),
            (70, 70, 94): (65, 97, 124),
            (83, 86, 98): (201, 225, 239),
            (86, 98, 121): (170, 205, 228),
            (100, 126, 153): (112, 184, 219),
            (128, 94, 142): (214, 235, 244),
            (159, 116, 168): (138, 215, 240),
            (104, 114, 83): (250, 255, 255),
            (93, 96, 67): (214, 233, 241),
        },
    },
    {
        "key": "telegram-cast-wizard",
        "source": "Premade_Character_48x48_04.png",
        "palette": {
            (58, 58, 80): (57, 37, 96),
            (70, 70, 94): (78, 53, 128),
            (160, 87, 76): (72, 52, 113),
            (142, 82, 82): (96, 68, 152),
            (125, 71, 81): (126, 89, 187),
            (98, 53, 53): (49, 34, 82),
            (18, 107, 131): (190, 141, 49),
            (24, 131, 138): (234, 190, 79),
            (60, 154, 154): (255, 221, 123),
            (214, 129, 67): (255, 211, 97),
        },
    },
    {
        "key": "telegram-cast-chef",
        "source": "Premade_Character_48x48_01.png",
        "palette": {
            (128, 84, 73): (248, 248, 248),
            (114, 74, 64): (221, 228, 236),
            (166, 182, 233): (204, 48, 53),
            (193, 210, 238): (237, 101, 92),
            (198, 189, 213): (189, 34, 42),
            (58, 58, 80): (66, 74, 88),
            (70, 70, 94): (103, 113, 128),
        },
    },
    {
        "key": "telegram-cast-builder",
        "source": "Premade_Character_48x48_04.png",
        "palette": {
            (58, 58, 80): (93, 70, 44),
            (70, 70, 94): (117, 87, 56),
            (18, 107, 131): (232, 156, 38),
            (24, 131, 138): (255, 193, 60),
            (60, 154, 154): (255, 225, 124),
            (214, 129, 67): (255, 150, 72),
            (160, 87, 76): (139, 83, 61),
            (142, 82, 82): (171, 101, 76),
            (125, 71, 81): (120, 79, 66),
            (98, 53, 53): (88, 57, 46),
        },
    },
    {
        "key": "telegram-cast-armor",
        "source": "Premade_Character_48x48_02.png",
        "palette": {
            (58, 58, 80): (47, 51, 72),
            (70, 70, 94): (78, 86, 108),
            (86, 89, 114): (113, 127, 156),
            (108, 110, 133): (161, 175, 206),
            (70, 70, 96): (65, 71, 90),
            (114, 74, 64): (83, 89, 102),
            (128, 84, 73): (108, 117, 133),
            (134, 97, 80): (132, 144, 161),
            (202, 170, 0): (227, 196, 88),
        },
    },
    {
        "key": "telegram-cast-astronaut-amber",
        "source": "Premade_Character_48x48_06.png",
        "palette": {
            (58, 58, 80): (51, 63, 92),
            (70, 70, 94): (78, 96, 131),
            (86, 89, 114): (211, 223, 236),
            (93, 96, 67): (250, 252, 255),
            (104, 114, 83): (235, 241, 248),
            (128, 94, 142): (245, 173, 79),
            (159, 116, 168): (255, 202, 99),
            (100, 126, 153): (128, 201, 232),
        },
    },
]


FRAME_W = 48
FRAME_H = 96
SHEET_COLS = 56

CHEF_SKIN = (176, 121, 95, 255)
CHEF_SKIN_SHADE = (140, 90, 68, 255)
CHEF_HAIR = (33, 24, 20, 255)
CHEF_HAIR_SHADE = (58, 45, 38, 255)
CHEF_COAT = (247, 247, 247, 255)
CHEF_COAT_SHADE = (221, 228, 236, 255)
CHEF_RED = (191, 44, 48, 255)
CHEF_RED_LIGHT = (235, 96, 88, 255)
CHEF_BUTTON = (54, 58, 67, 255)


def swap_palette(image: Image.Image, mapping: dict[tuple[int, int, int], tuple[int, int, int]]) -> Image.Image:
    image = image.convert("RGBA")
    px = image.load()
    if px is None:
        return image
    width, height = image.size
    for y in range(height):
        for x in range(width):
            rgba = px[x, y]
            if not isinstance(rgba, tuple) or len(rgba) != 4:
                continue
            r, g, b, a = rgba
            if a == 0:
                continue
            repl = mapping.get((r, g, b))
            if repl is not None:
                px[x, y] = (repl[0], repl[1], repl[2], a)
    return image


def fill(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], color: tuple[int, int, int, int]) -> None:
    draw.rectangle(box, fill=color)


def paint_chef_frame(draw: ImageDraw.ImageDraw, frame_x: int, frame_y: int, direction: str) -> None:
    fill(draw, (frame_x + 16, frame_y + 49, frame_x + 31, frame_y + 60), CHEF_COAT)
    fill(draw, (frame_x + 16, frame_y + 61, frame_x + 31, frame_y + 66), CHEF_COAT_SHADE)
    fill(draw, (frame_x + 20, frame_y + 46, frame_x + 27, frame_y + 49), CHEF_RED)
    fill(draw, (frame_x + 21, frame_y + 47, frame_x + 26, frame_y + 48), CHEF_RED_LIGHT)

    if direction == "down":
        fill(draw, (frame_x + 18, frame_y + 20, frame_x + 29, frame_y + 23), CHEF_HAIR)
        fill(draw, (frame_x + 16, frame_y + 24, frame_x + 18, frame_y + 29), CHEF_HAIR_SHADE)
        fill(draw, (frame_x + 29, frame_y + 24, frame_x + 31, frame_y + 29), CHEF_HAIR_SHADE)
        fill(draw, (frame_x + 18, frame_y + 34, frame_x + 29, frame_y + 42), CHEF_SKIN)
        fill(draw, (frame_x + 21, frame_y + 37, frame_x + 26, frame_y + 38), CHEF_HAIR)
        fill(draw, (frame_x + 18, frame_y + 39, frame_x + 20, frame_y + 41), CHEF_HAIR)
        fill(draw, (frame_x + 27, frame_y + 39, frame_x + 29, frame_y + 41), CHEF_HAIR)
        fill(draw, (frame_x + 20, frame_y + 42, frame_x + 27, frame_y + 44), CHEF_HAIR)
        fill(draw, (frame_x + 21, frame_y + 35, frame_x + 26, frame_y + 37), CHEF_SKIN_SHADE)
        fill(draw, (frame_x + 22, frame_y + 55, frame_x + 23, frame_y + 56), CHEF_BUTTON)
        fill(draw, (frame_x + 25, frame_y + 58, frame_x + 26, frame_y + 59), CHEF_BUTTON)
    elif direction == "right":
        fill(draw, (frame_x + 17, frame_y + 20, frame_x + 27, frame_y + 23), CHEF_HAIR)
        fill(draw, (frame_x + 24, frame_y + 22, frame_x + 29, frame_y + 28), CHEF_COAT)
        fill(draw, (frame_x + 23, frame_y + 27, frame_x + 26, frame_y + 30), CHEF_HAIR)
        fill(draw, (frame_x + 24, frame_y + 29, frame_x + 30, frame_y + 44), CHEF_SKIN)
        fill(draw, (frame_x + 27, frame_y + 35, frame_x + 30, frame_y + 42), CHEF_HAIR)
        fill(draw, (frame_x + 24, frame_y + 41, frame_x + 27, frame_y + 44), CHEF_HAIR_SHADE)
        fill(draw, (frame_x + 23, frame_y + 46, frame_x + 24, frame_y + 49), CHEF_SKIN_SHADE)
        fill(draw, (frame_x + 24, frame_y + 55, frame_x + 25, frame_y + 56), CHEF_BUTTON)
    elif direction == "left":
        fill(draw, (frame_x + 21, frame_y + 20, frame_x + 31, frame_y + 23), CHEF_HAIR)
        fill(draw, (frame_x + 19, frame_y + 22, frame_x + 24, frame_y + 28), CHEF_COAT)
        fill(draw, (frame_x + 22, frame_y + 27, frame_x + 25, frame_y + 30), CHEF_HAIR)
        fill(draw, (frame_x + 18, frame_y + 29, frame_x + 24, frame_y + 44), CHEF_SKIN)
        fill(draw, (frame_x + 18, frame_y + 35, frame_x + 21, frame_y + 42), CHEF_HAIR)
        fill(draw, (frame_x + 21, frame_y + 41, frame_x + 24, frame_y + 44), CHEF_HAIR_SHADE)
        fill(draw, (frame_x + 24, frame_y + 46, frame_x + 25, frame_y + 49), CHEF_SKIN_SHADE)
        fill(draw, (frame_x + 22, frame_y + 55, frame_x + 23, frame_y + 56), CHEF_BUTTON)
    else:
        fill(draw, (frame_x + 18, frame_y + 22, frame_x + 29, frame_y + 26), CHEF_HAIR)
        fill(draw, (frame_x + 20, frame_y + 52, frame_x + 27, frame_y + 54), CHEF_RED)


def paint_chef_identity(image: Image.Image) -> Image.Image:
    draw = ImageDraw.Draw(image)
    rows = [0, 1, 2]
    directions = {
        "right": range(0, 6),
        "up": range(6, 12),
        "left": range(12, 18),
        "down": range(18, 24),
    }
    for row in rows:
        for direction, cols in directions.items():
            for col in cols:
                paint_chef_frame(draw, col * FRAME_W, row * FRAME_H, direction)
    return image


for variant in VARIANTS:
    source = SRC / variant["source"]
    out = OUT / f"{variant['key']}.png"
    image = Image.open(source)
    image = swap_palette(image, variant["palette"])
    if variant["key"] == "telegram-cast-chef":
        image = paint_chef_identity(image)
    image.save(out)
    print(out)
