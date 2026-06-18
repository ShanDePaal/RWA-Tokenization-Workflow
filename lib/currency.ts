// Single source of truth for the deal's jurisdiction → currency mapping and the
// US state list. Imported by the Property and Tokenomics panels so the whole app
// (and, via the serialized inputs, every agent) speaks one currency per deal.

export type CurrencyInfo = { code: string; symbol: string; locale: string };

// Ordered list shown in the Jurisdiction dropdown.
export const JURISDICTIONS: string[] = [
  "US",
  "Canada",
  "Mexico",
  "Cayman",
  "UAE",
  "Saudi Arabia",
  "Singapore",
  "Japan",
  "South Korea",
  "Malaysia",
  "EU",
];

export const JURISDICTION_CURRENCY: Record<string, CurrencyInfo> = {
  US: { code: "USD", symbol: "$", locale: "en-US" },
  Canada: { code: "CAD", symbol: "CA$", locale: "en-CA" },
  Mexico: { code: "MXN", symbol: "MX$", locale: "es-MX" },
  Cayman: { code: "KYD", symbol: "CI$", locale: "en-KY" },
  UAE: { code: "AED", symbol: "AED", locale: "ar-AE" },
  "Saudi Arabia": { code: "SAR", symbol: "SAR", locale: "ar-SA" },
  Singapore: { code: "SGD", symbol: "S$", locale: "en-SG" },
  Japan: { code: "JPY", symbol: "¥", locale: "ja-JP" },
  "South Korea": { code: "KRW", symbol: "₩", locale: "ko-KR" },
  Malaysia: { code: "MYR", symbol: "RM", locale: "ms-MY" },
  EU: { code: "EUR", symbol: "€", locale: "en-IE" },
};

const FALLBACK: CurrencyInfo = { code: "USD", symbol: "$", locale: "en-US" };

export function currencyFor(jurisdiction: string): CurrencyInfo {
  return JURISDICTION_CURRENCY[jurisdiction] ?? FALLBACK;
}

// "US" is the only jurisdiction with a fixed state dropdown; everything else is
// free-text (or blank).
export function isUS(jurisdiction: string): boolean {
  return jurisdiction === "US";
}

// Whole-number money formatting in the deal's currency. JPY/KRW have no minor
// unit; Intl handles that automatically from the currency code.
export function formatMoney(n: number, jurisdiction: string): string {
  const { code, locale } = currencyFor(jurisdiction);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    // Unknown locale/code on some runtimes — degrade to symbol + grouped number.
    return `${currencyFor(jurisdiction).symbol}${Math.round(n).toLocaleString()}`;
  }
}

export const US_STATES: string[] = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
];
