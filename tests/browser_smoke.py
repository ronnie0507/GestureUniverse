"""Headless browser smoke test; the camera is a synthetic Chromium device."""
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import server
server.check()
httpd=server.ThreadingHTTPServer(("127.0.0.1",0),server.API)
threading.Thread(target=httpd.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{httpd.server_port}"
out=ROOT/"reports"/"local"
out.mkdir(parents=True,exist_ok=True)
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--enable-webgl","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        context=browser.new_context(viewport={"width":1366,"height":768},permissions=["camera"])
        page=context.new_page()
        page.on("pageerror",lambda e: print("BROWSER ERROR:",e,flush=True))
        page.goto(url+"?check&camera=1",wait_until="domcontentloaded",timeout=120000)
        expect(page.locator("#camCheck")).to_have_attribute("data-ok","yes",timeout=120000)
        expect(page.locator("#handCheck")).to_have_attribute("data-ok","yes",timeout=120000)
        expect(page.locator("#modelCheck")).to_have_attribute("data-ok","yes",timeout=120000)
        expect(page.locator("#dbCheck")).to_have_attribute("data-ok","yes")
        expect(page.locator("#scene")).to_have_attribute("data-drawn","yes",timeout=120000)
        page.screenshot(path=str(out/"synthetic-camera.png"))
        page.locator("#testCam").click()
        expect(page.locator("#camCheck")).to_have_text("Camera · Off")
        page.locator("#hideChecks").click()
        expect(page.locator("#title")).to_have_text("Saturn")
        page.screenshot(path=str(out/"explorer.png"))
        page.locator("#next").click()
        expect(page.locator("#title")).to_have_text("Uranus")
        page.locator("#previous").click()
        expect(page.locator("#title")).to_have_text("Saturn")
        page.locator("#lab").click()
        expect(page.locator("#modalTitle")).to_have_text("Model lab")
        page.screenshot(path=str(out/"model-lab.png"))
        page.locator("#close").click()
        page.locator("#recheck").click()
        page.locator("#testCam").click()
        expect(page.locator("#camCheck")).to_have_attribute("data-ok","yes",timeout=120000)
        expect(page.locator("#handCheck")).to_have_attribute("data-ok","yes",timeout=120000)
        page.locator("#testCam").click()
        expect(page.locator("#camCheck")).to_have_text("Camera · Off")
        browser.close()
    print("PASS: real WebGL rendering, navigation, model lab, synthetic camera start and stop")
finally:
    httpd.shutdown()
    httpd.server_close()
