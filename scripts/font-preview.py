# -*- coding: utf-8 -*-
"""把韩文字体排成一张预览图，方便人工挑手写体。"""
import os
from PIL import Image, ImageDraw, ImageFont

SRC = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\测试用\陪你破案项目\韩文字体"
OUT = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\float-clean\scripts\font-preview.png"

samples = [
    "이 서류를 확인하였습니다",
    "2027. 11. 30.  김성제",
    "악림옥  피한우  김성제",
]

files = [f for f in os.listdir(SRC) if f.lower().endswith((".ttf", ".otf"))]
files.sort()

W, ROW_H = 860, 168
img = Image.new("RGB", (W, ROW_H * len(files)), "white")
d = ImageDraw.Draw(img)
label_font = ImageFont.truetype(r"C:\Windows\Fonts\segoeui.ttf", 15)

for i, name in enumerate(files):
    y = i * ROW_H
    d.rectangle([0, y, W, y + ROW_H], outline="#dddddd")
    d.text((14, y + 8), name, font=label_font, fill="#888888")
    path = os.path.join(SRC, name)
    try:
        f = ImageFont.truetype(path, 40)
    except Exception as e:  # noqa: BLE001
        d.text((14, y + 40), f"LOAD FAIL: {e}", font=label_font, fill="red")
        continue
    ty = y + 34
    for line in samples:
        d.text((16, ty), line, font=f, fill="#1a1a1a")
        ty += 44

img.save(OUT)
print(OUT, len(files))
