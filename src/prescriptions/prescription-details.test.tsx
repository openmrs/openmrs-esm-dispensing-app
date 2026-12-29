import React from 'react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useConfig } from '@openmrs/esm-framework';
import { usePrescriptionDetails, usePatientAllergies } from '../medication-request/medication-request.resource';
import { useStaleEncounterUuids } from '../utils';
import type * as Utils from '../utils';
import {
  type MedicationDispense,
  MedicationDispenseStatus,
  type MedicationRequest,
  type MedicationRequestBundle,
  MedicationRequestStatus,
} from '../types';
import PrescriptionDetails from './prescription-details.component';

vi.mock('../medication-request/medication-request.resource');
vi.mock('../components/action-buttons.component', () => ({ default: () => <div>Action buttons</div> }));
vi.mock('./prescription-actions.component', () => ({ default: () => <div>Prescription actions</div> }));
vi.mock('../utils', async (importOriginal) => {
  const actual = await importOriginal<typeof Utils>();
  return {
    ...actual,
    useStaleEncounterUuids: vi.fn(),
  };
});

const mockUseConfig = vi.mocked(useConfig);
const mockUsePrescriptionDetails = vi.mocked(usePrescriptionDetails);
const mockUsePatientAllergies = vi.mocked(usePatientAllergies);
const mockUseStaleEncounterUuids = vi.mocked(useStaleEncounterUuids);

const mockEncounterUuid = 'test-encounter-uuid';
const mockPatientUuid = 'test-patient-uuid';

describe('PrescriptionDetails', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({
      refreshInterval: 10000,
      medicationRequestExpirationPeriodInDays: 90,
      dispenseBehavior: {
        allowModifyingPrescription: false,
        restrictTotalQuantityDispensed: false,
      },
    });
    mockUseStaleEncounterUuids.mockReturnValue({
      staleEncounterUuids: [],
    });
  });

  describe('Allergies Display', () => {
    it('does not show allergies content while loading', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: undefined,
        error: undefined,
        isLoading: true,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      // While loading allergies, should not show allergy details or no allergies message
      expect(screen.queryByText(/no allergy details found/i)).not.toBeInTheDocument();
    });

    it('shows error message when fetching allergies fails', () => {
      const errorMessage = 'Network error';
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: undefined,
        error: new Error(errorMessage),
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/error loading allergies/i)).toBeInTheDocument();
    });

    it('shows no allergies message when patient has no allergies', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: 0,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/no allergy details found/i)).toBeInTheDocument();
    });

    it('displays allergy count and names', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [
          {
            id: 'allergy-1',
            code: {
              text: 'Penicillin',
              coding: [{ code: '123', display: 'Penicillin' }],
            },
          },
          {
            id: 'allergy-2',
            code: {
              text: 'Aspirin',
              coding: [{ code: '456', display: 'Aspirin' }],
            },
          },
        ] as any,
        totalAllergies: 2,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      // Translation mock doesn't interpolate, check for allergies text pattern
      expect(screen.getByText(/allergies/i)).toBeInTheDocument();
      expect(screen.getByText(/Penicillin/)).toBeInTheDocument();
      expect(screen.getByText(/Aspirin/)).toBeInTheDocument();
    });

    it('prefers code.text over coding.display for "Other" type allergies', () => {
      // This tests the fix we made for allergies like "Corn" where the coding
      // display shows "Other" but code.text contains the actual allergen name
      mockUsePatientAllergies.mockReturnValue({
        allergies: [
          {
            id: 'allergy-1',
            code: {
              text: 'Corn', // Should prefer this
              coding: [{ code: '5622', display: 'Other' }], // Over this
            },
          },
        ] as any,
        totalAllergies: 1,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/Corn/)).toBeInTheDocument();
      expect(screen.queryByText('Other')).not.toBeInTheDocument();
    });

    it('falls back to coding.display when code.text is not available', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [
          {
            id: 'allergy-1',
            code: {
              coding: [{ code: '123', display: 'Sulfonamides' }],
            },
          },
        ] as any,
        totalAllergies: 1,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/Sulfonamides/)).toBeInTheDocument();
    });
  });

  describe('Prescriptions Display', () => {
    it('shows loading skeleton while fetching prescriptions', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: 0,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: true,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText('Prescribed')).toBeInTheDocument();
    });

    it('shows error message when fetching prescriptions fails', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: 0,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: new Error('Failed to load'),
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/error loading prescription details/i)).toBeInTheDocument();
    });

    it('shows empty state when no prescriptions exist', () => {
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: 0,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });

      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);

      expect(screen.getByText(/no prescriptions found/i)).toBeInTheDocument();
    });
  });

  describe('Quantity not tracked notice', () => {
    const request: MedicationRequest = {
      resourceType: 'MedicationRequest',
      id: 'request-uuid',
      meta: { lastUpdated: '' },
      status: MedicationRequestStatus.active,
      intent: 'order',
      priority: 'routine',
      medicationReference: { reference: 'Medication/paracetamol-500', display: 'Paracetamol 500mg', type: '' },
      subject: { reference: '', display: '', type: '' },
      encounter: { reference: '', type: '' },
      requester: { reference: '', display: 'Dr. Test', type: '', identifier: { value: '' } },
      dosageInstruction: [{ text: 'Take as directed', asNeededBoolean: false } as any],
      dispenseRequest: {
        numberOfRepeatsAllowed: 0,
        quantity: { value: 20, code: 'tablet-uuid', unit: 'Tablet' },
        validityPeriod: { start: new Date().toISOString() },
      },
      extension: [],
    };
    const otherStrengthDispense = {
      resourceType: 'MedicationDispense',
      id: 'dispense-uuid',
      status: MedicationDispenseStatus.completed,
      medicationReference: { reference: 'Medication/paracetamol-250', display: 'Paracetamol 250mg', type: '' },
      quantity: { value: 40, code: 'tablet-uuid', unit: 'Tablet' },
      authorizingPrescription: [{ reference: 'MedicationRequest/request-uuid', type: 'MedicationRequest' }],
    } as MedicationDispense;

    const renderWithBundle = (bundle: MedicationRequestBundle, restrictTotalQuantityDispensed = true) => {
      mockUseConfig.mockReturnValue({
        refreshInterval: 10000,
        medicationRequestExpirationPeriodInDays: 90,
        dispenseBehavior: {
          allowModifyingPrescription: true,
          restrictTotalQuantityDispensed,
        },
      });
      mockUsePatientAllergies.mockReturnValue({
        allergies: [],
        totalAllergies: 0,
        error: undefined,
        isLoading: false,
      });
      mockUsePrescriptionDetails.mockReturnValue({
        medicationRequestBundles: [bundle],
        prescriptionDate: new Date(),
        error: undefined,
        isLoading: false,
        mutate: vi.fn(),
        isValidating: false,
      });
      render(<PrescriptionDetails encounterUuid={mockEncounterUuid} patientUuid={mockPatientUuid} />);
    };

    it('shows a notice when a different formulation has been dispensed', () => {
      renderWithBundle({ request, dispenses: [otherStrengthDispense] });
      expect(screen.getByText(/quantity not tracked/i)).toBeInTheDocument();
      expect(
        screen.getByText(/a different formulation or unit than prescribed has been dispensed/i),
      ).toBeInTheDocument();
    });

    it('shows a notice when a formulation was dispensed for a prescription that does not specify one', () => {
      renderWithBundle({
        request: {
          ...request,
          medicationReference: undefined,
          medicationCodeableConcept: { coding: [{ code: 'paracetamol-concept-uuid' }], text: '' },
        },
        dispenses: [otherStrengthDispense],
      });
      expect(screen.getByText(/this prescription doesn't specify a formulation/i)).toBeInTheDocument();
    });

    it('does not show a notice when only the prescribed formulation has been dispensed', () => {
      renderWithBundle({
        request,
        dispenses: [{ ...otherStrengthDispense, medicationReference: request.medicationReference }],
      });
      expect(screen.queryByText(/quantity not tracked/i)).not.toBeInTheDocument();
    });

    it('does not show a notice when restrictTotalQuantityDispensed is disabled', () => {
      renderWithBundle({ request, dispenses: [otherStrengthDispense] }, false);
      expect(screen.queryByText(/quantity not tracked/i)).not.toBeInTheDocument();
    });

    it('does not show a notice once the prescription is completed', () => {
      renderWithBundle({
        request: { ...request, status: MedicationRequestStatus.completed },
        dispenses: [otherStrengthDispense],
      });
      expect(screen.queryByText(/quantity not tracked/i)).not.toBeInTheDocument();
    });
  });
});
