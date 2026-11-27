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
  { name: 'Sri Lanka', code: 'LK', code3: 'LKA', currency: 'LKR' },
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

/**
 * Common airline presets to auto-detect country, IATA & ICAO codes from airline name
 */
export const AIRLINE_PRESETS: {
  match: RegExp;
  name: string;
  iata: string;
  icao: string;
  country: string;
}[] = [
  { match: /qatar/i, name: 'Qatar Airways', iata: 'QR', icao: 'QTR', country: 'Qatar' },
  { match: /emirates/i, name: 'Emirates', iata: 'EK', icao: 'UAE', country: 'United Arab Emirates' },
  { match: /etihad/i, name: 'Etihad Airways', iata: 'EY', icao: 'ETD', country: 'United Arab Emirates' },
  { match: /flydubai/i, name: 'Flydubai', iata: 'FZ', icao: 'FDB', country: 'United Arab Emirates' },
  { match: /scandinavian|sas\b/i, name: 'Scandinavian Airlines', iata: 'SK', icao: 'SAS', country: 'Sweden' },
  { match: /srilankan|sri lanka/i, name: 'SriLankan Airlines', iata: 'UL', icao: 'ALK', country: 'Sri Lanka' },
  { match: /turkish|turk hava/i, name: 'Turkish Airlines', iata: 'TK', icao: 'THY', country: 'Turkey' },
  { match: /british airways|\bba\b/i, name: 'British Airways', iata: 'BA', icao: 'BAW', country: 'United Kingdom' },
  { match: /lufthansa/i, name: 'Lufthansa', iata: 'LH', icao: 'DLH', country: 'Germany' },
  { match: /singapore airlines|\bsia\b/i, name: 'Singapore Airlines', iata: 'SQ', icao: 'SIA', country: 'Singapore' },
  { match: /air france/i, name: 'Air France', iata: 'AF', icao: 'AFR', country: 'France' },
  { match: /klm/i, name: 'KLM Royal Dutch Airlines', iata: 'KL', icao: 'KLM', country: 'Netherlands' },
  { match: /saudia|saudi arabian/i, name: 'Saudia', iata: 'SV', icao: 'SVA', country: 'Saudi Arabia' },
  { match: /kuwait airways/i, name: 'Kuwait Airways', iata: 'KU', icao: 'KAC', country: 'Kuwait' },
  { match: /oman air/i, name: 'Oman Air', iata: 'WY', icao: 'OMA', country: 'Oman' },
  { match: /gulf air/i, name: 'Gulf Air', iata: 'GF', icao: 'GFA', country: 'Bahrain' },
  { match: /swiss/i, name: 'SWISS', iata: 'LX', icao: 'SWR', country: 'Switzerland' },
  { match: /austrian/i, name: 'Austrian Airlines', iata: 'OS', icao: 'AUA', country: 'Austria' },
  { match: /norwegian/i, name: 'Norwegian Air', iata: 'DY', icao: 'NAX', country: 'Norway' },
  { match: /finnair/i, name: 'Finnair', iata: 'AY', icao: 'FIN', country: 'Finland' },
  { match: /ita airways|alitalia/i, name: 'ITA Airways', iata: 'AZ', icao: 'ITY', country: 'Italy' },
  { match: /air india/i, name: 'Air India', iata: 'AI', icao: 'AIC', country: 'India' },
  { match: /indigo/i, name: 'IndiGo', iata: '6E', icao: 'IGO', country: 'India' },
  { match: /cathay/i, name: 'Cathay Pacific', iata: 'CX', icao: 'CPA', country: 'Hong Kong' },
  { match: /malaysia airlines/i, name: 'Malaysia Airlines', iata: 'MH', icao: 'MAS', country: 'Malaysia' },
  { match: /thai airways/i, name: 'Thai Airways', iata: 'TG', icao: 'THA', country: 'Thailand' },
  { match: /japan airlines|\bjal\b/i, name: 'Japan Airlines', iata: 'JL', icao: 'JAL', country: 'Japan' },
  { match: /all nippon|\bana\b/i, name: 'All Nippon Airways', iata: 'NH', icao: 'ANA', country: 'Japan' },
  { match: /qantas/i, name: 'Qantas', iata: 'QF', icao: 'QFA', country: 'Australia' },
  { match: /air canada/i, name: 'Air Canada', iata: 'AC', icao: 'ACA', country: 'Canada' },
  { match: /united airlines/i, name: 'United Airlines', iata: 'UA', icao: 'UAL', country: 'United States' },
  { match: /delta/i, name: 'Delta Air Lines', iata: 'DL', icao: 'DAL', country: 'United States' },
  { match: /american airlines/i, name: 'American Airlines', iata: 'AA', icao: 'AAL', country: 'United States' },
];

export function getAirlineLogoUrl(iataOrIcao: string): string {
  if (!iataOrIcao) return '';
  const code = iataOrIcao.trim().toUpperCase();
  return `https://pics.avs.io/200/200/${code}.png`;
}

export function findAirlinePreset(input: string) {
  if (!input || !input.trim()) return null;
  const clean = input.trim();
  const preset = AIRLINE_PRESETS.find((a) => a.match.test(clean) || a.iata === clean.toUpperCase()) || null;
  if (preset) {
    return {
      ...preset,
      logoUrl: getAirlineLogoUrl(preset.iata),
    };
  }
  // If input is 2 uppercase letters, generate generic IATA logo URL
  if (/^[A-Z]{2}$/i.test(clean)) {
    return {
      match: new RegExp(clean, 'i'),
      name: clean.toUpperCase(),
      iata: clean.toUpperCase(),
      icao: clean.toUpperCase() + 'X',
      country: '',
      logoUrl: getAirlineLogoUrl(clean),
    };
  }
  return null;
}
