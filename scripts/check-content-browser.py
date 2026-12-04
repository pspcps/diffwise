"""Run against `npm run preview -- --host 0.0.0.0 --port 3000`.
Requires Python Playwright and /usr/bin/chromium. Optional first argument: base URL.
Third-party tracking is blocked; Monaco assets come from the installed package.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:3000'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    for width in [1440,390]:
        context=browser.new_context(viewport={'width':width,'height':900},permissions=['clipboard-read','clipboard-write'])
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def route_request(route):
            url=route.request.url
            if '/monaco-editor@' in url and '/min/vs/' in url:
                asset=url.split('/min/vs/',1)[1].split('?',1)[0]
                route.fulfill(path=str(ROOT/'node_modules/monaco-editor/min/vs'/asset),headers={'Access-Control-Allow-Origin':'*'})
            elif any(host in url for host in ['googletagmanager.com','googlesyndication.com','google-analytics.com']):
                route.abort()
            else:
                route.continue_()
        page.route('**/*',route_request)
        page.goto(BASE+'/guides/',wait_until='domcontentloaded')
        page.get_by_role('heading',name='Tool Guides & Worked Examples',exact=True).wait_for()
        assert page.locator('a[href$="#worked-example"]').count()==20
        for path in ['/tools/json-formatter/','/tools/time-zone-converter/','/tools/api-client/']:
            print('Checking',width,path,flush=True)
            page.goto(BASE+path+'#practical-workflow',wait_until='domcontentloaded')
            page.locator('#workflow-title').wait_for()
            page.wait_for_timeout(700)
            assert abs(page.locator('#practical-workflow').bounding_box()['y'])<50
            page.locator('.detailed-workflow button').click()
            page.get_by_role('status').filter(has_text='Example copied.').wait_for()
            assert page.evaluate('navigator.clipboard.readText()')
            assert page.locator('.tool-document').evaluate('(e)=>e.scrollWidth <= e.clientWidth+1')
        page.goto(BASE+'/tools/json-formatter/?example=nested-response',wait_until='domcontentloaded')
        page.wait_for_selector('.structured-editor .monaco-editor')
        value=page.evaluate('monaco.editor.getEditors().find(e=>e.getDomNode()?.closest(".structured-editor")).getValue()')
        expected=json.loads((ROOT/'src/seo/tool-workflows.json').read_text())['json']['sample']['output']
        assert json.loads(value)==json.loads(expected)
        page.get_by_role('button',name='Help and data information',exact=True).click()
        page.get_by_role('link',name='Read the tool guide',exact=True).click()
        page.wait_for_timeout(300)
        assert page.locator('dialog[open]').count()==0
        assert page.url.endswith('?example=nested-response#how-to-use')
        assert json.loads(page.evaluate('monaco.editor.getEditors().find(e=>e.getDomNode()?.closest(".structured-editor")).getValue()'))==json.loads(expected)
        assert page.locator('.search-content').bounding_box()['y']<50
        page.goto(BASE+'/resume/#worked-example',wait_until='domcontentloaded')
        page.locator('#worked-example').wait_for()
        page.wait_for_timeout(500)
        expect(page.locator('#worked-example')).to_be_in_viewport(ratio=0.5)
        assert not errors, errors
        context.close()
        print('PASS production guide navigation, copy, mobile overflow and runnable JSON example at width',width)
    context=browser.new_context(java_script_enabled=False,viewport={'width':390,'height':844})
    page=context.new_page()
    page.goto(BASE+'/tools/json-formatter/',wait_until='domcontentloaded')
    assert page.locator('.static-tool-shell').bounding_box()['height']<500
    assert page.locator('#practical-workflow').count()==1
    assert page.locator('#workflow-title').inner_text()
    page.goto(BASE+'/guides/',wait_until='domcontentloaded')
    assert page.locator('a[href$="#worked-example"]').count()==20
    print('PASS guides and compact tool shell without JavaScript')
    browser.close()
