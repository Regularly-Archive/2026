"""Check SVG geometry, clipping and hit targets across the compact layouts."""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / '御剑灵阵 · 青元剑诀.html'
TARGETS = (
    '#music', '#capture', '#fullscreen', '#guide', '#camera',
    '#enter', '#auto', '#clean', '#forms button'
)
SIZES = [(1440, 900), (1024, 768), (830, 660), (390, 844), (365, 700),
         (320, 568), (300, 568), (758, 400), (667, 375), (568, 320)]

VERIFY = """selector => [...document.querySelectorAll(selector)].flatMap(node => {
    const icon = node.querySelector('svg');
    const use = icon?.querySelector('use');
    const bounds = icon?.getBoundingClientRect();
    const geometry = use?.getBBox();
    if (!geometry?.width || !geometry?.height ||
        !document.querySelector(use.getAttribute('href')) ||
        bounds.width < 12 || bounds.height < 12 ||
        bounds.left < 0 || bounds.top < 0 ||
        bounds.right > innerWidth || bounds.bottom > innerHeight) {
      return [[node.id || node.textContent, 'icon not visible', bounds?.toJSON()]];
    }
    if (getComputedStyle(icon).stroke === 'none') return [[node.id, 'no stroke']];
    if (node.tagName === 'BUTTON') {
      const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      if (!node.contains(hit)) return [[node.id, 'obscured', hit?.outerHTML.slice(0, 140)]];
    }
    return [];
})"""


def check(page, url, width, height):
    page.set_viewport_size({'width': width, 'height': height})
    page.goto(url)
    expected = len(TARGETS) + 4
    assert page.locator(','.join(TARGETS)).count() == expected
    problems = page.evaluate(VERIFY, ','.join(TARGETS + ('.brand', '#hint')))
    assert not problems, (width, height, problems)
    page.click('#guide')
    assert page.locator('#catalog button').count() == 5
    assert not page.evaluate(VERIFY, '#close')
    for index in range(1, 6):
        selector = f'#catalog button:nth-child({index})'
        page.locator(selector).scroll_into_view_if_needed()
        problems = page.evaluate(VERIFY, selector)
        assert not problems, (width, height, problems)
    page.keyboard.press('Escape')
    page.click('#clean')
    assert not page.evaluate(VERIFY, '#restore')
    page.click('#restore')
    page.click('#enter')
    assert not page.evaluate(VERIFY, '#leave')
    page.click('#leave')


with sync_playwright() as playback:
    browser = playback.chromium.launch(channel=sys.argv[1] if len(sys.argv) > 1 else 'chrome')
    page = browser.new_page(offline=True, reduced_motion='reduce')
    problems = []
    page.on('pageerror', lambda msg: problems.append(str(msg)))
    for width, height in SIZES:
        check(page, PAGE.as_uri(), width, height)
        print(f'{width} × {height} passed', flush=True)
    assert not problems, problems
    page = browser.new_page(offline=True, java_script_enabled=False, viewport={'width': 320, 'height': 568})
    page.goto(PAGE.as_uri())
    assert not page.evaluate(VERIFY, ','.join(TARGETS + ('.brand', '#hint')))
    page.screenshot(path=ROOT / 'qa' / 'icons-320.png')
    browser.close()
