"""Validate home tomato hero sizing, actions and accessibility against localhost."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

output = Path(__file__).resolve().parents[4] / '.cache' / 'home-banner-leaves'
output.mkdir(parents=True, exist_ok=True)

def overlaps(a, b):
    return a['x'] < b['x'] + b['width'] and a['x'] + a['width'] > b['x'] and a['y'] < b['y'] + b['height'] and a['y'] + a['height'] > b['y']

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(reduced_motion='reduce')
    session = {'token': 'fixture', 'user': {'id': 'banner-review', 'role': 'User'}}
    page.add_init_script('localStorage.setItem("leafai_auth_session", ' + json.dumps(json.dumps(session)) + ')')
    user = {'id': 'banner-review', 'fullName': 'Review', 'email': 'review@example.test', 'role': 'User', 'createdAt': '2026-10-21T00:00:00Z'}
    page.route('**/api/**', lambda route: route.fulfill(status=200, json=user if '/auth/me' in route.request.url else ({'items': [], 'totalCount': 0, 'pageNumber': 1, 'pageSize': 100} if '/predictions' in route.request.url else [])))
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://localhost:3000/home', wait_until='networkidle')
    hero = page.get_by_role('region', name='Khám phá Tomari', exact=True)
    photo = hero.get_by_role('img', name='Bàn tay cầm quả cà chua chín trên cây')
    for width, height in ((1920, 1000), (1280, 900), (768, 900), (375, 812), (320, 568)):
        page.set_viewport_size({'width': width, 'height': height})
        expect(photo).to_be_visible()
        expect(photo).to_have_js_property('complete', True)
        assert photo.evaluate('el => el.naturalWidth') > 0
        for button in hero.get_by_role('button').all():
            assert not overlaps(photo.bounding_box(), button.bounding_box())
        assert page.evaluate('document.documentElement.scrollWidth') <= width
        page.screenshot(path=str(output / f'banner-{width}.png'))
    hero.get_by_role('button', name='Kiểm tra lá').click()
    expect(page.get_by_role('heading', name='Chẩn đoán ảnh lá')).to_be_visible()
    assert not errors, errors
    browser.close()
