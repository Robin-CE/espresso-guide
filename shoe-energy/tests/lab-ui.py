"""Chromium v3.15. Run SHOE_CHROME=... python tests/lab-ui.py http://127.0.0.1:8000/
Synthetic cases use only the in-memory local page, never public/remote URLs or saved data.
"""
import os
import sys
from urllib.parse import urlsplit, urlencode
from playwright.sync_api import sync_playwright,expect

base=sys.argv[1].rstrip('/')+'/'
local=urlsplit(base).hostname in {'127.0.0.1','localhost','::1'}
with sync_playwright() as pw:
    proxy=os.getenv('HTTPS_PROXY') if base.startswith('https:') else None
    browser=pw.chromium.launch(executable_path=os.getenv('SHOE_CHROME'),proxy={'server':proxy} if proxy else None,args=['--no-sandbox','--disable-dev-shm-usage'])
    for w,h in [(390,844),(1363,936)]:
        page=browser.new_page(viewport={'width':w,'height':h},is_mobile=w==390,has_touch=w==390,ignore_https_errors=bool(proxy))
        page.set_default_timeout(5000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        loc=page.locator
        def visit(query):
            page.goto(base+'?'+query)
            assert page.evaluate('window.SHOE_DATA.lab_extensions.schema_version')==1
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert loc('.shoe').evaluate_all("""cards=>cards.every(c=>c.querySelectorAll('.pill').length===2 &&
                  c.scrollWidth<=c.clientWidth+1)""")
        def detail(slug):
            loc('[data-open="'+slug+'"]').click()
            expect(loc('.lab-fields')).to_be_visible()
            assert page.evaluate('document.querySelector("#dialog").scrollWidth <= document.querySelector("#dialog").clientWidth+1')
            return loc('.lab-fields').inner_text()
        visit('lab=runrepeat&q=Vomero+Plus')
        expect(loc('.shoe-bottom .pill')).to_have_text(['No plate','Foam: TPE (broad family)'])
        text=detail('nike-vomero-plus')
        expect(loc('#dialog')).to_contain_text('ZoomX')
        assert 'RunRepeat · forefoot: Same review only · heel: Pairing unknown' in text
        assert 'RTINGS · forefoot: Pairing unknown' in text
        assert text.count('Not reported')>=3
        page.keyboard.press('Escape')
        loc('#more-filters summary').click()
        pairing=loc('#pairing-select')
        pairing.select_option('same_review_only')
        expect(loc('.shoe')).to_have_count(1)
        page.reload()
        expect(pairing).to_have_value('same_review_only')
        expect(loc('#active-filter-summary')).to_contain_text('Same review only')
        loc('[data-zone=heel]').click()
        expect(loc('.shoe')).to_have_count(0)
        pairing.select_option('unknown')
        expect(loc('.shoe')).to_have_count(1)
        loc('[data-zone=forefoot]').click()
        loc('[data-lab=combined]').click()
        expect(loc('.shoe')).to_have_count(1)
        pairing.select_option('same_specimen')
        expect(loc('#shoe-list .empty')).to_contain_text('A review alone is not proof')
        loc('#reset').click()
        expect(pairing).to_have_value('all')
        assert 'pairing=' not in page.url
        visit('q=Streakfly+2')
        expect(loc('.shoe-bottom')).to_contain_text('Carbon Fiber')
        loc('[data-add]').click()
        loc('[data-page=compare]').click()
        expect(loc('.comparison-card .shoe-bottom')).to_contain_text('Carbon Fiber')
        visit('q=Arahi+9')
        expect(loc('.shoe-bottom')).to_contain_text('Plate unreported')
        visit('q=Adios+Pro+4')
        expect(loc('.shoe-bottom')).to_contain_text('Carbon Fiber Rods')
        visit('terrain=trail&q=Tecton+X+4')
        expect(loc('.shoe-bottom')).to_contain_text('Plate conflict')
        expect(loc('.shoe-bottom')).to_contain_text('Foam: PEBA')
        text=detail('hoka-tecton-x-4')
        assert 'Cold foam firmness' in text and 'not how much energy it returns' in text
        page.keyboard.press('Escape')
        visit('terrain=trail')
        no_brand=page.evaluate("""()=>window.SHOE_DATA.shoes.find(x=>x.terrain==='road'&&!x.foams.length).name""")
        loc('[data-terrain=road]').click()
        loc('#search').fill(no_brand)
        expect(loc('.shoe-bottom').first).to_contain_text('Foam: type unknown')
        sample=page.evaluate("""()=>Object.entries(window.SHOE_DATA.lab_extensions.models)
          .filter(([s,l])=>l.runrepeat?.traction.some(t=>!t.surface&&!t.condition&&!t.protocol_default))
          .map(([s,l])=>[s,l.runrepeat.traction.find(t=>!t.surface&&!t.condition&&!t.protocol_default).value])[0]""")
        assert sample
        slug,value=sample
        name=page.evaluate("s=>window.SHOE_DATA.shoes.find(x=>x.slug===s).name",slug)
        visit(urlencode(dict(terrain='trail',q=name)))
        text=detail(slug)
        assert str(value) in text and 'surface unreported · wet/dry unreported' in text
        assert 'Concrete grip does not establish grip on wet roots or rocks' in text
        page.keyboard.press('Escape')
        context=page.evaluate("""()=>Object.entries(window.SHOE_DATA.lab_extensions.models)
            .find(([s,l])=>l.runrepeat?.traction.some(t=>t.context_methodology))?.[0]""")
        if context:
            name=page.evaluate("s=>window.SHOE_DATA.shoes.find(x=>x.slug===s).name",context)
            visit(urlencode(dict(terrain='trail',q=name)))
            assert 'reports wet concrete for this score; original conditions not confirmed' in detail(context)
            page.keyboard.press('Escape')
        method=page.evaluate("""()=>Object.entries(window.SHOE_DATA.lab_extensions.models)
            .find(([s,l])=>l.runrepeat?.traction.some(t=>t.protocol_default&&t.context_methodology))?.[0]""")
        if method:
            name=page.evaluate("s=>window.SHOE_DATA.shoes.find(x=>x.slug===s).name",method)
            visit(urlencode(dict(terrain='trail',q=name)))
            body=detail(method)
            assert 'Method v2.0 default: SATRA TM144 · wet concrete; actual conditions unconfirmed' in body
            assert 'Later review v2.6 reports wet concrete' in body
            expect(loc('.lab-fields a[href="https://runrepeat.com/testing-methodology"]').first).to_be_visible()
            page.keyboard.press('Escape')
        if local:
            visit(urlencode(dict(terrain='trail',q=page.evaluate("s=>window.SHOE_DATA.shoes.find(x=>x.slug===s).name",slug))))
            page.evaluate("""slug=>{
                const lab=window.SHOE_DATA.lab_extensions.models[slug].runrepeat;
                lab.cold_compression=[{zone:'heel',room_er_pct:71.1,cold_er_pct:66.4,room_temp_c:23,cold_temp_c:-5,delta_pp:-4.7}];
                lab.rocker=[{zone:'forefoot',angle_deg:17,apex_pct:59},{zone:'heel',radius_mm:95,area_cm2:25}];
                lab.bending=[{stiffness_n_mm:2.5,stiffness_nm_deg:0.07,angle_deg:30,force_n:12,bending_er_pct:54.3}];
                lab.traction=[{zone:'heel',surface:'stone',condition:'dry',value:0,unit:'coefficient',protocol:'<b>fake</b>',source_url:'javascript:alert(1)'},
                  {zone:'forefoot',surface:'concrete',condition:'wet',value:0.77,unit:'reported',context_methodology:'2.6'}];
            }""",slug)
            loc('[data-zone=heel]').click()
            expect(loc('.shoe-bottom .test-badge')).to_have_text(['Rocker measured','Bending measured','Cold ER measured'])
            assert loc('.shoe').evaluate_all("cards=>cards.every(c=>c.scrollWidth<=c.clientWidth+1)")
            text=detail(slug)
            for token in ['heel · room 23 °C: 71.1% → -5 °C: 66.4% · -4.7 pp','forefoot · angle 17° · apex 59%','heel · radius 95 mm · area 25 cm²','stiffness 2.5 N/mm','stiffness 0.07 N·m/°','force 12 N','bending ER 54.3%','0 (coefficient) · stone · dry','Later review v2.6 reports wet concrete for this score; original conditions not confirmed','<b>fake</b>']:
                assert token in text,token
            assert not loc('.lab-fields a[href^="javascript:"]').count()
            visit('lab=combined&q=Vomero+Plus')
            page.evaluate("""()=>{for(const l of Object.values(window.SHOE_DATA.lab_extensions.models['nike-vomero-plus']))l.pairing.forefoot='same_specimen'}""")
            loc('#more-filters summary').click()
            pairing.select_option('same_specimen')
            expect(loc('.shoe')).to_have_count(1)
        assert not errors,errors
        print(f'PASS {w}×{h}: card labels, Compare, nulls, pairing by zone and lab, reload/reset, traction; later review={bool(context)}, synthetic={local}')
        page.close()
    browser.close()
