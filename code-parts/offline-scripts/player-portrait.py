"""Validate the source and build both CSGOBROKER WebP sizes in a staging directory."""
import sys
from pathlib import Path
from PIL import Image, ImageOps

root = Path(sys.argv[1])
with Image.open(root / 'source', formats=['WEBP', 'PNG', 'JPEG']) as src:
    w, h = src.size
    if w < 200 or h < 200 or w*h > 8_000_000 or getattr(src, 'is_animated', False):
        raise ValueError('Invalid portrait size')
    portrait = src.convert('RGBA')
    mask = portrait.getchannel('A')
    if not mask.getbbox() or mask.getextrema()[0] == 255 or mask.getextrema()[1] < 128:
        raise ValueError('Expected cutout with a transparent background')
    fitted = ImageOps.contain(portrait, (400, 417), Image.Resampling.LANCZOS)
    full = Image.new('RGBA', (400, 417))
    full.paste(fitted, ((400 - fitted.width)//2, 0))
    full.save(root / 'full.webp', quality=95, method=6)
    full.crop((100, 0, 300, 200)).save(root / 'crop.webp', quality=95, method=6)
