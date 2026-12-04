from PIL import Image, ImageDraw, ImageFont
import os

S = 512
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

for y in range(S):
    t = y / (S - 1)
    r = int(9 + 8 * t)
    g = int(20 + 26 * t)
    b = int(16 + 15 * t)
    draw.line([(0, y), (S, y)], fill=(r, g, b, 255))

mask = Image.new('L', (S, S), 0)
md = ImageDraw.Draw(mask)
md.rounded_rectangle([8, 8, S - 8, S - 8], radius=104, fill=255)
img.putalpha(mask)

glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
for radius in range(240, 0, -4):
    alpha = int(16 * (1 - radius / 240) ** 2)
    gd.ellipse([S // 2 - radius, 40 - radius // 3, S // 2 + radius, 40 + radius * 2], fill=(74, 170, 126, alpha))
img = Image.alpha_composite(img, glow)

draw = ImageDraw.Draw(img)
draw.rounded_rectangle([34, 34, S - 34, S - 34], radius=82, outline=(126, 213, 170, 105), width=2)
draw.rounded_rectangle([48, 48, S - 48, S - 48], radius=70, outline=(217, 185, 121, 38), width=1)
draw.ellipse([S - 112, 70, S - 96, 86], fill=(217, 185, 121, 190))

font = None
for path in [r'C:\Windows\Fonts\simkai.ttf', r'C:\Windows\Fonts\STKAITI.TTF', r'C:\Windows\Fonts\simsun.ttc']:
    if os.path.exists(path):
        try:
            font = ImageFont.truetype(path, 300)
            break
        except Exception:
            pass
if font is None:
    font = ImageFont.load_default()

text = '弈'
bbox = draw.textbbox((0, 0), text, font=font)
w = bbox[2] - bbox[0]
h = bbox[3] - bbox[1]
x = (S - w) / 2 - bbox[0]
y = (S - h) / 2 - bbox[1] - 6
draw.text((x + 2, y + 4), text, font=font, fill=(0, 0, 0, 150))
draw.text((x, y), text, font=font, fill=(197, 239, 215, 255))

img.save('build/icon.png')
img.save('build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.resize((256, 256), Image.LANCZOS).save('build/icon-256.png')
print('icons written', img.size)
