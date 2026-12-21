import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { showSnackbar, useConfig, useSession } from '@openmrs/esm-framework';
import { usePrescriptionsTable } from '../medication-request/medication-request.resource';
import { useLocations } from '../location/location.resource';
import PrescriptionTabLists from './prescription-tab-lists.component';

vi.mock('../medication-request/medication-request.resource');
vi.mock('../location/location.resource', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useLocations: vi.fn(),
}));

const mockUseConfig = vi.mocked(useConfig);
const mockUseSession = vi.mocked(useSession);
const mockUseLocations = vi.mocked(useLocations);
const mockUsePrescriptionsTable = vi.mocked(usePrescriptionsTable);
const mockShowSnackbar = vi.mocked(showSnackbar);

// Carbon's Tabs read window.matchMedia, which jsdom does not provide
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
})) as unknown as typeof window.matchMedia;

const healthCentreA = { id: 'health-centre-a', name: 'Health Centre A', associatedPharmacyLocation: null };
const healthCentreB = { id: 'health-centre-b', name: 'Health Centre B', associatedPharmacyLocation: null };

function mockConfig(restrictToLoginLocation: boolean) {
  mockUseConfig.mockReturnValue({
    locationBehavior: {
      locationColumn: { enabled: false },
      locationFilter: { enabled: true },
      restrictToVisitLocationDescendants: false,
      restrictToLoginLocation,
    },
    customTabs: [
      {
        title: 'Filtered tab',
        customPrescriptionsTableEndpoint: '/ws/fhir2/R4/Encounter?location=${location}',
      },
      { title: 'Unfiltered tab', customPrescriptionsTableEndpoint: '/ws/fhir2/R4/Encounter?status=active' },
    ],
    medicationRequestExpirationPeriodInDays: 90,
    refreshInterval: 10000,
  });
}

function mockLocations(result: { locations: Array<typeof healthCentreA>; isLoading: boolean; error?: Error }) {
  mockUseLocations.mockReturnValue(result as ReturnType<typeof useLocations>);
}

beforeEach(() => {
  mockUsePrescriptionsTable.mockReturnValue({
    prescriptionsTableRows: [],
    error: undefined,
    isLoading: false,
    totalOrders: 0,
  });
  mockUseSession.mockReturnValue({ sessionLocation: { uuid: 'health-centre-a' } } as any);
});

describe('PrescriptionTabLists with restrictToLoginLocation', () => {
  it('hides custom tabs whose endpoint cannot be limited to the login location', () => {
    mockConfig(true);
    mockLocations({ locations: [healthCentreA, healthCentreB], isLoading: false });

    render(<PrescriptionTabLists />);

    expect(screen.getByRole('tab', { name: 'Filtered tab' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Unfiltered tab' })).not.toBeInTheDocument();
  });

  it('keeps every custom tab when restrictToLoginLocation is off', () => {
    mockConfig(false);
    mockLocations({ locations: [healthCentreA, healthCentreB], isLoading: false });

    render(<PrescriptionTabLists />);

    expect(screen.getByRole('tab', { name: 'Filtered tab' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Unfiltered tab' })).toBeInTheDocument();
  });

  it('only requests the login location once the locations have loaded', async () => {
    const user = userEvent.setup();
    mockConfig(true);
    mockLocations({ locations: [healthCentreA, healthCentreB], isLoading: false });

    render(<PrescriptionTabLists />);
    await user.click(screen.getByRole('tab', { name: 'Active Prescriptions' }));

    const requests = mockUsePrescriptionsTable.mock.calls.filter(([loadData]) => loadData);
    expect(requests.length).toBeGreaterThan(0);
    requests.forEach(([, , , , , , locations]) => expect(locations).toEqual([healthCentreA]));
  });

  it('shows an error and requests no prescriptions when the locations fail to load', () => {
    mockConfig(true);
    mockLocations({ locations: [], isLoading: false, error: new Error('Internal Server Error') });

    render(<PrescriptionTabLists />);

    expect(mockShowSnackbar).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'error', title: 'Error loading locations' }),
    );
    expect(mockUsePrescriptionsTable.mock.calls.every(([loadData]) => loadData === false)).toBe(true);
  });

  it('does not run a patient search before the locations have loaded', async () => {
    const user = userEvent.setup();
    mockConfig(true);
    mockLocations({ locations: [], isLoading: true });

    render(<PrescriptionTabLists />);
    await user.type(screen.getAllByRole('searchbox')[0], 'John');
    await user.click(screen.getAllByRole('button', { name: 'Search' })[0]);

    expect(mockUsePrescriptionsTable).toHaveBeenCalledWith(
      false,
      undefined,
      'ACTIVE',
      expect.anything(),
      expect.anything(),
      'John',
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    expect(mockUsePrescriptionsTable.mock.calls.every(([loadData]) => loadData === false)).toBe(true);
  });
});
