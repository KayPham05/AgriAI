import darkCherry from '@/assets/tomato-varieties/dark-cherry.webp';
import plumCherry from '@/assets/tomato-varieties/plum-cherry.webp';
import redCherry from '@/assets/tomato-varieties/red-cherry.webp';
import roundRed from '@/assets/tomato-varieties/round-red.webp';
import yellowCherry from '@/assets/tomato-varieties/yellow-cherry.webp';
import type { CropRegion } from './cropRegions';

const lamDongGrowingSource =
  'https://khuyennong.lamdong.gov.vn/attachments/article/2876/QUY%20TRINH%20CA%20CHUA%20CHERRY.FINAL%20BAN%20HANH.pdf#page=2';

export const TOMATO_VARIETIES = [
  {
    id: 'red-cherry',
    name: 'Cà chua bi đỏ',
    region: 'Đồng bằng sông Hồng',
    imageSrc: redCherry,
    imageAlt: 'Chùm cà chua bi đỏ và xanh trên cành',
    photographer: 'Leon Brooks',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Cherry_tomatoes_plant.jpg',
    license: 'Phạm vi công cộng',
    growingSource:
      'https://www.vista.gov.vn/vi/news/cac-linh-vuc-khoa-hoc-va-cong-nghe/hoc-vien-nong-nghiep-viet-nam-da-chon-tao-thanh-cong-hai-giong-ca-chua-bi-giau-dinh-duong-mang-lai-gia-tri-kinh-te-cao-10942.html',
  },
  {
    id: 'round-red',
    name: 'Cà chua tròn đỏ',
    region: 'Quảng Bình',
    imageSrc: roundRed,
    imageAlt: 'Quả cà chua tròn đỏ đang chín trên cây',
    photographer: 'Clintacc',
    photoSource:
      'https://commons.wikimedia.org/wiki/File:Ripe_tomato_on_tomato_plant_in_home_garden.jpg',
    license: 'CC0 1.0',
    growingSource: 'https://csdlkhoahoc.hueuni.edu.vn/data/article/ca_chua_o_Quang_Binh.pdf#page=8',
  },
  {
    id: 'yellow-cherry',
    name: 'Cà chua bi vàng',
    region: 'Lâm Đồng',
    imageSrc: yellowCherry,
    imageAlt: 'Chùm cà chua bi vàng giữa tán lá',
    photographer: 'Ton Rulkens',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Yellow_cherry_tomato_(6951843983).jpg',
    license: 'CC BY-SA 2.0',
    growingSource: lamDongGrowingSource,
  },
  {
    id: 'dark-cherry',
    name: 'Cà chua bi sô-cô-la',
    region: 'Lâm Đồng',
    imageSrc: darkCherry,
    imageAlt: 'Chùm cà chua bi màu nâu tím trên dây',
    photographer: 'hedera.baltica',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Black_cherry_(50501135062).jpg',
    license: 'CC BY-SA 2.0',
    growingSource: lamDongGrowingSource,
  },
  {
    id: 'plum-cherry',
    name: 'Cà chua bi thuôn',
    region: 'An Giang',
    imageSrc: plumCherry,
    imageAlt: 'Chùm cà chua bi thuôn màu xanh và cam trên giàn',
    photographer: 'Zeetz Jones',
    photoSource: 'https://commons.wikimedia.org/wiki/File:Grape_Tomatoes.jpg',
    license: 'CC BY 2.0',
    growingSource:
      'https://hoinongdanag.org.vn/wps/portal/kinh-te-xa-hoi/huong-di-moi-tu-cay-ca-chua-bi-%28cherry%29-1386',
  },
];

export type TomatoVariety = (typeof TOMATO_VARIETIES)[number];

// Pins represent documented growing areas, with approximate local coordinates.
const tomatoLocations = [
  {
    id: 'red-river',
    name: 'Đồng bằng sông Hồng',
    locality: 'Vũ Phúc',
    longitude: 106.33,
    latitude: 20.42,
  },
  { id: 'quang-binh', name: 'Quảng Bình', locality: 'Ba Đồn', longitude: 106.43, latitude: 17.75 },
  { id: 'lam-dong', name: 'Lâm Đồng', locality: 'Đơn Dương', longitude: 108.6, latitude: 11.75 },
  {
    id: 'an-giang',
    name: 'An Giang',
    locality: 'Bình Thạnh Đông',
    longitude: 105.26,
    latitude: 10.6,
  },
];

export const TOMATO_MAP_REGIONS: CropRegion[] = tomatoLocations.map((location) => ({
  ...location,
  crops: [],
  tomatoGallery: {
    locality: location.locality,
    varieties: TOMATO_VARIETIES.filter((variety) => variety.region === location.name),
  },
}));
