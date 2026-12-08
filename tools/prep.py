import sys
from PIL import Image, ImageEnhance, ImageOps

src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
im = ImageOps.fit(im, (1280, 720), Image.Resampling.LANCZOS)
im = ImageEnhance.Brightness(im).enhance(0.90)
im = ImageEnhance.Contrast(im).enhance(1.06)
im.save(dst, quality=92)
print("prepped", dst, im.size)
