import { privacyPolicy } from '@/content/legal-copy'
import { LegalDocumentPage } from '@/pages/legal/legal-document-page'

export function PrivacyPolicyPage() {
  return (
    <LegalDocumentPage
      title={privacyPolicy.title}
      lastUpdated={privacyPolicy.lastUpdated}
      sections={privacyPolicy.sections}
      sibling={{ href: '/terms', label: 'Terms of Service' }}
    />
  )
}