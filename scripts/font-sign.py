# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw, ImageFont
SRC = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\测试用\陪你破案项目\韩文字体"
OUT = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\float-clean\scripts\font-sign.png"
files = sorted(f for f in os.listdir(SRC) if f.lower().endswith((".ttf",".otf")))
img = Image.new("RGB", (620, 66*len(files)), "#fffdfb")
d = ImageDraw.Draw(img)
lab = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 12)
for i, name in enumerate(files):
    y = i*66
    d.text((8, y+4), name[:28], font=lab, fill="#999")
    try:
        f = ImageFont.truetype(os.path.join(SRC, name), 26)
    except Exception:
        continue
    d.text((250, y+22), "악림옥   피한우   김성제", font=f, fill="#1b1b1b")
img.save(OUT)
print("ok")
