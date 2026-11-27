import type { MatterRecord } from '@/features/matters/matter-workspace-layout'
import { DocumentLibrary } from '@/features/documents/document-library'

export function MatterDocumentsTab({ matter }: { matter: MatterRecord }) {
  return (
    <DocumentLibrary firmId={matter.firm_id} matterId={matter.id} title="Matter documents" />
  )
}