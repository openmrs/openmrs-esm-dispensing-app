import React from 'react';
import type * as ReactI18next from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig, useFhirFetchAll } from '@openmrs/esm-framework';
import { saveMedicationDispense, useProviders } from '../medication-dispense/medication-dispense.resource';
import type * as MedicationDispenseResource from '../medication-dispense/medication-dispense.resource';
import { MedicationDispenseStatus } from '../types';
import OnPrescriptionFilledModal from './on-prescription-filled.modal';

// Trans cannot render interpolated values without an i18next instance
vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactI18next>()),
  Trans: () => null,
}));

vi.mock('../medication-dispense/medication-dispense.resource', async (importOriginal) => ({
  ...(await importOriginal<typeof MedicationDispenseResource>()),
  saveMedicationDispense: vi.fn(),
  useProviders: vi.fn(),
}));

const mockSaveMedicationDispense = vi.mocked(saveMedicationDispense);
const mockUseFhirFetchAll = vi.mocked(useFhirFetchAll);

const encounter = { resourceType: 'Encounter', id: 'encounter-uuid', period: { start: '2026-12-20T08:00:00Z' } };
const medicationRequests = Array.from({ length: 12 }, (_, index) => ({
  resourceType: 'MedicationRequest',
  id: `request-${index + 1}`,
  status: 'active',
  medicationReference: { reference: `Medication/drug-${index + 1}`, display: `Drug ${index + 1}` },
  dosageInstruction: [{ text: 'Take with food' }],
  dispenseRequest: { numberOfRepeatsAllowed: 1, quantity: { value: 5, unit: 'Tablet' } },
}));

function renderModal() {
  const close = vi.fn();
  render(<OnPrescriptionFilledModal patient={{ id: 'patient-uuid' }} encounterUuid="encounter-uuid" close={close} />);
  return { close, dispenseButton: screen.getByRole('button', { name: 'Dispense all prescriptions' }) };
}

describe('OnPrescriptionFilledModal', () => {
  beforeEach(() => {
    vi.mocked(useConfig).mockReturnValue({ dispenserProviderRoles: [] });
    vi.mocked(useProviders).mockReturnValue([]);
    mockSaveMedicationDispense.mockResolvedValue({ ok: true } as any);
  });

  it('dispenses every medication of the prescription', async () => {
    const user = userEvent.setup();
    mockUseFhirFetchAll.mockReturnValue({ data: [...medicationRequests, encounter] } as any);
    const { close, dispenseButton } = renderModal();

    expect(screen.getAllByText(/^Drug \d+$/)).toHaveLength(12);
    await user.click(dispenseButton);

    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(mockSaveMedicationDispense.mock.calls.map(([dispense]) => dispense.medicationReference.display)).toEqual(
      medicationRequests.map((request) => request.medicationReference.display),
    );
    expect(mockSaveMedicationDispense).toHaveBeenLastCalledWith(expect.anything(), MedicationDispenseStatus.completed);
  });

  it('shows the error and dispenses nothing when a page of the prescription cannot be loaded', () => {
    mockUseFhirFetchAll.mockReturnValue({
      data: medicationRequests.slice(0, 10),
      hasMore: true,
      error: new Error('500'),
    } as any);
    const { dispenseButton } = renderModal();

    expect(screen.getByText('Error State')).toBeInTheDocument();
    expect(screen.queryByText('Drug 1')).not.toBeInTheDocument();
    expect(dispenseButton).toBeDisabled();
  });
});
