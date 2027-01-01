export interface CountryData {
  name: string;
  code: string; // ISO 2-letter
  code3: string; // ISO 3-letter
  currency: string;
  aliases?: string[];
}

export const WORLD_COUNTRIES: CountryData[] = [
  { name: 'Qatar', code: 'QA', code3: 'QAT', currency: 'QAR' },
  { name: 'United Arab Emirates', code: 'AE', code3: 'ARE', currency: 'AED', aliases: ['UAE', 'EMIRATES', 'DUBAI', 'ABU DHABI'] },
  { name: 'Sweden', code: 'SE', code3: 'SWE', currency: 'SEK' },
  { name: 'Denmark', code: 'DK', code3: 'DNK', currency: 'DKK' },
  { name: 'Italy', code: 'IT', code3: 'ITA', currency: 'EUR' },
  { name: 'Sri Lanka', code: 'LK', code3: 'LKA', currency: 'LKR', aliases: ['CEYLON'] },
  { name: 'United Kingdom', code: 'GB', code3: 'GBR', currency: 'GBP', aliases: ['UK', 'BRITAIN', 'ENGLAND'] },
  { name: 'United States', code: 'US', code3: 'USA', currency: 'USD', aliases: ['USA', 'AMERICA'] },
  { name: 'Germany', code: 'DE', code3: 'DEU', currency: 'EUR', aliases: ['DEUTSCHLAND'] },
  { name: 'France', code: 'FR', code3: 'FRA', currency: 'EUR' },
  { name: 'Turkey', code: 'TR', code3: 'TUR', currency: 'TRY', aliases: ['TURKIYE'] },
  { name: 'Saudi Arabia', code: 'SA', code3: 'SAU', currency: 'SAR', aliases: ['KSA'] },
  { name: 'Kuwait', code: 'KW', code3: 'KWT', currency: 'KWD' },
  { name: 'Oman', code: 'OM', code3: 'OMN', currency: 'OMR' },
  { name: 'Bahrain', code: 'BH', code3: 'BHR', currency: 'BHD' },
  { name: 'Singapore', code: 'SG', code3: 'SGP', currency: 'SGD' },
  { name: 'Malaysia', code: 'MY', code3: 'MYS', currency: 'MYR' },
  { name: 'Thailand', code: 'TH', code3: 'THA', currency: 'THB' },
  { name: 'India', code: 'IN', code3: 'IND', currency: 'INR', aliases: ['BHARAT'] },
  { name: 'Switzerland', code: 'CH', code3: 'CHE', currency: 'CHF', aliases: ['SWISS'] },
  { name: 'Norway', code: 'NO', code3: 'NOR', currency: 'NOK' },
  { name: 'Finland', code: 'FI', code3: 'FIN', currency: 'EUR' },
  { name: 'Netherlands', code: 'NL', code3: 'NLD', currency: 'EUR', aliases: ['HOLLAND'] },
  { name: 'Spain', code: 'ES', code3: 'ESP', currency: 'EUR' },
  { name: 'Australia', code: 'AU', code3: 'AUS', currency: 'AUD' },
  { name: 'Canada', code: 'CA', code3: 'CAN', currency: 'CAD' },
  { name: 'Japan', code: 'JP', code3: 'JPN', currency: 'JPY', aliases: ['NIPPON'] },
  { name: 'China', code: 'CN', code3: 'CHN', currency: 'CNY' },
  { name: 'South Korea', code: 'KR', code3: 'KOR', currency: 'KRW', aliases: ['KOREA'] },
  { name: 'Austria', code: 'AT', code3: 'AUT', currency: 'EUR' },
  { name: 'Belgium', code: 'BE', code3: 'BEL', currency: 'EUR' },
  { name: 'Brazil', code: 'BR', code3: 'BRA', currency: 'BRL' },
  { name: 'Egypt', code: 'EG', code3: 'EGY', currency: 'EGP' },
  { name: 'Greece', code: 'GR', code3: 'GRC', currency: 'EUR' },
  { name: 'Hong Kong', code: 'HK', code3: 'HKG', currency: 'HKD' },
  { name: 'Indonesia', code: 'ID', code3: 'IDN', currency: 'IDR' },
  { name: 'Ireland', code: 'IE', code3: 'IRL', currency: 'EUR' },
  { name: 'Jordan', code: 'JO', code3: 'JOR', currency: 'JOD' },
  { name: 'Kenya', code: 'KE', code3: 'KEN', currency: 'KES' },
  { name: 'Lebanon', code: 'LB', code3: 'LBN', currency: 'LBP' },
  { name: 'Maldives', code: 'MV', code3: 'MDV', currency: 'MVR' },
  { name: 'Mauritius', code: 'MU', code3: 'MUS', currency: 'MUR' },
  { name: 'New Zealand', code: 'NZ', code3: 'NZL', currency: 'NZD' },
  { name: 'Pakistan', code: 'PK', code3: 'PAK', currency: 'PKR' },
  { name: 'Philippines', code: 'PH', code3: 'PHL', currency: 'PHP' },
  { name: 'Poland', code: 'PL', code3: 'POL', currency: 'PLN' },
  { name: 'Portugal', code: 'PT', code3: 'PRT', currency: 'EUR' },
  { name: 'South Africa', code: 'ZA', code3: 'ZAF', currency: 'ZAR' },
  { name: 'Vietnam', code: 'VN', code3: 'VNM', currency: 'VND' },
  { name: 'Bangladesh', code: 'BD', code3: 'BGD', currency: 'BDT' },
];

/**
 * Resolves a country from name, code (ISO 2/3), currency, or alias
 */
export function resolveCountry(input: string): CountryData | null {
  if (!input || !input.trim()) return null;
  const clean = input.trim().toUpperCase();

  // 1. Direct match on 2-letter code
  const byCode = WORLD_COUNTRIES.find((c) => c.code === clean);
  if (byCode) return byCode;

  // 2. Direct match on 3-letter code or currency
  const byCode3OrCur = WORLD_COUNTRIES.find((c) => c.code3 === clean || c.currency === clean);
  if (byCode3OrCur) return byCode3OrCur;

  // 3. Direct match on country name
  const byName = WORLD_COUNTRIES.find((c) => c.name.toUpperCase() === clean);
  if (byName) return byName;

  // 4. Match on alias
  const byAlias = WORLD_COUNTRIES.find((c) => c.aliases && c.aliases.some((a) => a === clean));
  if (byAlias) return byAlias;

  // 5. Substring / startsWith match on country name or alias
  const partial = WORLD_COUNTRIES.find(
    (c) =>
      c.name.toUpperCase().startsWith(clean) ||
      clean.startsWith(c.name.toUpperCase()) ||
      (c.aliases && c.aliases.some((a) => a.startsWith(clean) || clean.startsWith(a)))
  );
  if (partial) return partial;

  // 6. Generic ISO 2-letter code check if not in predefined list
  if (/^[A-Z]{2}$/.test(clean)) {
    return {
      name: clean,
      code: clean,
      code3: clean + 'X',
      currency: 'USD',
    };
  }

  return null;
}

const LOCAL_AIRLINE_LOGO_CODES = new Set([
  '6E', '8D', 'AA', 'AC', 'AF', 'AI', 'AK', 'AY', 'BA', 'CA',
  'CX', 'D8', 'DL', 'EK', 'ET', 'EW', 'EY', 'FI', 'FR', 'FZ',
  'G9', 'GF', 'HV', 'IB', 'KL', 'LH', 'LO', 'LX', 'MH', 'MS',
  'MU', 'NZ', 'OS', 'PC', 'QF', 'QR', 'SK', 'SN', 'SQ', 'TG',
  'TK', 'TP', 'U2', 'UL', 'V7', 'VF', 'VN', 'VY', 'W6', 'WY', 'XQ',
]);

export function getAirlineLogoUrl(iataOrIcao: string): string {
  if (!iataOrIcao) return '';
  const code = iataOrIcao.trim().toUpperCase();
  if (LOCAL_AIRLINE_LOGO_CODES.has(code)) {
    const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');
    return `${basePath}/images/airlines/${code}.png`;
  }
  return `https://pics.avs.io/200/200/${code}.png`;
}

export interface AirlineItem {
  name: string;
  iata: string;
  icao: string;
  country: string;
  aliases?: string[];
}

/**
 * Comprehensive global airline directory with correct IATA & ICAO codes
 */
export const AIRLINE_DIRECTORY: AirlineItem[] = [
  // Sri Lanka
  { name: 'SriLankan Airlines', iata: 'UL', icao: 'ALK', country: 'Sri Lanka', aliases: ['srilankan', 'sri lanka', 'sri lankan airlines', 'srilanka', 'air lanka'] },
  { name: 'FitsAir', iata: '8D', icao: 'EXV', country: 'Sri Lanka', aliases: ['fitsair', 'fits air', 'expo aviation'] },
  { name: 'Cinnamon Air', iata: 'C7', icao: 'CIN', country: 'Sri Lanka', aliases: ['cinnamon air', 'cinnamon'] },

  // Middle East & Gulf
  { name: 'Qatar Airways', iata: 'QR', icao: 'QTR', country: 'Qatar', aliases: ['qatar', 'qatar airways'] },
  { name: 'Emirates', iata: 'EK', icao: 'UAE', country: 'United Arab Emirates', aliases: ['emirates', 'fly emirates', 'emirates airlines'] },
  { name: 'Etihad Airways', iata: 'EY', icao: 'ETD', country: 'United Arab Emirates', aliases: ['etihad', 'etihad airways'] },
  { name: 'Flydubai', iata: 'FZ', icao: 'FDB', country: 'United Arab Emirates', aliases: ['flydubai', 'fly dubai'] },
  { name: 'Air Arabia', iata: 'G9', icao: 'ABY', country: 'United Arab Emirates', aliases: ['air arabia', 'airarabia'] },
  { name: 'Gulf Air', iata: 'GF', icao: 'GFA', country: 'Bahrain', aliases: ['gulf air', 'gulfair'] },
  { name: 'Kuwait Airways', iata: 'KU', icao: 'KAC', country: 'Kuwait', aliases: ['kuwait airways', 'kuwait air'] },
  { name: 'Jazeera Airways', iata: 'J9', icao: 'JZR', country: 'Kuwait', aliases: ['jazeera', 'jazeera airways'] },
  { name: 'Oman Air', iata: 'WY', icao: 'OMA', country: 'Oman', aliases: ['oman air', 'omanair'] },
  { name: 'SalamAir', iata: 'OV', icao: 'OMS', country: 'Oman', aliases: ['salam air', 'salamair'] },
  { name: 'Saudia', iata: 'SV', icao: 'SVA', country: 'Saudi Arabia', aliases: ['saudia', 'saudi airlines', 'saudi arabian airlines'] },
  { name: 'Flynas', iata: 'XY', icao: 'KNE', country: 'Saudi Arabia', aliases: ['flynas', 'nas air'] },
  { name: 'Middle East Airlines', iata: 'ME', icao: 'MEA', country: 'Lebanon', aliases: ['mea', 'middle east airlines'] },
  { name: 'Royal Jordanian', iata: 'RJ', icao: 'RJA', country: 'Jordan', aliases: ['royal jordanian', 'jordanian'] },

  // Europe & Scandinavia
  { name: 'Scandinavian Airlines', iata: 'SK', icao: 'SAS', country: 'Sweden', aliases: ['sas', 'scandinavian airlines', 'scandinavian'] },
  { name: 'British Airways', iata: 'BA', icao: 'BAW', country: 'United Kingdom', aliases: ['british airways', 'british'] },
  { name: 'Virgin Atlantic', iata: 'VS', icao: 'VIR', country: 'United Kingdom', aliases: ['virgin atlantic', 'virgin'] },
  { name: 'Turkish Airlines', iata: 'TK', icao: 'THY', country: 'Turkey', aliases: ['turkish', 'turkish airlines', 'turk hava', 'thy'] },
  { name: 'Pegasus Airlines', iata: 'PC', icao: 'PGT', country: 'Turkey', aliases: ['pegasus', 'flypgs'] },
  { name: 'Lufthansa', iata: 'LH', icao: 'DLH', country: 'Germany', aliases: ['lufthansa'] },
  { name: 'Air France', iata: 'AF', icao: 'AFR', country: 'France', aliases: ['air france'] },
  { name: 'KLM Royal Dutch Airlines', iata: 'KL', icao: 'KLM', country: 'Netherlands', aliases: ['klm', 'klm royal dutch'] },
  { name: 'SWISS', iata: 'LX', icao: 'SWR', country: 'Switzerland', aliases: ['swiss', 'swiss international', 'swiss air'] },
  { name: 'Austrian Airlines', iata: 'OS', icao: 'AUA', country: 'Austria', aliases: ['austrian', 'austrian airlines'] },
  { name: 'Brussels Airlines', iata: 'SN', icao: 'BEL', country: 'Belgium', aliases: ['brussels airlines', 'brussels'] },
  { name: 'Norwegian Air', iata: 'DY', icao: 'NAX', country: 'Norway', aliases: ['norwegian', 'norwegian air'] },
  { name: 'Finnair', iata: 'AY', icao: 'FIN', country: 'Finland', aliases: ['finnair'] },
  { name: 'ITA Airways', iata: 'AZ', icao: 'ITY', country: 'Italy', aliases: ['ita airways', 'ita', 'alitalia'] },
  { name: 'Iberia', iata: 'IB', icao: 'IBE', country: 'Spain', aliases: ['iberia'] },
  { name: 'TAP Air Portugal', iata: 'TP', icao: 'TAP', country: 'Portugal', aliases: ['tap', 'tap air portugal'] },
  { name: 'LOT Polish Airlines', iata: 'LO', icao: 'LOT', country: 'Poland', aliases: ['lot', 'lot polish'] },
  { name: 'Aer Lingus', iata: 'EI', icao: 'EIN', country: 'Ireland', aliases: ['aer lingus'] },
  { name: 'Icelandair', iata: 'FI', icao: 'ICE', country: 'Iceland', aliases: ['icelandair'] },

  // South Asia
  { name: 'Air India', iata: 'AI', icao: 'AIC', country: 'India', aliases: ['air india', 'airindia'] },
  { name: 'IndiGo', iata: '6E', icao: 'IGO', country: 'India', aliases: ['indigo', 'indigo airlines'] },
  { name: 'SpiceJet', iata: 'SG', icao: 'SEJ', country: 'India', aliases: ['spicejet', 'spice jet'] },
  { name: 'Vistara', iata: 'UK', icao: 'VTI', country: 'India', aliases: ['vistara'] },
  { name: 'Biman Bangladesh Airlines', iata: 'BG', icao: 'BBC', country: 'Bangladesh', aliases: ['biman', 'biman bangladesh'] },
  { name: 'US-Bangla Airlines', iata: 'BS', icao: 'UBG', country: 'Bangladesh', aliases: ['us bangla', 'us-bangla'] },
  { name: 'Pakistan International Airlines', iata: 'PK', icao: 'PIA', country: 'Pakistan', aliases: ['pia', 'pakistan international'] },
  { name: 'Maldivian', iata: 'Q2', icao: 'DQA', country: 'Maldives', aliases: ['maldivian'] },

  // East & Southeast Asia
  { name: 'Singapore Airlines', iata: 'SQ', icao: 'SIA', country: 'Singapore', aliases: ['singapore airlines', 'singapore air', 'sia'] },
  { name: 'Scoot', iata: 'TR', icao: 'TGW', country: 'Singapore', aliases: ['scoot'] },
  { name: 'Malaysia Airlines', iata: 'MH', icao: 'MAS', country: 'Malaysia', aliases: ['malaysia airlines', 'mas'] },
  { name: 'AirAsia', iata: 'AK', icao: 'AXM', country: 'Malaysia', aliases: ['airasia', 'air asia'] },
  { name: 'Thai Airways', iata: 'TG', icao: 'THA', country: 'Thailand', aliases: ['thai airways', 'thai'] },
  { name: 'Bangkok Airways', iata: 'PG', icao: 'BKP', country: 'Thailand', aliases: ['bangkok airways'] },
  { name: 'Cathay Pacific', iata: 'CX', icao: 'CPA', country: 'Hong Kong', aliases: ['cathay', 'cathay pacific'] },
  { name: 'Japan Airlines', iata: 'JL', icao: 'JAL', country: 'Japan', aliases: ['japan airlines', 'jal'] },
  { name: 'All Nippon Airways', iata: 'NH', icao: 'ANA', country: 'Japan', aliases: ['all nippon', 'ana'] },
  { name: 'Korean Air', iata: 'KE', icao: 'KAL', country: 'South Korea', aliases: ['korean air'] },
  { name: 'Asiana Airlines', iata: 'OZ', icao: 'AAR', country: 'South Korea', aliases: ['asiana'] },
  { name: 'Air China', iata: 'CA', icao: 'CCA', country: 'China', aliases: ['air china'] },
  { name: 'China Eastern Airlines', iata: 'MU', icao: 'CES', country: 'China', aliases: ['china eastern'] },
  { name: 'China Southern Airlines', iata: 'CZ', icao: 'CSN', country: 'China', aliases: ['china southern'] },
  { name: 'Vietnam Airlines', iata: 'VN', icao: 'HVN', country: 'Vietnam', aliases: ['vietnam airlines'] },
  { name: 'Philippine Airlines', iata: 'PR', icao: 'PAL', country: 'Philippines', aliases: ['philippine airlines', 'pal'] },
  { name: 'Garuda Indonesia', iata: 'GA', icao: 'GIA', country: 'Indonesia', aliases: ['garuda indonesia', 'garuda'] },

  // Australia & Americas
  { name: 'Qantas', iata: 'QF', icao: 'QFA', country: 'Australia', aliases: ['qantas'] },
  { name: 'Virgin Australia', iata: 'VA', icao: 'VOZ', country: 'Australia', aliases: ['virgin australia'] },
  { name: 'Air New Zealand', iata: 'NZ', icao: 'ANZ', country: 'New Zealand', aliases: ['air new zealand'] },
  { name: 'Air Canada', iata: 'AC', icao: 'ACA', country: 'Canada', aliases: ['air canada'] },
  { name: 'United Airlines', iata: 'UA', icao: 'UAL', country: 'United States', aliases: ['united airlines', 'united'] },
  { name: 'Delta Air Lines', iata: 'DL', icao: 'DAL', country: 'United States', aliases: ['delta air lines', 'delta'] },
  { name: 'American Airlines', iata: 'AA', icao: 'AAL', country: 'United States', aliases: ['american airlines', 'american'] },

  // Africa
  { name: 'EgyptAir', iata: 'MS', icao: 'MSR', country: 'Egypt', aliases: ['egyptair', 'egypt air'] },
  { name: 'Ethiopian Airlines', iata: 'ET', icao: 'ETH', country: 'Ethiopia', aliases: ['ethiopian airlines', 'ethiopian'] },
  { name: 'Kenya Airways', iata: 'KQ', icao: 'KQA', country: 'Kenya', aliases: ['kenya airways'] },
  { name: 'South African Airways', iata: 'SA', icao: 'SAA', country: 'South Africa', aliases: ['south african airways', 'saa'] },

  // European & Regional Carriers
  { name: 'Ryanair', iata: 'FR', icao: 'RYR', country: 'Ireland', aliases: ['ryanair'] },
  { name: 'Norwegian Air International', iata: 'D8', icao: 'IBK', country: 'Norway', aliases: ['norwegian', 'norwegian air'] },
  { name: 'easyJet', iata: 'U2', icao: 'EZY', country: 'United Kingdom', aliases: ['easyjet', 'easy jet'] },
  { name: 'Wizz Air', iata: 'W6', icao: 'WZZ', country: 'Hungary', aliases: ['wizz air', 'wizzair'] },
  { name: 'Vueling', iata: 'VY', icao: 'VLG', country: 'Spain', aliases: ['vueling'] },
  { name: 'Eurowings', iata: 'EW', icao: 'EWG', country: 'Germany', aliases: ['eurowings'] },
  { name: 'Transavia', iata: 'HV', icao: 'TRA', country: 'Netherlands', aliases: ['transavia'] },
  { name: 'Volotea', iata: 'V7', icao: 'VOE', country: 'Spain', aliases: ['volotea'] },
  { name: 'AJet', iata: 'VF', icao: 'TKJ', country: 'Turkey', aliases: ['ajet', 'anadolujet'] },
  { name: 'SunExpress', iata: 'XQ', icao: 'SXS', country: 'Turkey', aliases: ['sunexpress', 'sun express'] },
];

/**
 * Searches airline by Name input.
 * Normalized comparison ignores spaces, dashes, and casing.
 * Requires at least 3 characters so short typing (like "sr") never triggers random 2-letter codes.
 */
export function findAirlineByName(input: string): (AirlineItem & { logoUrl: string }) | null {
  if (!input) return null;
  const raw = input.trim().toLowerCase();
  const normalized = raw.replace(/[^a-z0-9]/g, '');
  if (normalized.length < 3) return null;

  // 1. Direct or startsWith match on normalized name
  for (const al of AIRLINE_DIRECTORY) {
    const alNorm = al.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (alNorm === normalized || alNorm.startsWith(normalized) || normalized.startsWith(alNorm)) {
      return { ...al, logoUrl: getAirlineLogoUrl(al.iata) };
    }
  }

  // 2. Match against aliases
  for (const al of AIRLINE_DIRECTORY) {
    if (al.aliases) {
      for (const alias of al.aliases) {
        const aliasNorm = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (aliasNorm === normalized || normalized.startsWith(aliasNorm) || aliasNorm.startsWith(normalized)) {
          return { ...al, logoUrl: getAirlineLogoUrl(al.iata) };
        }
      }
    }
  }

  return null;
}

/**
 * Searches airline by exact 2-letter IATA code
 */
export function findAirlineByIata(code: string): (AirlineItem & { logoUrl: string }) | null {
  if (!code || !code.trim()) return null;
  const clean = code.trim().toUpperCase();
  if (clean.length !== 2) return null;

  const found = AIRLINE_DIRECTORY.find((a) => a.iata === clean);
  if (found) {
    return { ...found, logoUrl: getAirlineLogoUrl(found.iata) };
  }

  // Fallback for valid 2-letter IATA codes not in standard presets
  return {
    name: clean,
    iata: clean,
    icao: clean + 'X',
    country: '',
    logoUrl: getAirlineLogoUrl(clean),
  };
}

export interface DetectedAirline {
  iata: string;
  name: string;
  logoUrl: string;
}

/**
 * Automatically detects an airline IATA code from an item name (e.g. "QR ADULT", "EK CHILD", "TK Economy").
 * If the first token is a recognized 2-character IATA code (or known airline prefix), returns the airline info and logo URL.
 * If the item name is generic like "ticket", "Visa Service", "hotel", returns null.
 */
export function detectAirlineFromItemName(itemName: string): DetectedAirline | null {
  if (!itemName || !itemName.trim()) return null;
  const trimmed = itemName.trim();

  // Split by whitespace or delimiter (-, /, _)
  const tokens = trimmed.split(/[\s\-_/]+/);
  if (tokens.length === 0) return null;

  const firstToken = tokens[0].trim().toUpperCase();

  // Check if first token matches a known airline IATA code in directory
  if (firstToken.length === 2 && /^[A-Z0-9]{2}$/.test(firstToken)) {
    const match = AIRLINE_DIRECTORY.find((a) => a.iata.toUpperCase() === firstToken);
    if (match) {
      return {
        iata: match.iata,
        name: match.name,
        logoUrl: getAirlineLogoUrl(match.iata),
      };
    }
  }

  // Also check if full airline name or alias is used at the start (e.g. "Qatar Airways Adult", "Emirates Adult")
  for (const al of AIRLINE_DIRECTORY) {
    const alName = al.name.toLowerCase();
    const inputLower = trimmed.toLowerCase();
    if (inputLower === alName || inputLower.startsWith(alName + ' ') || inputLower.startsWith(alName + '-')) {
      return {
        iata: al.iata,
        name: al.name,
        logoUrl: getAirlineLogoUrl(al.iata),
      };
    }
    if (al.aliases) {
      for (const alias of al.aliases) {
        const aliasLower = alias.toLowerCase();
        if (inputLower === aliasLower || inputLower.startsWith(aliasLower + ' ') || inputLower.startsWith(aliasLower + '-')) {
          return {
            iata: al.iata,
            name: al.name,
            logoUrl: getAirlineLogoUrl(al.iata),
          };
        }
      }
    }
  }

  return null;
}

/**
 * Returns suggestions for autocomplete
 */
export function searchAirlineSuggestions(query: string, limit = 5): AirlineItem[] {
  if (!query || query.trim().length < 2) return [];
  const normalized = query.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

  return AIRLINE_DIRECTORY.filter((al) => {
    const alNorm = al.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (alNorm.includes(normalized) || al.iata.toLowerCase() === normalized) return true;
    return al.aliases?.some((a) => a.toLowerCase().replace(/[^a-z0-9]/g, '').includes(normalized));
  }).slice(0, limit);
}

// Backward-compatible alias for existing code
export const AIRLINE_PRESETS = AIRLINE_DIRECTORY.map((a) => ({
  match: new RegExp(a.name.replace(/\s+/g, '|'), 'i'),
  name: a.name,
  iata: a.iata,
  icao: a.icao,
  country: a.country,
}));

export function findAirlinePreset(input: string) {
  return findAirlineByName(input) || (input && input.trim().length === 2 ? findAirlineByIata(input) : null);
}

/**
 * Resolves standard invoice number prefix for a company based on country/code:
 * Sweden -> "SV"
 * Denmark -> "DK"
 * Italy -> "IT"
 * Sri Lanka -> "LK"
 */
export function getCompanyInvoicePrefix(company?: { code?: string; country?: string; prefixes?: { invoice?: string } } | null): string {
  if (!company) return 'SV';
  const code = (company.code || '').toUpperCase();
  const country = (company.country || '').toLowerCase();
  const rawPrefix = (company.prefixes?.invoice || '').trim().toUpperCase();

  if (rawPrefix && !['INV', 'SE-INV', 'DK-INV', 'IT-INV', 'LK-INV', 'SVE'].includes(rawPrefix)) {
    return rawPrefix;
  }

  if (code === 'SE' || country.includes('sweden') || rawPrefix.startsWith('SE') || rawPrefix.startsWith('SV')) {
    return 'SV';
  }
  if (code === 'DK' || country.includes('denmark') || rawPrefix.startsWith('DK')) {
    return 'DK';
  }
  if (code === 'IT' || country.includes('italy') || rawPrefix.startsWith('IT')) {
    return 'IT';
  }
  if (code === 'LK' || country.includes('sri lanka') || rawPrefix.startsWith('LK')) {
    return 'SL';
  }
  return company.prefixes?.invoice || 'INV';
}

export function computeNextSeqNumber(existingDocNumbers: (string | undefined | null)[], startNum: number): number {
  const safeStart = Math.max(0, Number.isFinite(startNum) ? startNum : 1000);
  const usedNums: number[] = [];
  const usedSet = new Set<number>();

  for (const docNum of existingDocNumbers) {
    if (!docNum) continue;
    const match = String(docNum).match(/(\d+)$/);
    if (!match) continue;
    const num = parseInt(match[1], 10);
    if (!isNaN(num)) {
      usedNums.push(num);
      usedSet.add(num);
    }
  }

  let maxNum = safeStart - 1;
  for (const num of usedNums) {
    if (safeStart < 1000 && num >= 1000 && !usedSet.has(999)) {
      continue;
    }
    if (num > maxNum) {
      maxNum = num;
    }
  }

  let nextNum = maxNum + 1;
  while (usedSet.has(nextNum)) {
    nextNum++;
  }
  return nextNum;
}

