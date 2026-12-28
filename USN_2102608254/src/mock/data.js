export const policies = [
  { id: 'atlas', name: 'Atlas Health Plus', provider: 'Horizon Mutual', type: 'Health', premium: '$1,248 / yr', coverage: '$500,000', status: 'Analyzed', color: '#2563eb', updated: 'Today, 10:42 AM', initials: 'HM' },
  { id: 'safeguard', name: 'SafeGuard Auto Elite', provider: 'Northstar Insurance', type: 'Auto', premium: '$886 / yr', coverage: '$100,000', status: 'Analyzed', color: '#7c3aed', updated: 'Yesterday, 4:18 PM', initials: 'NI' },
  { id: 'nest', name: 'Nest Home Protect', provider: 'Evergreen Assurance', type: 'Home', premium: '$1,560 / yr', coverage: '$750,000', status: 'Analyzed', color: '#0891b2', updated: 'Dec 18, 2024', initials: 'EA' },
]
export const analytics = [
  { month: 'Jan', coverage: 22 }, { month: 'Feb', coverage: 29 }, { month: 'Mar', coverage: 27 }, { month: 'Apr', coverage: 42 }, { month: 'May', coverage: 38 }, { month: 'Jun', coverage: 56 }, { month: 'Jul', coverage: 62 },
]
export const analysis = {
  summary: 'Atlas Health Plus is a comprehensive health plan with strong hospitalization coverage and a moderate waiting period for pre-existing conditions. Its main trade-off is a room-rent sub-limit that may affect premium hospital choices.', score: 84,
  coverages: [
    { label: 'Annual coverage limit', value: '$500,000', note: 'Per policy year', icon: 'Shield' }, { label: 'Hospitalization', value: 'Covered', note: 'In-network & out-of-network', icon: 'Building2' }, { label: 'Room rent', value: '$350 / night', note: '1% of sum insured', icon: 'BedDouble' }, { label: 'Ambulance', value: '$2,500', note: 'Per hospitalization', icon: 'Ambulance' },
  ], exclusions: [
    { title: 'Cosmetic procedures', detail: 'Unless medically necessary after an accident', severity: 'High', page: 18 }, { title: 'Dental treatment', detail: 'Excluded unless requiring hospitalization', severity: 'Medium', page: 21 }, { title: 'Maternity waiting period', detail: 'Covered after 9 months of continuous coverage', severity: 'Medium', page: 12 },
  ], waiting: [{ label: 'Pre-existing conditions', value: '24 months', page: 9 }, { label: 'Specific illnesses', value: '12 months', page: 10 }, { label: 'Maternity', value: '9 months', page: 12 }]
}
export const conversations = [
  { role: 'assistant', text: 'Hi Alex — I’m ready to answer questions about Atlas Health Plus. Ask me about limits, exclusions, or claims.' }, { role: 'user', text: 'Does this policy cover emergency room visits?' }, { role: 'assistant', text: 'Yes. Emergency hospitalization is covered when medically necessary. The policy includes emergency room treatment under inpatient and day-care benefits, subject to the annual limit and eligible expense rules.', citations: ['Page 7 · Hospitalization benefits', 'Page 14 · Day-care procedures'] }
]
