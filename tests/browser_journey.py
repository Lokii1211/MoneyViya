"""Responsive preview tests. Only local routes, simulated accounts and fixture data."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re

ROOT = 'http://127.0.0.1:4173'
user = dict(name='Test User',phone='0000000152',daily_budget=500,onboarding_complete=True)
routine = dict(today='2026-12-31',noSpend=[],joined=False,choice=None)
goal = dict(id=1, name='Trip',icon='🎯',target_amount=100,current_amount=99.90,status='active',deadline='2027-01-15')
errors = []
seen = []
purchases = []


def fixture(route):
    req = route.request
    if not req.url.startswith(ROOT + '/'):
        return route.abort()
    if not req.url.startswith(ROOT + '/api/'):
        return route.continue_()
    if req.url == ROOT+'/api/chat':
        errors.append('Unexpected chat submission')
    data = req.post_data_json or {}
    action = data.get('action')
    seen.append(action)
    out = dict(ok=True,rows=[])
    if action in ['register','login','verify_session']:
        if action=='register' and data.get('source') != 'friend_challenge':
            errors.append('Signup source missing')
        out.update(user=user,token='test-session')
    if action=='data' and data.get('table')=='users':
        if data.get('op')=='PATCH':
            user.update(data['data'])
        out['rows']=[user]
    if action=='data' and data.get('table')=='transactions':
        if data.get('op')=='POST':
            assert data.get('requestId')
            purchases.append(dict(**data['data'],id=1,created_at='2026-12-30T05:00:00'))
        out['rows']=purchases
    if action=='home':
        out['dashboard'] = dict(**user,habits=[],recent_transactions=[],bills=[],reminders=[],goals=[],routine=routine,daily=[])
    if action=='routine':
        if data.get('task') in ('no_spend','undo'):
            routine['noSpend']=[routine['today']] if data['task']=='no_spend' else []
        out['state']=routine
    if action=='data' and data.get('table')=='goals':
        if data.get('op')=='PATCH':
            assert 'current_amount=eq.99.9' in data['params']
            assert data['data']==dict(current_amount=100,status='achieved')
            goal.update(data['data'])
        out['rows']=[goal]
    route.fulfill(json=out)


def screen(label):
    page.screenshot(path='screenshots/'+label+'.png',full_page=True,animations='disabled')
    overflow=page.evaluate('document.documentElement.scrollWidth - innerWidth')
    assert overflow<=1, (label,overflow)
    assert page.locator('a[href*="wa.me"]').count()==0


Path('screenshots').mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(service_workers='block',timezone_id='Asia/Kolkata')
    ctx.route('**/*',fixture)
    page=ctx.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    try:
        for width in (320,390,768,1024,1440):
            page.set_viewport_size(dict(width=width,height=850))
            page.goto(ROOT+'/')
            expect(page.get_by_role('heading',level=1)).to_contain_text('money go?')
            screen('home-'+str(width))
            page.get_by_role('button',name=re.compile('Add .*Bus ticket')).click()
            page.get_by_role('button',name=re.compile('Add .*Spent')).click()
            expect(page.locator('.viya-balance strong')).to_have_text('₹265')
            page.get_by_role('button',name='Reset demo').click()
            expect(page.locator('.viya-balance strong')).to_have_text('₹500')
            expect(page.locator('.mini-receipt strong')).to_have_text('₹0 spent')
            slider=page.locator('#goal-days')
            slider.scroll_into_view_if_needed()
            expect(page.locator('.viya-bento .arrived')).not_to_have_count(0)
            expect(page.locator('.goal-preview output')).to_contain_text('₹100')
            slider.press('End')
            expect(page.locator('.goal-preview output')).to_contain_text('₹50')
            slider.press('Home')
            expect(page.locator('.goal-preview output')).to_contain_text('₹300')
            if width==1440:
                page.locator('#demo').hover()
                expect(page.locator('.viya-sheet')).not_to_have_css('transform','none')
            print('Demo, scroll and savings slider passed',width)
        page.set_viewport_size(dict(width=375,height=812))
        page.emulate_media(reduced_motion='reduce')
        page.goto(ROOT+'/')
        expect(page.locator('.viya-sheet')).to_have_css('transform','none')
        expect(page.locator('.coin-one')).to_have_css('animation-name','none')
        expect(page.locator('.viya-pitch h1 em')).to_have_css('animation-name','none')
        print('Reduced motion passed')
        page.goto(ROOT+'/seven-day-challenge.html?utm_source=friend')
        screen('invite')
        page.locator('#join').click()
        page.get_by_placeholder('Your name').fill(user['name'])
        page.get_by_placeholder('Phone number').fill(user['phone'])
        for name in ['Password','Confirm password']:
            page.get_by_placeholder(name,exact=True).fill('dummy-only-test')
        page.get_by_role('button',name='Create free account').click()
        expect(page.locator('.quest')).to_have_count(4)
        screen('challenges')
        page.get_by_text('Check in on Home',exact=False).click()
        page.get_by_role('button',name='No spend today').click()
        expect(page.get_by_text('1/7 days tracked',exact=False)).to_be_visible()
        expect(page.locator('.today-tile')).to_contain_text('₹500')
        expect(page.locator('.habit-tile')).to_contain_text('Add a habit')
        screen('dashboard')
        page.get_by_role('button',name='Undo ₹0 check-in').click()
        expect(page.get_by_text('0/7 days tracked',exact=False)).to_be_visible()
        page.goto(ROOT+'/goals')
        page.get_by_placeholder('₹ amount').fill('0.10')
        page.get_by_role('button',name='Add Money').click()
        expect(page.get_by_text('Goal reached!',exact=False)).to_be_visible()
        assert goal['status']=='achieved'
        page.goto(ROOT+'/chat')
        draft=page.get_by_placeholder('Ask Viya anything...')
        draft.fill('Review')
        page.locator('input[type=file]').set_input_files(dict(name='sample.csv',mimeType='text/csv',buffer=b'Lunch,180'))
        expect(draft).to_have_value('Review\n\nLunch,180')
        expect(page.get_by_role('button',name='Send',exact=True)).to_be_visible()
        print('Attachment review passed without auto-send')
        page.goto(ROOT+'/onboarding')
        expect(page.locator('.ob-card img')).to_have_js_property('naturalWidth',192)
        page.get_by_role('button',name='Log my first expense').click()
        page.locator('input.big-input').fill('42.35')
        page.get_by_role('button',name='Add Expense',exact=True).click()
        expect(page.locator('input.big-input')).to_have_count(0)
        assert len(purchases)==1 and purchases[0]['amount']==42.35
        print('New icon, quick start and first expense passed')
        assert not errors, errors
        print('Challenge, registration, attribution, check-in, undo and goal passed')
    except Exception:
        print('Browser errors',errors,'actions',seen[-10:])
        page.screenshot(path='screenshots/failure.png',full_page=True)
        raise
    finally:
        browser.close()
