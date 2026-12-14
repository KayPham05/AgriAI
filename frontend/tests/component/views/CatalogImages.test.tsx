import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MedicineReferencePhoto } from '@/components/common/MedicineReferencePhoto';
import { PublicCatalogCard } from '@/features/knowledge/PublicCatalogCard';
import { ALL_DISEASES, SUPPORTED_PLANTS } from '@/data/plantData';
import { DiseaseDetailPage } from '@/views/DiseaseDetailPage';
import { DiseasesPage } from '@/views/DiseasesPage';
import { PlantDetailPage } from '@/views/PlantDetailPage';

describe('catalog image integrity', () => {
  it('does not publish the unverified stock-photo URLs as disease examples', () => {
    const images = [
      ...ALL_DISEASES.map((disease) => disease.heroImage),
      ...SUPPORTED_PLANTS.flatMap((plant) =>
        plant.conditions.map((condition) => condition.imageUrl),
      ),
    ];
    expect(images.filter((source) => source?.includes('images.unsplash.com'))).toEqual([]);
  });

  it('shows an honest missing-image state and keeps catalog navigation available', () => {
    render(
      <DiseasesPage
        diseases={[{ ...ALL_DISEASES[0], heroImage: '' }]}
        onSelectDisease={vi.fn()}
        onDiagnoseDiseasePlant={vi.fn()}
      />,
    );
    expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem chi tiết/ })).toBeEnabled();
  });

  it('replaces a failed disease image with readable fallback content', () => {
    render(
      <DiseaseDetailPage
        disease={{ ...ALL_DISEASES[0], heroImage: '/images/missing-reference.jpg' }}
        onBack={vi.fn()}
        onDiagnosePlant={vi.fn()}
      />,
    );
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('explains missing condition photography in the plant detail', () => {
    const plant = {
      ...SUPPORTED_PLANTS[0],
      conditions: [{ ...SUPPORTED_PLANTS[0].conditions[0], imageUrl: undefined }],
    };
    render(
      <PlantDetailPage
        plant={plant}
        onBack={vi.fn()}
        onSelectDisease={vi.fn()}
        onDiagnosePlant={vi.fn()}
      />,
    );
    expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
    expect(screen.getByRole('heading', { name: plant.conditions[0].name })).toBeVisible();
  });
});

describe('public catalog reference images', () => {
  const disease = {
    id: 'early-blight',
    name: 'Cháy lá sớm',
    isActive: true,
    createdAt: '2026-12-13',
  };
  const pair = {
    id: 'tomato-pair',
    plantId: 'tomato-id',
    diseaseId: disease.id,
    plantName: 'Cà chua',
    diseaseName: disease.name,
    className: 'Ca_chua___Chay_la_som',
    classIndex: 0,
    isActive: true,
  };

  it('uses the R2 tomato reference and shows an empty state if it fails', () => {
    const imageUrl = '/api/catalog/diseases/early-blight/image?v=tomato-early-blight.jpg';
    render(<PublicCatalogCard kind="diseases" record={{ ...disease, imageUrl }} pairs={[pair]} />);
    const photo = screen.getByRole('img', { name: disease.name });
    expect(photo).toHaveAttribute('src', expect.stringContaining(imageUrl));
    fireEvent.error(photo);
    expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
  });

  it('tries the catalog image when there is no matching existing reference', () => {
    const imageUrl = '/api/catalog/diseases/early-blight/image?v=tomato-early-blight.jpg';
    render(<PublicCatalogCard kind="diseases" record={{ ...disease, imageUrl }} pairs={[]} />);
    expect(screen.getByRole('img', { name: disease.name })).toHaveAttribute(
      'src',
      expect.stringContaining(imageUrl),
    );
  });

  it('prefers an admin image and recovers the existing reference if it fails to load', () => {
    const imageUrl = '/api/catalog/diseases/early-blight/image?v=admin-upload.jpg';
    render(<PublicCatalogCard kind="diseases" record={{ ...disease, imageUrl }} pairs={[pair]} />);
    const uploaded = screen.getByRole('img', { name: disease.name });
    expect(uploaded).toHaveAttribute('src', expect.stringContaining(imageUrl));
    fireEvent.error(uploaded);
    expect(screen.getByRole('img', { name: 'Cháy lá sớm trên lá Cà chua' })).toBeVisible();
  });

  it.each(['Khoe_manh', 'Nhen_do'])('finds the existing tomato reference for %s', (condition) => {
    render(
      <PublicCatalogCard
        kind="diseases"
        record={disease}
        pairs={[{ ...pair, className: `Ca_chua___${condition}` }]}
      />,
    );
    expect(screen.getByRole('img')).toBeVisible();
  });

  it('hides the attribution caption when a medicine packaging photo fails to load', () => {
    render(
      <MedicineReferencePhoto
        name="Amistar 250 SC"
        imageUrl="/api/catalog/medicines/med-1/image?v=amistar.jpg"
        imageSourceUrl="https://example.test/medicine-label"
      />,
    );
    expect(screen.getByRole('link', { name: 'Nguồn ảnh' })).toBeVisible();
    fireEvent.error(screen.getByRole('img', { name: 'Ảnh bao bì Amistar 250 SC' }));
    expect(screen.getByText('Chưa có ảnh bao bì')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Nguồn ảnh' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Ảnh bao bì tham khảo/)).not.toBeInTheDocument();
  });
});
