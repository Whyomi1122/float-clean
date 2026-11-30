# -*- coding: utf-8 -*-
"""把韩文手写体子集化成 woff2（只留常用韩文音节 + 拉丁 + 标点）。"""
import os
import sys
from fontTools.subset import main as subset_main

SRC = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\测试用\陪你破案项目\韩文字体"
OUT = r"C:\Users\whyomi\Desktop\whyomi\AI小手机\agent搭建\float-clean\public\fonts"

UNICODES = "U+0020-007E,U+00B7,U+2018-201D,U+2026,U+3000-303F,U+3131-318E,U+AC00-D7A3"

PAIRS = [
    ("ANDONG 264 TTF.ttf", "hand-other.woff2"),
    ("gangwoneduhyeonokt.ttf", "hand-yerin.woff2"),
    ("Cafe24Shiningstar.ttf", "hand-seongje.woff2"),
    ("SimKyungha.ttf", "hand-hanwoo.woff2"),
]

for src, out in PAIRS:
    target = os.path.join(OUT, out)
    sys.argv = [
        "fontTools.subset",
        os.path.join(SRC, src),
        "--unicodes=" + UNICODES,
        "--flavor=woff2",
        "--output-file=" + target,
        "--layout-features=kern,liga",
    ]
    subset_main()
    print(out, "{0:.0f} KB".format(os.path.getsize(target) / 1024))
