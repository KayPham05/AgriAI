import { describe, expect, it } from 'vitest';
import { formatDiseaseDisplayName } from '@/lib/diseaseNames';

describe('formatDiseaseDisplayName', () => {
  it.each([
    ['Chay la som', 'Cháy lá sớm'],
    ['Chay_la_som', 'Cháy lá sớm'],
    ['Dom la Septoria', 'Đốm lá Septoria'],
    ['Dom_la_Septoria', 'Đốm lá Septoria'],
    ['Dom muc tieu', 'Đốm mục tiêu'],
    ['Dom_muc_tieu', 'Đốm mục tiêu'],
    ['Dom vi khuan', 'Đốm vi khuẩn'],
    ['Dom_vi_khuan', 'Đốm vi khuẩn'],
    ['Khoe_manh', 'Khỏe mạnh'],
    ['Khoe manh', 'Khỏe mạnh'],
    ['Moc la', 'Mốc lá'],
    ['Moc_la', 'Mốc lá'],
    ['Moc suong', 'Mốc sương (Sương mai)'],
    ['Moc_suong', 'Mốc sương (Sương mai)'],
    ['Nhen do', 'Nhện đỏ'],
    ['Nhen_do', 'Nhện đỏ'],
    ['Virus kham la', 'Virus khảm lá (ToMV)'],
    ['Virus_kham_la', 'Virus khảm lá (ToMV)'],
    ['Virus xoan vang la', 'Virus xoăn vàng lá (TYLCV)'],
    ['Virus_xoan_vang_la', 'Virus xoăn vàng lá (TYLCV)'],
  ])('maps unaccented dataset disease label %s to %s', (input, expected) => {
    expect(formatDiseaseDisplayName(input)).toBe(expected);
  });

  it('preserves already accented or custom admin-edited labels', () => {
    expect(formatDiseaseDisplayName('Cháy lá sớm')).toBe('Cháy lá sớm');
    expect(formatDiseaseDisplayName('Khỏe mạnh')).toBe('Khỏe mạnh');
    expect(formatDiseaseDisplayName('Bệnh thối rễ tùy chỉnh')).toBe('Bệnh thối rễ tùy chỉnh');
  });

  it('trims surrounding whitespace and returns empty string for blank inputs', () => {
    expect(formatDiseaseDisplayName('  Dom muc tieu  ')).toBe('Đốm mục tiêu');
    expect(formatDiseaseDisplayName('   ')).toBe('');
    expect(formatDiseaseDisplayName(undefined)).toBe('');
    expect(formatDiseaseDisplayName(null)).toBe('');
  });
});
