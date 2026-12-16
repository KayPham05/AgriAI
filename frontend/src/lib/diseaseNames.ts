const TOMATO_DISEASE_DISPLAY_NAMES: Record<string, string> = {
  chay_la_som: 'Cháy lá sớm',
  dom_la_septoria: 'Đốm lá Septoria',
  dom_muc_tieu: 'Đốm mục tiêu',
  dom_vi_khuan: 'Đốm vi khuẩn',
  khoe_manh: 'Khỏe mạnh',
  moc_la: 'Mốc lá',
  moc_suong: 'Mốc sương (Sương mai)',
  nhen_do: 'Nhện đỏ',
  virus_kham_la: 'Virus khảm lá (ToMV)',
  virus_xoan_vang_la: 'Virus xoăn vàng lá (TYLCV)',
};

/**
 * Normalizes legacy unaccented dataset disease labels (e.g. `Chay la som` or
 * `Chay_la_som`) to accented Vietnamese while preserving already-accented or
 * custom admin-edited labels unchanged.
 */
export function formatDiseaseDisplayName(value?: string | null): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  const key = trimmed.toLowerCase().replace(/[\s_]+/g, '_');
  return TOMATO_DISEASE_DISPLAY_NAMES[key] ?? trimmed;
}
