# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw, ImageFont
SRC = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\测试用\陪你破案项目\韩文字体"
OUT = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\float-clean\scripts\font-final.png"
picks = [
    ("ANDONG 264 TTF.ttf", "其他人（默认）", "이 서류를 확인하였습니다  2027. 11. 30.  최영진"),
    ("gangwoneduhyeonokt.ttf", "岳霖玉", "악림옥  이 서류를 확인하였습니다"),
    ("Cafe24Shiningstar.ttf", "金成帝", "김성제  이 서류를 확인하였습니다"),
    ("SimKyungha.ttf", "皮韩宇", "피한우  이 서류를 확인하였습니다"),
]
img = Image.new("RGB", (900, 96*len(picks)), "#fffdfb")
d = ImageDraw.Draw(img)
lab = ImageFont.truetype(r"C:\Windows\Fonts\msyh.ttc", 13)
for i,(fname, who, txt) in enumerate(picks):
    y = i*96
    d.rectangle([0,y,900,y+96], outline="#e5e5e5")
    d.text((10,y+8), who, font=lab, fill="#5b8fb9")
    d.text((10,y+26), fname, font=lab, fill="#aaa")
    try:
        f = ImageFont.truetype(os.path.join(SRC, fname), 34)
    except Exception as e:
        d.text((150,y+50), f"FAIL {e}", font=lab, fill="red"); continue
    d.text((150,y+42), txt, font=f, fill="#1b1b1b")
img.save(OUT)
print("ok")
