/** True while the query has no settled result yet (initial load or active refetch). */
export function isQueryLoading(query: { isLoading: boolean; isFetching: boolean }): boolean {
  return query.isLoading || query.isFetching
}

/** Show error banners only after loading finishes — avoids flashing errors during fetch. */
export function showQueryError(query: {
  isError: boolean
  isLoading: boolean
  isFetching: boolean
}): boolean {
  return query.isError && !query.isLoading && !query.isFetching
}

export function anyQueryLoading(...queries: { isLoading: boolean; isFetching: boolean }[]): boolean {
  return queries.some(isQueryLoading)
}

export function anyQueryError(
  ...queries: { isError: boolean; isLoading: boolean; isFetching: boolean; error: unknown }[]
): unknown | null {
  for (const q of queries) {
    if (showQueryError(q)) return q.error
  }
  return null
}