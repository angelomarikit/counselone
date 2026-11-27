import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/layout/page-header'
import { DocumentLibrary } from '@/features/documents/document-library'

export function DocumentsPage() {
  const { firmId } = useParams<{ firmId: string }>()

  if (!firmId) return null

  return (
    <>
      <PageHeader
        title="Documents"
        description="Secure firm library with folders, versioning and permission-filtered download links."
      />
      <DocumentLibrary firmId={firmId} />
    </>
  )
}