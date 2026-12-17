"""Pixel-art README banner, 1440x450.  uv run --with pillow tools/banner.py .github/banner.png"""
import random, sys
from PIL import Image, ImageDraw, ImageFilter

W, H = 1440, 450
random.seed(7)

G = {  # 5x7 glyphs
 'A':["01110","10001","10001","11111","10001","10001","10001"],
 'B':["11110","10001","10001","11110","10001","10001","11110"],
 'C':["01111","10000","10000","10000","10000","10000","01111"],
 'D':["11110","10001","10001","10001","10001","10001","11110"],
 'E':["11111","10000","10000","11110","10000","10000","11111"],
 'F':["11111","10000","10000","11110","10000","10000","10000"],
 'G':["01111","10000","10000","10111","10001","10001","01111"],
 'H':["10001","10001","10001","11111","10001","10001","10001"],
 'I':["11111","00100","00100","00100","00100","00100","11111"],
 'J':["00111","00010","00010","00010","00010","10010","01100"],
 'K':["10001","10010","10100","11000","10100","10010","10001"],
 'L':["10000","10000","10000","10000","10000","10000","11111"],
 'M':["10001","11011","10101","10101","10001","10001","10001"],
 'N':["10001","11001","10101","10011","10001","10001","10001"],
 'O':["01110","10001","10001","10001","10001","10001","01110"],
 'P':["11110","10001","10001","11110","10000","10000","10000"],
 'Q':["01110","10001","10001","10001","10101","10010","01101"],
 'R':["11110","10001","10001","11110","10100","10010","10001"],
 'S':["01111","10000","10000","01110","00001","00001","11110"],
 'T':["11111","00100","00100","00100","00100","00100","00100"],
 'U':["10001","10001","10001","10001","10001","10001","01110"],
 'V':["10001","10001","10001","10001","10001","01010","00100"],
 'W':["10001","10001","10001","10101","10101","10101","01010"],
 'X':["10001","10001","01010","00100","01010","10001","10001"],
 'Y':["10001","10001","01010","00100","00100","00100","00100"],
 'Z':["11111","00001","00010","00100","01000","10000","11111"],
 '0':["01110","10011","10101","10101","11001","10001","01110"],
 '1':["00100","01100","00100","00100","00100","00100","01110"],
 '2':["01110","10001","00001","00010","00100","01000","11111"],
 '3':["11110","00001","00001","01110","00001","00001","11110"],
 '4':["00010","00110","01010","10010","11111","00010","00010"],
 '5':["11111","10000","11110","00001","00001","10001","01110"],
 '6':["00110","01000","10000","11110","10001","10001","01110"],
 '7':["11111","00001","00010","00100","01000","01000","01000"],
 '8':["01110","10001","10001","01110","10001","10001","01110"],
 '9':["01110","10001","10001","01111","00001","00010","01100"],
 '/':["00001","00010","00010","00100","01000","01000","10000"],
 ' ':["00000"]*7,
 '.':["00000"]*5+["00000","00100"],
 ',':["00000"]*5+["00100","01000"],
 ':':["00000","00100","00000","00000","00000","00100","00000"],
 "'":["00100","00100","00000","00000","00000","00000","00000"],
 '·':["00000","00000","00000","00100","00000","00000","00000"],
 '_':["00000"]*6+["11111"],
 '=':["00000","00000","11111","00000","11111","00000","00000"],
 '(':["00010","00100","01000","01000","01000","00100","00010"],
 ')':["01000","00100","00010","00010","00010","00100","01000"],
 '>':["01000","00100","00010","00001","00010","00100","01000"],
 '-':["00000","00000","00000","11111","00000","00000","00000"],
 '⊢':["10000","10000","10000","11111","10000","10000","10000"],
 '∀':["10001","10001","01010","01110","01010","00100","00100"],
 '§':["01110","10000","01110","10001","01110","00001","01110"],
 '✓':["00000","00001","00010","10100","01000","00000","00000"],
}

def text(d, x, y, s, s_px, col, gap=1):
    for ch in s:
        g = G.get(ch.upper(), G[' '])
        for r, row in enumerate(g):
            for c, b in enumerate(row):
                if b == '1':
                    d.rectangle([x+c*s_px, y+r*s_px, x+(c+1)*s_px-1, y+(r+1)*s_px-1], fill=col)
        x += (5+gap)*s_px
    return x

def tw(s, s_px, gap=1): return len(s)*(5+gap)*s_px - gap*s_px

img = Image.new('RGB', (W, H), (8, 10, 26))
d = ImageDraw.Draw(img)
for y in range(H):  # vertical gradient
    t = y/H
    d.line([(0,y),(W,y)], fill=(int(8+6*t), int(10+6*t), int(26+14*t)))
for x in range(0, W, 48): d.line([(x,0),(x,380)], fill=(20, 28, 58))
for y in range(0, 380, 48): d.line([(0,y),(W,y)], fill=(20, 28, 58))
for _ in range(140):  # stars
    x, y = random.randrange(W), random.randrange(375)
    c = random.choice([(70,80,120),(110,120,160),(160,170,210)])
    d.rectangle([x,y,x+1,y+1], fill=c)
for x, y, c in [(1130,18,(90,230,210)),(1085,46,(220,220,240)),(232,346,(90,230,210)),(126,364,(220,220,240))]:
    d.line([(x-5,y),(x+5,y)], fill=c); d.line([(x,y-5),(x,y+5)], fill=c)

glow = Image.new('RGB', (W, H), (0,0,0)); gd = ImageDraw.Draw(glow)


# --- left: a window onto an isometric city ---
X0, Y0, X1, Y1 = 48, 66, 600, 368
d.rectangle([X0,Y0,X1,Y1], fill=(16,20,44), outline=(60,70,110), width=2)
d.rectangle([X0+2,Y0+2,X1-2,Y0+28], fill=(26,32,64))
for i, c in enumerate([(230,70,110),(240,170,60),(90,210,120)]):
    cx = X0+22+i*22; d.line([(cx-4,Y0+15),(cx+4,Y0+15)], fill=c, width=2); d.line([(cx,Y0+11),(cx,Y0+19)], fill=c, width=2)
text(d, X0+110, Y0+9, "HOUSTON  1836 > 2026", 2, (110,120,160))

N, TWd, THd = 9, 24, 12            # tiles across, half-width and half-height of a tile
OX, OY = (X0+X1)//2, Y0+72           # top corner of the diamond
def at(x, y): return OX + (x-y)*TWd, OY + (x+y)*THd
def diamond(x, y, col, inset=0.0, lift=0):
    a, b = inset, 1-inset
    pts = [at(x+a, y+a), at(x+b, y+a), at(x+b, y+b), at(x+a, y+b)]
    d.polygon([(px, py-lift) for px, py in pts], fill=col)
def shade(c, f): return tuple(max(0, min(255, int(v*f))) for v in c)
def box(x, y, inset, h, col, lit=None):
    a, b = inset, 1-inset
    p00, p10, p11, p01 = at(x+a, y+a), at(x+b, y+a), at(x+b, y+b), at(x+a, y+b)
    up = lambda p: (p[0], p[1]-h)
    d.polygon([p01, p11, up(p11), up(p01)], fill=shade(col, 0.62))      # left face
    d.polygon([p10, p11, up(p11), up(p10)], fill=shade(col, 0.82))      # right face
    d.polygon([up(p00), up(p10), up(p11), up(p01)], fill=shade(col, 1.12))
    if lit:
        for z in range(6, h-3, 7):
            for k in range(1, 4):
                t = k/4
                lx = p01[0] + (p11[0]-p01[0])*t; ly = p01[1] + (p11[1]-p01[1])*t - z
                rx = p11[0] + (p10[0]-p11[0])*t; ry = p11[1] + (p10[1]-p11[1])*t - z
                if random.random() < 0.8:
                    d.rectangle([lx-1, ly-2, lx+1, ly], fill=shade(lit, 0.8)); gd.rectangle([lx-1, ly-2, lx+1, ly], fill=(50, 40, 10))
                if random.random() < 0.8:
                    d.rectangle([rx-1, ry-2, rx+1, ry], fill=lit); gd.rectangle([rx-1, ry-2, rx+1, ry], fill=(60, 50, 12))
def tree(x, y):
    px, py = at(x, y)
    d.rectangle([px, py-3, px+1, py], fill=(74, 51, 32))
    d.rectangle([px-3, py-9, px+4, py-3], fill=(38, 98, 52)); d.rectangle([px-1, py-12, px+2, py-9], fill=(52, 122, 62))

bayou = {(0,3),(1,3),(2,3),(2,2),(3,2),(4,2),(5,2),(5,1),(6,1),(7,1),(8,1),(8,0)}
freeway = {(x, 6) for x in range(N)}
rail = {(6, y) for y in range(2, N)}
core = (3.5, 4.3)
towers = {(3,4):(84,(206,186,150)), (4,4):(70,(120,170,196)), (3,5):(52,(178,104,80)), (4,3):(58,(216,208,190)),
          (2,4):(48,(190,170,140)), (4,5):(44,(96,148,176)), (3,3):(40,(170,96,74)), (5,4):(34,(200,190,170)), (2,5):(30,(184,110,84))}
for s in range(2*N-1):
    for x in range(N):
        y = s - x
        if not 0 <= y < N: continue
        dist = ((x+.5-core[0]-.5)**2 + (y+.5-core[1]-.5)**2) ** .5
        if (x, y) in bayou:
            diamond(x, y, (36, 96, 150)); diamond(x, y, (58, 128, 180), 0.3)
            continue
        ground = (88, 120, 62) if dist > 3.6 else (120, 140, 84) if dist > 2.4 else (150, 150, 110)
        diamond(x, y, ground if (x+y) % 2 else shade(ground, 0.94))
        if (x, y) in freeway:
            diamond(x, y, (62, 66, 80), 0.0); a, b = at(x, y+.5), at(x+1, y+.5)
            d.line([a, b], fill=(230, 200, 90), width=1)
            continue
        if (x, y) in rail and (x, y) not in towers:
            a, b = at(x+.5, y), at(x+.5, y+1); d.line([a, b], fill=(60, 50, 44), width=3); d.line([a, b], fill=(150, 140, 130), width=1)
        if (x, y) in towers:
            h, col = towers[(x, y)]
            box(x, y, 0.16, h, col, lit=(255, 226, 130))
            if h > 70: px, py = at(x+.5, y+.5); d.line([(px, py-h-16), (px, py-h)], fill=(200, 205, 230), width=2); gd.rectangle([px-2, py-h-18, px+2, py-h-14], fill=(120, 30, 40)); d.rectangle([px-1, py-h-18, px+1, py-h-15], fill=(240, 90, 110))
        elif dist > 3.6:
            for k in range(3): tree(x + .2 + random.random()*.6, y + .2 + random.random()*.6)
        elif (x, y) not in rail:
            for (u, v) in [(.08, .08), (.52, .08), (.08, .52), (.52, .52)]:
                if random.random() < 0.85:
                    wall = random.choice([(214, 200, 168), (190, 120, 92), (226, 220, 204)])
                    p = at(x+u+.2, y+v+.2)
                    hh = 7
                    a_, b_, c_, e_ = at(x+u, y+u*0+v), at(x+u+.4, y+v), at(x+u+.4, y+v+.4), at(x+u, y+v+.4)
                    d.polygon([e_, c_, (c_[0], c_[1]-hh), (e_[0], e_[1]-hh)], fill=shade(wall, .62))
                    d.polygon([b_, c_, (c_[0], c_[1]-hh), (b_[0], b_[1]-hh)], fill=shade(wall, .85))
                    d.polygon([(a_[0], a_[1]-hh), (b_[0], b_[1]-hh), (c_[0], c_[1]-hh), (e_[0], e_[1]-hh)], fill=(110, 70, 56))
# clip anything that strayed over the title bar or the frame
d.rectangle([X0+2,Y0+2,X1-2,Y0+28], fill=(26,32,64))
for i, c in enumerate([(230,70,110),(240,170,60),(90,210,120)]):
    cx = X0+22+i*22; d.line([(cx-4,Y0+15),(cx+4,Y0+15)], fill=c, width=2); d.line([(cx,Y0+11),(cx,Y0+19)], fill=c, width=2)
text(d, X0+110, Y0+9, "HOUSTON  1836 > 2026", 2, (110,120,160))
d.rectangle([X0,Y0,X1,Y1], outline=(60,70,110), width=2)

# --- a population curve running from the window toward the title: yours over the real one ---
pts_real = [(628 + i*9, 356 - int(6 + 3.2*i + 0.085*i*i)) for i in range(0, 13)]
pts_you = [(628 + i*9, 356 - int(6 + 3.6*i + 0.11*i*i)) for i in range(0, 13)]
for (x, y) in pts_real: d.rectangle([x, y, x+3, y+3], fill=(250, 200, 80))
for (x, y) in pts_you:
    d.rectangle([x, y, x+3, y+3], fill=(90, 230, 210)); gd.rectangle([x, y, x+3, y+3], fill=(20, 80, 80))

# --- right: title ---
title, sub, tags = "REAL CITY SIM", "REPLAY A REAL CITY'S HISTORY. OR BEAT IT.", "HOUSTON 1836 · REAL DATA · NO ZONING"
cx = 1040
ts = 8
tx, ty = cx - tw(title, ts)//2, 118
text(d, tx+3, ty+3, title, ts, (40,140,150))
text(gd, tx, ty, title, ts, (60,170,200))
tmp = Image.new('L', (W, H), 0); text(ImageDraw.Draw(tmp), tx, ty, title, ts, 255)
grad = Image.new('RGB', (W, H))
gdr = ImageDraw.Draw(grad)
for yy in range(ty, ty+7*ts):
    t = (yy-ty)/(7*ts)
    gdr.line([(0,yy),(W,yy)], fill=(int(245-50*t), int(248-40*t), int(255-20*t)))
img.paste(grad, (0,0), tmp)
d = ImageDraw.Draw(img)
text(d, cx - tw(sub,3)//2, 216, sub, 3, (90,230,210)); text(gd, cx - tw(sub,3)//2, 216, sub, 3, (20,90,90))
text(d, cx - tw(tags,3)//2, 256, tags, 3, (120,128,170))

# horizon + reflection dashes
d.line([(0,383),(W,383)], fill=(30,110,110), width=2)
for _ in range(90):
    x, y = random.randrange(40, 700), random.randrange(390, 445)
    w = random.randrange(8, 50)
    c = random.choice([(26,60,70),(40,40,80),(30,80,80),(50,30,70)])
    d.rectangle([x,y,x+w,y+2], fill=c)

from PIL import ImageChops
img = ImageChops.add(img, glow.filter(ImageFilter.GaussianBlur(10)))
img.save(sys.argv[1] if len(sys.argv) > 1 else ".github/banner.png", optimize=True)
