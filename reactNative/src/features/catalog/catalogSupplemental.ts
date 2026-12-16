import data from './catalogSupplementalData.json';
import type { MedicineUse } from './catalogDetailApi';

interface ReferenceFields {
  id: string;
  sourceUrl?: string;
  plantIds?: string[];
  diseaseIds?: string[];
}

export interface BundledMedicine extends ReferenceFields {
  productName: string;
  activeIngredient?: string;
  targetUse?: string;
  safetyWarning?: string;
  labelReference?: string;
  uses?: MedicineUse[];
}

export interface BundledDocument extends ReferenceFields {
  title: string;
  content?: string;
  plantDiseaseIds?: string[];
}

export interface BundledRelation { id: string; plantId: string; diseaseId: string }

// Adding records to the JSON is enough; TypeScript checks their shape on build.
export const supplementalCatalog: {
  medicines: BundledMedicine[];
  documents: BundledDocument[];
  relations: BundledRelation[];
} = data;
