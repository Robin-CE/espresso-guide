"""Real-scroll regression: SHOE_CHROME=/path/to/chrome python tests/desktop-filter-scroll.py URL."""
import os
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1]
with sync_playwright() as pw:
    proxy = os.getenv('HTTPS_PROXY') if url.startswith('https:') else None
    browser = pw.chromium.launch(executable_path=os.getenv('SHOE_CHROME'),
        proxy={'server':proxy} if proxy else None, args=['--no-sandbox','--disable-dev-shm-usage'])
    for width,height in [(1280,600),(720,480),(1536,704)]:
        page = browser.new_page(viewport={'width':width,'height':height},ignore_https_errors=bool(proxy))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url,wait_until='load')
        # Scroll from the results side, not a nested or focused filter pane.
        # Avoid locator.click() and scrollIntoView: both can mask unreachable controls.
        def wheel_until_visible(selector):
            page.mouse.move(width-22,height//2)
            for _ in range(14):
                r = page.locator(selector).bounding_box()
                if r and r['y'] >= 0 and r['y']+r['height'] <= height:
                    return r
                page.mouse.wheel(0,100 if not r or r['y']>=0 else -100)
                page.wait_for_timeout(40)
            raise AssertionError(f'{selector} unreachable at {width}x{height}: {r}')
        def click_center(r):
            page.mouse.click(r['x']+r['width']/2,r['y']+r['height']/2)
        click_center(wheel_until_visible('#more-filters > summary'))
        assert page.locator('#more-filters').get_attribute('open') is not None
        click_center(wheel_until_visible('#er-min'))
        assert page.locator('#er-min').evaluate('el => el === document.activeElement')
        page.keyboard.type('75')
        assert 'ER ≥ 75%' in page.locator('#active-filter-summary').inner_text()
        # A bottom-most control in the same section remains accessible, too.
        click_center(wheel_until_visible('#stack-max'))
        assert page.locator('#stack-max').evaluate('el => el === document.activeElement')
        assert not errors,errors
        print(f'PASS {width}x{height}: page wheel reaches More filters, ER and bottom stack field')
        page.close()
