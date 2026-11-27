export const MATTER_CASE_TYPES = [
  { value: '', label: 'Select…' },
  { value: 'civil', label: 'Civil' },
  { value: 'criminal', label: 'Criminal' },
  { value: 'labor', label: 'Labor' },
  { value: 'family', label: 'Family / Relations' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'special_civil', label: 'Special civil action' },
  { value: 'intellectual_property', label: 'Intellectual property' },
  { value: 'other', label: 'Other' },
] as const

export const MATTER_COURT_TYPES = [
  { value: '', label: 'Select…' },
  { value: 'mtc', label: 'Metropolitan / Municipal Trial Court' },
  { value: 'rtc', label: 'Regional Trial Court' },
  { value: 'sandiganbayan', label: 'Sandiganbayan' },
  { value: 'ca', label: 'Court of Appeals' },
  { value: 'sc', label: 'Supreme Court' },
  { value: 'quasi_judicial', label: 'Quasi-judicial body' },
  { value: 'other', label: 'Other tribunal' },
] as const