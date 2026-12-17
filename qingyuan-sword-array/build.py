"""Build an offline-first, standalone edition. Requires only Python 3."""
from pathlib import Path
from base64 import b64encode
from html import escape
import json
import re
import argparse
from src.pack_gesture import bundle
base = Path(__file__).resolve().parent
src = base / 'src'
def read(p):
    return p.read_text(encoding='utf-8')
def encode(p):
    return b64encode(p.read_bytes()).decode()
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--web', action='store_true', help='Write the EdgeOne deployment in edgeone-public/')
web = parser.parse_args().web
public = base / 'edgeone-public'
assets = public / 'assets'
out = public / 'index.html' if web else base / '御剑灵阵 · 青元剑诀.html'
page = read(src / 'index.tpl')
page = page.replace('/*STYLE*/', read(src / 'style.css') + '\n' + read(src/'trial.css'))
page = page.replace('/*FONT*/', '/*\n' + read(src/'OFL.txt') + '\n*/\n@font-face{font-family:Brush;src:url(data:font/woff2;base64,' + encode(src/'qing.woff2') + ') format("woff2");font-display:swap}')

icons = read(src / 'icons.svg')
icon_ids = set(re.findall(r'<symbol id="icon-([\w-]+)"', icons))

def icon(name):
    if name not in icon_ids:
        raise ValueError(f'Missing icon: {name}')
    return f'<svg class="ui-icon" aria-hidden="true" focusable="false"><use href="#icon-{name}"/></svg>'

forms = json.loads(read(src / 'forms.json'))
form_buttons, catalog_buttons = [], []
for index, (name, epithet, pose, description) in enumerate(forms):
    attributes = (
        f'type="button" data-mode="{index}" aria-pressed="{str(index == 0).lower()}" '
        f'title="{escape(f"{name} · {epithet} ({index + 1})")}"'
    )
    glyph = icon(f'form-{index}')
    form_buttons.append(
        f'<button class="form" {attributes}><span class="coin">{glyph}<b></b></span>{escape(name)}</button>'
    )
    catalog_buttons.append(
        f'<button {attributes}><kbd>{index + 1}</kbd>{glyph}'
        f'<div><strong>{escape(name)}</strong><span>{escape(pose)}</span>'
        f'<small>{escape(description)}</small></div></button>'
    )

page = re.sub(r'\{\{icon:([\w-]+)\}\}', lambda match: icon(match[1]), page)
page = page.replace('{{symbols}}', icons)
page = page.replace('{{forms}}', '\n'.join(form_buttons)).replace('{{catalog}}', '\n'.join(catalog_buttons))
forms_data = json.dumps([form[:2] for form in forms], ensure_ascii=False)
page = page.replace('{{forms-data}}', forms_data.replace('<', r'\u003c'))
scripts = [base/'audio.js',base/'gesture.js',src/'art.js',src/'bamboo.js',
           src/'magic.js',src/'trial.js',src/'scene.js',src/'app.js']
app = '\n;\n'.join(
    bundle(read(p), assets / 'hands' if web else None) if p.name == 'gesture.js' else read(p)
    for p in scripts
)
if web:
    def emit_asset(name, data):
        from hashlib import sha256
        name = Path(name)
        filename = f'{name.stem}-{sha256(data).hexdigest()[:12]}{name.suffix}'
        (assets / filename).write_bytes(data)
        return 'assets/' + filename

    scenery = emit_asset('sea.webp', (src / 'sea.webp').read_bytes())
    app_url = emit_asset('game.js', app.encode('utf-8'))
    page = page.replace('LAKE_IMAGE', scenery)
    page = page.replace('<script>\n/*SCRIPTS*/\n</script>', f'<script defer src="{app_url}"></script>')
else:
    page = page.replace('LAKE_IMAGE', 'data:image/png;base64,' + encode(src / 'sea.png'))
    page = page.replace('/*SCRIPTS*/', app)
out.write_text(page, encoding='utf-8')
print(f'{out.name} ({out.stat().st_size:,} bytes)')
