import React from 'react';
import { vi, describe, expect, test, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig, usePatient } from '@openmrs/esm-framework';
import { saveMedicationDispense, useReasonForCloseValueSet } from '../medication-dispense/medication-dispense.resource';
import { updateOrderFulfillerDetails } from '../medication-request/medication-request.resource';
import {
  type MedicationDispense,
  MedicationDispenseStatus,
  type MedicationRequest,
  type MedicationRequestBundle,
  MedicationRequestFulfillerStatus,
  MedicationRequestStatus,
} from '../types';
import { OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS } from '../constants';
import CloseDispenseForm from './close-dispense-form.workspace';

vi.mock('../medication-dispense/medication-dispense.resource', () => ({
  saveMedicationDispense: vi.fn(),
  useReasonForCloseValueSet: vi.fn(),
}));
vi.mock('../medication-request/medication-request.resource', () => ({
  updateOrderFulfillerDetails: vi.fn(),
}));

const mockSave = vi.mocked(saveMedicationDispense);
const mockUpdateDetails = vi.mocked(updateOrderFulfillerDetails);

const workspaceProps = {
  launchChildWorkspace: vi.fn(),
  windowProps: {},
  groupProps: {},
  workspaceName: 'close-dispense-workspace',
  windowName: 'close-dispense-window',
  isRootWorkspace: true,
  promptBeforeClosing: vi.fn(),
  setTitle: vi.fn(),
  showActionMenu: true,
};

const request = (fulfillerStatus: MedicationRequestFulfillerStatus): MedicationRequest =>
  ({
    id: 'order-1',
    resourceType: 'MedicationRequest',
    status: MedicationRequestStatus.active,
    extension: [{ url: OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS, valueCode: fulfillerStatus }],
  }) as unknown as MedicationRequest;

const decline = (id: string | undefined, whenHandedOver: string): MedicationDispense =>
  ({
    id,
    resourceType: 'MedicationDispense',
    status: MedicationDispenseStatus.declined,
    whenHandedOver,
    authorizingPrescription: [{ reference: 'MedicationRequest/order-1', type: 'MedicationRequest' }],
    statusReasonCodeableConcept: { coding: [{ code: 'r2' }], text: 'Medications unavailable' },
  }) as unknown as MedicationDispense;

function renderForm(
  medicationDispense: MedicationDispense,
  mode: 'enter' | 'edit',
  medicationRequestBundle?: MedicationRequestBundle,
) {
  render(
    <CloseDispenseForm
      {...(workspaceProps as any)}
      closeWorkspace={vi.fn()}
      workspaceProps={{ medicationDispense, medicationRequestBundle, mode, encounterUuid: 'encounter-1' }}
    />,
  );
}

async function chooseReason(reason: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: reason }));
  return user;
}

describe('Decline form: the reason kept on the order', () => {
  beforeEach(() => {
    // jsdom has no scrollIntoView; newer Carbon ComboBoxes call it on the highlighted item
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(useConfig).mockReturnValue({ valueSets: { reasonForClose: { uuid: 'reasons' } } });
    vi.mocked(usePatient).mockReturnValue({ patient: null, isLoading: false } as any);
    vi.mocked(useReasonForCloseValueSet).mockReturnValue({
      reasonForCloseValueSet: {
        compose: {
          include: [
            {
              concept: [
                { code: 'r1', display: 'Allergy' },
                { code: 'r2', display: 'Medications unavailable' },
              ],
            },
          ],
        },
      },
    } as any);
    mockSave.mockResolvedValue({ ok: true } as any);
    mockUpdateDetails.mockResolvedValue({ ok: true } as any);
  });

  test('editing the decline that closed the prescription puts the new reason on the order', async () => {
    const current = decline('decline-1', '2026-12-21T10:00:00Z');
    renderForm(current, 'edit', { request: request(MedicationRequestFulfillerStatus.declined), dispenses: [current] });
    const user = await chooseReason('Allergy');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() =>
      expect(mockUpdateDetails).toHaveBeenCalledWith('order-1', MedicationRequestFulfillerStatus.declined, 'Allergy'),
    );
  });

  test('editing an older decline leaves the order alone', async () => {
    const older = decline('decline-old', '2026-12-19T10:00:00Z');
    const newer = decline('decline-new', '2026-12-21T10:00:00Z');
    renderForm(older, 'edit', {
      request: request(MedicationRequestFulfillerStatus.declined),
      dispenses: [newer, older],
    });
    const user = await chooseReason('Allergy');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(mockUpdateDetails).not.toHaveBeenCalled();
  });

  test('a new decline closes the prescription with its reason, as before', async () => {
    renderForm(decline(undefined, '2026-12-21T10:00:00Z'), 'enter');
    const user = await chooseReason('Allergy');
    await user.click(screen.getByRole('button', { name: /^decline$/i }));

    await waitFor(() =>
      expect(mockUpdateDetails).toHaveBeenCalledWith('order-1', MedicationRequestFulfillerStatus.declined, 'Allergy'),
    );
  });
});
