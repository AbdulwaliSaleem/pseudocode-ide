#!/usr/bin/env python3
"""
Store graphics for Google Play, made with Pillow (pip install pillow):
  store/screenshots/*.png      1080x1920 framed screenshots with a caption (from store/screenshots/raw/)
  store/feature-graphic.png    1024x500 feature graphic
  store/icon-512.png           512x512 Play icon (from assets/icon.png)
  store/icon-check.png         how the Android adaptive icon looks under round / squircle / square masks
Run from mobile/:  python3 scripts/store-frames.py
Edit CAPTIONS to change the text. Fonts: Inter if installed, else DejaVu Sans.
"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
STORE = os.path.join(ROOT, "store")
RAW = os.path.join(STORE, "screenshots", "raw")
BG = (7, 9, 14)
ACCENT = (139, 123, 255)
TEXT = (231, 234, 242)
TEXT2 = (170, 178, 197)

CAPTIONS = [
    ("01-code", "Cambridge pseudocode,", "in your pocket"),
    ("02-output", "Run it and answer", "INPUT as you go"),
    ("03-error", "Errors in plain English,", "with the exact line"),
    ("04-debugger", "Step through it with", "a live trace table"),
    ("05-flowchart", "See your program", "as a flowchart"),
    ("06-buddy", "Stuck? Ask your", "compiler buddy"),
    ("07-exam", "Teachers: the buddy", "marks whole exams"),
    ("08-themes", "16 themes,", "each with its own buddy"),
]


def font(size, bold=True):
    names = (["Inter-Bold.otf", "Inter-SemiBold.otf"] if bold else ["Inter-Regular.otf"]) + ["DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"]
    for d in ["/usr/share/fonts/opentype/inter", "/usr/share/fonts/truetype/dejavu", "/Library/Fonts", "C:/Windows/Fonts"]:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def glow(size, center, radius, color, alpha):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = center
    d.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color + (alpha,))
    return layer.filter(ImageFilter.GaussianBlur(radius * 0.6))


def rounded(im, r):
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.width - 1, im.height - 1), r, fill=255)
    out = Image.new("RGBA", im.size)
    out.paste(im, (0, 0), mask)
    return out


def frames():
    os.makedirs(os.path.join(STORE, "screenshots"), exist_ok=True)
    W, H = 1080, 1920
    for name, l1, l2 in CAPTIONS:
        src = os.path.join(RAW, name + ".png")
        if not os.path.exists(src):
            print("skip (no raw screenshot):", name)
            continue
        c = Image.new("RGBA", (W, H), BG + (255,))
        c.alpha_composite(glow((W, H), (200, 120), 420, ACCENT, 70))
        c.alpha_composite(glow((W, H), (950, 1700), 380, (34, 211, 238), 40))
        d = ImageDraw.Draw(c)
        f1 = font(74)
        for i, line in enumerate((l1, l2)):
            w = d.textlength(line, font=f1)
            d.text(((W - w) / 2, 96 + i * 92), line, font=f1, fill=TEXT if i == 0 else ACCENT)
        shot = Image.open(src).convert("RGBA")
        sw = 840
        sh = int(shot.height * sw / shot.width)
        shot = rounded(shot.resize((sw, sh), Image.LANCZOS), 48)
        top = 330
        border = Image.new("RGBA", (sw + 16, sh + 16), (0, 0, 0, 0))
        ImageDraw.Draw(border).rounded_rectangle((0, 0, sw + 15, sh + 15), 56, fill=(38, 48, 68, 255))
        c.alpha_composite(border, ((W - sw) // 2 - 8, top - 8))
        c.alpha_composite(shot, ((W - sw) // 2, top))
        c.convert("RGB").save(os.path.join(STORE, "screenshots", name + ".png"))
        print("wrote screenshots/" + name + ".png")


def tablets():
    """Tablet screenshots (1920x1080) are used as taken, without a caption frame."""
    for n in sorted(os.listdir(RAW)):
        if n.startswith("tablet-"):
            Image.open(os.path.join(RAW, n)).convert("RGB").save(os.path.join(STORE, "screenshots", n))


def feature_graphic():
    W, H = 1024, 500
    c = Image.new("RGBA", (W, H), BG + (255,))
    c.alpha_composite(glow((W, H), (180, 120), 300, ACCENT, 90))
    c.alpha_composite(glow((W, H), (900, 460), 260, (34, 211, 238), 50))
    icon = Image.open(os.path.join(ROOT, "assets", "icon.png")).convert("RGBA").resize((190, 190), Image.LANCZOS)
    c.alpha_composite(rounded(icon, 42), (70, 155))
    d = ImageDraw.Draw(c)
    d.text((300, 150), "PseudoIDE", font=font(86), fill=TEXT)
    d.text((304, 262), "Write, run and fix Cambridge", font=font(34, False), fill=TEXT2)
    d.text((304, 306), "O Level 2210 & IGCSE 0478 pseudocode", font=font(34, False), fill=TEXT2)
    c.convert("RGB").save(os.path.join(STORE, "feature-graphic.png"))
    print("wrote feature-graphic.png")


def icons():
    Image.open(os.path.join(ROOT, "assets", "icon.png")).convert("RGB").resize((512, 512), Image.LANCZOS).save(os.path.join(STORE, "icon-512.png"))
    fg = Image.open(os.path.join(ROOT, "assets", "android-icon-foreground.png")).convert("RGBA")
    bg = Image.open(os.path.join(ROOT, "assets", "android-icon-background.png")).convert("RGBA").resize(fg.size)
    full = bg.copy()
    full.alpha_composite(fg)
    S = 216
    full = full.resize((S, S), Image.LANCZOS)
    # Android shows the middle 72/108 of the layer, cut by the launcher's mask.
    inset = int(S * 18 / 108)
    view = full.crop((inset, inset, S - inset, S - inset)).resize((192, 192), Image.LANCZOS)
    out = Image.new("RGB", (192 * 3 + 80, 260), (245, 246, 250))
    d = ImageDraw.Draw(out)
    for i, (label, kind) in enumerate([("Round", "circle"), ("Squircle", "squircle"), ("Square", "square")]):
        m = Image.new("L", (192, 192), 0)
        md = ImageDraw.Draw(m)
        if kind == "circle":
            md.ellipse((0, 0, 191, 191), fill=255)
        elif kind == "squircle":
            md.rounded_rectangle((0, 0, 191, 191), 64, fill=255)
        else:
            md.rounded_rectangle((0, 0, 191, 191), 18, fill=255)
        x = 20 + i * 212
        out.paste(view, (x, 20), m)
        d.text((x + 60, 224), label, font=font(22, False), fill=(60, 60, 70))
    out.save(os.path.join(STORE, "icon-check.png"))
    print("wrote icon-512.png, icon-check.png")


if __name__ == "__main__":
    frames()
    tablets()
    feature_graphic()
    icons()
