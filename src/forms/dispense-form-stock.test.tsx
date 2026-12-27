import React from 'react';
import { SWRConfig, type Cache } from 'swr';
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

// stands in for the fields that change the dispense
vi.mock('./medication-dispense-review.component', () => ({
  default: ({ medicationDispense, updateMedicationDispense }) => (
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
      <button
        onClick={() =>
          updateMedicationDispense({ dosageInstruction: [{ ...medicationDispense.dosageInstruction[0], ...days(90) }] })
        }>
        Change duration
      </button>
    </>
  ),
}));

function days(duration: number) {
  return { timing: { code: { coding: [{ code: 'daily' }] }, repeat: { duration, durationUnit: 'd' } } };
}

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
      ...days(30),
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

function renderForm(cache: Cache = new Map()) {
  return render(
    <SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>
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

function stockOf(url: string, expiration = '2030-01-01T00:00:00.000+0000') {
  const drugUuid = new URLSearchParams(url.split('?')[1]).get('drugUuid');
  const results = (inventory[drugUuid] ?? []).map((item) => ({
    ...item,
    locationUuid: 'pharmacy-uuid',
    quantity: 500,
    quantityUoM: 'Tablet',
    quantityUoMUuid: 'tablet-uuid',
    expiration,
  }));
  return { data: { results } };
}

const dispenseButton = () => screen.getByRole('button', { name: /dispense prescription/i });

const config = {
  dispenseBehavior: { allowModifyingPrescription: true, restrictTotalQuantityDispensed: false },
  enableStockDispense: true,
  validateBatch: false,
};

describe('DispenseForm - Stock of the dispensed drug', () => {
  beforeEach(() => {
    mockSaveMedicationDispense.mockResolvedValue({ ok: true, status: 201, data: { status: 'completed' } } as any);
    vi.mocked(useSession).mockReturnValue({ sessionLocation: { uuid: 'pharmacy-uuid' } } as any);
    vi.mocked(usePatient).mockReturnValue({ patient: null, isLoading: false } as any);
    vi.mocked(useConfig).mockReturnValue(config);
    mockOpenmrsFetch.mockImplementation(((url: string) => Promise.resolve(stockOf(url))) as any);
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

  test('requires another batch when the selected one expires before the end of the treatment', async () => {
    const user = userEvent.setup();
    vi.mocked(useConfig).mockReturnValue({ ...config, validateBatch: true });
    const inSixtyDays = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    mockOpenmrsFetch.mockImplementation(((url: string) => Promise.resolve(stockOf(url, inSixtyDays))) as any);
    renderForm();

    await selectBatch(user);
    expect(dispenseButton()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Change duration' }));
    expect(dispenseButton()).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /stock dispense/i })).toHaveValue('');
  });

  test('requires another batch when the refreshed list no longer has the selected one', async () => {
    const user = userEvent.setup();
    const cache: Cache = new Map();
    const { unmount } = renderForm(cache);
    await screen.findByRole('combobox', { name: /stock dispense/i });
    unmount();

    // the form shows the cached list until the server has answered
    let answer: (value: unknown) => void;
    mockOpenmrsFetch.mockImplementation((() => new Promise((resolve) => (answer = resolve))) as any);
    renderForm(cache);
    await selectBatch(user);
    expect(dispenseButton()).toBeEnabled();

    answer({ data: { results: [] } });
    await waitFor(() => expect(dispenseButton()).toBeDisabled());
    expect(screen.getByRole('combobox', { name: /stock dispense/i })).toHaveValue('');
  });

  test('disables the button when the selected batch is cleared', async () => {
    const user = userEvent.setup();
    renderForm();

    await selectBatch(user);
    expect(dispenseButton()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /clear selected item/i }));
    expect(dispenseButton()).toBeDisabled();
    expect(screen.getByRole('combobox', { name: /stock dispense/i })).toHaveValue('');
  });
});
