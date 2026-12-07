"""Read-only browser/byte verification for an exact local or deployed shoe release."""
import argparse,contextlib,functools,hashlib,json,os,re,threading,urllib.request
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
FILES=('index.html','app.js','data.js','catalogue.html','catalogue.js')
LIVE='https://robin-ce.github.io/espresso-guide/shoe-energy/'
def sha(b):return hashlib.sha256(b).hexdigest()
@contextlib.contextmanager
def serve(root):
 class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
 with ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root))) as srv:
  t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
  try:yield f'http://127.0.0.1:{srv.server_port}/'
  finally:srv.shutdown();t.join()
def smoke(browser,url,manifest,ignore_certs):
 page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,ignore_https_errors=ignore_certs)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 response=page.goto(url,wait_until='load',timeout=25000);assert response and response.ok
 assert page.evaluate('window.SHOE_DATA.snapshot')==manifest['snapshot']
 effective=page.evaluate('window.CATALOGUE.metadata')
 assert effective['review_rows']==manifest['source_reviews']
 assert effective['ranking_source_counts']==manifest['ranking_source_counts']
 assert page.locator('#n-both').inner_text()==f"{effective['review_rows']:,}"
 assert page.locator('#n-rr').inner_text()==f"{effective['ranking_source_counts']['runrepeat']['forefoot']:,}"
 assert page.locator('#n-rt').inner_text()==f"{effective['ranking_source_counts']['rtings']['forefoot']:,}"
 assert page.locator('#n-shoes').inner_text()==f"{manifest['filtered_models']:,}"
 assert page.locator('#snapshot-badge').inner_text()==manifest['snapshot_label']
 assert page.locator('#eligibility-select').input_value()=='all'
 def state():
  ids=page.locator('#shoe-list [data-open]').evaluate_all('els=>els.map(e=>e.dataset.open)')
  count=page.locator('#result-count').inner_text()
  assert ids and len(ids)==len(set(ids)) and len(ids)==int(re.search(r'(\d+) found',count)[1])
  return ids,count,page.locator('#active-filter-summary').inner_text()
 first=state()
 for attr,val in [('lab','runrepeat'),('lab','combined'),('lab','rtings'),('terrain','trail')]:
  before=state();b=page.locator(f'[data-{attr}="{val}"]');b.click();after=state()
  assert b.get_attribute('aria-pressed')=='true' and val in after[2].lower() and before[0]!=after[0]
 page.locator('#reset').click();assert state()==first and page.locator('#eligibility-select').input_value()=='all'
 case=manifest['sample']
 page.locator(f'[data-open="{case["slug"]}"]').click()
 detail=page.locator('#detail-content').inner_text();assert all(x in detail for x in case['detail_contains'])
 page.locator('#close-dialog').click()
 absent=manifest['missing_lab']
 assert page.evaluate('o=>!window.SHOE_DATA.shoes.find(s=>s.slug===o.slug).labs[o.lab]?.forefoot',absent)
 page.locator(f'[data-open="{absent["slug"]}"]').click()
 assert 'Not reported' in page.locator('#detail-content').inner_text()
 page.locator('#close-dialog').click();page.locator(f'[data-add="{absent["slug"]}"]').click()
 page.locator(f'[data-lab="{absent["lab"]}"]').click();page.locator('[data-page=compare]').click()
 assert 'Not reported' in page.locator('#compare-list').inner_text()
 page.locator('#open-full-catalogue').click();page.wait_for_url('**/catalogue.html')
 assert page.evaluate('window.CATALOGUE.records.length')==effective['review_rows']
 page.locator('#rank').click()
 assert page.locator('#rank').get_attribute('aria-pressed')=='true'
 assert not errors,errors
 page.close()
ap=argparse.ArgumentParser()
ap.add_argument('--manifest',type=Path,required=True)
ap.add_argument('--site',type=Path,required=True)
ap.add_argument('--phase',choices=['candidate','live','both'],required=True)
a=ap.parse_args()
raw=a.manifest.read_bytes();m=json.loads(raw);site=a.site.resolve()
assert set(m['asset_sha256'])==set(FILES)
for n in FILES:
 assert sha((site/n).read_bytes())==m['asset_sha256'][n],n
if a.phase in ('live','both'):
 for n in FILES:
  with urllib.request.urlopen(LIVE+n+'?gate='+m['asset_sha256'][n],timeout=20) as res:
   assert res.status==200 and res.geturl().startswith(LIVE+n)
   assert sha(res.read(5000000))==m['asset_sha256'][n],n
with sync_playwright() as p:
 proxy=os.getenv('HTTPS_PROXY') if a.phase in ('live','both') else None
 params={'executable_path':os.getenv('SHOE_CHROME') or None,'args':['--no-sandbox','--disable-dev-shm-usage']}
 if proxy:params['proxy']={'server':proxy,'bypass':'localhost,127.0.0.1'}
 browser=p.chromium.launch(**params)
 if a.phase in ('candidate','both'):
  with serve(site) as url:smoke(browser,url,m,False)
 if a.phase in ('live','both'):smoke(browser,LIVE,m,bool(proxy))
 print(json.dumps({'status':'passed','manifest_sha256':sha(raw),'phase':a.phase,'snapshot':m['snapshot'],'data_sha256':m['asset_sha256']['data.js'],'chromium':browser.version,'viewport':'390x844','exact_https_checked':a.phase in ('live','both')}))
