"""Read-only browser regressions. From shoe-energy/: SHOE_CHROME=... python tests/view-contract.py http://127.0.0.1:8000"""
import os
import sys
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip('/') + '/'
with sync_playwright() as pw:
    proxy = os.getenv('HTTPS_PROXY') if base.startswith('https:') else None
    browser = pw.chromium.launch(executable_path=os.getenv('SHOE_CHROME'),
        proxy={'server':proxy} if proxy else None, args=['--no-sandbox','--disable-dev-shm-usage'])
    for width,height in [(390,844),(1363,936)]:
        mobile = width == 390
        errors = []
        ctx = browser.new_context(viewport={'width':width,'height':height},
                                  is_mobile=mobile,has_touch=mobile,ignore_https_errors=bool(proxy))
        page = ctx.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        # Isolate clipboard from the user. Test both a successful write and denied permission.
        page.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{
          async writeText(value){
            if(window.denyCopy)throw new Error('test denied');
            window.testLink=value;
          }
        }});""")
        loc = page.locator
        def select(id_, val):
            loc('#'+id_).select_option(val)
        def search(q):
            loc('#search').fill(q)
            expect(loc('#active-filter-summary')).to_contain_text('Search: '+q)
        def count(n):
            expect(loc('#shoe-list .shoe')).to_have_count(n)
        def params():
            return parse_qs(urlsplit(page.url).query)
        def check_copy():
            loc('#copy-link').click()
            expect(loc('#copy-feedback')).to_have_text('Link copied.')
            assert page.evaluate('window.testLink') == page.url
            page.evaluate('window.denyCopy=true')
            loc('#copy-link').click()
            expect(loc('#manual-link')).to_be_visible()
            assert loc('#manual-link').input_value()==page.url
            assert loc('#manual-link').evaluate('el=>el===document.activeElement&&el.selectionEnd===el.value.length')
            page.evaluate('window.denyCopy=false')
        def check_layout():
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        page.goto(base)
        count(60)
        check_layout()
        assert loc('#n-both').inner_text().replace(',','')==str(page.evaluate('window.CATALOGUE.records.length'))
        assert loc('#n-shoes').inner_text().replace(',','')==str(page.evaluate('window.SHOE_DATA.shoes.length'))
        for metric in ['models_with_er','models_without_er']:
            assert str(page.evaluate('k=>window.CATALOGUE.metadata[k]',metric)) in loc('#scope-counts').inner_text().replace(',','')
        snap=loc('#snapshot-badge').inner_text()
        loc('#load-more').click()
        count(120)
        assert page.evaluate("document.activeElement===document.querySelectorAll('[data-open]')[60]")
        loc('#more-filters summary').click()
        search('Streakfly 2')
        select('plate-select','carbon')
        count(1)
        expect(loc('.shoe')).to_contain_text('Carbon Fiber')
        select('plate-select','other')
        count(0)
        select('plate-select','none')
        search('Adizero Pacer')
        count(1)
        select('plate-select','unknown')
        count(0)
        search('Arahi 9')
        count(1)
        select('plate-select','carbon')
        search('Aero Elite')
        count(1)
        select('structure-select','rods')
        count(0)
        search('Adios Pro 4')
        loc('[data-lab=runrepeat]').click()
        for id_ in ['er-min','er-max']:
            loc('#'+id_).fill('80.3')
        count(1)
        expect(loc('.shoe')).to_contain_text('Carbon Fiber Rods')
        expect(loc('.shoe')).to_contain_text('80.3% ER')
        expect(loc('.shoe')).to_contain_text('Mirror')
        assert params()['structure']==['rods']
        check_copy()
        page.reload()
        count(1)
        check_layout()
        expect(loc('#structure-select')).to_have_value('rods')
        expect(loc('#er-min')).to_have_value('80.3')
        loc('[data-open]').click()
        expect(loc('#close-dialog')).to_be_focused()
        page.keyboard.press('Shift+Tab')
        assert page.evaluate("document.activeElement.closest('[role=dialog]')!==null")
        page.keyboard.press('Tab')
        expect(loc('#close-dialog')).to_be_focused()
        page.keyboard.press('Escape')
        expect(loc('[data-open]')).to_be_focused()
        select('evidence','primary')
        count(0)
        select('evidence','all')
        loc('[data-add]').click()
        expect(loc('[data-add]')).to_be_focused()
        loc('[data-page=compare]').click()
        page.reload()
        expect(loc('#compare-list')).to_be_visible()
        expect(loc('#compare-list')).to_contain_text('Adios Pro 4')
        loc('[data-remove]').click()
        loc('[data-page=ranking]').click()
        loc('#reset').click()
        count(60)
        assert not params()
        loc('[data-lab=combined]').click()
        select('evidence','primary')
        for z in ['forefoot','heel']:
            loc('[data-zone='+z+']').click()
            wanted = page.evaluate("""zone=>window.SHOE_DATA.shoes.filter(s=>
              s.terrain==='road'&&['rtings','runrepeat'].every(k=>{
                const m=window.SHOE_DATA.current_projection.models[s.slug]?.[k];
                return m?.verified&&m.verified_zones.includes(zone)&&Number.isFinite(s.labs[k]?.[zone+'_ratio']);
              })).map(s=>s.slug)""",z)
            got=loc('[data-open]').evaluate_all('els=>els.map(e=>e.dataset.open)')
            assert set(got)==set(wanted),(z,len(got),len(wanted))
        loc('[data-terrain=trail]').click()
        select('plate-select','conflict')
        search('Tecton X 4')
        count(1)
        expect(loc('.shoe')).to_contain_text('Plate conflict')
        loc('[data-open]').click()
        expect(loc('#detail-content')).to_contain_text('PEBA')
        expect(loc('#detail-content')).to_contain_text('parallel carbon plates')
        page.keyboard.press('Escape')
        loc('[data-page=about]').click()
        n,missing=page.evaluate("""()=>{let t=window.SHOE_DATA.shoes.filter(x=>x.terrain==='trail');
            return [t.length,t.filter(x=>x.trail_metrics?.lug_depth_mm==null).length]}""")
        expect(loc('#coverage-gaps')).to_contain_text(f'{n} trail models: {missing} without lug depth')
        page.goto(base+'catalogue.html?view=ranking')
        check_layout()
        assert loc('#snapshot').inner_text().upper()==snap.upper()
        loc('#q').fill('Adios Pro 4')
        select('lab','runrepeat')
        for id_ in ['er-min','er-max']:
            loc('#'+id_).fill('80.3')
        expect(loc('.entry')).to_have_count(1)
        expect(loc('.stat')).to_have_text('80.3%')
        expect(loc('.source')).to_contain_text('Measurement: Mirror')
        check_copy()
        loc('#all').click()
        assert 'view' not in params()
        page.reload()
        expect(loc('#all')).to_have_attribute('aria-pressed','true')
        expect(loc('#q')).to_have_value('Adios Pro 4')
        expect(loc('#er-max')).to_have_value('80.3')
        select('evidence','primary')
        expect(loc('.entry')).to_have_count(0)
        loc('#reset-all').click()
        assert not params()
        loc('#rank').click()
        select('evidence','primary')
        for z,name in [('6','forefoot'),('7','heel')]:
            select('zone',z)
            want=page.evaluate("""([z,zone])=>window.CATALOGUE.records.filter(r=>
              Number.isFinite(r[z])&&r[11].verified&&r[11].verified_zones.includes(zone)).length""",[z,name])
            assert int(loc('#shown').inner_text().split()[0])==want
        loc('#reset-all').click()
        loc('#q').fill('Ultraboost Light')
        select('lab','runrepeat')
        expect(loc('.entry')).to_have_count(0)
        select('zone','7')
        expect(loc('.entry')).to_have_count(1)
        select('evidence','primary')
        expect(loc('.entry')).to_have_count(0)
        check_layout()
        # Reject a cached incompatible data file on both pages instead of displaying stale totals.
        page.route('**/data.js*',lambda route:route.fulfill(content_type='application/javascript',body='window.SHOE_DATA={shoes:[]};'))
        page.goto(base)
        expect(loc('#load-error')).to_be_visible()
        expect(loc('#search')).to_be_disabled()
        page.goto(base+'catalogue.html')
        expect(loc('#totals')).to_contain_text('could not be validated')
        expect(loc('#q')).to_be_disabled()
        assert not errors,errors
        print(f'PASS {width}x{height}: counts, progressive rendering, plate, zone provenance, ER boundaries, modal, copy/fallback, compare, reload, reset, disputed and historical zones')
        ctx.close()
    browser.close()
