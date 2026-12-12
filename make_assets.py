"""Cut horse heads, dice faces and the board out of the user's design renders.

Usage: python ca-ngua/make_assets.py <horses.png> <dice_net.png> [preview.png]
       python ca-ngua/make_assets.py --board <board.png>
Crop boxes are given in the coordinates of a 1400 px wide preview.
"""
import sys
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent / 'assets'
# head and neck only: the round base is rebuilt as real 3D geometry
HORSES = {'red': (125, 390), 'blue': (425, 668), 'green': (740, 968), 'yellow': (1040, 1262)}
HORSE_Y = (210, 548)
# green die is the only net with all six faces
DIE = {1: (295, 425), 2: (188, 535), 3: (295, 535), 4: (404, 535), 5: (512, 535), 6: (295, 643)}
DIE_SIZE = 107


def board(path):
    OUT.mkdir(exist_ok=True)
    Image.open(path).convert('RGB').resize((2048, 2048), Image.LANCZOS).save(OUT / 'board.jpg', quality=90)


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
    sheet = main(sys.argv[1], sys.argv[2])
    if len(sys.argv) > 3:
        sheet.save(sys.argv[3])
