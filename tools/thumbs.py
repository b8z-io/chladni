#!/usr/bin/env python3
"""Redraws web/thumbs, the pictures in the scene browser. Needs playwright, Pillow and the app running: tools/thumbs.py http://localhost:8080"""
import io, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright
url, web = sys.argv[1].rstrip('/'), pathlib.Path(__file__).resolve().parent.parent / 'web'
extra = {'milkdrop': '&trans=0', 'aurora': '&bright=1.8', 'terrain': '&bright=1.8', 'ribbons': '&bright=2', 'ripples': '&bright=1.6', 'swarm': '&bright=1.5', 'lasers': '&bright=1.6'}
names = sys.argv[2:] or sorted([f.stem for f in (web / 'scenes').glob('*.frag')] + ['milkdrop', 'swarm'])
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    for n in names:
        page = b.new_page(viewport={'width': 960, 'height': 540}); page.goto(f'{url}/?source=demo&ui=0&scale=.7&scene={n}{extra.get(n, "")}'); page.wait_for_timeout(8000 if n == 'milkdrop' else 5000)
        page.evaluate("document.getElementById('toast').style.display='none'"); im = Image.open(io.BytesIO(page.screenshot())).convert('RGB').resize((320, 180), Image.LANCZOS); (web / 'thumbs').mkdir(exist_ok=True); im.save(web / 'thumbs' / f'{n}.jpg', quality=78); page.close()
