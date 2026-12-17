from pathlib import Path
from playwright.sync_api import sync_playwright
dir=Path(__file__).resolve().parent
game=dir.parent/'御剑灵阵 · 青元剑诀.html'
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--disable-extensions','--no-first-run','--enable-unsafe-swiftshader','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    t=b.new_page(viewport={'width':1440,'height':900},offline=True)
    t.set_default_timeout(9000)
    errors=[]
    def error(e):
        print('ERROR',e,flush=True)
        errors.append(str(e))
    t.on('pageerror',error)
    t.on('request',lambda req:error(req.url[:60]) if req.url.startswith('http') else None)
    t.goto(game.as_uri())
    t.evaluate('document.fonts.ready')
    def snap(n,ms=210):
        t.wait_for_timeout(ms)
        t.screenshot(path=dir/('qing'+str(n)+'.jpg'),type='jpeg',quality=93)
        print(n,t.inner_text('#name'),t.inner_text('#task'),flush=True)
    def wait(n):
        t.wait_for_function("name=>document.getElementById('name').textContent===name",arg=n)
    def hold(ms,num):
        t.mouse.down()
        t.wait_for_timeout(ms)
        snap(num)
        t.mouse.up()
    snap('home')
    t.click('#enter')
    snap('bamboo')
    t.mouse.move(720,350)
    hold(2300,1)
    wait('剑影分光')
    snap(2)
    for x,y in [(522,459),(720,218),(918,459)]:
        t.mouse.move(x,y)
        t.wait_for_timeout(160)
    wait('护体剑盾')
    t.keyboard.down('Space')
    snap(3,1700)
    t.wait_for_function("document.querySelector('#task').innerText.includes('已挡下')")
    t.keyboard.up('Space')
    wait('辟邪神雷')
    hold(1100,4)
    t.wait_for_timeout(740)
    hold(1100,'4b')
    wait('大庚剑阵')
    snap('5a')
    for key in ['1','2','3']: t.keyboard.press(key)
    snap('5b')
    hold(1750,5)
    t.wait_for_selector('#victory[open]')
    snap('victory')
    t.click('#claim')
    assert t.inner_text('#epithet')=='七十二剑全阵'
    snap('reward')
    t.reload()
    t.keyboard.press('3')
    assert t.inner_text('#epithet')=='七十二剑全阵'
    t.click('#guide')
    snap('guide')
    t.keyboard.press('Escape')
    t.set_viewport_size({'width':390,'height':844})
    t.keyboard.press('1')
    snap('mobile',1300)
    t.click('#enter')
    snap('mobilegame')
    t.click('#leave')
    t.keyboard.press('4')
    snap('mobile4',1200)
    assert not errors,errors
    print('passed',flush=True)
    b.close()
