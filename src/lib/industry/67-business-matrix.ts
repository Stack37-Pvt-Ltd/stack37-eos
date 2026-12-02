// Plane 6 (TASK-6.4.4): Complete 67-Business 3-Module Packaging Matrix

export type EngineCode =
  | 'ENGINE_1_FAST_POS'
  | 'ENGINE_2_SHOWROOM_B2B'
  | 'ENGINE_3_HOSPITALITY_FNB'
  | 'ENGINE_4_BOOKINGS_RENTALS'
  | 'ENGINE_5_JOB_CARDS'
  | 'ENGINE_6_CLINICAL_LAB'
  | 'ENGINE_7_MEMBERSHIPS';

export type BusinessPackagingProfile = {
  category: string;
  primaryEngine: EngineCode;
  modules: {
    pos: boolean;
    inventory: boolean;
    operationsHub: boolean;
    finance: boolean;
  };
  features: {
    scaleBarcode: boolean;
    fefoExpiry: boolean;
    ageGate: boolean;
    floorMapKot: boolean;
    bookingsCalendar: boolean;
    jobCards: boolean;
  };
};

export const BUSINESS_PACKAGING_MATRIX: BusinessPackagingProfile[] = [
  {
    category: 'Supermarkets & Grocery Stores',
    primaryEngine: 'ENGINE_1_FAST_POS',
    modules: { pos: true, inventory: true, operationsHub: false, finance: true },
    features: { scaleBarcode: true, fefoExpiry: false, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Pharmacies & Health Stores',
    primaryEngine: 'ENGINE_1_FAST_POS',
    modules: { pos: true, inventory: true, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: true, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Wine & Liquor Stores',
    primaryEngine: 'ENGINE_1_FAST_POS',
    modules: { pos: true, inventory: true, operationsHub: false, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: true, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Hardware, Paint & Building Materials',
    primaryEngine: 'ENGINE_2_SHOWROOM_B2B',
    modules: { pos: true, inventory: true, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Restaurants, Cafes & Cloud Kitchens',
    primaryEngine: 'ENGINE_3_HOSPITALITY_FNB',
    modules: { pos: true, inventory: true, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: false, floorMapKot: true, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Villas, Resorts, Salons & Rentals',
    primaryEngine: 'ENGINE_4_BOOKINGS_RENTALS',
    modules: { pos: true, inventory: false, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: false, floorMapKot: false, bookingsCalendar: true, jobCards: false },
  },
  {
    category: 'Auto Workshops, Tailors & Repairs',
    primaryEngine: 'ENGINE_5_JOB_CARDS',
    modules: { pos: true, inventory: true, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: true },
  },
  {
    category: 'Medical Clinics & Diagnostic Labs',
    primaryEngine: 'ENGINE_6_CLINICAL_LAB',
    modules: { pos: true, inventory: true, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: true, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
  {
    category: 'Gyms, Academies & Retainer Agencies',
    primaryEngine: 'ENGINE_7_MEMBERSHIPS',
    modules: { pos: true, inventory: false, operationsHub: true, finance: true },
    features: { scaleBarcode: false, fefoExpiry: false, ageGate: false, floorMapKot: false, bookingsCalendar: false, jobCards: false },
  },
];
