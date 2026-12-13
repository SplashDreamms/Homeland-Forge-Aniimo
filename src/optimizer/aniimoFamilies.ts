import type { LanguageCode } from '../i18n/translations';
import { baseItemName } from './models';

export type SpecificAniimoFamilyId =
  | 'nimbi'
  | 'iris'
  | 'musculontra'
  | 'conchastro'
  | 'peixe_acucar'
  | 'caralodia'
  | 'borbograca'
  | 'estelaris'
  | 'bolsifada'
  | 'odoran'
  | 'realboin';

export interface AniimoFamilyDef {
  id: SpecificAniimoFamilyId;
  iconUrl: string;
  imgClassName?: string;
  names: Record<LanguageCode, { short: string; full: string }>;
}

export const SPECIFIC_ANIIMO_FAMILIES: Record<SpecificAniimoFamilyId, AniimoFamilyDef> = {
  nimbi: {
    id: 'nimbi',
    iconUrl: './assets/aniimo/an_8a9c8ef3a7af14.webp',
    names: {
      'pt-BR': { short: 'Turbo', full: 'Família Turbo (Nimbi / Turbo)' },
      en: { short: 'Turbo', full: 'Turbo Family (Nimbi / Turbo)' },
    },
  },
  iris: {
    id: 'iris',
    iconUrl: './assets/aniimo/an_3c2dc54da870a5.webp',
    names: {
      'pt-BR': { short: 'Iris', full: 'Família Iris (Iris / Irisal / Irisalis)' },
      en: { short: 'Iris', full: 'Iris Family (Iris / Irisal / Irisalis)' },
    },
  },
  musculontra: {
    id: 'musculontra',
    iconUrl: './assets/aniimo/an_7066e671bdb5e5.webp',
    imgClassName: 'translate-y-[12%]',
    names: {
      'pt-BR': {
        short: 'Musculontra',
        full: 'Família Timilontra / Musculontra',
      },
      en: {
        short: 'Musculontra',
        full: 'Timilontra / Musculontra Family',
      },
    },
  },
  conchastro: {
    id: 'conchastro',
    iconUrl: './assets/aniimo/an_d78f8047e9f808.webp',
    names: {
      'pt-BR': { short: 'Conchastro', full: 'Família Conchastro' },
      en: { short: 'Conchastro', full: 'Conchastro Family' },
    },
  },
  peixe_acucar: {
    id: 'peixe_acucar',
    iconUrl: './assets/aniimo/an_fb45ee34a0ed50.webp',
    names: {
      'pt-BR': {
        short: 'Peixeçúcar',
        full: 'Família Peixeçúcar / Gosmaçúcar',
      },
      en: {
        short: 'Peixeçúcar',
        full: 'Peixeçúcar / Gosmaçúcar Family',
      },
    },
  },
  caralodia: {
    id: 'caralodia',
    iconUrl: './assets/aniimo/an_bcb7bbb460cf7b.webp',
    names: {
      'pt-BR': { short: 'Caralodia', full: 'Família Caralodia' },
      en: { short: 'Caralodia', full: 'Caralodia Family' },
    },
  },
  borbograca: {
    id: 'borbograca',
    iconUrl: './assets/aniimo/an_f5cc60bcd8e059.webp',
    names: {
      'pt-BR': { short: 'Borbograça', full: 'Família Borbograça' },
      en: { short: 'Borbograça', full: 'Borbograça Family' },
    },
  },
  estelaris: {
    id: 'estelaris',
    iconUrl: './assets/aniimo/an_edc07a490ba6cb.webp',
    names: {
      'pt-BR': { short: 'Estelaris', full: 'Família Estelaris' },
      en: { short: 'Estelaris', full: 'Estelaris Family' },
    },
  },
  bolsifada: {
    id: 'bolsifada',
    iconUrl: './assets/aniimo/an_a390bc06cfaf34.webp',
    names: {
      'pt-BR': { short: 'Bolsifada', full: 'Família Bolsifada' },
      en: { short: 'Bolsifada', full: 'Bolsifada Family' },
    },
  },
  odoran: {
    id: 'odoran',
    iconUrl: './assets/aniimo/an_eab258498aa76e.webp',
    names: {
      'pt-BR': { short: 'Odoran', full: 'Família Odoran' },
      en: { short: 'Odoran', full: 'Odoran Family' },
    },
  },
  realboin: {
    id: 'realboin',
    iconUrl: './assets/aniimo/an_d604bfdd08e037.webp',
    names: {
      'pt-BR': { short: 'Realboin', full: 'Família Realboin' },
      en: { short: 'Realboin', full: 'Realboin Family' },
    },
  },
};

export const FAMILY_FILTER_PREFIX = 'family:';

export function makeFamilyFilterKey(familyId: SpecificAniimoFamilyId): string {
  return `${FAMILY_FILTER_PREFIX}${familyId}`;
}

export function parseFamilyFilterKey(value: string): SpecificAniimoFamilyId | null {
  if (!value.startsWith(FAMILY_FILTER_PREFIX)) return null;
  const id = value.slice(FAMILY_FILTER_PREFIX.length) as SpecificAniimoFamilyId;
  return id in SPECIFIC_ANIIMO_FAMILIES ? id : null;
}

export function getSpecificAniimoFamilyById(
  familyId: SpecificAniimoFamilyId | null | undefined,
): AniimoFamilyDef | null {
  if (!familyId) return null;
  return SPECIFIC_ANIIMO_FAMILIES[familyId] ?? null;
}

export function getAniimoFamilyLabels(
  family: AniimoFamilyDef,
  language: LanguageCode,
): { short: string; full: string } {
  return family.names[language] ?? family.names.en;
}

function normalizeProductBaseId(itemId: string): string {
  const base = baseItemName(itemId).toLowerCase().trim();
  return base.startsWith('quick_') ? base.slice('quick_'.length) : base;
}

/**
 * Resolves whether a given machine + recipe requires a specific Aniimo family
 * rather than any generic Aniimo of that work ability.
 */
export function resolveSpecificAniimoFamily(
  facility: string,
  itemId?: string | null,
): AniimoFamilyDef | null {
  if (facility === 'Floral Windmill') {
    return SPECIFIC_ANIIMO_FAMILIES.borbograca;
  }

  if (!itemId) return null;
  const normalized = normalizeProductBaseId(itemId);

  if (facility === 'Nimbus Bed') {
    if (normalized === 'wool') return SPECIFIC_ANIIMO_FAMILIES.nimbi;
    if (normalized === 'petals') return SPECIFIC_ANIIMO_FAMILIES.iris;
  }

  if (facility === 'Tidewhisper Sandcastle') {
    if (normalized === 'sea_salt') return SPECIFIC_ANIIMO_FAMILIES.musculontra;
    if (normalized === 'pearl') return SPECIFIC_ANIIMO_FAMILIES.conchastro;
    if (normalized === 'sweet_cone') return SPECIFIC_ANIIMO_FAMILIES.peixe_acucar;
    if (normalized === 'shimmering_conch_shards') {
      return SPECIFIC_ANIIMO_FAMILIES.caralodia;
    }
  }

  if (facility === 'Starfall Hammock') {
    if (normalized === 'star') return SPECIFIC_ANIIMO_FAMILIES.estelaris;
    if (normalized === 'gold_speck_cap') return SPECIFIC_ANIIMO_FAMILIES.bolsifada;
  }

  if (facility === 'Dewy House') {
    if (normalized === 'aromathyst') return SPECIFIC_ANIIMO_FAMILIES.odoran;
    if (normalized === 'honey') return SPECIFIC_ANIIMO_FAMILIES.realboin;
  }

  return null;
}

export function getFacilitySpecificFamilies(facility: string): AniimoFamilyDef[] {
  switch (facility) {
    case 'Floral Windmill':
      return [SPECIFIC_ANIIMO_FAMILIES.borbograca];
    case 'Dewy House':
      return [SPECIFIC_ANIIMO_FAMILIES.odoran, SPECIFIC_ANIIMO_FAMILIES.realboin];
    case 'Nimbus Bed':
      return [SPECIFIC_ANIIMO_FAMILIES.nimbi, SPECIFIC_ANIIMO_FAMILIES.iris];
    case 'Tidewhisper Sandcastle':
      return [
        SPECIFIC_ANIIMO_FAMILIES.musculontra,
        SPECIFIC_ANIIMO_FAMILIES.conchastro,
        SPECIFIC_ANIIMO_FAMILIES.peixe_acucar,
        SPECIFIC_ANIIMO_FAMILIES.caralodia,
      ];
    case 'Starfall Hammock':
      return [SPECIFIC_ANIIMO_FAMILIES.estelaris, SPECIFIC_ANIIMO_FAMILIES.bolsifada];
    default:
      return [];
  }
}
