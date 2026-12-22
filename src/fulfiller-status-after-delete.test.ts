import { describe, expect, test } from 'vitest';
import {
  type MedicationDispense,
  MedicationDispenseStatus,
  type MedicationRequest,
  type MedicationRequestBundle,
  MedicationRequestFulfillerStatus,
  MedicationRequestStatus,
} from './types';
import {
  computeNewFulfillerStatusAfterDelete,
  computeNewFulfillerStatusAfterDeleteWhenPickRequired,
  isDeleteOfCurrentDecline,
  isEditOfCurrentDecline,
} from './utils';
import { OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS } from './constants';

const request = (fulfillerStatus: MedicationRequestFulfillerStatus = null, quantity = 30): MedicationRequest =>
  ({
    id: 'order-1',
    resourceType: 'MedicationRequest',
    status: MedicationRequestStatus.active,
    dispenseRequest: { quantity: { value: quantity, unit: 'Tablet', code: 'tablet' } },
    extension: fulfillerStatus ? [{ url: OPENMRS_FHIR_EXT_REQUEST_FULFILLER_STATUS, valueCode: fulfillerStatus }] : [],
  }) as unknown as MedicationRequest;

const dispense = (id: string, status: MedicationDispenseStatus, whenHandedOver: string, quantity = 5) =>
  ({
    id,
    resourceType: 'MedicationDispense',
    status,
    whenHandedOver,
    authorizingPrescription: [{ reference: 'MedicationRequest/order-1', type: 'MedicationRequest' }],
    quantity: { value: quantity, unit: 'Tablet', code: 'tablet' },
  }) as unknown as MedicationDispense;

const completedOld = dispense('completed-old', MedicationDispenseStatus.completed, '2026-12-20T09:00:00Z');
const completedNew = dispense('completed-new', MedicationDispenseStatus.completed, '2026-12-21T09:00:00Z');
const declined = dispense('declined', MedicationDispenseStatus.declined, '2026-12-21T10:00:00Z');
const declinedOld = dispense('declined-old', MedicationDispenseStatus.declined, '2026-12-19T10:00:00Z');
const paused = dispense('paused', MedicationDispenseStatus.on_hold, '2026-12-21T11:00:00Z');

const bundle = (req: MedicationRequest, dispenses: Array<MedicationDispense>): MedicationRequestBundle => ({
  request: req,
  dispenses,
});

describe('computeNewFulfillerStatusAfterDeleteWhenPickRequired', () => {
  test('deleting the only dispense sends the prescription back to Picked, not Ordered', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.completed), [completedNew]);
    // without the pick-first workflow the status is cleared (back to Ordered)
    expect(computeNewFulfillerStatusAfterDelete(completedNew, b, false)).toBeNull();
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(completedNew, b, false)).toBe(
      MedicationRequestFulfillerStatus.in_progress,
    );
  });

  test('deleting one of two dispenses keeps the prescription in Picked', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.completed), [completedNew, completedOld]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(completedNew, b, false)).toBe(
      MedicationRequestFulfillerStatus.in_progress,
    );
  });

  test('deleting the decline of a prescription nobody dispensed sends it back to Ordered', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.declined), [declined]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(declined, b, false)).toBeNull();
  });

  test('deleting a decline after part of the prescription was dispensed sends it back to Picked', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.declined), [declined, completedOld]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(declined, b, false)).toBe(
      MedicationRequestFulfillerStatus.in_progress,
    );
  });

  test('deleting a pause of a prescription nobody dispensed sends it back to Ordered', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.on_hold), [paused]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(paused, b, false)).toBeNull();
  });

  test('the remaining records still decide when they give a status', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.completed), [completedNew, declinedOld]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(completedNew, b, false)).toBe(
      MedicationRequestFulfillerStatus.declined,
    );
  });

  test('with restrictTotalQuantityDispensed, a prescription fully dispensed by what is left stays completed', () => {
    const fullOld = dispense('full-old', MedicationDispenseStatus.completed, '2026-12-20T09:00:00Z', 30);
    const b = bundle(request(MedicationRequestFulfillerStatus.completed, 30), [completedNew, fullOld]);
    expect(computeNewFulfillerStatusAfterDeleteWhenPickRequired(completedNew, b, true)).toBe(
      MedicationRequestFulfillerStatus.completed,
    );
  });
});

describe('isDeleteOfCurrentDecline', () => {
  test('true when the decline that closed the prescription is deleted', () => {
    expect(isDeleteOfCurrentDecline(declined, MedicationRequestFulfillerStatus.declined, null)).toBe(true);
    expect(
      isDeleteOfCurrentDecline(
        declined,
        MedicationRequestFulfillerStatus.declined,
        MedicationRequestFulfillerStatus.in_progress,
      ),
    ).toBe(true);
  });

  test('false when an earlier decline still closes the prescription', () => {
    expect(
      isDeleteOfCurrentDecline(
        declined,
        MedicationRequestFulfillerStatus.declined,
        MedicationRequestFulfillerStatus.declined,
      ),
    ).toBe(false);
  });

  test('false for other records or a prescription that is not declined', () => {
    expect(isDeleteOfCurrentDecline(completedNew, MedicationRequestFulfillerStatus.declined, null)).toBe(false);
    expect(isDeleteOfCurrentDecline(declined, MedicationRequestFulfillerStatus.in_progress, null)).toBe(false);
  });
});

describe('isEditOfCurrentDecline', () => {
  test('true for the most recent record of a declined prescription', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.declined), [completedOld, declined]);
    expect(isEditOfCurrentDecline(declined, b)).toBe(true);
  });

  test('false for an older decline', () => {
    const b = bundle(request(MedicationRequestFulfillerStatus.declined), [declined, declinedOld]);
    expect(isEditOfCurrentDecline(declinedOld, b)).toBe(false);
  });

  test('false when the prescription is not declined, the record is new, or the prescription is unknown', () => {
    expect(
      isEditOfCurrentDecline(declined, bundle(request(MedicationRequestFulfillerStatus.in_progress), [declined])),
    ).toBe(false);
    expect(
      isEditOfCurrentDecline(
        { ...declined, id: undefined },
        bundle(request(MedicationRequestFulfillerStatus.declined), [declined]),
      ),
    ).toBe(false);
    expect(isEditOfCurrentDecline(declined, undefined)).toBe(false);
  });

  test('does not reorder the bundle it is given', () => {
    const dispenses = [completedOld, declined];
    isEditOfCurrentDecline(declined, bundle(request(MedicationRequestFulfillerStatus.declined), dispenses));
    expect(dispenses.map((d) => d.id)).toEqual(['completed-old', 'declined']);
  });
});
