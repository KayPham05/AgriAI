import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomeLandingHero } from '@/components/home/HomeLandingHero';

describe('HomeLandingHero', () => {
  it('shows the tomato photograph and diagnosis heading', () => {
    render(<HomeLandingHero onNavigate={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Kiểm tra lá cây từ ảnh' })).toBeVisible();
    expect(
      screen.getByRole('img', { name: 'Bàn tay cầm quả cà chua chín trên cây' }),
    ).toBeVisible();
  });

  it('opens the existing diagnosis and disease-reference flows', async () => {
    const navigate = vi.fn();
    render(<HomeLandingHero onNavigate={navigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Chụp ảnh chẩn đoán' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tra cứu bệnh' }));
    expect(navigate.mock.calls).toEqual([['diagnose'], ['diseases']]);
  });
});
