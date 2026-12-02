/** Legal text adapted from DueCounsel (same organization) for CounselOne. */

export const LEGAL_CONTACT = {
  privacy: 'privacy@duecounsel.ph',
  dataProtection: 'dataprotection@duecounsel.ph',
  privacyOfficer: 'joselle@duecounsel.ph',
  legal: 'legal@duecounsel.ph',
  phone: '+63 939 240 8379',
} as const

export const NPC_REGISTRATION = {
  number: 'PIC-013-532-2026',
  authority: 'National Privacy Commission, Philippines',
  validUntil: 'October 1, 2027',
} as const

export const privacyPolicy = {
  title: 'Privacy Policy',
  lastUpdated: 'December 2, 2026',
  sections: [
    {
      title: '1. Overview',
      paragraphs: [
        'CounselOne (“we”, “us”, “our”) is committed to protecting the privacy of law firms and their clients. This Privacy Policy explains how we collect, use, disclose, and safeguard information when you use our Service. By using CounselOne, you consent to this policy.',
      ],
    },
    {
      title: '2. Information We Collect',
      paragraphs: [
        'We collect the following categories of information:',
        'Account Information — Email address, firm name, display name, and hashed password when you register or are invited.',
        'Workspace Content — Matters, contacts, tasks, time entries, billing records, and legal documents you upload. These are stored securely in encrypted cloud storage, associated exclusively with your firm workspace.',
        'Usage Data — Page views, API calls, and feature usage for billing and product improvement.',
        'Technical Data — IP address, browser type, device identifiers, and log data for security monitoring.',
      ],
    },
    {
      title: '3. How We Use Your Information',
      paragraphs: [
        'To provide and operate the Service (secure document storage, matter and financial workflows, calendar and deadline management, team collaboration).',
        'To authenticate users and enforce multi-tenant data isolation.',
        'To calculate and bill for per-user subscription charges.',
        'To send transactional emails (invitations, account notices, password reset when enabled).',
        'To monitor for security incidents and prevent abuse.',
        'To improve the product using anonymized, aggregated metrics only — never your document or client content.',
      ],
      list: true,
    },
    {
      title: '4. Multi-Tenant Data Isolation',
      paragraphs: [
        "Each law firm is assigned a unique firm identifier. All documents, matters, and financial data are strictly scoped to your firm's workspace. No user can access another firm's data through the Service. Data isolation is enforced at the API and database layers with row-level security.",
      ],
    },
    {
      title: '5. Data Sharing and Third Parties',
      paragraphs: [
        'We do not sell your data. We share data with third parties only as follows:',
        'Cloud Infrastructure — Supabase (database, authentication, encrypted file storage, and serverless functions) and Vercel (application hosting). These providers process data on our behalf under standard data processing terms.',
        'Calendar Integrations — Google Calendar and Microsoft Outlook, only when you explicitly connect an account, for the calendar sync feature described below.',
        'Payment Processing — Xendit for billing. We do not store full card numbers.',
        'Legal Requirements — We may disclose data if required by law, court order, or to protect rights and safety.',
      ],
      list: true,
    },
    {
      title: '6. Google API Services — Limited Use Disclosure',
      paragraphs: [
        "CounselOne's use and transfer of information received from Google APIs to any other app adheres to the Google API Services User Data Policy, including the Limited Use requirements.",
        'The use of raw or derived user data received from Google APIs will adhere to the Google User Data Policy, including the Limited Use requirements. Specifically:',
        'No AI/ML training: We do not use, transfer, or sell raw, aggregated, anonymized, or derived data obtained from Google APIs to develop, train, improve, or fine-tune any foundational, generalized, or third-party artificial intelligence or machine learning model. Google Calendar data is never included in any model training or improvement pipeline.',
        'Limited purpose: Google Calendar data is used solely to provide the calendar synchronization feature you explicitly enabled — syncing deadlines and calendar events you create in CounselOne to your chosen Google Calendar, using privacy settings you control.',
        'No transfer: We do not transfer Google user data to third parties except as necessary to provide the calendar sync feature, to comply with applicable law, or as part of a merger or acquisition following notice to you.',
        'No advertising: We do not use Google user data for serving advertisements of any kind.',
        'No human access: No CounselOne employee reads your Google Calendar data, except with your explicit consent for a specific support request, where required for security purposes, to comply with applicable law, or where the data is aggregated and anonymized for internal operations.',
        'We request only the scopes required for the feature, including Google Calendar event read/write scopes needed to create and update events you choose to export.',
        'You may disconnect Google Calendar at any time from your CounselOne integration settings or by revoking access at myaccount.google.com/permissions. Disconnecting deletes the stored OAuth tokens and stops synchronization.',
      ],
      listFrom: 2,
    },
    {
      title: '7. Data Retention',
      paragraphs: [
        'Account data is retained while your account is active and for 30 days after termination.',
        'Workspace content is retained while your subscription is active.',
        'You may request deletion of your data at any time by contacting us. Processing may take up to 30 days.',
        'Audit logs are retained for 12 months for security purposes.',
      ],
      list: true,
    },
    {
      title: '8. Security',
      paragraphs: [
        'We implement industry-standard security measures including:',
        'Passwords stored using strong one-way hashing.',
        'All data transmitted over TLS 1.2+.',
        'Documents stored in encrypted object storage.',
        'Short-lived session authentication.',
        'Access logging and role-based permissions.',
      ],
      listFrom: 1,
    },
    {
      title: '9. Attorney-Client Privilege',
      paragraphs: [
        'We understand that documents uploaded may contain privileged communications. CounselOne operates as a technology service provider to your firm. We do not access document content except as necessary to provide the Service. We recommend consulting your jurisdiction\'s ethics rules regarding cloud storage of client documents before use.',
      ],
    },
    {
      title: '10. Cookies',
      paragraphs: [
        'We use essential session cookies and local storage for authentication. We do not use advertising or cross-site tracking cookies. You may disable cookies in your browser settings, but this may prevent you from logging in.',
      ],
    },
    {
      title: '11. Your Rights',
      paragraphs: [
        'Depending on your jurisdiction, you may have rights to:',
        'Access a copy of data we hold about you.',
        'Correct inaccurate account information.',
        'Request deletion of your data.',
        'Data portability (export where the product provides export).',
        'Opt out of non-essential communications.',
        `To exercise these rights, email ${LEGAL_CONTACT.privacy}.`,
      ],
      listFrom: 1,
      listUntil: 6,
    },
    {
      title: '12. Children',
      paragraphs: ['The Service is not directed to individuals under 18. We do not knowingly collect personal information from minors.'],
    },
    {
      title: '13. Changes to This Policy',
      paragraphs: [
        'We will notify you of material changes via email or in-app notice at least 14 days before they take effect. Continued use of the Service after that date constitutes acceptance.',
      ],
    },
    {
      title: '14. National Privacy Commission Registration',
      paragraphs: [
        `CounselOne is operated by an organization registered with the National Privacy Commission of the Philippines under registration number ${NPC_REGISTRATION.number}.`,
        `Registration number: ${NPC_REGISTRATION.number}`,
        `Issuing authority: ${NPC_REGISTRATION.authority}`,
        `Validity: until ${NPC_REGISTRATION.validUntil}`,
        `Privacy contact: ${LEGAL_CONTACT.privacy}`,
        'This registration records the organization\'s registration with the NPC; it does not constitute a security certification or endorsement of the product.',
      ],
    },
    {
      title: '15. Contact',
      paragraphs: [
        'CounselOne Privacy Team',
        LEGAL_CONTACT.privacy,
        LEGAL_CONTACT.dataProtection,
        LEGAL_CONTACT.privacyOfficer,
        `${LEGAL_CONTACT.phone}`,
      ],
    },
  ],
} as const

export const termsOfService = {
  title: 'Terms of Service',
  lastUpdated: 'December 2, 2026',
  sections: [
    {
      title: '1. Acceptance of Terms',
      paragraphs: [
        'By accessing or using CounselOne (“Service”), you agree to be bound by these Terms of Service and all applicable laws. If you do not agree with any of these terms, you are prohibited from using or accessing the Service. CounselOne is intended for use by licensed attorneys and law firms only.',
      ],
    },
    {
      title: '2. Description of Service',
      paragraphs: [
        'CounselOne is a legal practice management workspace for Philippine law firms. The Service stores documents securely, supports matters, contacts, tasks, time and billing, financial ledgers, and calendar integrations, and helps users record deadlines, calendar events, and other case data. CounselOne is a tool to assist attorneys — it does not provide legal advice and does not replace the professional judgment of a licensed attorney. Any deadlines or obligations you track in the Service must be verified by a qualified legal professional before reliance.',
      ],
    },
    {
      title: '3. Accounts and Access',
      paragraphs: [
        'You must provide accurate and complete registration information.',
        'You are responsible for maintaining the confidentiality of your account credentials.',
        'Users are invited into a firm workspace with role-based permissions.',
        'You may not share your account with or transfer it to another individual or entity.',
        'We reserve the right to suspend or terminate accounts that violate these Terms.',
      ],
      list: true,
    },
    {
      title: '4. Acceptable Use',
      paragraphs: [
        'You agree not to:',
        'Upload documents you do not have the legal right to process.',
        "Attempt to reverse-engineer, decompile, or circumvent the Service's security controls.",
        'Use the Service for any unlawful purpose or in violation of professional conduct rules.',
        "Attempt to access data belonging to other firms' workspaces.",
        'Introduce malicious code, viruses, or perform denial-of-service attacks.',
      ],
      listFrom: 1,
    },
    {
      title: '5. Data and Confidentiality',
      paragraphs: [
        'Documents you upload are processed on your behalf and stored securely. We do not share, sell, or use your document content to train models for other customers. Data is logically isolated per firm workspace. We implement reasonable technical safeguards; however, you remain responsible for ensuring the documents you upload comply with applicable privilege and confidentiality rules.',
      ],
    },
    {
      title: '6. Tool Limitations and No Legal Advice',
      paragraphs: [
        'Reports, calendar sync, search results, and any automated summaries are provided as convenience tools only. CounselOne makes no warranty that surfaced information is complete, accurate, or current. You must independently verify all deadlines and obligations before calendaring or acting on them. Missing a legal deadline due to reliance on the Service is the sole responsibility of the user and their firm. CounselOne expressly disclaims liability for missed deadlines.',
      ],
    },
    {
      title: '7. Payment and Subscription',
      paragraphs: [
        'Certain features require a paid subscription. Pricing is based on licensed seats or usage as shown at checkout or in your firm subscription settings. Fees may be billed in advance. We reserve the right to modify pricing with 30 days\' notice. Refunds are not provided for partial billing periods unless required by law. Failure to pay may result in service suspension.',
      ],
    },
    {
      title: '8. Intellectual Property',
      paragraphs: [
        'The Service, including its UI and branding, is the exclusive property of CounselOne and its licensors. You retain ownership of all documents and data you upload. You grant CounselOne a limited license to process your documents solely for the purpose of providing the Service.',
      ],
    },
    {
      title: '9. Disclaimers and Limitation of Liability',
      paragraphs: [
        'THE SERVICE IS PROVIDED “AS IS” WITHOUT WARRANTY OF ANY KIND. TO THE MAXIMUM EXTENT PERMITTED BY LAW, COUNSELONE SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, OR CONSEQUENTIAL DAMAGES, INCLUDING LOSS OF DATA, MISSED DEADLINES, OR MALPRACTICE CLAIMS. OUR TOTAL LIABILITY SHALL NOT EXCEED THE FEES PAID BY YOU IN THE THREE MONTHS PRECEDING THE CLAIM.',
      ],
    },
    {
      title: '10. Termination',
      paragraphs: [
        'Either party may terminate these Terms at any time. Upon termination, your access to the Service will cease and your data will be retained for 30 days before deletion, unless required otherwise by law. Sections 6, 9, and 11 survive termination.',
      ],
    },
    {
      title: '11. Governing Law',
      paragraphs: [
        'These Terms are governed by the laws of the State of Delaware, without regard to its conflict of law provisions. Any disputes shall be resolved exclusively in the state or federal courts located in Delaware.',
      ],
    },
    {
      title: '12. Changes to Terms',
      paragraphs: [
        'We may update these Terms at any time. We will notify you by email or in-app notice at least 14 days before material changes take effect. Continued use of the Service after the effective date constitutes acceptance of the updated Terms.',
      ],
    },
    {
      title: '13. Contact',
      paragraphs: [`For questions about these Terms, contact us at ${LEGAL_CONTACT.legal}.`],
    },
  ],
} as const