import sys
from pathlib import Path
from time import time

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from src.pack_gesture import bundle
from playwright.sync_api import sync_playwright

page = root / "qa" / "hands-test.html"
html = """<!doctype html><meta charset="utf-8">
<video muted playsinline></video><canvas></canvas>
<button onclick="ctrl.toggle()">Camera</button>
<script>
window.framesDone = 0;
window.errs = [];
window.phases = [];
window.urls = 0;
const make = URL.createObjectURL.bind(URL);
URL.createObjectURL = x => {window.urls++; return make(x)};
</script>
<script>
""" + bundle((root/'gesture.js').read_text(encoding="utf-8")).replace(
    "hands.onResults(data => results(model.owner, data));",
    "hands.onResults(data => {framesDone++;results(model.owner,data)});"
).replace(
    "discard(model);", "console.log('model error', String(_));discard(model);"
) + """
</script><script>
const ctrl = createGesture({
  video:document.querySelector('video'),canvas:document.querySelector('canvas'),
  status:(p,msg)=>{phases.push(p);console.log('phase', p, msg)},
  point(){},choose(){},error:(msg)=>{errs.push(msg);console.log('ERR',msg)}
});
</script>"""
if "--cpu" in sys.argv:
    html = html.replace('maxNumHands: 1', 'maxNumHands: 1, useCpuInference: true')
page.write_text(html, encoding="utf-8")
print("html length",page.stat().st_size)
with sync_playwright() as runtime:
    b = runtime.chromium.launch(channel="chrome",headless=True,
        args=["--disable-background-networking","--use-fake-device-for-media-stream",
              "--use-fake-ui-for-media-stream","--use-angle=swiftshader",
              "--enable-unsafe-swiftshader"])
    p = b.new_page(offline=True)
    http = []
    p.on("console",lambda msg: print("LOG",msg.text[:300]))
    p.on("pageerror",lambda err: print("ERROR",str(err)[:500]))
    p.on("request",lambda req: http.append(req.url) if req.url.startswith("http") else None)
    p.on("requestfailed", lambda req: print("FAILED",req.url[:100],req.failure))
    start=time()
    p.goto(page.as_uri())
    print("Loaded",time()-start,p.evaluate("[urls,typeof window.Hands]"))
    assert p.evaluate("urls === 0")
    for turn in range(2):
        start=time()
        p.evaluate("framesDone=0")
        p.click("button")
        p.wait_for_function("framesDone>=4 || errs.length>0", timeout=60000)
        print("observed", time()-start, p.evaluate("[framesDone, errs, urls, phases]"))
        assert p.evaluate("framesDone>=4 && !errs.length")
        p.click("button")
        p.wait_for_function("phases.at(-1)==='off'")
        assert p.evaluate("document.querySelector('video').srcObject===null")
    print("network requests",http)
    assert not http
    b.close()
