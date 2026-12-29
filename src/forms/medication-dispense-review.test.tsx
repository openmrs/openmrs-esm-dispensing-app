import React, { useState } from 'react';
import { vi, describe, test, beforeEach, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { type MedicationDispense, MedicationDispenseStatus } from '../types';
import MedicationDispenseReview from './medication-dispense-review.component';
import { useProviders } from '../medication-dispense/medication-dispense.resource';
import type * as MedicationDispenseResource from '../medication-dispense/medication-dispense.resource';
import { useMedicationFormulations } from '../medication/medication.resource';
import type * as MedicationResource from '../medication/medication.resource';
import { OPENMRS_FHIR_EXT_MEDICINE } from '../constants';

vi.mock('../medication/medication.resource', async (importOriginal) => {
  const actual = await importOriginal<typeof MedicationResource>();
  return {
    ...actual,
    useMedicationFormulations: vi.fn().mockReturnValue({}),
  };
});

vi.mock('../medication-dispense/medication-dispense.resource', async (importOriginal) => {
  const actual = await importOriginal<typeof MedicationDispenseResource>();
  return {
    ...actual,
    useProviders: vi.fn(),
  };
});

const mockUseConfig = vi.mocked(useConfig);
const mockUseProviders = vi.mocked(useProviders);
const mockUseSession = vi.mocked(useSession);
const mockUserHasAccess = vi.mocked(userHasAccess);
const mockUseMedicationFormulations = vi.mocked(useMedicationFormulations);

const formulation = (id: string, drugName: string) =>
  ({
    resourceType: 'Medication',
    id,
    extension: [
      {
        url: OPENMRS_FHIR_EXT_MEDICINE,
        extension: [{ url: OPENMRS_FHIR_EXT_MEDICINE + '#drugName', valueString: drugName }],
      },
    ],
  }) as any;

beforeEach(() => {
  mockUseConfig.mockReturnValue({
    dispenseBehavior: {
      allowModifyingPrescription: false,
      restrictTotalQuantityDispensed: false,
    },
    valueSets: {
      substitutionType: { uuid: '123' },
      substitutionReason: { uuid: 'abc' },
    },
  });
  mockUseProviders.mockReturnValue([]);
  mockUseSession.mockReturnValue({
    user: { uuid: 'user-uuid-123' },
    currentProvider: {
      uuid: 'user-uuid-123',
      identifier: 'user-identifier-123',
    },
  } as any);
  mockUserHasAccess.mockReturnValue(true);
});

const medicationDispense: MedicationDispense = {
  resourceType: 'MedicationDispense',
  id: 'ff2fa24c-b0d4-457c-bbdf-7d6512b8b746',
  type: {
    coding: [
      {
        code: '123',
      },
    ],
  },
  meta: {
    lastUpdated: '2023-01-10T10:52:36.000-05:00',
  },
  status: MedicationDispenseStatus.completed,
  medicationReference: {
    reference: 'Medication/78f96684-dfbe-11e9-8a34-2a2ae2dbcce4',
    type: 'Medication',
    display: 'Lamivudine (3TC), Oral solution, 10mg/mL, 240mL bottle',
  },
  subject: {
    reference: 'Patient/b36dbb26-8309-4d51-80ed-07bbb63ab928',
    type: 'Patient',
    display: 'Test, Fiona (ZL EMR ID: Y480K4)',
  },
  performer: [
    {
      actor: {
        reference: 'Practitioner/6558dfef-bfe1-488e-b048-ed286aded924',
        type: 'Practitioner',
        identifier: {
          value: 'LADAL',
        },
        display: 'Dylan, Bob (Identifier: LADAL)',
      },
    },
  ],
  location: {
    reference: 'Location/47521fa1-ac7f-4fdb-b167-a86fe223a3d9',
    type: 'Location',
    display: 'Klinik MNT',
  },
  authorizingPrescription: [
    {
      reference: 'MedicationRequest/9e416e5f-a435-433c-99d3-8b2fd1e8a421',
      type: 'MedicationRequest',
    },
  ],
  quantity: {
    value: 30.0,
    unit: 'Tablet',
    system: 'http://snomed.info/sct',
    code: '385055001',
  },
  whenPrepared: '2023-01-10T10:52:22-05:00',
  whenHandedOver: '2023-01-10T10:52:22-05:00',
  dosageInstruction: [
    {
      timing: {
        code: {
          coding: [
            {
              code: '023bee9c-2dbb-483c-8401-46f0ccf6b333',
              display: 'ON (night)',
            },
          ],
          text: 'ON (night)',
        },
      },
      asNeededBoolean: false,
      route: {
        coding: [
          {
            code: '46aaaca8-1f21-410a-aac9-67bfcc1fd577',
            display: 'Oral',
          },
          {
            system: 'https://openconceptlab.org/orgs/CIEL/sources/CIEL',
            code: '160240',
            display: 'Oral',
          },
          {
            system: 'http://snomed.info/sct',
            code: '26643006',
            display: 'Oral',
          },
        ],
        text: 'Oral',
      },
      doseAndRate: [
        {
          doseQuantity: {
            value: 1.0,
            unit: 'Tablet',
            system: 'http://snomed.info/sct',
            code: '385055001',
          },
        },
      ],
    },
  ],
  substitution: {
    wasSubstituted: false,
  },
};

const StatefulReview = () => {
  const [dispense, setDispense] = useState<MedicationDispense>(medicationDispense);
  return (
    <MedicationDispenseReview
      medicationDispense={dispense}
      updateMedicationDispense={(updates) => setDispense((current) => ({ ...current, ...updates }))}
      isFreeTextDosage={false}
      setIsFreeTextDosage={() => {}}
      quantityRemaining={90}
      quantityDispensed={0}
    />
  );
};

describe('Medication Dispense Review Component tests', () => {
  test('component should render medication dispense review', () => {
    const mockUpdate = vi.fn();
    render(
      <MedicationDispenseReview
        medicationDispense={medicationDispense}
        updateMedicationDispense={mockUpdate}
        isFreeTextDosage={false}
        setIsFreeTextDosage={() => {}}
        quantityRemaining={30}
        quantityDispensed={30}
      />,
    );

    // TODO test expected views and various interactions
  });

  describe('with restrictTotalQuantityDispensed enabled', () => {
    beforeEach(() => {
      mockUseConfig.mockReturnValue({
        dispenseBehavior: {
          allowModifyingPrescription: true,
          restrictTotalQuantityDispensed: true,
        },
        completeOrderWithThisDispense: true,
        valueSets: {
          substitutionType: { uuid: '123' },
          substitutionReason: { uuid: 'abc' },
        },
      });
      mockUseSession.mockReturnValue({
        user: { uuid: 'user-uuid-123' },
        currentProvider: {
          uuid: 'user-uuid-123',
          identifier: 'user-identifier-123',
        },
      } as any);
      mockUserHasAccess.mockReturnValue(true);
    });

    const renderReview = (props: {
      quantityRemaining: number | null;
      countsTowardQuantityOrdered?: boolean;
      prescriptionNamesFormulation?: boolean;
      hasOtherDispensesNotCounted?: boolean;
      dispense?: MedicationDispense;
    }) =>
      render(
        <MedicationDispenseReview
          medicationDispense={props.dispense ?? medicationDispense}
          updateMedicationDispense={vi.fn()}
          isFreeTextDosage={false}
          setIsFreeTextDosage={() => {}}
          quantityRemaining={props.quantityRemaining}
          quantityDispensed={0}
          countsTowardQuantityOrdered={props.countsTowardQuantityOrdered}
          prescriptionNamesFormulation={props.prescriptionNamesFormulation}
          hasOtherDispensesNotCounted={props.hasOtherDispensesNotCounted}
        />,
      );

    test('shows the quantity remaining for the prescribed formulation', () => {
      renderReview({ quantityRemaining: 40 });
      expect(screen.getByText(/quantity remaining to dispense: 40/i)).toBeInTheDocument();
      expect(screen.queryByText(/cannot exceed the quantity remaining/i)).not.toBeInTheDocument();
    });

    test('explains the error when the quantity is more than the quantity remaining', () => {
      renderReview({ quantityRemaining: 20 });
      // the test translation mock doesn't interpolate, so only the fixed text is checked
      expect(screen.getByText(/cannot exceed the quantity remaining to dispense/i)).toBeInTheDocument();
    });

    test('shows a notice and no limit when a different formulation or unit is dispensed', () => {
      renderReview({ quantityRemaining: 20, countsTowardQuantityOrdered: false });
      expect(screen.getByText(/quantity not checked/i)).toBeInTheDocument();
      expect(screen.getByText(/different formulation or unit than was prescribed/i)).toBeInTheDocument();
      expect(screen.queryByText(/quantity remaining to dispense/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/cannot exceed the quantity remaining/i)).not.toBeInTheDocument();
    });

    test('mentions the complete order checkbox for a new dispense only', () => {
      const { unmount } = renderReview({
        quantityRemaining: 20,
        countsTowardQuantityOrdered: false,
        dispense: { ...medicationDispense, id: undefined },
      });
      expect(screen.getByText(/tick 'complete order with this dispense'/i)).toBeInTheDocument();
      unmount();

      renderReview({ quantityRemaining: 20, countsTowardQuantityOrdered: false });
      expect(screen.queryByText(/tick 'complete order with this dispense'/i)).not.toBeInTheDocument();
    });

    test('shows a notice when the prescription does not specify a formulation', () => {
      renderReview({ quantityRemaining: 20, countsTowardQuantityOrdered: false, prescriptionNamesFormulation: false });
      expect(screen.getByText(/this prescription doesn't specify a formulation/i)).toBeInTheDocument();
    });

    test('does not limit the quantity when no quantity was ordered', () => {
      renderReview({ quantityRemaining: null });
      expect(screen.queryByText(/cannot exceed the quantity remaining/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/quantity remaining to dispense/i)).not.toBeInTheDocument();
      expect(screen.getByRole('spinbutton', { name: /quantity/i })).not.toHaveAttribute('max');
    });

    test('shows no notice for a different formulation when no quantity was ordered', () => {
      renderReview({
        quantityRemaining: null,
        countsTowardQuantityOrdered: false,
        dispense: { ...medicationDispense, id: undefined },
      });
      expect(screen.queryByText(/quantity not checked/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/tick 'complete order with this dispense'/i)).not.toBeInTheDocument();
    });

    test('shows an info button with the not tracked message when earlier dispenses are not counted', async () => {
      const user = userEvent.setup();
      renderReview({ quantityRemaining: 40, hasOtherDispensesNotCounted: true });
      expect(screen.getByText(/quantity remaining to dispense: 40/i)).toBeInTheDocument();

      const infoButton = screen.getByRole('button', { name: /quantity not tracked/i });
      expect(infoButton).toHaveAttribute('aria-expanded', 'false');
      await user.click(infoButton);
      expect(infoButton).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText(/those dispenses are not included in the quantity remaining/i)).toBeInTheDocument();
    });

    test('shows no info button when all earlier dispenses are counted', () => {
      renderReview({ quantityRemaining: 40 });
      expect(screen.queryByRole('button', { name: /quantity not tracked/i })).not.toBeInTheDocument();
    });

    test('shows no info button when this dispense is a different formulation', () => {
      renderReview({ quantityRemaining: 40, countsTowardQuantityOrdered: false, hasOtherDispensesNotCounted: true });
      expect(screen.getByText(/quantity not checked/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /quantity not tracked/i })).not.toBeInTheDocument();
    });
  });

  test('clearing the quantity and typing a new one does not keep a leading zero', async () => {
    const user = userEvent.setup();
    render(<StatefulReview />);

    const quantityInput = screen.getByRole('spinbutton', { name: /quantity/i });
    await user.clear(quantityInput);
    expect(quantityInput).toHaveValue(null);
    expect(screen.getByText('Required')).toBeInTheDocument();

    await user.type(quantityInput, '90');
    expect(quantityInput).toHaveValue(90);
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
  });
  test('clearing the dose and typing a new one does not keep a leading zero', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      dispenseBehavior: { allowModifyingPrescription: true, restrictTotalQuantityDispensed: false },
      valueSets: { substitutionType: { uuid: '123' }, substitutionReason: { uuid: 'abc' } },
    });
    render(<StatefulReview />);

    const doseInput = screen.getByRole('spinbutton', { name: /dose/i });
    await user.clear(doseInput);
    expect(doseInput).toHaveValue(null);
    expect(screen.getByText('Required')).toBeInTheDocument();

    await user.type(doseInput, '2');
    expect(doseInput).toHaveValue(2);
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
  });
  test('a negative dose shows that it must be greater than 0', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      dispenseBehavior: { allowModifyingPrescription: true, restrictTotalQuantityDispensed: false },
      valueSets: { substitutionType: { uuid: '123' }, substitutionReason: { uuid: 'abc' } },
    });
    render(<StatefulReview />);

    const doseInput = screen.getByRole('spinbutton', { name: /dose/i });
    await user.clear(doseInput);
    await user.type(doseInput, '-1');
    expect(screen.getByText('Must be greater than 0')).toBeInTheDocument();
    expect(screen.queryByText('Required')).not.toBeInTheDocument();
  });
  test('a zero quantity shows that it must be greater than 0', async () => {
    const user = userEvent.setup();
    render(<StatefulReview />);

    const quantityInput = screen.getByRole('spinbutton', { name: /quantity/i });
    await user.clear(quantityInput);
    await user.type(quantityInput, '0');
    expect(screen.getByText('Must be greater than 0')).toBeInTheDocument();
  });
  test('changing the formulation leaves quantity and dose empty, not 0', async () => {
    const user = userEvent.setup();
    mockUseConfig.mockReturnValue({
      dispenseBehavior: { allowModifyingPrescription: true, restrictTotalQuantityDispensed: false },
      valueSets: { substitutionType: { uuid: '123' }, substitutionReason: { uuid: 'abc' } },
    });
    mockUseMedicationFormulations.mockReturnValue({
      medicationFormulations: [
        formulation('78f96684-dfbe-11e9-8a34-2a2ae2dbcce4', 'Lamivudine 10mg/mL'),
        formulation('other-formulation-uuid', 'Lamivudine 150mg tablet'),
      ],
    });
    render(<StatefulReview />);

    await user.click(screen.getByRole('button', { name: /edit formulation/i }));
    await user.click(screen.getByRole('combobox', { name: /medication formulation/i }));
    await user.click(screen.getByRole('option', { name: 'Lamivudine 150mg tablet' }));

    expect(screen.getByRole('spinbutton', { name: /quantity/i })).toHaveValue(null);
    expect(screen.getByRole('spinbutton', { name: /dose/i })).toHaveValue(null);
  });
});
