from PIL import Image, ImageDraw, ImageFilter
import math, os

def make(size):
    S = size * 4
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # rounded square background with vertical gradient
    margin = int(S * 0.035)
    rad = int(S * 0.23)
    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    px = bg.load()
    for y in range(S):
        t = y / (S - 1)
        # deep winter night blue gradient
        r = int(15 + (32 - 15) * (1 - t) + 8 * math.sin(t * math.pi))
        g = int(32 + (66 - 32) * (1 - t) + 10 * math.sin(t * math.pi))
        b = int(68 + (118 - 68) * (1 - t) + 18 * math.sin(t * math.pi))
        for x in range(S):
            # subtle radial light behind snowflake
            dx, dy = (x - S * 0.5) / (S * 0.5), (y - S * 0.42) / (S * 0.5)
            glow = max(0.0, 1.0 - math.sqrt(dx * dx + dy * dy))
            px[x, y] = (min(255, r + int(22 * glow)), min(255, g + int(42 * glow)), min(255, b + int(62 * glow)), 255)
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([margin, margin, S - margin, S - margin], radius=rad, fill=255)
    im.paste(bg, (0, 0), mask)

    # snow drift at the bottom of the icon
    drift = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    dd = ImageDraw.Draw(drift)
    pts = []
    for i in range(101):
        x = i / 100.0
        # mound curve across lower part
        y = 0.79 + 0.065 * math.sin(x * math.pi * 1.05) - 0.05 * math.cos(x * math.pi * 2.2) * (0.3 + x * 0.2)
        pts.append((x * S, y * S))
    pts += [(S, S), (0, S)]
    dd.polygon(pts, fill=(244, 249, 255, 255))
    # soft blue shade under drift top
    dd.line([(p[0], p[1] + S * 0.012) for p in pts[:101]], fill=(178, 206, 242, 255), width=max(2, int(S * 0.018)))
    im.paste(drift, (0, 0), Image.composite(drift.split()[3], Image.new("L", (S, S), 0), mask))

    # snowflake layer
    flake = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    fd = ImageDraw.Draw(flake)
    cx, cy = S * 0.5, S * 0.445
    R = S * 0.31
    W = max(3, int(S * 0.068))
    def arm(angle, length, width):
        x2 = cx + math.cos(angle) * length
        y2 = cy + math.sin(angle) * length
        fd.line([(cx, cy), (x2, y2)], fill=(245, 250, 255, 255), width=width)
        r = width / 2
        fd.ellipse([x2 - r, y2 - r, x2 + r, y2 + r], fill=(245, 250, 255, 255))
    def branch(angle, base, length, width, side):
        bx = cx + math.cos(angle) * base
        by = cy + math.sin(angle) * base
        a2 = angle + side * math.radians(56)
        x2 = bx + math.cos(a2) * length
        y2 = by + math.sin(a2) * length
        fd.line([(bx, by), (x2, y2)], fill=(240, 247, 255, 255), width=width)
        r = width / 2
        fd.ellipse([x2 - r, y2 - r, x2 + r, y2 + r], fill=(240, 247, 255, 255))
    for k in range(6):
        a = -math.pi / 2 + k * math.pi / 3
        arm(a, R, W)
        for side in (-1, 1):
            branch(a, R * 0.52, R * 0.30, max(2, int(W * 0.78)), side)
            branch(a, R * 0.80, R * 0.21, max(2, int(W * 0.68)), side)
    # center circle + gold heart
    r0 = S * 0.070
    fd.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=(255, 255, 255, 255))
    r1 = S * 0.032
    fd.ellipse([cx - r1, cy - r1, cx + r1, cy + r1], fill=(255, 208, 112, 255))

    # glow
    glow = flake.filter(ImageFilter.GaussianBlur(S * 0.018))
    # mask flake to icon rounded square
    im = Image.alpha_composite(im, Image.composite(glow, Image.new("RGBA", (S, S), (0,0,0,0)), mask))
    gl2 = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gl2.paste(flate := flake, (0, 0))
    # dim the glow
    a = gl2.split()[3].point(lambda v: int(v * 0.55))
    gl2.putalpha(a)
    im = Image.alpha_composite(im, Image.composite(gl2, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))
    im = Image.alpha_composite(im, Image.composite(flake, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))

    # inner rim highlight
    rim = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle([margin + S*0.012, margin + S*0.012, S - margin - S*0.012, S - margin - S*0.012], radius=rad - S*0.01, outline=(140, 178, 235, 90), width=max(1, int(S * 0.012)))
    im = Image.alpha_composite(im, rim)
    return im.resize((size, size), Image.LANCZOS)

sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
imgs = [make(s) for s in sizes]
imgs[-1].save("assets/icon_256.png")
imgs[-1].save("assets/app.ico", format="ICO", sizes=[(s, s) for s in sizes], append_images=imgs[:-1])
# preview sheet on dark & light
sheet = Image.new("RGBA", (256*4, 256*2), (28, 28, 30, 255))
sheet2 = Image.new("RGBA", (256*4, 256), (235, 235, 235, 255))
sheet.paste(imgs[-1], (0, 0), imgs[-1])
sheet2.paste(imgs[-1], (0, 0), imgs[-1])
x = 270
for s in [64, 48, 32, 24, 16]:
    im_s = make(s)
    sheet.paste(im_s, (x, 20), im_s)
    sheet2.paste(im_s, (x, 20), im_s)
    x += s + 12
sheet.save("assets/icon_preview.png")
print("ok", [im.size for im in imgs], os.path.getsize("assets/app.ico"))
