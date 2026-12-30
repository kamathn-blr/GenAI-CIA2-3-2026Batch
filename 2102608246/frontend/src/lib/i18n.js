// Translation-ready dictionary structure (English initially, extensible for future locales).
export const MESSAGES = {
  en: {
    brandTagline: 'Split Fair. Settle Smart. Anywhere.',
    nav: {
      dashboard: 'Dashboard',
      groups: 'Groups',
      expenses: 'Expenses',
      settlements: 'Settlements',
      analytics: 'Analytics',
      assistant: 'SLATE AI',
      apiKeys: 'API Keys',
      notifications: 'Notifications',
      settings: 'Settings',
    },
    settlementDisclaimer:
      'SLATE records and reconciles payment statuses. No actual bank or card transfer is initiated.',
  },
};

export function t(key, lang = 'en') {
  const dict = MESSAGES[lang] || MESSAGES.en;
  return key.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), dict) || key;
}
