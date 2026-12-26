import React, { type PropsWithChildren } from 'react';
import { SWRConfig, useSWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { openmrsFetch } from '@openmrs/esm-framework';
import { usePatientAllergies, usePrescriptionDetails } from '../medication-request/medication-request.resource';
import { useMedicationFormulations } from '../medication/medication.resource';
import { revalidate } from '../utils';
import { useAllFhirResources } from './fhir.resource';

// These tests run the hooks against a server that pages like the FHIR module does: 10 matches per page, the included
// resources of a page on top, and a link to the next page.
const defaultPageSize = 10;
const encounter = { resourceType: 'Encounter', id: 'encounter-uuid', period: { start: '2026-12-20T08:00:00Z' } };

type Resource = { resourceType: string; id: string } & Record<string, unknown>;

let matches: Array<Resource>;
let getIncluded: (page: Array<Resource>) => Array<Resource>;
let failFromOffset: number;
let searchCount: number;

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

function fetchPage(input: string): Promise<any> {
  const url = new URL(input, window.location.href);
  if (url.origin !== window.location.origin) {
    return Promise.reject(new Error(`The browser cannot reach ${url.origin}`));
  }
  const offset = Number(url.searchParams.get('_getpagesoffset') ?? 0);

  if (offset >= failFromOffset) {
    return Promise.reject(new Error('Server responded with 500'));
  }

  // the server gives every new search its own id, which the links to the other pages use
  const searchId = url.searchParams.get('_getpages') ?? `search-${++searchCount}`;
  const page = matches.slice(offset, offset + defaultPageSize);
  const nextOffset = offset + defaultPageSize;
  // behind a proxy, the server names its own origin in the links
  const next = `http://backend:8080/openmrs/ws/fhir2/R4?_getpages=${searchId}&_getpagesoffset=${nextOffset}`;

  return Promise.resolve({
    data: {
      resourceType: 'Bundle',
      total: matches.length,
      link: nextOffset < matches.length ? [{ relation: 'next', url: next }] : [],
      ...(page.length ? { entry: [...page, ...getIncluded(page)].map((resource) => ({ resource })) } : {}),
    },
  });
}

const createResources = (resourceType: string, count: number): Array<Resource> =>
  Array.from({ length: count }, (_, index) => ({ resourceType, id: `${resourceType}-${index + 1}` }));

const wrapper = ({ children }: PropsWithChildren) => (
  <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
    {children}
  </SWRConfig>
);

beforeEach(() => {
  matches = [];
  getIncluded = () => [];
  failFromOffset = Infinity;
  searchCount = 0;
  mockOpenmrsFetch.mockImplementation(fetchPage);
});

describe('usePrescriptionDetails', () => {
  const renderPrescriptionDetails = () =>
    renderHook(() => ({ details: usePrescriptionDetails('encounter-uuid'), mutate: useSWRConfig().mutate }), {
      wrapper,
    });

  beforeEach(() => {
    matches = createResources('MedicationRequest', 12);
    getIncluded = (page) => [
      encounter,
      ...page.map(({ id }) => ({
        resourceType: 'MedicationDispense',
        id: `dispense-of-${id}`,
        status: 'completed',
        whenHandedOver: '2026-12-20T09:00:00Z',
        authorizingPrescription: [{ reference: `MedicationRequest/${id}` }],
      })),
    ];
  });

  it('returns every medication of a prescription, with its dispenses', async () => {
    const { result } = renderPrescriptionDetails();
    await waitFor(() => expect(result.current.details.isLoading).toBe(false));

    const { medicationRequestBundles, prescriptionDate } = result.current.details;
    expect(medicationRequestBundles.map((bundle) => bundle.request.id)).toEqual(matches.map(({ id }) => id));
    expect(medicationRequestBundles.map((bundle) => bundle.dispenses.map(({ id }) => id))).toEqual(
      matches.map(({ id }) => [`dispense-of-${id}`]),
    );
    expect(prescriptionDate).toEqual(new Date('2026-12-20T08:00:00Z'));
  });

  it('refreshes every page when the encounter is revalidated', async () => {
    const { result } = renderPrescriptionDetails();
    await waitFor(() => expect(result.current.details.medicationRequestBundles).toHaveLength(12));

    matches[11] = { ...matches[11], status: 'completed' };
    await act(() => revalidate(result.current.mutate, 'encounter-uuid'));

    await waitFor(() =>
      expect(result.current.details.medicationRequestBundles[11].request).toEqual(
        expect.objectContaining({ id: 'MedicationRequest-12', status: 'completed' }),
      ),
    );
    expect(result.current.details.medicationRequestBundles).toHaveLength(12);
  });

  it('keeps the prescription when a refresh fails', async () => {
    const { result } = renderPrescriptionDetails();
    await waitFor(() => expect(result.current.details.medicationRequestBundles).toHaveLength(12));

    failFromOffset = 0;
    await act(() => revalidate(result.current.mutate, 'encounter-uuid').catch(() => undefined));

    await waitFor(() => expect(result.current.details.error).toBeDefined());
    expect(result.current.details.medicationRequestBundles).toHaveLength(12);
  });

  it('reports the error, and no incomplete prescription, when a later page fails', async () => {
    failFromOffset = 10;
    const { result } = renderPrescriptionDetails();

    await waitFor(() => expect(result.current.details.error).toBeDefined());
    expect(result.current.details.isLoading).toBe(false);
    expect(result.current.details.medicationRequestBundles).toEqual([]);
  });
});

describe('useAllFhirResources', () => {
  it('sends one request for up to 10 matches', async () => {
    matches = createResources('Medication', 10);
    const { result } = renderHook(() => useAllFhirResources('/ws/fhir2/R4/Medication'), { wrapper });

    await waitFor(() => expect(result.current.resources).toHaveLength(10));
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });

  it('stops with an error when the server returns the link of an earlier page', async () => {
    const link = [{ relation: 'next', url: 'http://backend:8080/openmrs/ws/fhir2/R4?_getpages=1' }];
    mockOpenmrsFetch.mockResolvedValue({ data: { resourceType: 'Bundle', link, entry: [] } } as any);
    const { result } = renderHook(() => useAllFhirResources('/ws/fhir2/R4/Medication'), { wrapper });

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.resources).toBeUndefined();
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(2);
  });
});

describe('usePatientAllergies', () => {
  it('returns as many allergies as it counts', async () => {
    matches = createResources('AllergyIntolerance', 12);
    const { result } = renderHook(() => usePatientAllergies('patient-uuid', null), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.totalAllergies).toBe(12);
    expect(result.current.allergies.map(({ id }) => id)).toEqual(matches.map(({ id }) => id));
  });

  it('returns no allergies for a patient without any', async () => {
    const { result } = renderHook(() => usePatientAllergies('patient-uuid', null), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.totalAllergies).toBe(0);
    expect(result.current.allergies).toEqual([]);
  });
});

describe('useMedicationFormulations', () => {
  it('returns every formulation of a drug', async () => {
    matches = createResources('Medication', 12);
    const { result } = renderHook(() => useMedicationFormulations('concept-uuid'), { wrapper });

    await waitFor(() =>
      expect(result.current.medicationFormulations?.map(({ id }) => id)).toEqual(matches.map(({ id }) => id)),
    );
  });
});
