import React from 'react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openmrsFetch, useConfig, usePatient, useSession } from '@openmrs/esm-framework';
import { type MedicationDispense, type MedicationRequestBundle } from '../types';
import { saveMedicationDispense } from '../medication-dispense/medication-dispense.resource';
import DispenseForm from './dispense-form.workspace';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockSaveMedicationDispense = vi.mocked(saveMedicationDispense);

vi.mock('../medication-dispense/medication-dispense.resource', () => ({
  saveMedicationDispense: vi.fn(),
}));

vi.mock('../medication-request/medication-request.resource', () => ({
  updateMedicationRequestFulfillerStatus: vi.fn().mockResolvedValue({}),
}));

// stands in for the "Medication Formulation" dropdown and the quantity input
vi.mock('./medication-dispense-review.component', () => ({
  default: ({ updateMedicationDispense }) => (
    <>
      <button
        onClick={() =>
          updateMedicationDispense({
            medicationReference: { reference: 'Medication/aspirin-325', display: 'Aspirin 325mg' },
          })
        }>
        Change formulation
      </button>
      <button onClick={() => updateMedicationDispense({ quantity: { value: 10, code: 'tablet' } })}>
        Change quantity
      </button>
    </>
  ),
}));

const inventory = {
  'aspirin-81': [{ stockItemUuid: 'item-81', stockBatchUuid: 'batch-81', batchNumber: 'A81' }],
  'aspirin-325': [{ stockItemUuid: 'item-325', stockBatchUuid: 'batch-325', batchNumber: 'A325' }],
};

const medicationDispense = {
  resourceType: 'MedicationDispense',
  medicationReference: { reference: 'Medication/aspirin-81', display: 'Aspirin 81mg' },
  authorizingPrescription: [{ reference: 'MedicationRequest/request-uuid' }],
  performer: [{ actor: { reference: 'Practitioner/prac-uuid' } }],
  quantity: { value: 30, code: 'tablet' },
  dosageInstruction: [
    {
      timing: { code: { coding: [{ code: 'daily' }] } },
      route: { coding: [{ code: 'oral' }] },
      doseAndRate: [{ doseQuantity: { value: 1, code: 'tablet' } }],
    },
  ],
  substitution: { wasSubstituted: false },
} as unknown as MedicationDispense;

const medicationRequestBundle = {
  request: { resourceType: 'MedicationRequest', id: 'request-uuid', status: 'active' },
  dispenses: [],
} as unknown as MedicationRequestBundle;

function renderForm() {
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <DispenseForm
        workspaceProps={{
          patientUuid: 'patient-uuid',
          encounterUuid: 'encounter-uuid',
          medicationDispense: { ...medicationDispense },
          medicationRequestBundle,
          mode: 'enter',
          quantityRemaining: null,
          quantityDispensed: null,
        }}
        launchChildWorkspace={vi.fn()}
        closeWorkspace={vi.fn()}
        windowProps={{}}
        groupProps={{}}
        workspaceName="dispense-workspace"
        windowName="dispense-window"
        isRootWorkspace
        showActionMenu
      />
    </SWRConfig>,
  );
}

// each drug has exactly one batch
async function selectBatch(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('combobox', { name: /stock dispense/i }));
  await user.click(await screen.findByRole('option'));
}

const dispenseButton = () => screen.getByRole('button', { name: /dispense prescription/i });

describe('DispenseForm - Stock of the dispensed drug', () => {
  beforeEach(() => {
    mockSaveMedicationDispense.mockResolvedValue({ ok: true, status: 201, data: { status: 'completed' } } as any);
    vi.mocked(useSession).mockReturnValue({ sessionLocation: { uuid: 'pharmacy-uuid' } } as any);
    vi.mocked(usePatient).mockReturnValue({ patient: null, isLoading: false } as any);
    vi.mocked(useConfig).mockReturnValue({
      dispenseBehavior: { allowModifyingPrescription: true, restrictTotalQuantityDispensed: false },
      enableStockDispense: true,
      validateBatch: false,
    });
    mockOpenmrsFetch.mockImplementation((url: string) => {
      const drugUuid = new URLSearchParams(url.split('?')[1]).get('drugUuid');
      const results = (inventory[drugUuid] ?? []).map((item) => ({
        ...item,
        locationUuid: 'pharmacy-uuid',
        quantity: 500,
        quantityUoM: 'Tablet',
        quantityUoMUuid: 'tablet-uuid',
        expiration: '2030-01-01T00:00:00.000+0000',
      }));
      return Promise.resolve({ data: { results } }) as any;
    });
  });

  const sentDispenseItems = () => {
    const call = mockOpenmrsFetch.mock.calls.find(([url]) => url.endsWith('/stockmanagement/dispenserequest'));
    return call ? JSON.parse(call[1].body as string).dispenseItems : null;
  };

  test('deducts the stock of the selected formulation, not of the ordered one', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Change formulation' }));
    await selectBatch(user);
    await user.click(dispenseButton());

    await waitFor(() =>
      expect(sentDispenseItems()).toEqual([
        expect.objectContaining({ stockItem: 'item-325', stockBatch: 'batch-325', quantity: 30 }),
      ]),
    );
  });

  test('requires a new batch when the formulation changes after a batch was selected', async () => {
    const user = userEvent.setup();
    renderForm();

    await selectBatch(user);
    expect(dispenseButton()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Change formulation' }));
    expect(dispenseButton()).toBeDisabled();
    expect(await screen.findByRole('combobox', { name: /stock dispense/i })).toHaveValue('');

    await selectBatch(user);
    expect(dispenseButton()).toBeEnabled();
  });

  test('keeps the selected batch when only the quantity changes', async () => {
    const user = userEvent.setup();
    renderForm();

    await selectBatch(user);
    await user.click(screen.getByRole('button', { name: 'Change quantity' }));
    await user.click(dispenseButton());

    await waitFor(() =>
      expect(sentDispenseItems()).toEqual([
        expect.objectContaining({ stockItem: 'item-81', stockBatch: 'batch-81', quantity: 10 }),
      ]),
    );
  });
});
