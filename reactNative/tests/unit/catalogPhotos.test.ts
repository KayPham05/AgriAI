import { diseaseReferencePhoto, plantReferencePhoto, serverCatalogPhoto } from '@/features/catalog/catalogPhotos';

describe('web catalog photo identities', () => {
  it.each([['Lúa', 'rice'], ['Ca_chua', 'tomato'], ['Cà phê', 'coffee'], ['Ngô', 'corn'], ['Pepper', 'chili']])('uses the web crop photo for %s', (name, key) => {
    expect(plantReferencePhoto(name)?.key).toBe(key);
  });

  it('does not pick a general crop photo for an unknown crop', () => {
    expect(plantReferencePhoto('Unknown crop')).toBeUndefined();
  });

  it('uses both crop and condition from the public class instead of a shared disease name', () => {
    const pairs = [
      { id: 'p1', plantId: 'rice', diseaseId: 'd1', plantName: 'Rice', diseaseName: 'Brown spot', className: 'Lua___Dom_nau', isActive: true },
      { id: 'p2', plantId: 'tomato', diseaseId: 'd2', plantName: 'Tomato', diseaseName: 'Early blight', className: 'Ca_chua___Chay_la_som', isActive: true },
    ];
    expect(diseaseReferencePhoto('d1', pairs)?.key).toBe('rice-brown-spot');
    expect(diseaseReferencePhoto('d2', pairs)?.key).toBe('tomato-early-blight');
    expect(diseaseReferencePhoto('missing', pairs)).toBeUndefined();
    expect(diseaseReferencePhoto('d1', [{ ...pairs[0], className: null }])).toBeUndefined();
    expect(diseaseReferencePhoto('d1', [{ ...pairs[0], isActive: false }])).toBeUndefined();
  });

  it('uses the matching healthy leaf and the explicit web condition aliases', () => {
    const base = { id: 'p', plantId: 'crop', diseaseId: 'd', plantName: 'Tea', diseaseName: '', isActive: true };
    expect(diseaseReferencePhoto('d', [{ ...base, className: 'Lua___Khoe_manh' }])?.key).toBe('rice-healthy');
    expect(diseaseReferencePhoto('d', [{ ...base, className: 'Che___Dom_tao' }])?.key).toBe('tea-algal-spot');
    expect(diseaseReferencePhoto('d', [{ ...base, className: 'Ca_chua___Nhen_do' }])?.key).toBe('tomato-spider-mite');
    expect(diseaseReferencePhoto('d', [{ ...base, className: 'Cam___Mac_nhieu_benh_cung_luc' }])).toBeUndefined();
  });

  it('allows only the matching public backend image path', () => {
    expect(serverCatalogPhoto('https://api.example.test', 'plants', 'id', '/api/catalog/plants/id/image')).toEqual({ uri: 'https://api.example.test/api/catalog/plants/id/image' });
    const versioned = '/api/catalog/medicines/amistar/image?v=amistar.jpg';
    expect(serverCatalogPhoto('https://api.example.test', 'medicines', 'amistar', versioned))
      .toEqual({ uri: `https://api.example.test${versioned}` });
    expect(serverCatalogPhoto('https://api.example.test', 'medicines', 'amistar', `${versioned}&extra=1`)).toBeUndefined();
    expect(serverCatalogPhoto('https://api.example.test', 'plants', 'id', 'https://other.test/private')).toBeUndefined();
    expect(serverCatalogPhoto('https://api.example.test', 'plants', 'id', '/api/catalog/plants/other/image')).toBeUndefined();
  });
});
