"""Exercise the split web build, including same-origin camera model loading."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def verify(url):
    with sync_playwright() as runner:
        browser = runner.chromium.launch(channel='chrome', args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'
        ])
        page = browser.new_page(viewport={'width': 320, 'height': 568},
                                reduced_motion='reduce')
        failures = []
        requests = []
        page.on('pageerror', lambda err: failures.append(str(err)))
        page.on('request', lambda req: requests.append(req.url))
        page.on('requestfailed', lambda req: failures.append(str(req.failure)))
        page.on('response', lambda res: failures.append(str(res.status)) if res.status >= 400 else None)
        response = page.goto(url, timeout=25000)
        assert response.ok, response.status
        assert page.locator('#forms svg use').count() == 5
        assert page.evaluate("document.getElementById('lake').naturalWidth") > 1000
        assert not any('/hands/' in request for request in requests)
        page.click('#guide')
        assert page.locator('#catalog svg use').count() == 5
        page.keyboard.press('Escape')
        page.click('#camera')
        try:
            page.wait_for_function("document.getElementById('cam-label').textContent==='等待手势'", timeout=40000)
        except Exception:
            print('Camera:', page.inner_text('#cam-label'), page.inner_text('#toast'), failures, flush=True)
            raise
        assert any('/hands/' in request for request in requests)
        assert page.evaluate("document.getElementById('cam-video').videoWidth") > 0
        page.click('#stop-cam')
        assert page.evaluate("document.getElementById('cam-video').srcObject") is None
        assert not failures, failures
        print('Icons, background, and lazy camera startup passed', flush=True)
        browser.close()


if len(sys.argv) > 1:
    verify(sys.argv[1])
else:
    handler = partial(Handler, directory=str(ROOT / 'edgeone-public'))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            verify(f'http://127.0.0.1:{server.server_port}/')
        finally:
            server.shutdown()
