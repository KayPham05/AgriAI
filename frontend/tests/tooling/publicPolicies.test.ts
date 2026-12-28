// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each([
  ['about', 'Tomari giúp bạn kiểm tra lá cà chua'],
  ['privacy', 'Chính sách quyền riêng tư'],
  ['terms', 'Điều khoản sử dụng'],
])('identifies the correct document at /%s.html', (page, heading) => {
  const html = readFileSync(new URL(`../../public/${page}.html`, import.meta.url), 'utf8');
  expect(html).toContain(`<title>${heading} | Tomari</title>`);
  expect(html).toContain(`<h1>${heading}</h1>`);
});

it.each(['about', 'privacy', 'terms'])('publishes %s without requiring JavaScript', (page) => {
  const html = readFileSync(new URL(`../../public/${page}.html`, import.meta.url), 'utf8');
  expect(html).toContain('<html lang="vi">');
  expect(html).toContain('Tomari');
  expect(html).toContain('mailto:');
  expect(html).not.toMatch(/<script/i);
  for (const link of ['about', 'privacy', 'terms']) {
    expect(html).toContain(`href="/${link}.html"`);
  }
  if (page === 'privacy') {
    for (const term of ['Google', '30 ngày', 'một giờ', 'Xóa tài khoản']) {
      expect(html).toContain(term);
    }
  }
});
