"""Cut the 60 cards, the card back and the wooden table out of the user's renders.

Usage: python ca-ngua/make_cards.py <frame.png> <sheet.png> <wood.png>
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent / 'assets'
FRAME_BOX = (124, 174, 1634, 2232)
# (row, column) of the small card used for card 1..60 on the 2720 px sheet;
# rows 0-2 are the reward half, 3-5 the penalty half. The sheet lacks a few titles: those borrow a spare card (the game writes the text).
ART = [
    (0, 0), (0, 2), (0, 1), (0, 6), (0, 7), (2, 6), (2, 7), (1, 0), (2, 1), (1, 2),
    (1, 5), (0, 5), (1, 6), (2, 8), (1, 9), (0, 3), (1, 1), (1, 8), (2, 4), (1, 4),
    (0, 9), (0, 8), (1, 3), (2, 5), (1, 7), (0, 4), (2, 0), (2, 3), (2, 2), (2, 9),
    (3, 0), (4, 1), (3, 9), (3, 1), (4, 7), (5, 4), (4, 5), (4, 4), (5, 6), (5, 8),
    (3, 2), (4, 2), (4, 0), (3, 5), (5, 5), (5, 0), (3, 3), (4, 8), (4, 6), (5, 7),
    (3, 6), (3, 7), (4, 3), (5, 1), (5, 3), (5, 9), (5, 2), (3, 8), (4, 9), (3, 4),
]
ROW_Y = (217, 415, 613, 883, 1081, 1280)
CARD = (237, 190)
TILE = (CARD[0] * 2, CARD[1] * 2)


def cards(path):
    """Whole cards, frame and picture as drawn; only their broken lettering is rewritten in the game."""
    sheet = Image.open(path).convert('RGB')
    atlas = Image.new('RGB', (TILE[0] * 10, TILE[1] * 6))
    for i, (row, column) in enumerate(ART):
        x, y = round(103 + column * 253.4), ROW_Y[row]
        tile = sheet.crop((x - 1, y - 3, x - 1 + CARD[0], y - 3 + CARD[1])).resize(TILE, Image.LANCZOS)
        atlas.paste(tile.filter(ImageFilter.UnsharpMask(1.5, 60, 2)), (i % 10 * TILE[0], i // 10 * TILE[1]))
    atlas.save(OUT / 'cards.jpg', quality=86)


def frame(path):
    im = Image.open(path).convert('RGB').crop(FRAME_BOX)
    w, h = im.size
    marked = im.copy()  # flood the grey paper around the ornaments from several edge points
    seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    seeds += [(x, y) for x in (0, w - 1) for y in range(60, h, 120)] + [(x, y) for y in (0, h - 1) for x in range(60, w, 120)]
    for seed in seeds:
        r, g, b = marked.getpixel(seed)
        if (r, g, b) != (255, 0, 255) and max(r, g, b) - min(r, g, b) < 45 and r > 90:
            ImageDraw.floodfill(marked, seed, (255, 0, 255), thresh=34)
    alpha = Image.new('L', (w, h), 255)
    alpha.putdata([0 if p == (255, 0, 255) else 255 for p in (marked.get_flattened_data() if hasattr(marked, "get_flattened_data") else marked.getdata())])
    im = im.convert('RGBA')
    im.putalpha(alpha.filter(ImageFilter.MinFilter(3)))
    im.resize((390, round(390 * h / w)), Image.LANCZOS).save(OUT / 'card_back.png')


if __name__ == '__main__':
    frame(sys.argv[1])
    cards(sys.argv[2])
    Image.open(sys.argv[3]).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT / 'wood.jpg', quality=85)
