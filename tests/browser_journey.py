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
plans=[]
bill_fault=[]
stale=[]
coach_goals = []
connections=[]
model_requests = []


def fixture(route):
    req = route.request
    if not req.url.startswith(ROOT + '/'):
        return route.abort()
    if not req.url.startswith(ROOT + '/api/'):
        return route.continue_()
    if req.url == ROOT+'/api/chat?action=ocr_bill':
        assert req.post_data_json.get("image", "").startswith("/9j/")
        return route.fulfill(json=dict(amount="85.95", merchant="Sample Cafe",category="Food",type="expense"))
    if req.url == ROOT+'/api/chat?action=coach':
        model_requests.append(req.post_data_json)
        return route.fulfill(json={'fields':{'name':'Guitar','target':90000,'kind':'entry'}})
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
    if action=='data' and data.get('table')=='bills_and_dues':
        if bill_fault:
            return route.fulfill(status=503,json=dict(ok=False,error="Example offline"))
        if data['op']=='POST':
            assert data['data']['frequency']=='weekly'
            plans.append(dict(**data['data'],id='renew-1'))
        if data['op']=='PATCH':
            assert 'due_date=eq.2027-01-04' in data['params']
            if stale:
                return route.fulfill(json=dict(ok=True,rows=[]))
            plans[0].update(data['data'])
        out['rows']=plans
    if action=='data' and data.get('table')=='transactions':
        if data.get('op')=='POST':
            assert data.get('requestId')
            purchases.append(dict(**data['data'],id=1,created_at='2026-12-30T05:00:00'))
        out['rows']=purchases
    if action=='data' and data.get('table')=='user_reminders' and data['op']=='GET':
        out['rows']=[dict(id='sample-reminder',title='Read before bed',enabled=True,freq='weekly',weekday='Sunday',time='21:15:00')]
    if action=='data' and data.get('table')=='family_connections':
        if data['op']=='POST':
            assert data['data']['connection_type']=='family'
            connections.append(dict(**data['data'],id='c1'))
            out['rows']=connections
        elif 'owner_phone=eq.' in data['params']:
            out['rows']=connections
    if action=='home':
        out['dashboard'] = dict(**user,habits=[],recent_transactions=[],bills=[],reminders=[],goals=[],routine=routine,daily=[])
    if action=='routine':
        if data.get('task') in ('no_spend','undo'):
            routine['noSpend']=[routine['today']] if data['task']=='no_spend' else []
        out['state']=routine
    if action=='data' and data.get('table')=='goals':
        if data.get('op')=='POST':
            assert data['data']['name']=='Bike'
            assert data['data']['target_amount']==60000 and data['data']['current_amount']==0
            assert data['data']['deadline']
            coach_goals.append(dict(**data['data'],id=2))
            return route.fulfill(json={'ok':True,'rows':coach_goals})
        if data.get('op')=='PATCH' and 'id=eq.2' in data['params']:
            assert 'current_amount=eq.0' in data['params'] and 'status=eq.active' in data['params']
            assert data['data']['current_amount']==1500
            coach_goals[0].update(data['data'])
            return route.fulfill(json={'ok':True,'rows':coach_goals})
        if data.get('op')=='PATCH':
            assert 'current_amount=eq.99.9' in data['params']
            assert data['data']==dict(current_amount=100,status='achieved')
            goal.update(data['data'])
        out['rows']=[goal]+coach_goals
    route.fulfill(json=out)


def screen(label):
    page.screenshot(path='screenshots/'+label+'.png',full_page=True,animations='disabled')
    overflow=page.evaluate('document.documentElement.scrollWidth - innerWidth')
    assert overflow<=1, (label,overflow)
    assert page.locator('a[href*="wa.me"]').count()==0


def store_previews(browser, session):
    """Render the bundled UI with synthetic data only, at phone and tablet sizes."""
    from datetime import date, timedelta
    from struct import unpack

    day = date(2026, 12, 18)
    def stamp(ago):
        return (day - timedelta(days=ago)).isoformat()

    entries = [
        (0, 'Tea', 'Food', 20), (0, 'Bus ticket', 'Transport', 35),
        (0, 'Lunch', 'Food', 180), (1, 'Groceries', 'Shopping', 360),
        (3, 'Mobile recharge', 'Bills', 249), (4, 'Train ticket', 'Transport', 670),
        (6, 'Breakfast', 'Food', 85), (15, 'Salary', 'Salary', 30000),
    ]
    ledger = [dict(id=i+1, description=note, category=cat, amount=amt,
                   type='income' if cat == 'Salary' else 'expense',
                   created_at=stamp(ago)+f'T{12-i:02}:00:00Z')
              for i, (ago, note, cat, amt) in enumerate(entries)]
    totals = [dict(date=row['created_at'][:10], type=row['type'], paise=row['amount']*100)
              for row in ledger]
    target = dict(goal, name='Weekend trip', icon='🏔️', target_amount=6000,
                  current_amount=3600, status='active', deadline='2027-01-10')
    person = dict(user, name='Nila', daily_budget=500)
    details = dict(**person, habits=[dict(id=1,name='Walk',done=True,current_streak=5),
                   dict(id=2,name='Read',done=False,current_streak=3)],
                   daily=totals, recent_transactions=ledger[:4], bills=[], reminders=[],
                   goals=[target], routine=dict(routine, today=stamp(0), noSpend=[stamp(2)]))

    def preview(route):
        req = route.request
        if not req.url.startswith(ROOT+'/api/'):
            return fixture(route)
        q = req.post_data_json or {}
        if q.get('action') == 'home':
            return route.fulfill(json=dict(ok=True,dashboard=details))
        if q.get('action') == 'data':
            return route.fulfill(json=dict(ok=True,rows={'goals':[target], 'transactions':ledger,
                                      'users':[person]}.get(q.get('table'),[])))
        if q.get('action') == 'verify_session':
            return route.fulfill(json=dict(ok=True,user=person,token='test-session'))
        return fixture(route)

    Path('store-previews').mkdir(exist_ok=True)
    for kind,w,h,scale in [('phone',432,768,2.5), ('tablet',800,1280,1.5)]:
        preview_ctx = browser.new_context(storage_state=session, service_workers='block',
            timezone_id='Asia/Kolkata', viewport=dict(width=w,height=h), device_scale_factor=scale,
            has_touch=True, is_mobile=True, reduced_motion='reduce')
        preview_ctx.route('**/*',preview)
        view = preview_ctx.new_page()
        view.set_default_timeout(10000)
        view.on('pageerror',lambda e: errors.append(str(e)))
        view.clock.set_fixed_time('2026-12-18T12:00:00Z')
        for route, name, marker in [('/', '01-today', '₹265'), ('/expenses', '02-money', 'Bus ticket'),
                                    ('/goals', '03-goal', 'Weekend trip'), ('/challenges', '04-week', '5 / 7')]:
            view.goto(ROOT+route)
            expect(view.get_by_text(marker,exact=False).first).to_be_visible()
            expect(view.locator('html')).to_have_attribute('data-accent','Frosted Aurora')
            expect(view.locator('html')).to_have_attribute('data-theme','light')
            if route == '/':
                expect(view.get_by_text('6/7 days tracked',exact=False)).to_be_visible()
            view.evaluate('document.fonts.ready')
            view.evaluate('Promise.race([new Promise(resolve=>setTimeout(resolve,1100)),Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})))])')
            assert view.evaluate('document.documentElement.scrollWidth - innerWidth')<=1
            image=view.screenshot(path=f'store-previews/{kind}-{name}.png',animations='disabled')
            assert unpack('>II',image[16:24]) == (int(w*scale),int(h*scale))
            print('Store preview checked',kind,name)
        preview_ctx.close()


Path('screenshots').mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome',headless=True)
    ctx=browser.new_context(service_workers='block',timezone_id='Asia/Kolkata')
    ctx.route('**/*',fixture)
    page=ctx.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    try:
        installed=browser.new_context(service_workers='block', viewport=dict(width=360,height=780))
        installed.route('**/*',fixture)
        device=installed.new_page()
        device.add_init_script("""const media=window.matchMedia.bind(window);
            window.matchMedia=q=>q==='(display-mode: standalone)' ? {matches:true} : media(q)""")
        device.emulate_media(color_scheme='dark')
        device.goto(ROOT+'/')
        expect(device.locator('html')).to_have_attribute('data-accent','Frosted Aurora')
        expect(device.locator('html')).to_have_attribute('data-theme','light')
        expect(device.locator('meta[name="theme-color"]')).to_have_attribute('content','#f1f4f9')
        expect(device.locator('.auth-logo-img')).to_have_js_property('naturalWidth',192)
        expect(device.locator('.auth-logo-img')).to_have_attribute('src','/logo-192.png?v=510')
        expect(device.locator('.welcome')).to_have_count(0)
        device.screenshot(path='screenshots/installed-signin.png')
        installed.close()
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
        page.goto(ROOT+'/reminders')
        with page.expect_download() as reminder:
            page.get_by_role('button',name='Save to calendar',exact=True).click()
        ics=reminder.value.path().read_text()
        assert 'RRULE:FREQ=WEEKLY;BYDAY=SU' in ics and 'Read before bed' not in ics
        page.get_by_role('button',name='Delete Read before bed').click()
        page.get_by_role('button',name='Keep',exact=True).click()
        expect(page.get_by_text('Read before bed',exact=True)).to_be_visible()
        print('Private calendar export and reminder delete cancellation passed')
        page.goto(ROOT+'/onboarding')
        expect(page.locator('.ob-card img')).to_have_js_property('naturalWidth',192)
        page.get_by_role('button',name='Log my first expense').click()
        page.locator('input.big-input').fill('42.35')
        page.get_by_role('button',name='Add Expense',exact=True).click()
        expect(page.locator('input.big-input')).to_have_count(0)
        assert len(purchases)==1 and purchases[0]['amount']==42.35
        print('New icon, quick start and first expense passed')
        page.goto(ROOT+'/chat')
        def ask(text):
            draft.fill(text)
            page.get_by_role('button',name='Send',exact=True).click()
        for question,answer in [('tdy expense','Budget left'),('tmrw target','Spending limit'),('weekly','This week'),('monthly','This month')]:
            ask(question)
            expect(page.locator('.chat-row.assistant').last).to_contain_text(answer)
        assert draft.bounding_box()['height']<=50
        screen('period-reports')
        ask('daily brief')
        expect(page.locator('.chat-row.assistant').last).to_contain_text('Spent today')
        ask('this month food expense')
        expect(page.locator('.chat-row.assistant').last).to_contain_text('Food · ₹42.35')
        page.get_by_role('button',name='Voice',exact=True).click()
        page.get_by_role('button',name='Close voice',exact=True).click()
        page.add_init_script("""window.SpeechRecognition=class {
            start(){this.onresult({results:[[{transcript:'today expenses'}]]})}
            stop(){this.onend()}
            abort(){}
        }""")
        page.reload()
        page.get_by_role('button',name='Voice',exact=True).click()
        page.get_by_role('button',name='Start Recording').click()
        page.get_by_role('button',name='Review text').click()
        expect(draft).to_have_value('today expenses')
        draft.fill('first line\nsecond line\nthird line')
        assert draft.bounding_box()['height']>70
        draft.fill('')
        assert draft.bounding_box()['height']<=50
        page.set_viewport_size(dict(width=320,height=740))
        page.goto(ROOT+'/morning-brief')
        expect(page.locator('.dg-hero')).to_contain_text('₹500')
        page.get_by_role('button',name='Tomorrow',exact=True).click()
        expect(page.locator('.dg-hero')).to_contain_text('Spending limit')
        screen('tomorrow')
        page.goto(ROOT+'/weekly-report')
        expect(page.locator('.dg-chart button')).to_have_count(7)
        page.locator('.dg-chart button').first.click()
        expect(page.locator('.dg-chart button').first).to_have_attribute('aria-pressed','true')
        screen('week')
        page.goto(ROOT+'/review')
        expect(page.locator('.dg-chart')).to_be_visible()
        page.locator('.dg-tabs button').last.click()
        page.get_by_role('button',name='Share',exact=True).click()
        expect(page.get_by_text('Review before sharing')).to_be_visible()
        page.get_by_role('button',name='Cancel',exact=True).click()
        expect(page.get_by_text('Review before sharing')).not_to_be_visible()
        print('Daily and weekly views, chart selection and monthly privacy check passed')
        page.goto(ROOT+'/family')
        page.get_by_label("Invite by Viya phone number").fill('0000000153')
        page.get_by_role('button',name='Review invite').click()
        page.get_by_role('button',name='Send invite').click()
        expect(page.get_by_text('Family •0153 · Sent')).to_be_visible()
        screen('family')
        page.goto(ROOT+'/friends')
        expect(page.get_by_text('Invites and accepted connections appear here.')).to_be_visible()
        screen('friends')
        page.goto(ROOT+'/referral')
        expect(page.get_by_label('Demo link')).to_have_value(re.compile('utm_source=friend'))
        screen('share')
        page.set_viewport_size(dict(width=375,height=812))
        page.goto(ROOT+'/chat')
        ask('Bike ₹60,000 vaanganum in 6 months, salary 30k, expenses 22k')
        plan=page.get_by_role('region',name='Viya coach').last
        expect(plan).to_contain_text('₹2,000 short')
        expect(plan).to_contain_text('₹32,000/month')
        assert not coach_goals and len(purchases)==1
        plan.get_by_role('button',name='Use 8 months').click()
        expect(plan).to_contain_text('₹7,500/month')
        plan.get_by_role('button',name='Save goal').click()
        expect(plan).to_contain_text('Goal saved')
        assert len(coach_goals)==1 and len(purchases)==1
        ask('Bike ₹60000 in 6 months')
        plan.get_by_role('button',name='Save goal').click()
        expect(plan).to_contain_text('already exists')
        assert len(coach_goals)==1
        ask('Saved 1500 for Bike')
        expect(plan).to_contain_text('₹60,000 left')
        plan.get_by_role('button',name='Record savings').click()
        expect(plan).to_contain_text('₹58,500 left')
        assert len(purchases)==1 and coach_goals[0]['current_amount']==1500
        ask('Received 30000 salary')
        expect(plan).to_contain_text('Log income')
        assert len(purchases)==1
        plan.get_by_role('button',name='Log income').click()
        expect(plan).to_contain_text('Income logged')
        assert len(purchases)==2 and purchases[-1]['type']=='income'
        ask('Remind me daily at 9pm')
        expect(plan.get_by_label('Daily check-in time')).to_have_value('21:00')
        with page.expect_download() as event:
            plan.get_by_role('button',name='Download calendar reminder').click()
        assert event.value.suggested_filename=='Viya-daily.ics'
        assert 'RRULE:FREQ=DAILY' in event.value.path().read_text()
        ask('Guitar vaanganum in 4 months')
        expect(plan.get_by_label('Goal name')).to_have_value('Guitar')
        expect(plan.get_by_label('Total price ₹')).to_have_value('')
        assert model_requests==[{'message':'Guitar vaanganum in 4 months'}]
        assert len(purchases)==2
        plan.get_by_label('Already saved ₹').fill('2000')
        ask('14k')
        expect(plan.get_by_label('Goal name')).to_have_value('Guitar')
        expect(plan).to_contain_text('₹3,000/month')
        ask('6 months')
        expect(plan).to_contain_text('₹2,000/month')
        ask('selavu 21k')
        expect(plan).to_contain_text('₹23,000/month')
        assert len(model_requests)==1 and len(coach_goals)==1 and len(purchases)==2
        screen('coach')
        ask('Bro intha Year End kula New Car , New Land , New Home and Emeregcy Fund and Portfolio la 25L irukanum So Plan panu bro')
        basket=page.get_by_role('region',name='Plan multiple goals')
        expect(basket).to_contain_text('5 goals')
        expect(basket.get_by_label('Car Target ₹')).to_have_value('')
        expect(basket.get_by_role('button',name='Save Car')).to_be_disabled()
        basket.get_by_role('combobox').select_option(label='Portfolio')
        expect(basket.get_by_label('Portfolio Target ₹')).to_have_value('2500000')
        expect(basket.get_by_label('Car Target ₹')).to_have_value('')
        assert len(coach_goals)==1 and len(purchases)==2
        screen('year-end')
        page.goto(ROOT+'/profile')
        lang=page.locator('[aria-controls="language-options"]')
        lang.click()
        expect(page.get_by_role('radio')).to_have_count(5)
        page.locator('input[value="ta"]').check()
        expect(lang).to_contain_text('English')
        page.locator('#language-options').get_by_role('button',name='Cancel').click()
        expect(lang).to_contain_text('English')
        lang.click()
        page.locator('input[value="ta"]').check()
        page.locator('#language-options').get_by_role('button',name='Save').click()
        expect(page.locator('.bottom-nav')).to_contain_text('முகப்பு')
        for path,marker in [('/','இன்று மீதம்'),('/reminders','நினைவூட்டல்'),('/health','நலம்'),('/budget','செலவுத் திட்டம்'),('/habits','அடிகள்'),('/chat','என் இலக்குகள்')]:
            page.goto(ROOT+path)
            expect(page.locator('main')).to_contain_text(marker)
            screen('locale-'+(path[1:] or 'today'))
        page.locator('.chat-bar-input').fill('என் சந்தாக்கள்')
        page.locator('.chat-bar-send.send').click()
        expect(page.locator('.chat-row.assistant').last).to_contain_text('சந்தாக்கள் இன்னும் இல்லை')
        page.locator('.chat-row.assistant').last.get_by_role('button',name=re.compile('சந்தாக்கள்')).click()
        expect(page.locator('.dg-panel')).to_contain_text('பதிவு செய்த சந்தாக்கள்')
        screen('renewals-ta')
        page.goto(ROOT+'/profile')
        lang.click()
        page.locator('input[value="en"]').check()
        page.locator('#language-options .btn-primary').click()
        expect(page.locator('.bottom-nav')).to_contain_text('Home')
        print('Separate year-end goals, explicit language selection, cancellation, persistence and translated screens passed')
        print('Coach plan, duplicate, contribution, income, daily reminder and grounded AI passed')
        page.clock.set_fixed_time('2026-12-30T12:00:00Z')
        page.set_viewport_size(dict(width=320,height=780))
        page.goto(ROOT+'/expenses')
        page.locator('input[type=file]').set_input_files(dict(name='example.png',mimeType='image/png',
                                                               buffer=Path('screenshots/dashboard.png').read_bytes()))
        expect(page.locator('input.big-input')).to_have_value('85.95')
        expect(page.get_by_placeholder('What was this for?')).to_have_value('Sample Cafe')
        page.locator('input.big-input').fill('81.20')
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button',name='Cancel',exact=True).click()
        expect(page.locator('input.big-input')).to_have_count(0)
        assert len(purchases)==2
        page.get_by_role('button',name='SMS',exact=True).click()
        page.get_by_placeholder('INR 450 debited to SWIGGY').fill('INR 42.35 debited to SWIGGY')
        page.get_by_role('button',name='Review SMS').click()
        expect(page.locator('input.big-input')).to_have_value('42.35')
        screen('sms-review')
        duplicate=[]
        def dismiss_repeat(dialog):
            duplicate.append(dialog.message)
            dialog.dismiss()
        page.once('dialog',dismiss_repeat)
        page.get_by_role('button',name='Add Expense',exact=True).click()
        expect(page.locator('input.big-input')).to_be_visible()
        assert len(purchases)==2 and 'Possible duplicate' in duplicate[0]
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button',name='Add Expense',exact=True).click()
        expect(page.locator('input.big-input')).to_have_count(0)
        assert len(purchases)==3
        purchases.extend(dict(id=i+10,description='Stream One',amount=100,type='expense',category='Entertainment',
                              created_at='2026-12-'+d+'T08:00:00Z') for i,d in enumerate(['14','21','28']))
        page.get_by_role('button',name=re.compile('Renewals')).click()
        page.get_by_role('button',name='Find repeats').click()
        expect(page.locator('.rn-item')).to_contain_text('Stream One')
        assert not plans
        page.get_by_role('button',name='Review',exact=True).click()
        expect(page.locator('.rn-form input[type=date]')).to_have_value('2027-01-04')
        screen('renewal-review')
        page.get_by_role('button',name='Track renewal').click()
        expect(page.locator('.dg-pair')).to_contain_text('₹433.33')
        expect(page.locator('.dg-hero')).to_contain_text('₹100')
        assert len(plans)==1
        stale.append(True)
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button',name='Mark cycle paid').click()
        expect(page.locator('.rn-error')).to_be_visible()
        assert plans[0]['due_date']=='2027-01-04'
        stale.clear()
        page.once('dialog',lambda dialog:dialog.accept())
        page.get_by_role('button',name='Mark cycle paid').click()
        expect(page.locator('.rn-item')).to_contain_text('2027-01-11')
        assert len(purchases)==6
        page.goto(ROOT+'/chat')
        ask('my subscriptions')
        expect(page.locator('.chat-row.assistant').last).to_contain_text('Stream One')
        bill_fault.append(True)
        page.goto(ROOT+'/bills')
        expect(page.get_by_text('Could not load bills.',exact=False)).to_be_visible()
        bill_fault.clear()
        page.get_by_role('button',name='Retry').click()
        expect(page.get_by_text('Stream One',exact=True)).to_be_visible()
        print('Tamil and English renewals, stale write, simulated receipt, SMS, duplicate review, payment and bill retry passed')
        page.set_viewport_size(dict(width=390,height=844))
        page.emulate_media(reduced_motion='reduce',color_scheme='dark')
        page.goto(ROOT+'/settings')
        look=page.locator('.look-panel')
        look.get_by_role('button',name='Device',exact=True).click()
        expect(page.locator('html')).to_have_attribute('data-theme','dark')
        look.get_by_role('button',name='Cyber Mint AI',exact=True).click()
        look.get_by_role('button',name='Device',exact=True).click()
        page.emulate_media(reduced_motion='reduce',color_scheme='light')
        expect(page.locator('html')).to_have_attribute('data-theme','light')
        look.get_by_role('button',name='Light',exact=True).click()
        page.emulate_media(reduced_motion='reduce',color_scheme='dark')
        page.reload()
        expect(look).to_be_visible()
        expect(page.locator('html')).to_have_attribute('data-theme','light')
        expect(page.locator('html')).to_have_attribute('data-accent','Cyber Mint AI')
        look.get_by_role('button',name='Frosted Aurora',exact=True).click()
        expect(page.locator('html')).to_have_attribute('data-theme','light')
        page.goto(ROOT+'/')
        expect(page.locator('.day-heading')).to_be_visible()
        screen('aurora')
        page.goto(ROOT+'/settings')
        look.get_by_role('button',name='Cyber Mint AI',exact=True).click()
        expect(page.locator('html')).to_have_attribute('data-theme','dark')
        page.goto(ROOT+'/')
        expect(page.locator('.day-heading')).to_be_visible()
        screen('cyber')
        page.goto(ROOT+'/settings')
        look.get_by_role('button',name='Obsidian Amber',exact=True).click()
        page.goto(ROOT+'/')
        tools=page.locator('.home-tools')
        tools.get_by_role('button',name='Customize').click()
        tools.get_by_role('button',name=re.compile('Insights')).click()
        tools.get_by_role('button',name='Renewals').click()
        tools.get_by_role('button',name='Save',exact=True).click()
        page.reload()
        expect(tools.get_by_role('button',name='Renewals')).to_be_visible()
        tools.get_by_role('button',name='Customize').click()
        tools.get_by_role('button',name='Reset',exact=True).click()
        tools.get_by_role('button',name='Save',exact=True).click()
        expect(tools.get_by_role('button',name='Insights')).to_be_visible()
        for path in ('/insights','/predictions'):
            page.goto(ROOT+path)
            expect(page.locator('.month-focus')).to_be_visible()
            expect(page.locator('.spending-groups details').first).to_be_visible()
            screen('monthly-'+path[1:])
        for width in (320,390,768,1280):
            page.set_viewport_size(dict(width=width,height=820))
            page.goto(ROOT+'/')
            expect(tools).to_be_visible()
            assert page.locator('.rail-brand').is_visible() == (width>=920)
            expect(page.locator('.today-tile .budget-dial')).to_be_visible()
            assert page.locator('.home-page').evaluate('el=>el.scrollWidth <= el.clientWidth+1')
            screen('workspace-'+str(width))
            page.locator('.nav-add').click()
            expect(page.locator('input.big-input')).to_be_visible()
            page.goto(ROOT+'/chat')
            field=page.locator('.chat-bar-input')
            expect(field).to_be_visible()
            expect(field).to_have_value('')
            print('Composer at',width,field.bounding_box())
            assert field.bounding_box()['height']<=48
            field.fill('one\ntwo\nthree\nfour')
            assert 80<=field.bounding_box()['height']<=107
            bar=page.locator('.chat-bar')
            assert bar.evaluate('el => el.scrollWidth <= el.clientWidth+1 && el.getBoundingClientRect().bottom <= innerHeight+1')
            screen('composer-'+str(width))
            field.fill('')
            assert field.bounding_box()['height']<=48
        print('Appearance, shortcuts and composer passed')
        page.goto(ROOT+'/settings')
        look.get_by_role('button', name='Frosted Aurora', exact=True).click()
        page.reload()
        expect(look).to_be_visible()
        expect(page.locator('html')).to_have_attribute('data-accent','Frosted Aurora')
        expect(page.locator('html')).to_have_attribute('data-theme','light')
        store_previews(browser, ctx.storage_state())
        assert not errors, errors
        print('Challenge, registration, attribution, check-in, undo and goal passed')
    except Exception:
        print('Browser errors',errors,'actions',seen[-10:])
        page.screenshot(path='screenshots/failure.png',full_page=True)
        raise
    finally:
        browser.close()
