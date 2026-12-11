import { describe, expect, it } from 'vitest';
import { isDiagnosablePlant } from '@/features/diagnosis/diagnosisScope';
import type { Plant } from '@/types';

const plant = (catalogKey: string | undefined, backendId?: string) =>
  ({ id: 'x', name: 'x', backendId, catalogKey }) as Plant;

describe('diagnosis scope', () => {
  it('lists only active backend tomato for diagnosis while the catalog keeps every crop', () => {
    const catalog = [
      plant('Ca_chua', 'tomato-id'),
      plant('Ca_phe', 'coffee-id'),
      plant('Lua', 'rice-id'),
      plant('Ca_chua'),
    ];
    expect(catalog.filter(isDiagnosablePlant)).toEqual([catalog[0]]);
  });

  it('does not match on the translated display name', () => {
    expect(isDiagnosablePlant({ ...plant(undefined, 'id'), name: 'Cà chua' })).toBe(false);
  });
});
