import { catalogImageSource } from '@/lib/catalogImages';
import { ReferenceImage } from './ReferenceImage';

// Match the complete brand and formulation, so similar products never share a photo.
const productPhotos = new Map([
  [
    'amistar250sc',
    {
      image:
        'https://quocvietagri.com/cdn/shop/files/thuoc-tru-benh-AMISTAR.jpg?v=1780458751&width=1200',
      source:
        'https://quocvietagri.com/products/thuoc-tru-benh-amistar-250sc-100ml-syngenta-tri-than-thu-dom-nau-suong-mai',
    },
  ],
  [
    'anmite40sc',
    {
      image:
        'https://www.loctroi.vn/UploadFiles/HinhDaiDien/260826031131532_LT-DU-SAU-NHAN-ANMITE-100ml-14102025.png',
      source:
        'https://www.loctroi.vn/chi-tiet-san-pham/33-vat-tu-nong-nghiep/37-nong-duoc/105-thuoc-tru-sau/218-thuoc-tru-sau-anmite-40sc',
    },
  ],
  [
    'antixo200wp',
    {
      image: 'https://phunong.com.vn/wp-content/uploads/2020/06/Anti-Xo-200WP-1kg-01.png',
      source: 'https://phunong.com.vn/product/thuoc-tru-benh/anti-xo-200wp/',
    },
  ],
  [
    'antracol70wp',
    {
      image:
        'https://product.hstatic.net/200000692099/product/antracol-70-wp-mat-truoc-768x768-1_dd8159b7d6d14868ba3b7192263faaf2.jpg',
      source: 'https://vtnncongdanh1.vn/products/thuoc-tru-nam-benh-cay-trong-antracol-goi-100gr',
    },
  ],
  [
    'bmbordeauxm25wp',
    {
      image:
        'https://product.hstatic.net/1000238788/product/bordeaux-m-25wp-goi-1kg-anbio-vn_518d2b663930491980e9dc1e1fa7248e_grande.jpg',
      source:
        'https://www.anbio.vn/products/bordeaux-m-25wp-booc-do-thuoc-tru-nam-benh-chua-dong-va-voi-goi-1kg',
    },
  ],
  [
    'cevya400sc',
    {
      image:
        'https://nganhgiaiphapnongnghiep.basf.vn/sites/basf.vn/files/styles/product/public/2023-06/Chai%20Cevya.jpg.webp?itok=Q1C7ZUQd',
      source: 'https://nganhgiaiphapnongnghiep.basf.vn/cevya-400-sc',
    },
  ],
  [
    'danjiri10sc',
    {
      image: 'https://scvcl-chem.com.vn/wp-content/uploads/2024/12/danjiri.jpg',
      source: 'https://scvcl-chem.com.vn/san-pham/danjiri-10sc/',
    },
  ],
  [
    'dithanem4580wp',
    {
      image:
        'https://quocvietagri.com/cdn/shop/files/thuoc-tru-benh-dithane.jpg?v=1770205641&width=1200',
      source:
        'https://quocvietagri.com/collections/nam-trai/products/thuoc-tru-benh-dithane-m45-80wp-1kg-adc',
    },
  ],
  [
    'infinito6875sc',
    {
      image:
        'https://quocvietagri.com/cdn/shop/files/thuoc-tru-benh-infinito.jpg?v=1777093476&width=1200',
      source:
        'https://quocvietagri.com/products/thuoc-tru-benh-infinito-687-5sc-100ml-bayer-dac-tri-suong-mai-moc-suong-chong-rua-troi',
    },
  ],
  [
    'insuran50wg',
    {
      image:
        'https://quocvietagri.com/cdn/shop/files/thuoc-tru-benh-insuran-50-wg.jpg?v=1763610545&width=1200',
      source: 'https://quocvietagri.com/products/thuoc-tru-benh-insuran-50wg-100g',
    },
  ],
  [
    'mallot50dc',
    {
      image:
        'https://nganhgiaiphapnongnghiep.basf.vn/sites/basf.vn/files/styles/product/public/2025-10/Chai%20Mallot%20100ml.png.webp?itok=GoViRHmO',
      source: 'https://nganhgiaiphapnongnghiep.basf.vn/mallot-50-dc',
    },
  ],
  [
    'movento150od',
    {
      image:
        'https://quocvietagri.com/cdn/shop/files/thuoc-tru-sau-movento-150od.jpg?v=1753833436&width=1200',
      source: 'https://quocvietagri.com/products/thuoc-tru-sau-movento-150-od-100ml',
    },
  ],
  [
    'newtracon70wp',
    {
      image: 'https://tanthanhco.vn/wp-content/uploads/2020/07/newtra-con-moi-1.png',
      source: 'https://tanthanhco.vn/san_pham/newtracon-70wp',
    },
  ],
  [
    'oshin20wp',
    {
      image:
        'https://product.hstatic.net/1000238788/product/thuoc-tru-sau-oshin-20wp-goi--6-5g-anbio-vn_8f54dcbe55774ba288100b76e26af8cd_grande.jpg',
      source: 'https://www.anbio.vn/products/oshin-20wp-san-pham-chinh-hieu-nhat-ban-goi-6-5g',
    },
  ],
  [
    'ortiva600sc',
    {
      image:
        'https://product.hstatic.net/1000220686/product/ortiva-01_6fba08fd0b8e4639b5f4c1fcb6877108_master.jpg',
      source: 'https://thegioinongnghiep.com/products/ortiva-600sc',
    },
  ],
  [
    'polyram80wg',
    {
      image:
        'https://product.hstatic.net/1000220686/product/polyram_80wg_7c9c16bce83c46828eb3aa8e1954c8f6_master.jpg',
      source:
        'https://thegioinongnghiep.com/products/polyram-80wg-dac-tri-chay-day-dom-vong-than-thu-thoi-qua-suong-mai',
    },
  ],
  [
    'prevam54me',
    {
      image: 'https://odysse.com.vn/wp-content/uploads/2026/09/Prev-am-5.4ME.webp',
      source: 'https://odysse.com.vn/san-pham/prev-am-5-4me-450ml/',
    },
  ],
  [
    'profiler7111wg',
    {
      image: 'https://agrishop.com.vn/wp-content/uploads/2024/02/profiler-320x260-1.jpg',
      source: 'https://agrishop.com.vn/product/thuoc-tru-nam-profiler-711-1wg-100gr/',
    },
  ],
  [
    'revusopti440sc',
    {
      image: 'https://www.vfc.com.vn/storage/san-pham/san-pham-revus-opti-440sc-100ml-2025.png',
      source: 'https://www.vfc.com.vn/en/products/revus-opti-440sc-locks-disease-out',
    },
  ],
]);

export function MedicineReferencePhoto({
  name,
  imageUrl,
}: {
  name: string;
  imageUrl?: string | null;
}) {
  const catalogImage = catalogImageSource(imageUrl);
  const photo = catalogImage
    ? undefined
    : productPhotos.get(name.toLowerCase().replace(/[^a-z0-9]/g, ''));

  return (
    <figure className="overflow-hidden rounded-card border border-border bg-surface">
      <ReferenceImage
        src={catalogImage ?? photo?.image}
        alt={`Ảnh bao bì ${name}`}
        emptyLabel="Chưa có ảnh bao bì"
        zoomable
        className="aspect-square max-h-64 bg-surface-muted object-contain"
      />
      {photo && (
        <figcaption className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          Ảnh bao bì tham khảo ·{' '}
          <a
            href={photo.source}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-2"
          >
            Nguồn ảnh
          </a>
        </figcaption>
      )}
    </figure>
  );
}
