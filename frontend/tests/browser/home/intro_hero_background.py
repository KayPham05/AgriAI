"""Check decorative hero leaves without interfering with map or auth actions."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

output = Path(__file__).resolve().parents[4] / '.cache' / 'intro-hero-background'
output.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1280, 'height': 1000}, reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/api/**', lambda route: route.fulfill(status=200, json=[]))
    page.goto('http://localhost:3000', wait_until='networkidle')
    hero = page.get_by_role('region', name='Giới thiệu Tomari', exact=True)
    photo = hero.get_by_role('img', name='Bàn tay cầm quả cà chua chín trên cây')
    expect(photo).to_be_visible()
    page.emulate_media(reduced_motion='reduce')
    for width in (1920, 1280, 768, 375, 320):
        page.set_viewport_size({'width': width, 'height': 1000})
        page.evaluate('window.scrollTo(0, 0)')
        expect(hero.get_by_role('heading', level=1)).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth') <= width
        expect(photo).to_have_js_property('complete', True)
        assert photo.evaluate('el => el.naturalWidth') > 0
        page.screenshot(path=str(output / f'hero-{width}.png'))
    page.set_viewport_size({'width': 1280, 'height': 1000})
    pin = page.get_by_role('button', name='Xem Cà chua tại Lâm Đồng', exact=True)
    pin.click()
    region = page.get_by_role('region', name='Lâm Đồng', exact=True)
    expect(region.get_by_role('heading', name='Cà chua bi vàng', exact=True)).to_be_visible()
    expect(region.get_by_role('heading', name='Cà chua bi sô-cô-la', exact=True)).to_be_visible()
    page.keyboard.press('Escape')
    expect(pin).to_be_focused()
    expect(hero.get_by_role('heading', level=1)).to_be_visible()
    expect(page.get_by_role('region', name='Bản đồ cây trồng Việt Nam', exact=True)).to_have_count(1)
    hero.get_by_role('button', name='Tạo tài khoản', exact=True).click()
    expect(page.get_by_role('dialog').get_by_role('heading', name='Tạo tài khoản Tomari', exact=True)).to_be_visible()
    assert not errors, errors
    browser.close()
    print('Intro hero background: five widths, decoded tomato photograph, map/focus and registration passed.')
