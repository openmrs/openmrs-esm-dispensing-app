import { useFhirFetchAll } from '@openmrs/esm-framework';

/**
 * Fetches every page of a FHIR search. The FHIR server returns 10 matches per page by default, so a single request
 * silently leaves out the rest.
 *
 * `resources` is undefined until the last page is there, so a list with missing pages is never shown as complete.
 * `partialData` keeps the last complete list when a later refresh fails. Without it, `useFhirFetchAll` drops the list
 * on any error.
 */
export function useAllFhirResources<T extends fhir.ResourceBase>(url: string | null, refreshInterval: number = null) {
  const { data, error, hasMore, isLoading, isValidating, mutate } = useFhirFetchAll<T>(url, {
    partialData: true,
    swrInfiniteConfig: { refreshInterval },
  });

  return {
    // a bundle without matches has no `entry`, which useFhirFetchAll returns as `[undefined]`
    resources: data && !hasMore ? data.filter(Boolean) : undefined,
    error,
    isLoading: !error && (isLoading || hasMore),
    isValidating,
    mutate,
  };
}
