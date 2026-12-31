import { describe, expect, test, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { openmrsFetch, useOpenmrsFetchAll, type FetchResponse } from '@openmrs/esm-framework';
import { useProviders } from './medication-dispense.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUseOpenmrsFetchAll = vi.mocked(useOpenmrsFetchAll);
const realUseOpenmrsFetchAll = mockUseOpenmrsFetchAll.getMockImplementation();

describe('useProviders', () => {
  test('lists the providers from every page', async () => {
    mockUseOpenmrsFetchAll.mockImplementation((url, options) =>
      realUseOpenmrsFetchAll(url, { ...options, fetcher: openmrsFetch }),
    );
    mockOpenmrsFetch.mockImplementation((url: string) => {
      if (url.includes('startIndex=50')) {
        return Promise.resolve({
          data: { results: [{ uuid: 'provider-b', person: { display: 'Bea' } }] },
        } as FetchResponse);
      }
      return Promise.resolve({
        data: {
          results: [{ uuid: 'provider-z', person: { display: 'Zane' } }],
          links: [
            {
              rel: 'next',
              uri: 'http://localhost/openmrs/ws/rest/v1/provider?providerRoles=pharmacist&v=custom:(uuid,person:(display))&startIndex=50',
            },
          ],
        },
      } as FetchResponse);
    });

    const { result } = renderHook(() => useProviders(['pharmacist']));

    await waitFor(() => expect(result.current.map((provider) => provider.uuid)).toEqual(['provider-b', 'provider-z']));
  });
});
