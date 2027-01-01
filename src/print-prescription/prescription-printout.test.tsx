import React from 'react';
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { render, screen } from '@testing-library/react';
import { useSession } from '@openmrs/esm-framework';
import type { DosageInstruction, MedicationRequestBundle } from '../types';
import PrescriptionsPrintout from './prescription-printout.component';

const mockUseSession = vi.mocked(useSession);

function renderPrintout(dosageInstruction: Partial<DosageInstruction>) {
  const medicationRequestBundle = {
    request: {
      resourceType: 'MedicationRequest',
      id: 'request-1',
      authoredOn: '2026-11-01T09:00:00+00:00',
      subject: { reference: 'Patient/patient-uuid', display: 'Jane Doe (OpenMRS ID: 100008E)' },
      requester: { reference: 'Practitioner/p1', display: 'Dr Super User (Identifier: admin)' },
      medicationReference: { reference: 'Medication/drug-1', display: 'Aspirin 81mg' },
      dispenseRequest: { numberOfRepeatsAllowed: 2, quantity: { value: 30, unit: 'Tablet', code: 'tablet-uuid' } },
      dosageInstruction: [dosageInstruction],
    },
    dispenses: [],
  } as unknown as MedicationRequestBundle;

  return render(<PrescriptionsPrintout medicationRequests={[medicationRequestBundle]} excludedPrescription={[]} />);
}

describe('PrescriptionsPrintout', () => {
  beforeAll(async () => {
    // real i18next, so that pluralised keys such as the duration resolve to their English defaults
    window.i18next = i18next;
    await i18next.use(initReactI18next).init({ lng: 'en', resources: {} });
  });

  beforeEach(() => {
    mockUseSession.mockReturnValue({ sessionLocation: { display: 'Inpatient Ward' } } as ReturnType<typeof useSession>);
  });

  test('prints the dose, route, frequency and duration of a structured dosage', () => {
    const { container } = renderPrintout({
      text: 'Take after meals',
      timing: { code: { coding: [], text: 'Twice daily' }, repeat: { duration: 5, durationUnit: 'd' } },
      route: { coding: [], text: 'Oral' },
      doseAndRate: [{ doseQuantity: { value: 81, unit: 'mg', code: 'mg-uuid' } }],
    });

    expect(container).toHaveTextContent('Dose: 81 mg — Oral — Twice daily for 5 days');
    expect(screen.getByText('Take after meals')).toBeInTheDocument();
  });

  test('leaves out the empty dose line of a free text dosage', () => {
    const { container } = renderPrintout({ text: 'One tablet in the morning, two at night' });

    expect(screen.getByText('One tablet in the morning, two at night')).toBeInTheDocument();
    expect(container).toHaveTextContent('Quantity: 30 Tablet');
    expect(container).not.toHaveTextContent('Dose');
    expect(container).not.toHaveTextContent('—');
  });

  test('keeps the duration of a free text dosage', () => {
    const { container } = renderPrintout({
      text: 'One tablet in the morning, two at night',
      timing: { code: undefined, repeat: { duration: 5, durationUnit: 'd' } },
    });

    expect(container).toHaveTextContent('for 5 days');
    expect(container).not.toHaveTextContent('Dose');
    expect(container).not.toHaveTextContent('—');
  });

  test('does not print a dash for a missing route', () => {
    const { container } = renderPrintout({
      timing: { code: { coding: [], text: 'Twice daily' } },
      doseAndRate: [{ doseQuantity: { value: 81, unit: 'mg', code: 'mg-uuid' } }],
    });

    expect(container).toHaveTextContent('Dose: 81 mg — Twice daily');
  });
});
