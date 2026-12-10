import { deflateSync } from 'node:zlib';

// Port of the synthetic data helpers in `git show HEAD:frontend/tests/browser/e2e/support.py`.

export type Json = Record<string, unknown>;

export const CREATED_AT = '2026-10-21T00:00:00Z';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(kind: string, data: Buffer): Buffer {
  const typeAndData = Buffer.concat([Buffer.from(kind, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, checksum]);
}

/** Creates a minimal valid RGBA PNG in memory. */
export function pngBytes(width = 224, height = 224): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const pixels = Buffer.alloc(4 * width);
  for (let x = 0; x < width; x += 1) pixels.set([0x2e, 0x7d, 0x32, 0xff], x * 4);
  const scanline = Buffer.concat([Buffer.from([0]), pixels]);
  const raw = Buffer.concat(Array.from({ length: height }, () => scanline));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function makeUser(
  overrides: { id?: string; fullName?: string; email?: string; role?: string } = {},
): Json {
  return {
    id: overrides.id ?? 'user-01',
    fullName: overrides.fullName ?? 'Nông dân Minh',
    email: overrides.email ?? 'minh@example.test',
    role: overrides.role ?? 'User',
    createdAt: CREATED_AT,
    avatarUrl: null,
    isActive: true,
    updatedAt: CREATED_AT,
    emailVerifiedAt: CREATED_AT,
  };
}

export function makePlant(
  overrides: {
    id?: string;
    name?: string;
    vietnameseName?: string;
    scientificName?: string;
    category?: string;
    description?: string | null;
  } = {},
): Json {
  return {
    id: overrides.id ?? '11111111-1111-4111-8111-111111111101',
    name: overrides.name ?? 'Tomato',
    vietnameseName: overrides.vietnameseName ?? 'Cà chua',
    scientificName: overrides.scientificName ?? 'Solanum lycopersicum',
    category: overrides.category ?? 'Rau quả',
    description:
      overrides.description === undefined
        ? 'Cây trồng phổ biến, nhạy cảm với bệnh cháy lá.'
        : overrides.description,
    imageUrl: null,
    isActive: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

export function makeDisease(
  overrides: {
    id?: string;
    name?: string;
    vietnameseName?: string;
    symptoms?: string | null;
    treatment?: string | null;
    prevention?: string | null;
    conditionType?: string;
  } = {},
): Json {
  return {
    id: overrides.id ?? '22222222-2222-4222-8222-222222222201',
    name: overrides.name ?? 'Early Blight',
    vietnameseName: overrides.vietnameseName ?? 'Bệnh cháy lá sớm',
    description: 'Bệnh do nấm Alternaria solani gây ra.',
    symptoms:
      overrides.symptoms === undefined
        ? 'Đốm nâu có vòng đồng tâm trên lá già.'
        : overrides.symptoms,
    treatment:
      overrides.treatment === undefined
        ? 'Loại bỏ lá bệnh và phun thuốc theo khuyến cáo.'
        : overrides.treatment,
    prevention:
      overrides.prevention === undefined
        ? 'Luân canh cây trồng và giữ tán lá thông thoáng.'
        : overrides.prevention,
    conditionType: overrides.conditionType ?? 'Disease',
    imageUrl: null,
    isActive: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

export function makePair(
  plant: Json,
  disease: Json,
  className = 'Tomato___Early_blight',
  classIndex = 1,
): Json {
  return {
    id: `pair-${plant.id}-${disease.id}`,
    plantId: plant.id,
    diseaseId: disease.id,
    plantName: plant.vietnameseName || plant.name,
    diseaseName: disease.vietnameseName || disease.name,
    className,
    classIndex,
    isActive: true,
    conditionType: disease.conditionType ?? 'Disease',
    plantIsActive: true,
    diseaseIsActive: true,
  };
}

export function makePredictionDto(
  overrides: {
    predictionId?: string;
    confidence?: number;
    plant?: Json;
    disease?: Json;
    guestToken?: string | null;
    details?: Json[];
  } = {},
): Json {
  const confidence = overrides.confidence ?? 0.94;
  const plant = overrides.plant ?? makePlant();
  const disease = overrides.disease ?? makeDisease();
  const link = {
    id: 'pair-01',
    plantId: plant.id,
    diseaseId: disease.id,
    className: disease.conditionType !== 'Healthy' ? 'Tomato___Early_blight' : 'Tomato___Healthy',
    classIndex: 1,
    isActive: true,
    plant,
    disease,
  };
  const details = overrides.details ?? [
    { classIndex: 1, className: link.className, confidence, plantDisease: link },
    {
      classIndex: 2,
      className: 'Tomato___Healthy',
      confidence: Math.round(Math.max(0, 1 - confidence - 0.02) * 1000) / 1000,
      plantDisease: null,
    },
    { classIndex: 3, className: 'Tomato___Leaf_spot', confidence: 0.02, plantDisease: null },
  ];
  const dto: Json = {
    id: overrides.predictionId ?? 'pred-01',
    imagePath: '/images/agriai-leaf-mark.png',
    imagePublicId: null,
    predictedPlantDisease: link,
    confidence,
    predictionDetails: details,
    createdAt: CREATED_AT,
  };
  if (overrides.guestToken !== undefined && overrides.guestToken !== null) {
    dto.guestToken = overrides.guestToken;
    dto.guestExpiresAt = '2026-10-21T01:00:00Z';
  }
  return dto;
}

export function makeHistoryItem(
  overrides: {
    predictionId?: string;
    plantName?: string;
    plantVi?: string;
    diseaseName?: string;
    diseaseVi?: string;
    confidence?: number;
    createdAt?: string;
  } = {},
): Json {
  return {
    id: overrides.predictionId ?? 'hist-01',
    imagePath: '/images/agriai-leaf-mark.png',
    plantName: overrides.plantName ?? 'Tomato',
    plantVietnameseName: overrides.plantVi ?? 'Cà chua',
    diseaseName: overrides.diseaseName ?? 'Early Blight',
    diseaseVietnameseName: overrides.diseaseVi ?? 'Bệnh cháy lá sớm',
    confidence: overrides.confidence ?? 0.93,
    createdAt: overrides.createdAt ?? CREATED_AT,
  };
}

export function makeAgriculturalProfile(
  overrides: {
    profileId?: string;
    userId?: string;
    name?: string;
    description?: string | null;
    predictionCount?: number;
  } = {},
): Json {
  return {
    id: overrides.profileId ?? 'agri-01',
    userId: overrides.userId ?? 'user-01',
    name: overrides.name ?? 'Vườn cà chua Đồng Tháp',
    description:
      overrides.description === undefined
        ? 'Diện tích 1.2 ha, tưới nhỏ giọt.'
        : overrides.description,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    predictionCount: overrides.predictionCount ?? 0,
  };
}
