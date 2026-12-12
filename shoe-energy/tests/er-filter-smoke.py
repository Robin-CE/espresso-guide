"""Run: SHOE_CHROME=/path/to/chrome python tests/er-filter-smoke.py http://127.0.0.1:8000"""
import os
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1].rstrip('/')
with sync_playwright() as p:
    proxy = os.getenv('HTTPS_PROXY') if url.startswith('https:') else None
    browser = p.chromium.launch(
        executable_path=os.getenv('SHOE_CHROME'),
        proxy={'server':proxy} if proxy else None,
        args=['--no-sandbox','--disable-dev-shm-usage'])
    for width,height in [(390,844),(1280,900)]:
        mobile = width == 390
        page = browser.new_page(ignore_https_errors=bool(proxy), viewport={'width':width,'height':height},
                                is_mobile=mobile, has_touch=mobile)
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'/')
        def ids():
            while page.locator('#load-more').is_visible():
                page.locator('#load-more').click()

            return set(page.locator('#shoe-list [data-open]').evaluate_all('els=>els.map(x=>x.dataset.open)'))
        def lay():
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        def choose(attr,value):
            page.locator(f'[data-{attr}={value}]').click()
        def fill(id,value):
            page.locator('#'+id).fill(value)
        def range_(lo, hi):
            fill('er-min',lo)
            fill('er-max',hi)
        def clear():
            page.locator('#reset').click()
        initial=ids()
        page.locator('#more-filters summary').click()
        lay()
        range_('75','80')
        assert page.locator('#advanced-filter-count').inner_text()=='1 active'
        assert 'ER 75–80%' in page.locator('#active-filter-summary').inner_text()
        assert 'nike-vomero-premium' in ids()
        def check(labs,zone,lo,hi,terrain='road'):
            want=page.evaluate('''([labs,z,lo,hi,t])=>window.SHOE_DATA.shoes.filter(s=>
                (s.terrain||'road')===t && labs.every(k=>{
                    const m=s.labs[k];
                    const x=m?.[z], d=window.SHOE_DATA.catalogue_dispositions?.[m?.source_url];
                    return Number.isFinite(x) && Number(x.toFixed(1))>=lo && Number(x.toFixed(1))<=hi &&
                      !(d?.status==='pending_source_conflict' && d.zone===z) &&
                      (labs.length===1 || (m.weight>0 && Number.isFinite(m[z+'_ratio'])));
                })).map(s=>s.slug)''',[labs,zone,lo,hi,terrain])
            assert want and ids()==set(want),(labs,zone,len(ids()),len(want))
        check(['rtings'],'forefoot',75,80)
        choose('lab','runrepeat')
        assert 'nike-vomero-premium' not in ids()
        range_('64.4','64.4')
        assert 'nike-vomero-premium' in ids()
        choose('zone','heel')
        assert 'nike-vomero-premium' not in ids()
        range_('','64')
        check(['runrepeat'],'heel',0,64)
        assert 'nike-vomero-premium' in ids()
        choose('lab','combined')
        range_('65','85')
        check(['rtings','runrepeat'],'heel',65,85)
        assert 'both labs must match' in page.locator('#er-source-label').inner_text()
        assert 'nike-vomero-premium' not in ids()
        fill('weight-max','0')
        assert not ids()
        fill('weight-max','')
        choose('terrain','trail')
        check(['runrepeat'],'heel',65,85,'trail')
        range_('80','70')
        assert not ids() and 'cannot exceed' in page.locator('#er-error').inner_text()
        range_('101','')
        assert not ids() and '0 to 100%' in page.locator('#er-error').inner_text()
        clear()
        assert initial==ids() and page.locator('#eligibility-select').input_value()=='all'
        assert page.locator('#er-min').input_value()==page.locator('#er-max').input_value()==''
        page.goto(url+'/catalogue.html?view=ranking')
        lay()
        range_('70','80')
        def catalogue(zone, lo, hi):
            records=page.evaluate('''([z,lo,hi])=>['runrepeat','rtings'].map(k=>window.CATALOGUE.records.filter(x=>
                x[0]===k && Number.isFinite(x[z]) && Number(x[z].toFixed(1))>=lo && Number(x[z].toFixed(1))<=hi).length)''',[zone,lo,hi])
            headings=page.locator('#rows h2').all_inner_texts()
            assert [int(t.rsplit(' · ',1)[1]) for t in headings]==[n for n in records if n]
            assert all(lo<=float(n[:-1])<=hi for n in page.locator('#rows .stat').all_inner_texts())
        catalogue(6,70,80)
        page.locator('#zone').select_option('7')
        catalogue(7,70,80)
        page.locator('#all').click()
        assert page.locator('#er-min').input_value()=='70'
        assert 'source reviews' in page.locator('#shown').inner_text()
        page.locator('#er-clear').click()
        assert str(page.evaluate('window.CATALOGUE.records.length'))+" source reviews" in page.locator('#shown').inner_text()
        page.locator('#lab').select_option('runrepeat')
        fill('q','Ultraboost Light')
        page.locator('#rank').click()
        page.locator('#zone').select_option('6')
        range_('0','100')
        assert page.locator('.entry').count()==0
        assert not errors,errors
        print(f'PASS {width}x{height}: both rankings, decimals, zone, lab, combined, missing data, invalid range, reset and layout')
        page.close()
