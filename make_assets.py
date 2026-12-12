"""Cut horse heads, dice faces and the board out of the user's design renders.

Usage: python ca-ngua/make_assets.py <horses.png> <dice_net.png> [preview.png]
       python ca-ngua/make_assets.py --board <board.png>
       python ca-ngua/make_assets.py --numbers <numbers.png>
Crop boxes are given in the coordinates of a 1400 px wide preview.
"""
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent / 'assets'
# head and neck only: the round base is rebuilt as real 3D geometry
HORSES = {'red': (125, 390), 'blue': (425, 668), 'green': (740, 968), 'yellow': (1040, 1262)}
HORSE_Y = (210, 548)
# green die is the only net with all six faces
DIE = {1: (295, 425), 2: (188, 535), 3: (295, 535), 4: (404, 535), 5: (512, 535), 6: (295, 643)}
DIE_SIZE = 107
# centres of the digits 1..6 on the 2720 px wide sheet
NUMBER_X, NUMBER_Y, NUMBER_BOX = (301, 718, 1146, 1563, 1990, 2407), 781, (412, 540)
# a point inside each closed loop, in crop pixels
NUMBER_HOLES = {6: [(206, 350)]}
# outline and hole, in crop pixels times 3
NUMBER_SHAPES = {4: [
    [(690, 160), (875, 160), (945, 238), (945, 915), (1000, 868), (1052, 868), (1116, 938), (1068, 1166), (940, 1166),
     (947, 1308), (970, 1318), (1032, 1378), (1032, 1450), (1018, 1462), (600, 1462), (530, 1395), (530, 1318),
     (590, 1302), (622, 1262), (630, 1168), (228, 1168), (158, 1100), (132, 965)],
    [(454, 918), (627, 918), (627, 672)],
]}


def board(path):
    OUT.mkdir(exist_ok=True)
    Image.open(path).convert('RGB').resize((2048, 2048), Image.LANCZOS).save(OUT / 'board.jpg', quality=90)


def outline(part, n):
    """Mask of one digit: flood the bright surroundings, the dark bevel stops it."""
    w, h = part.size
    if n in NUMBER_SHAPES:  # too pale an edge to flood against: traced by hand
        mask = Image.new('L', (w * 3, h * 3), 0)
        draw = ImageDraw.Draw(mask)
        for points, fill in zip(NUMBER_SHAPES[n], (255, 0)):
            draw.polygon(points, fill=fill)
        return mask.resize((w, h), Image.LANCZOS)
    r, g, b = part.split()
    warm = ImageChops.subtract(r, b).point(lambda v: 255 if v > 55 else 0)  # not the grey paper
    dark = part.convert('L').point(lambda v: 255 if v < 168 else 0)
    walls = ImageChops.invert(ImageChops.darker(warm, dark)).filter(ImageFilter.MinFilter(5))
    for seed in [(0, 0)] + NUMBER_HOLES.get(n, []):
        ImageDraw.floodfill(walls, seed, 128)
    solid = walls.point(lambda v: 0 if v == 128 else 255)
    solid = solid.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    # keep only the digit: the piece nearest the middle, not the specks around the glow
    px = solid.load()
    middle = min(((i, j) for i in range(0, w, 4) for j in range(0, h, 4) if px[i, j] == 255),
                 key=lambda q: (q[0] - w // 2) ** 2 + (q[1] - h // 2) ** 2)
    ImageDraw.floodfill(solid, middle, 100)
    return solid.point(lambda v: 255 if v == 100 else 0)


def numbers(path):
    """Cut each gold digit along its bevel and give it a clean soft glow of our own."""
    OUT.mkdir(exist_ok=True)
    im = Image.open(path).convert('RGB')
    w, h = NUMBER_BOX
    for n, x in enumerate(NUMBER_X, 1):
        part = im.crop((x - w // 2, NUMBER_Y - h // 2, x + w // 2, NUMBER_Y + h // 2))
        solid = outline(part, n)
        halo = solid.filter(ImageFilter.MaxFilter(21)).filter(ImageFilter.GaussianBlur(14)).point(lambda v: v * 4 // 5)
        out = Image.new('RGBA', part.size, (255, 196, 72, 0))
        out.putalpha(halo)
        rim = Image.new('RGBA', part.size, (36, 16, 4, 0))  # dark edge: the board centre is gold too
        rim.putalpha(solid.filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.GaussianBlur(3)))
        out.alpha_composite(rim)
        out.alpha_composite(Image.merge('RGBA', (*part.split(), solid.filter(ImageFilter.GaussianBlur(1)))))
        out.resize((w * 256 // h, 256), Image.LANCZOS).save(OUT / f'num_{n}.png')


def main(horses_path, dice_path):
    OUT.mkdir(exist_ok=True)

    im = Image.open(horses_path).convert('RGBA')
    k = im.width / 1400
    for name, (x0, x1) in HORSES.items():
        part = im.crop((round(x0 * k), round(HORSE_Y[0] * k), round(x1 * k), round(HORSE_Y[1] * k)))
        bbox = part.getchannel('A').point(lambda a: 255 if a > 32 else 0).getbbox()
        part = part.crop((bbox[0], bbox[1], bbox[2], part.height))
        part.thumbnail((512, 640))
        part.save(OUT / f'horse_{name}.png')
        print('horse', name, part.size)

    im = Image.open(dice_path).convert('RGB')
    k = im.width / 1400
    for n, (x, y) in DIE.items():
        inset = 2  # drop the dashed fold lines
        face = im.crop((round((x + inset) * k), round((y + inset) * k),
                        round((x + DIE_SIZE - inset) * k), round((y + DIE_SIZE - inset) * k)))
        face.resize((256, 256), Image.LANCZOS).save(OUT / f'die_{n}.png')

    sheet = Image.new('RGBA', (1536, 256 + 640), (90, 90, 90, 255))
    for n in range(1, 7):
        sheet.paste(Image.open(OUT / f'die_{n}.png'), ((n - 1) * 256, 0))
    for i, name in enumerate(HORSES):
        h = Image.open(OUT / f'horse_{name}.png')
        sheet.alpha_composite(h, (i * 384, 256))
    return sheet


if __name__ == '__main__':
    if sys.argv[1] == '--board':
        sys.exit(board(sys.argv[2]))
    if sys.argv[1] == '--numbers':
        sys.exit(numbers(sys.argv[2]))
    sheet = main(sys.argv[1], sys.argv[2])
    if len(sys.argv) > 3:
        sheet.save(sys.argv[3])
