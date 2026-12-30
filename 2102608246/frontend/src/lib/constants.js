export const BRAND = {
  name: 'SLATE',
  title: 'Group Expense Splitting and Settlement Management Assistant',
  tagline: 'Split Fair. Settle Smart. Anywhere.',
};

export const GROUP_CATEGORIES = [
  'Travel',
  'Household',
  'Accommodation',
  'Events',
  'Dining',
  'Business',
  'Other',
];

export const EXPENSE_CATEGORIES = [
  'Food',
  'Restaurants',
  'Accommodation',
  'Transportation',
  'Shopping',
  'Entertainment',
  'Travel',
  'Utilities',
  'Rent',
  'Healthcare',
  'Education',
  'Other',
];

export const SPLIT_METHODS = [
  { id: 'equal', label: 'Equal', description: 'Divide evenly with exact minor-unit rounding' },
  { id: 'percentage', label: 'Percentage', description: 'Assign percentages totaling exactly 100%' },
  { id: 'exact', label: 'Exact', description: 'Enter the exact amount each participant owes' },
  { id: 'shares', label: 'Shares', description: 'Weight shares proportionally (e.g. 2 : 1 : 1)' },
  { id: 'custom', label: 'Custom', description: 'Manual custom allocation with optional labels' },
];

export const PAYMENT_METHODS = [
  'Bank Transfer',
  'UPI',
  'Cash',
  'Wire Transfer',
  'Debit / Credit Card',
  'Digital Wallet',
  'Other',
];

export const CURRENCIES = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', minorUnits: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', minorUnits: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', minorUnits: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', minorUnits: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', minorUnits: 0 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', minorUnits: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', minorUnits: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', minorUnits: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', minorUnits: 2 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', minorUnits: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', minorUnits: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', minorUnits: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', minorUnits: 2 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', minorUnits: 2 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', minorUnits: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', minorUnits: 0 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', minorUnits: 2 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', minorUnits: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', minorUnits: 2 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', minorUnits: 2 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', minorUnits: 2 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', minorUnits: 2 },
  { code: 'KWD', name: 'Kuwaiti Dinar', symbol: 'KD', minorUnits: 3 },
  { code: 'BHD', name: 'Bahraini Dinar', symbol: 'BD', minorUnits: 3 },
  { code: 'PLN', name: 'Polish Zloty', symbol: 'zł', minorUnits: 2 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', minorUnits: 2 },
  { code: 'PHP', name: 'Philippine Peso', symbol: '₱', minorUnits: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', minorUnits: 0 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', minorUnits: 0 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', minorUnits: 2 },
];

export const COUNTRIES = [
  { code: 'IN', name: 'India' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'ES', name: 'Spain' },
  { code: 'IT', name: 'Italy' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'JP', name: 'Japan' },
  { code: 'SG', name: 'Singapore' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'SE', name: 'Sweden' },
  { code: 'NO', name: 'Norway' },
  { code: 'KR', name: 'South Korea' },
  { code: 'TH', name: 'Thailand' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'MX', name: 'Mexico' },
  { code: 'BR', name: 'Brazil' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'PH', name: 'Philippines' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'IE', name: 'Ireland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'PL', name: 'Poland' },
];

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Zurich',
  'Europe/Amsterdam',
  'Europe/Madrid',
  'Europe/Stockholm',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Hong_Kong',
  'Asia/Bangkok',
  'Asia/Shanghai',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Africa/Johannesburg',
];

// High-contrast editorial chart colors legible on BOTH light (#FFFFFF) and dark (#161618) surfaces
export const CHART_COLORS = [
  '#6366F1', // indigo
  '#10B981', // emerald
  '#F59E0B', // amber
  '#0EA5E9', // sky
  '#F43F5E', // coral rose
  '#8B5CF6', // violet
  '#14B8A6', // teal
  '#94A3B8', // soft slate
];
