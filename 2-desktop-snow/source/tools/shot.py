import sys
from PIL import ImageGrab
out = sys.argv[1]
crop = None
if len(sys.argv) >= 6:
    crop = tuple(int(v) for v in sys.argv[2:6])
im = ImageGrab.grab(all_screens=True)
if crop:
    im = im.crop(crop)
im.save(out)
print(im.size)
