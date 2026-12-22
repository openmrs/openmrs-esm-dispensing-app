import React from 'react';
import { vi, describe, expect, test, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { showModal, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import {
  updateMedicationRequestFulfillerStatus,
  updateOrderFulfillerDetails,
  usePrescriptionDetails,
} from '../medication-request/medication-request.resource';
import { deleteMedicationDispense } from '../medication-dispense/medication-dispense.resource';
import {
  type MedicationDispense,
  MedicationDispenseStatus,
  type MedicationRequest,
  type MedicationRequestBundle,
  MedicationRequestFulfillerStatus,
  MedicationRequestStatus,
} from '../types';
import { OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS } from '../constants';
import HistoryAndComments from './history-and-comments.component';

vi.mock('../medication-request/medication-request.resource', () => ({
  usePrescriptionDetails: vi.fn(),
  updateMedicationRequestFulfillerStatus: vi.fn(),
  updateOrderFulfillerDetails: vi.fn(),
}));
vi.mock('../medication-dispense/medication-dispense.resource', () => ({
  deleteMedicationDispense: vi.fn(),
}));
vi.mock('../components/medication-event.component', () => ({
  default: ({ children }) => <div>{children}</div>,
}));

const mockUseConfig = vi.mocked(useConfig);
const mockUsePrescriptionDetails = vi.mocked(usePrescriptionDetails);
const mockShowModal = vi.mocked(showModal);
const mockDelete = vi.mocked(deleteMedicationDispense);
const mockUpdateStatus = vi.mocked(updateMedicationRequestFulfillerStatus);
const mockUpdateDetails = vi.mocked(updateOrderFulfillerDetails);

const request = (fulfillerStatus: MedicationRequestFulfillerStatus): MedicationRequest =>
  ({
    id: 'order-1',
    resourceType: 'MedicationRequest',
    status: MedicationRequestStatus.active,
    requester: { display: 'Dr Test' },
    dispenseRequest: { quantity: { value: 10, unit: 'Tablet', code: 'tablet' } },
    extension: [{ url: OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS, valueCode: fulfillerStatus }],
  }) as unknown as MedicationRequest;

const dispense = (id: string, status: MedicationDispenseStatus): MedicationDispense =>
  ({
    id,
    resourceType: 'MedicationDispense',
    status,
    whenHandedOver: '2026-12-21T10:00:00Z',
    authorizingPrescription: [{ reference: 'MedicationRequest/order-1', type: 'MedicationRequest' }],
    quantity: { value: 10, unit: 'Tablet', code: 'tablet' },
    performer: [{ actor: { display: 'Pharmacist', reference: 'Practitioner/p1' } }],
  }) as unknown as MedicationDispense;

function renderWith(bundle: MedicationRequestBundle, requirePickBeforeDispense: boolean) {
  mockUseConfig.mockReturnValue({
    refreshInterval: 0,
    dispenseBehavior: { requirePickBeforeDispense, restrictTotalQuantityDispensed: false },
  });
  mockUsePrescriptionDetails.mockReturnValue({
    medicationRequestBundles: [bundle],
    prescriptionDate: new Date('2026-12-21T09:00:00Z'),
    error: null,
    isLoading: false,
  } as any);
  render(<HistoryAndComments encounterUuid="encounter-1" patientUuid="patient-1" />);
}

async function deleteTheRecord() {
  const user = userEvent.setup();
  // the record's overflow menu
  await user.click(screen.getByRole('button', { name: /options/i }));
  await user.click(await screen.findByText('Delete'));
  // confirm in the modal
  (mockShowModal.mock.calls[0][1] as { onDelete: () => void }).onDelete();
}

describe('History and comments: deleting a dispense record', () => {
  beforeEach(() => {
    vi.mocked(useSession).mockReturnValue({ user: { uuid: 'u1' } } as any);
    vi.mocked(userHasAccess).mockReturnValue(true);
    mockShowModal.mockReturnValue(vi.fn());
    mockDelete.mockResolvedValue({ ok: true } as any);
    mockUpdateStatus.mockResolvedValue({ ok: true } as any);
    mockUpdateDetails.mockResolvedValue({ ok: true } as any);
  });

  test('deleting the decline clears the status (back to Ordered) and then the old reason', async () => {
    const declined = dispense('declined-1', MedicationDispenseStatus.declined);
    renderWith({ request: request(MedicationRequestFulfillerStatus.declined), dispenses: [declined] }, true);
    await deleteTheRecord();

    await waitFor(() => expect(mockUpdateDetails).toHaveBeenCalledWith('order-1', null, ''));
    expect(mockDelete).toHaveBeenCalledWith('declined-1');
    expect(mockUpdateStatus).toHaveBeenCalledWith('order-1', null);
    expect(mockUpdateStatus.mock.invocationCallOrder[0]).toBeLessThan(mockUpdateDetails.mock.invocationCallOrder[0]);
  });

  test('with picking first, deleting the last dispense goes back to Picked and keeps the comment', async () => {
    const completed = dispense('completed-1', MedicationDispenseStatus.completed);
    renderWith({ request: request(MedicationRequestFulfillerStatus.completed), dispenses: [completed] }, true);
    await deleteTheRecord();

    await waitFor(() =>
      expect(mockUpdateStatus).toHaveBeenCalledWith('order-1', MedicationRequestFulfillerStatus.in_progress),
    );
    expect(mockUpdateDetails).not.toHaveBeenCalled();
  });

  test('without picking first, deleting the last dispense still clears the status as before', async () => {
    const completed = dispense('completed-1', MedicationDispenseStatus.completed);
    renderWith({ request: request(MedicationRequestFulfillerStatus.completed), dispenses: [completed] }, false);
    await deleteTheRecord();

    await waitFor(() => expect(mockUpdateStatus).toHaveBeenCalledWith('order-1', null));
    expect(mockUpdateDetails).not.toHaveBeenCalled();
  });
});
