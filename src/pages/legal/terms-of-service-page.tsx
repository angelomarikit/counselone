import { termsOfService } from '@/content/legal-copy'
import { LegalDocumentPage } from '@/pages/legal/legal-document-page'

export function TermsOfServicePage() {
  return (
    <LegalDocumentPage
      title={termsOfService.title}
      lastUpdated={termsOfService.lastUpdated}
      sections={termsOfService.sections}
      sibling={{ href: '/privacy-policy', label: 'Privacy Policy' }}
    />
  )
}