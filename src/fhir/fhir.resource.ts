import useSWR from 'swr';
import { openmrsFetch } from '@openmrs/esm-framework';

/**
 * Fetches every page of a FHIR search. The FHIR server returns 10 matches per page by default, so a single request
 * silently leaves out the rest.
 *
 * `resources` is undefined until the last page is there, so a list with missing pages is never shown as complete. When
 * a later refresh fails, the last complete list stays.
 *
 * All pages are one cache entry with the URL as its key, so `revalidate` can refresh them by their URL. The entries of
 * `useFhirFetchAll` can't be refreshed that way in version 11.0.0 of the framework.
 */
export function useAllFhirResources<T>(url: string | null, refreshInterval: number = null) {
  const { data, ...rest } = useSWR<Array<T>, Error>(url, fetchAllPages, { refreshInterval });
  return { resources: data, ...rest };
}

async function fetchAllPages<T>(url: string): Promise<Array<T>> {
  const resources: Array<T> = [];
  const fetchedUrls = new Set<string>();

  for (let pageUrl = url; pageUrl; ) {
    if (fetchedUrls.has(pageUrl)) {
      throw new Error('Cannot fetch every page: the server returned the link of an earlier page.');
    }
    fetchedUrls.add(pageUrl);

    const { data } = await openmrsFetch<fhir.Bundle>(pageUrl);
    // a page without matches has no `entry`
    resources.push(...(data.entry ?? []).map((entry) => entry.resource as T));
    pageUrl = toApiOrigin(data.link?.find((link) => link.relation === 'next')?.url);
  }

  return resources;
}

/** The server can name an origin that the browser can't reach, such as its own port behind a proxy. */
function toApiOrigin(link: string | undefined): string | null {
  if (!link) {
    return null;
  }
  const { origin } = new URL(window.openmrsBase ?? '/openmrs', window.location.href);
  const { pathname, search } = new URL(link, origin);
  return `${origin}${pathname}${search}`;
}
