import re, sys
from playwright.sync_api import sync_playwright, expect
OUT = sys.argv[1]; URL = 'http://localhost:4173/'
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    def page():
        c = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, permissions=['clipboard-read', 'clipboard-write'])
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and '400' not in m.text and '409' not in m.text else None)
        return pg
    def shot(pg, n):
        pg.wait_for_timeout(300)
        w = pg.evaluate('document.documentElement.scrollWidth'); assert w <= 390, f'{n} overflows: {w}'
        pg.screenshot(path=f'{OUT}/{n}.png', full_page=True)
    h = page(); h.goto(URL); expect(h.get_by_text('Ninong at Ninang')).to_be_visible(); expect(h.get_by_text(re.compile('^2Ninong')).first).to_be_visible(); print('PASS front page counter')
    n = page(); n.route('**/rpc/public_counts', lambda r: r.abort()); n.goto(URL); expect(n.get_by_text('Ninong at Ninang')).to_have_count(0); expect(n.get_by_role('button', name='Sign up')).to_be_visible(); print('PASS page works without the counter')
    h.get_by_label('Email').fill('taken@example.com'); h.get_by_label('Password').fill('password123')
    h.get_by_role('button', name='Sign up').click(); expect(h.get_by_role('alert')).to_contain_text('already has an account')
    h.get_by_label('Email').fill('ninong@example.com'); shot(h, '1-signup')
    h.get_by_role('button', name='Sign up').click(); h.get_by_role('link', name='Type names myself').click()
    h.get_by_label('Your name on the gift').fill('Ninong Test')
    h.get_by_label('Nickname of person 1').fill('Bunso')
    h.get_by_role('button', name='Add a person').click(); h.get_by_label('Nickname of person 2').fill('Mabelle Christina Villanueva W')
    h.get_by_label('Relationship of person 2').select_option('')
    h.get_by_role('button', name='Create game and links').click(); expect(h.get_by_role('alert')).to_contain_text('Add 1 more prize')
    h.get_by_role('button', name='Add a prize').click(); h.get_by_label('Amount each').nth(1).fill('12500'); expect(h.get_by_role('alert')).to_have_count(0); print('PASS old error clears after a fix'); shot(h, '2-create')
    h.get_by_role('button', name='Create game and links').click()
    expect(h.get_by_text('0 of 2 opened')).to_be_visible()
    links = []
    for i in range(2):
        h.get_by_role('button', name='Copy link').nth(i).click(); h.wait_for_timeout(200); links.append(h.evaluate('navigator.clipboard.readText()'))
    assert links[0] != links[1]
    k = page(); k.goto(links[1]); expect(k.get_by_text('Who are you to Ninong Test?')).to_be_visible(); shot(k, '3-play')
    k.get_by_role('button', name='Gift 5').click(); expect(k.get_by_role('alert')).to_contain_text('Choose who you are')
    k.get_by_label('Who are you').select_option('Kawork'); k.get_by_role('button', name='Gift 5').click()
    img = k.get_by_role('img', name=re.compile('Kawork ni Ninong Test')); expect(img).to_be_visible(timeout=8000)
    alt = img.get_attribute('alt'); k.wait_for_timeout(3500); shot(k, '4-result')
    k.reload(); expect(k.get_by_role('img', name=re.compile('Kawork'))).to_have_attribute('alt', alt); print('PASS refresh keeps the same prize')
    k2 = page(); k2.goto(links[0]); k2.get_by_role('button', name='Random').click()
    expect(k2.get_by_role('img', name=re.compile('Inaanak ni'))).to_be_visible(timeout=8000); print('PASS random pick, relationship preset')
    code = re.search(r'Code ([\w-]+)', alt).group(1); amount = re.search(r'₱[\d,]+', alt).group(0)
    v = page(); v.goto(URL + '#/v/'); v.get_by_label('Code on the card').fill(code.lower()); v.get_by_role('button', name='Check code').click()
    expect(v.get_by_text('Real record', exact=True)).to_be_visible(); expect(v.get_by_text(amount, exact=True)).to_be_visible(); shot(v, '5-verify')
    v.goto(URL + '#/v/AAAA-AAAA-AAAA'); expect(v.get_by_text('No record found')).to_be_visible(); print('PASS verify real and fake codes')
    # QR on the card decodes to the verify page
    import cv2, base64, numpy as np
    data = k.evaluate("async()=>{const r=await fetch(document.querySelector('img').src);const a=new Uint8Array(await r.arrayBuffer());let s='';a.forEach(x=>s+=String.fromCharCode(x));return btoa(s)}")
    im = cv2.imdecode(np.frombuffer(base64.b64decode(data), np.uint8), 1); cv2.imwrite(f'{OUT}/card.png', im)
    url = cv2.QRCodeDetector().detectAndDecode(im)[0]; assert url == f"{URL}#/v/{code.replace('-', '')}", url; print('PASS QR opens the real record')
    h.reload(); expect(h.get_by_text('2 of 2 opened')).to_be_visible(); h.get_by_role('button', name='Mark as given').first.click()
    expect(h.get_by_role('button', name='Given ✓')).to_be_visible(); shot(h, '6-results'); print('PASS host results and mark given')
    k.goto(URL + '#/g/nope'); expect(k.get_by_text("We can't open this gift")).to_be_visible()
    h.get_by_role('button', name='Delete this game').click(); h.get_by_role('button', name='Delete game', exact=True).click()
    expect(h.get_by_text('No games yet')).to_be_visible(); print('PASS delete game')
    # Registration: one shared link, then the host picks who plays
    h.get_by_role('link', name='Create a registration link').click()
    h.get_by_label('Your name on the gift').fill('Ninong Test'); h.get_by_role('button', name='Create link').click()
    expect(h.get_by_text('No one has registered yet')).to_be_visible()
    h.get_by_role('button', name='Copy link').click(); h.wait_for_timeout(200); link = h.evaluate('navigator.clipboard.readText()')
    assert '#' not in link, link
    def register(pg, name, rel):
        pg.get_by_label('Your nickname').fill(name); pg.get_by_label('Kaano-ano mo').select_option(rel); pg.get_by_role('button', name='Register', exact=True).click()
        expect(pg.get_by_text(f'Registered ka na, {name}!')).to_be_visible()
    a = page(); a.goto(link + '&fbclid=test'); expect(a.get_by_text('Participants')).to_be_visible(); shot(a, '7-register'); register(a, 'Bunso', 'Inaanak'); shot(a, '8-waiting')
    a.get_by_role('button', name='Copy my link').click(); a.wait_for_timeout(200); own = a.evaluate('navigator.clipboard.readText()'); assert '?' not in own, own
    a.get_by_role('link', name='Register another person').click(); expect(a.get_by_role('link', name='Bunso')).to_be_visible(); register(a, 'Totoy', 'Inaanak')
    a.goto(own); expect(a.get_by_text('Registered ka na, Bunso!')).to_be_visible(); print('PASS register two children on one phone')
    c = page(); c.goto(link); register(c, 'bunso', 'Kawork'); d = page(); d.goto(link); register(d, 'Mabelle Christina Villanueva W', 'Inaanak')
    h.reload(); h.get_by_role('button', name='Inaanak (3)').click(); expect(h.get_by_text('registered more than once')).to_be_visible(); shot(h, '9-pick')
    h.get_by_role('button', name='Open game').click(); expect(h.get_by_role('alert')).to_contain_text('Tick at least one')
    h.get_by_role('checkbox', name='Bunso').check(); h.get_by_role('checkbox', name='Totoy').check(); expect(h.get_by_role('alert')).to_contain_text('Add 1 more prize')
    h.get_by_label('How many').fill('2'); h.get_by_label('Amount each').fill('500'); expect(h.get_by_role('alert')).to_have_count(0); shot(h, '10-prizes')
    h.get_by_role('button', name='Open game').click(); expect(h.get_by_text('0 of 2 opened')).to_be_visible(); shot(h, '11-open'); print('PASS host picks players and opens the game')
    expect(a.get_by_text('May regalo ka, Bunso!')).to_be_visible(timeout=20000); print('PASS waiting page turns into the game')
    a.get_by_role('button', name='Gift 5').click(); expect(a.get_by_role('img', name=re.compile('Inaanak ni Ninong Test, got ₱500'))).to_be_visible(timeout=8000); print('PASS registered person opens a gift')
    d.reload(); expect(d.get_by_text('Registered ka na, Mabelle')).to_be_visible(); print('PASS person not picked keeps waiting')
    h.get_by_role('link', name='Back to registered people').click(); h.get_by_role('button', name='Inaanak (3)').click(); expect(h.get_by_role('link', name='Playing')).to_have_count(2)
    h.route('**/rpc/set_registrant_relation', lambda r: r.abort()); h.get_by_label('Relationship of Mabelle').select_option('Friend'); expect(h.get_by_role('listitem').filter(has_text='Mabelle').get_by_role('alert').first).to_contain_text('No connection'); print('PASS failed change shows beside the person')
    d.goto(URL + '?r=nope'); d.get_by_role('link', name='Go to home').click(); expect(d.get_by_text('Create your account')).to_be_visible(); print('PASS wrong link leads home')
    h.get_by_role('button', name='Remove Mabelle').click(); h.get_by_role('button', name='Remove now').click(); expect(h.get_by_role('button', name='Inaanak (2)')).to_be_visible(); print('PASS remove a person')
    h.get_by_role('button', name='Close registration').click(); expect(h.get_by_text('Registration is closed')).to_be_visible()
    c.goto(link); expect(c.get_by_text('Registration is closed.')).to_be_visible(); print('PASS close registration')
    h.get_by_role('link', name='Back to home').click(); expect(h.get_by_text('Ninong Test: Inaanak')).to_be_visible(); shot(h, '12-home')
    assert not errs, errs; print('ALL PASSED')
