import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderPlus, Search, Upload } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { EmptyState } from '@/components/layout/empty-state'
import { SaveSuccessModal } from '@/components/ui/save-success-modal'
import { SAVE_SUCCESS, formatUserError } from '@/lib/user-messages'
import { useFirm } from '@/features/firms/firm-provider'
import { downloadDocument, uploadDocumentFile } from '@/features/documents/use-document-upload'
import { MatterSelect } from '@/components/ui/matter-select'
import { enrichMatterRowsWithClientCompany } from '@/features/matters/matter-options'
import { formatMatterBrief } from '@/lib/matter-label'
import { supabase } from '@/lib/supabase'
import { formatDateTime } from '@/lib/utils'

type MatterBrief = { reference_number: string; title: string; clientCompanyName: string } | null

type DocRow = {
  id: string
  title: string
  updated_at: string
  matter_id: string | null
  client_contact_id: string | null
  matters: MatterBrief
  document_versions: {
    version_number: number
    file_name: string
    storage_path: string
    byte_size: number | null
  } | null
}

export function DocumentLibrary({
  firmId,
  matterId,
  contactId,
  title = 'Document library',
}: {
  firmId: string
  matterId?: string | null
  /** When set, shows this client's documents and matter tagging. */
  contactId?: string | null
  title?: string
}) {
  const queryClient = useQueryClient()
  const { hasPermission } = useFirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const versionRef = useRef<HTMLInputElement>(null)
  const versionTargetId = useRef<string | null>(null)
  const [folderId, setFolderId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [searchResults, setSearchResults] = useState<{ document_id: string; title: string; rank: number }[] | null>(
    null,
  )
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<{ title: string; message: string } | null>(null)
  const [uploadTitle, setUploadTitle] = useState('')
  const [newFolderName, setNewFolderName] = useState('')
  const [busy, setBusy] = useState(false)
  const [folderBusy, setFolderBusy] = useState(false)
  const newFolderInputRef = useRef<HTMLInputElement>(null)
  const [uploadClientId, setUploadClientId] = useState('')
  const [uploadMatterId, setUploadMatterId] = useState('')

  const resolvedContactId = contactId ?? (uploadClientId || null)
  const resolvedMatterId = matterId ?? (uploadMatterId || null)

  const contactsQuery = useQuery({
    queryKey: ['document-upload-contacts', firmId],
    enabled: !matterId && !contactId && hasPermission('contact.read'),
    queryFn: async () => {
      const { data, error: qErr } = await supabase
        .from('contacts')
        .select('id, display_name')
        .eq('firm_id', firmId)
        .is('archived_at', null)
        .order('display_name')
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const clientMattersQuery = useQuery({
    queryKey: ['document-client-matters', firmId, resolvedContactId],
    enabled: Boolean(resolvedContactId),
    queryFn: async () => {
      const contact = resolvedContactId!
      const { data: primary, error: pErr } = await supabase
        .from('matters')
        .select('id, reference_number, title, client_contact_id')
        .eq('firm_id', firmId)
        .eq('client_contact_id', contact)
        .order('reference_number')
      if (pErr) throw pErr
      const { data: partyRows, error: mpErr } = await supabase
        .from('matter_parties')
        .select('matter_id')
        .eq('firm_id', firmId)
        .eq('contact_id', contact)
        .eq('party_role', 'client')
      if (mpErr) throw mpErr
      const map = new Map<
        string,
        { id: string; reference_number: string; title: string; client_contact_id: string | null }
      >()
      for (const m of primary ?? []) map.set(m.id, m)
      const extraIds = (partyRows ?? []).map((r) => r.matter_id).filter((id) => !map.has(id))
      if (extraIds.length) {
        const { data: partyMatters, error: pmErr } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .eq('firm_id', firmId)
          .in('id', extraIds)
        if (pmErr) throw pmErr
        for (const m of partyMatters ?? []) map.set(m.id, m)
      }
      const enriched = await enrichMatterRowsWithClientCompany(firmId, [...map.values()])
      return enriched.sort((a, b) => a.reference_number.localeCompare(b.reference_number))
    },
  })

  const foldersQuery = useQuery({
    queryKey: ['doc-folders', firmId, matterId],
    queryFn: async () => {
      let q = supabase
        .from('document_folders')
        .select('id, name, parent_folder_id, matter_id')
        .eq('firm_id', firmId)
        .order('name')
      if (matterId) q = q.eq('matter_id', matterId)
      else q = q.is('matter_id', null)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      return data ?? []
    },
  })

  const docsQuery = useQuery({
    queryKey: ['documents', firmId, folderId, matterId, contactId],
    enabled: !searchResults,
    queryFn: async () => {
      let q = supabase
        .from('documents')
        .select('id, title, updated_at, matter_id, client_contact_id, current_version_id')
        .eq('firm_id', firmId)
        .is('archived_at', null)
        .order('updated_at', { ascending: false })
      if (matterId) q = q.eq('matter_id', matterId)
      else if (contactId) q = q.eq('client_contact_id', contactId)
      else q = q.is('matter_id', null)
      if (folderId) q = q.eq('folder_id', folderId)
      else q = q.is('folder_id', null)
      const { data, error: qErr } = await q
      if (qErr) throw qErr
      const docs = data ?? []
      const versionIds = docs.map((d) => d.current_version_id).filter(Boolean) as string[]
      let versionMap = new Map<string, DocRow['document_versions']>()
      if (versionIds.length) {
        const { data: versions } = await supabase
          .from('document_versions')
          .select('id, version_number, file_name, storage_path, byte_size')
          .in('id', versionIds)
        for (const v of versions ?? []) {
          versionMap.set(v.id, {
            version_number: v.version_number,
            file_name: v.file_name,
            storage_path: v.storage_path,
            byte_size: v.byte_size,
          })
        }
      }
      const matterIds = [...new Set(docs.map((d) => d.matter_id).filter(Boolean))] as string[]
      const matterMap = new Map<string, MatterBrief>()
      if (matterIds.length) {
        const { data: matterRows } = await supabase
          .from('matters')
          .select('id, reference_number, title, client_contact_id')
          .in('id', matterIds)
        const enriched = await enrichMatterRowsWithClientCompany(
          firmId,
          (matterRows ?? []) as {
            id: string
            reference_number: string
            title: string
            client_contact_id: string | null
          }[],
        )
        for (const m of enriched) {
          matterMap.set(m.id, {
            reference_number: m.reference_number,
            title: m.title,
            clientCompanyName: m.clientCompanyName,
          })
        }
      }
      return docs.map((d) => ({
        ...d,
        matters: d.matter_id ? matterMap.get(d.matter_id) ?? null : null,
        document_versions: d.current_version_id ? versionMap.get(d.current_version_id) ?? null : null,
      })) as DocRow[]
    },
  })

  const linkDocumentMatter = async (documentId: string, nextMatterId: string | null) => {
    setError(null)
    const { error: linkErr } = await supabase.rpc('link_document_to_matter', {
      p_firm_id: firmId,
      p_document_id: documentId,
      p_matter_id: nextMatterId,
    })
    if (linkErr) {
      setError(formatUserError(linkErr, 'Could not link this document to the matter.'))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['documents', firmId] })
  }

  const runSearch = async () => {
    if (!search.trim()) {
      setSearchResults(null)
      return
    }
    setError(null)
    const { data, error: sErr } = await supabase.rpc('search_documents', {
      p_firm_id: firmId,
      p_query: search.trim(),
      p_matter_id: matterId ?? null,
      p_limit: 30,
    })
    if (sErr) setError(formatUserError(sErr, 'Search could not be completed.'))
    else setSearchResults((data ?? []) as { document_id: string; title: string; rank: number }[])
  }

  const onNewVersion = async (documentId: string, file: File) => {
    setBusy(true)
    setError(null)
    try {
      await uploadDocumentFile({
        firmId,
        file,
        title: file.name.replace(/\.[^.]+$/, ''),
        matterId: matterId ?? null,
        clientContactId: contactId ?? null,
        isNewVersionForDocumentId: documentId,
      })
      setSearchResults(null)
      await queryClient.invalidateQueries({ queryKey: ['documents', firmId] })
      setSuccess(SAVE_SUCCESS.documentVersion)
    } catch (e) {
      setError(formatUserError(e, 'Could not upload this document version. Check the file and try again.'))
    } finally {
      setBusy(false)
      versionTargetId.current = null
      if (versionRef.current) versionRef.current.value = ''
    }
  }

  const onUpload = async (file: File) => {
    setBusy(true)
    setError(null)
    try {
      await uploadDocumentFile({
        firmId,
        file,
        title: uploadTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        folderId,
        matterId: resolvedMatterId,
        clientContactId: resolvedContactId,
      })
      setUploadTitle('')
      setSearchResults(null)
      await queryClient.invalidateQueries({ queryKey: ['documents', firmId] })
      const displayName = uploadTitle.trim() || file.name
      setSuccess(SAVE_SUCCESS.documentUploaded(displayName))
    } catch (e) {
      setError(formatUserError(e, 'Could not upload this document. Check the file type (PDF, Word, Excel, images) and try again.'))
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const createFolder = async () => {
    const name = newFolderName.trim()
    if (!name) {
      setError('Type a folder name (e.g. Pleadings), then click Create folder or press Enter.')
      newFolderInputRef.current?.focus()
      return
    }
    setFolderBusy(true)
    setError(null)
    const { data: folderIdCreated, error: insErr } = await supabase.rpc('create_document_folder', {
      p_firm_id: firmId,
      p_name: name,
      p_matter_id: matterId ?? null,
      p_parent_folder_id: folderId,
    })
    setFolderBusy(false)
    if (insErr) {
      setError(formatUserError(insErr, 'Could not create this folder. Please try again.'))
      return
    }
    setSuccess(SAVE_SUCCESS.folderCreated(name))
    setNewFolderName('')
    if (typeof folderIdCreated === 'string') {
      setFolderId(folderIdCreated)
    }
    await queryClient.invalidateQueries({ queryKey: ['doc-folders', firmId, matterId] })
    await queryClient.invalidateQueries({ queryKey: ['documents', firmId] })
  }

  const downloadFromDocumentId = async (documentId: string) => {
    setError(null)
    const { data: doc, error: dErr } = await supabase
      .from('documents')
      .select('current_version_id')
      .eq('id', documentId)
      .single()
    if (dErr || !doc?.current_version_id) {
      setError(formatUserError(dErr, 'This file is not ready to download yet.'))
      return
    }
    const { data: version, error: vErr } = await supabase
      .from('document_versions')
      .select('storage_path, file_name, upload_status')
      .eq('id', doc.current_version_id)
      .single()
    if (vErr || !version || version.upload_status !== 'ready') {
      setError(formatUserError(vErr, 'This file is not ready to download yet.'))
      return
    }
    await downloadDocument(version.storage_path, version.file_name)
  }

  const archiveDocument = async (documentId: string, title: string) => {
    if (!window.confirm(`Remove "${title}" from this library? The file stays in storage for audit purposes.`)) return
    setBusy(true)
    setError(null)
    const { error: updateErr } = await supabase
      .from('documents')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', documentId)
      .eq('firm_id', firmId)
    if (updateErr) {
      setBusy(false)
      setError(formatUserError(updateErr, 'Could not delete this document.'))
      return
    }
    await supabase.rpc('log_audit_event', {
      p_firm_id: firmId,
      p_action: 'document.archived',
      p_entity_type: 'document',
      p_entity_id: documentId,
    })
    setSearchResults(null)
    await queryClient.invalidateQueries({ queryKey: ['documents', firmId] })
    setBusy(false)
  }

  const rows = searchResults
    ? searchResults.map((r) => ({ id: r.document_id, title: r.title, isSearch: true as const }))
    : (docsQuery.data ?? []).map((d) => ({ ...d, isSearch: false as const }))

  if (!hasPermission('document.read')) {
    return <Alert variant="warning">You do not have permission to view documents.</Alert>
  }

  return (
    <div className="space-y-4">
      <SaveSuccessModal
        open={Boolean(success)}
        title={success?.title ?? ''}
        message={success?.message}
        onClose={() => setSuccess(null)}
      />
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle>{title}</CardTitle>
          <div className="flex flex-wrap gap-2">
            {hasPermission('document.create') ? (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void onUpload(f)
                  }}
                />
                <input
                  ref={versionRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    const docId = versionTargetId.current
                    if (f && docId) void onNewVersion(docId, f)
                  }}
                />
                <Button type="button" size="sm" loading={busy} onClick={() => fileRef.current?.click()}>
                  <Upload className="h-4 w-4" /> Upload
                </Button>
              </>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? <Alert variant="error">{error}</Alert> : null}
          {docsQuery.error ? (
            <Alert variant="error">
              {docsQuery.error instanceof Error
                ? docsQuery.error.message
                : 'Unable to load documents.'}
            </Alert>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                className="h-10 pl-9"
                placeholder="Search titles…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
              />
            </div>
            <Button type="button" variant="ghost" onClick={() => void runSearch()}>
              Search
            </Button>
            {searchResults ? (
              <Button type="button" variant="ghost" onClick={() => setSearchResults(null)}>
                Clear
              </Button>
            ) : null}
          </div>
          {hasPermission('document.create') ? (
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              {!matterId && !contactId ? (
                <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="upload-client">Client (optional)</Label>
                    <Select
                      id="upload-client"
                      value={uploadClientId}
                      onChange={(e) => {
                        setUploadClientId(e.target.value)
                        setUploadMatterId('')
                      }}
                    >
                      <option value="">Firm library only</option>
                      {(contactsQuery.data ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.display_name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="upload-matter">Matter (optional)</Label>
                    <MatterSelect
                      id="upload-matter"
                      matters={(clientMattersQuery.data ?? []).map((m) => ({
                        id: m.id,
                        reference_number: m.reference_number,
                        title: m.title,
                        clientCompanyName: m.clientCompanyName,
                      }))}
                      value={uploadMatterId}
                      disabled={!resolvedContactId}
                      placeholder={resolvedContactId ? 'Client files (no matter yet)' : 'Select a client first'}
                      onChange={setUploadMatterId}
                    />
                  </div>
                </div>
              ) : contactId && !matterId ? (
                <div className="sm:col-span-2">
                  <Label htmlFor="upload-matter-client">Matter for next upload (optional)</Label>
                  <MatterSelect
                    id="upload-matter-client"
                    matters={(clientMattersQuery.data ?? []).map((m) => ({
                      id: m.id,
                      reference_number: m.reference_number,
                      title: m.title,
                      clientCompanyName: m.clientCompanyName,
                    }))}
                    value={uploadMatterId}
                    placeholder="No matter — link later"
                    onChange={setUploadMatterId}
                  />
                </div>
              ) : null}
              <div>
                <Label>Title for next upload (optional)</Label>
                <Input value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} placeholder="Defaults to file name" />
              </div>
              {hasPermission('folder.manage') ? (
                <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <Label htmlFor="new-folder-name">New folder</Label>
                    <Input
                      id="new-folder-name"
                      ref={newFolderInputRef}
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="e.g. Pleadings"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void createFolder()
                        }
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    loading={folderBusy}
                    className="shrink-0"
                    onClick={() => void createFolder()}
                  >
                    <FolderPlus className="h-4 w-4" /> Create folder
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
          {(foldersQuery.data?.length ?? 0) > 0 ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={folderId === null ? 'primary' : 'ghost'}
                onClick={() => setFolderId(null)}
              >
                {matterId ? 'Matter root' : 'Firm root'}
              </Button>
              {foldersQuery.data?.map((f) => (
                <Button
                  key={f.id}
                  type="button"
                  size="sm"
                  variant={folderId === f.id ? 'primary' : 'ghost'}
                  onClick={() => setFolderId(f.id)}
                >
                  {f.name}
                </Button>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-4">
          {docsQuery.isLoading ? (
            <p className="text-sm text-muted">Loading documents…</p>
          ) : !rows.length ? (
            <EmptyState
              title="No documents"
              description="Upload files to store them privately in your firm workspace. Semantic search is not enabled in this phase."
            />
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => {
                const doc = row as DocRow & { isSearch: boolean }
                const version = doc.document_versions
                return (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium text-midnight-navy">{row.title}</p>
                      {!doc.isSearch && version ? (
                        <p className="text-xs text-muted">
                          v{version.version_number} · {version.file_name}
                          {version.byte_size ? ` · ${formatBytes(version.byte_size)}` : ''} ·{' '}
                          {formatDateTime(doc.updated_at)}
                          {doc.matters ? (
                            <>
                              {' '}
                              · Matter {formatMatterBrief(doc.matters)}
                            </>
                          ) : contactId ? (
                            <> · No matter linked</>
                          ) : null}
                        </p>
                      ) : doc.isSearch ? (
                        <p className="text-xs text-muted">Search match</p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {contactId && !doc.isSearch && hasPermission('document.edit') ? (
                        <MatterSelect
                          className="min-w-[12rem]"
                          selectClassName="h-9 text-xs"
                          matters={(clientMattersQuery.data ?? []).map((m) => ({
                            id: m.id,
                            reference_number: m.reference_number,
                            title: m.title,
                            clientCompanyName: m.clientCompanyName,
                          }))}
                          value={doc.matter_id ?? ''}
                          placeholder="Tag matter…"
                          showSearch={false}
                          onChange={(matterId) =>
                            void linkDocumentMatter(doc.id, matterId ? matterId : null)
                          }
                        />
                      ) : null}
                      {!doc.isSearch && hasPermission('document.edit') ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            versionTargetId.current = row.id
                            versionRef.current?.click()
                          }}
                        >
                          New version
                        </Button>
                      ) : null}
                      {hasPermission('document.download') &&
                        (doc.isSearch ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void downloadFromDocumentId(row.id)}
                          >
                            Download
                          </Button>
                        ) : version ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void downloadDocument(version.storage_path, version.file_name)}
                          >
                            Download
                          </Button>
                        ) : null)}
                      {hasPermission('document.archive') ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={busy}
                          onClick={() => void archiveDocument(row.id, row.title)}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}