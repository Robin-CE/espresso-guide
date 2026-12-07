import os,sys
from playwright.sync_api import sync_playwright
base=sys.argv[1].rstrip('/')
prox=os.getenv('HTTPS_PROXY') if base.startswith('https:') else None
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['SHOE_CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'],proxy={'server':prox} if prox else None)
 for width,height in [(390,844),(1280,600)]:
  pg=b.new_page(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,ignore_https_errors=bool(prox));errors=[]
  pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.goto(base+'/')
  assert pg.locator('#snapshot-badge').inner_text()=='SNAPSHOT · 7 DEC 2026'
  assert [pg.locator('#'+n).inner_text() for n in ('n-both','n-rr','n-rt','n-shoes')]==['1,005','565','322','712']
  assert pg.locator('#eligibility-select').input_value()=='all'
  pg.locator('[data-terrain=trail]').click();pg.locator('#search').fill('Tecton X 4')
  btn=pg.locator('[data-open=hoka-tecton-x-4]');btn.wait_for()
  pg.wait_for_function("document.querySelectorAll('#shoe-list .shoe').length === 1")
  assert '72.2% ER' in pg.locator('.shoe').inner_text()
  btn.click();dt=pg.locator('#detail-content').inner_text()
  for a in ('72.2','72.0','266','38.5','29.7','PEBA','Not reported'):assert a in dt,(a,dt)
  assert 'RTINGS table primary foam' not in dt
  pg.goto(base+'/catalogue.html?view=ranking')
  pg.locator('#q').fill('Tecton X 4');pg.locator('#lab').select_option('runrepeat')
  assert pg.locator('.entry').count()==1
  assert pg.locator('.stat').inner_text()=='72.2%'
  assert 'two parallel carbon plates' in pg.locator('.entry').inner_text()
  pg.locator('#zone').select_option('7');assert pg.locator('.stat').inner_text()=='72.0%'
  assert pg.locator('.entry a').get_attribute('href')=='https://runrepeat.com/hoka-tecton-x-4'
  assert not errors,errors
  print(f'PASS {width}x{height}: live counts, both views, trail, missing RTINGS lab, exact original and both ER zones')
  pg.close()
