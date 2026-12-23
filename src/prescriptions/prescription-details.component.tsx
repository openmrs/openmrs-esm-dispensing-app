import React from 'react';
import { InlineNotification, SkeletonText, Tag, Tile } from '@carbon/react';
import { WarningFilled } from '@carbon/react/icons';
import { useTranslation } from 'react-i18next';
import { type PatientUuid, useConfig, UserHasAccess } from '@openmrs/esm-framework';
import {
  computeMedicationRequestCombinedStatus,
  getConceptCodingDisplay,
  getDispensesNotCountedTowardQuantity,
  useStaleEncounterUuids,
  getMostRecentMedicationDispenseStatus,
} from '../utils';
import { PRIVILEGE_CREATE_DISPENSE } from '../constants';
import {
  type AllergyIntolerance,
  type MedicationRequestBundle,
  MedicationRequestCombinedStatus,
  MedicationDispenseStatus,
} from '../types';
import { type PharmacyConfig } from '../config-schema';
import { usePatientAllergies, usePrescriptionDetails } from '../medication-request/medication-request.resource';
import ActionButtons from '../components/action-buttons.component';
import MedicationEvent from '../components/medication-event.component';
import PrescriptionsActionsFooter from './prescription-actions.component';
import styles from './prescription-details.scss';

const PrescriptionDetails: React.FC<{
  encounterUuid: string;
  patientUuid: PatientUuid;
}> = ({ encounterUuid, patientUuid }) => {
  const { t } = useTranslation();
  const config = useConfig<PharmacyConfig>();
  const {
    allergies,
    totalAllergies,
    isLoading: isLoadingAllergies,
    error: allergiesError,
  } = usePatientAllergies(patientUuid, config.refreshInterval);
  const { medicationRequestBundles, error, isLoading } = usePrescriptionDetails(encounterUuid, config.refreshInterval);
  const { staleEncounterUuids } = useStaleEncounterUuids();

  const generateStatusTag = (medicationRequestBundle: MedicationRequestBundle): React.ReactNode => {
    const combinedStatus: MedicationRequestCombinedStatus = computeMedicationRequestCombinedStatus(
      medicationRequestBundle.request,
      config.medicationRequestExpirationPeriodInDays,
    );

    if (combinedStatus === MedicationRequestCombinedStatus.cancelled) {
      return <Tag type="red">{t('cancelled', 'Cancelled')}</Tag>;
    }

    if (combinedStatus === MedicationRequestCombinedStatus.completed) {
      return <Tag type="green">{t('completed', 'Completed')}</Tag>;
    }

    if (combinedStatus === MedicationRequestCombinedStatus.expired) {
      return <Tag type="red">{t('expired', 'Expired')}</Tag>;
    }

    if (combinedStatus === MedicationRequestCombinedStatus.declined) {
      return <Tag type="red">{t('closed', 'Closed')}</Tag>;
    }

    if (combinedStatus === MedicationRequestCombinedStatus.on_hold) {
      return <Tag type="red">{t('paused', 'Paused')}</Tag>;
    }

    // If there is no combined status, but the last event was a dispense, display "dispensed"
    const mostRecentDispenseStatus = getMostRecentMedicationDispenseStatus(medicationRequestBundle.dispenses);
    if (mostRecentDispenseStatus === MedicationDispenseStatus.completed) {
      return <Tag type="gray">{t('dispensed', 'Dispensed')}</Tag>;
    }

    return null;
  };

  // when restricting total quantity dispensed, warn if any dispenses on an open prescription were for a different
  // formulation or unit than prescribed, since those are not included in the quantity remaining
  const generateQuantityNotTrackedNotification = (
    medicationRequestBundle: MedicationRequestBundle,
  ): React.ReactNode => {
    if (!config.dispenseBehavior.restrictTotalQuantityDispensed) {
      return null;
    }
    const combinedStatus = computeMedicationRequestCombinedStatus(
      medicationRequestBundle.request,
      config.medicationRequestExpirationPeriodInDays,
    );
    if (
      combinedStatus !== MedicationRequestCombinedStatus.active &&
      combinedStatus !== MedicationRequestCombinedStatus.on_hold
    ) {
      return null;
    }
    if (getDispensesNotCountedTowardQuantity(medicationRequestBundle).length === 0) {
      return null;
    }
    return (
      <InlineNotification
        kind="warning"
        lowContrast
        hideCloseButton
        className={styles.quantityNotTrackedNotification}
        title={t('quantityNotTracked', 'Quantity not tracked')}
        subtitle={
          medicationRequestBundle.request.medicationReference?.reference
            ? t(
                'quantityNotTrackedDifferentFormulation',
                'A different formulation or unit than prescribed has been dispensed. Those dispenses are not included in the quantity remaining, so check the history before dispensing again.',
              )
            : t(
                'quantityNotTrackedNoFormulationPrescribed',
                "This prescription doesn't specify a formulation, and a specific formulation has been dispensed. Those dispenses are not included in the quantity remaining, so check the history before dispensing again.",
              )
        }
      />
    );
  };

  const displayAllergies = (allergies: Array<AllergyIntolerance>): string => {
    const fallbackLabel = t('unknownAllergy', 'Unknown allergy');
    return allergies
      .map((allergy) => {
        // Prefer code.text as it contains the human-readable allergen name
        // (especially important for "Other" type allergies where coding display is generic)
        if (allergy.code?.text) {
          return allergy.code.text;
        }
        if (allergy.code?.coding?.length) {
          return getConceptCodingDisplay(allergy.code.coding) ?? allergy.code.coding[0]?.display;
        }
        return fallbackLabel;
      })
      .filter(Boolean)
      .join(', ');
  };

  return (
    <div className={styles.prescriptionContainer}>
      {isLoadingAllergies && (
        <Tile className={styles.skeletonTile}>
          <SkeletonText />
        </Tile>
      )}
      {!isLoadingAllergies && (
        <Tile className={styles.allergiesTile}>
          <div className={styles.allergiesContent}>
            <div>
              <WarningFilled size={24} className={styles.allergiesIcon} />
              <p>
                {allergiesError && (
                  <span className={styles.error}>
                    {t('errorLoadingAllergies', 'Error loading allergies')}: {allergiesError.message}
                  </span>
                )}
                {!allergiesError && totalAllergies > 0 && (
                  <span>
                    <span className={styles.allergiesCount}>
                      {t('allergiesCount', '{{ count }} allergies', {
                        count: totalAllergies,
                      })}
                    </span>{' '}
                    {displayAllergies(allergies)}
                  </span>
                )}
                {!allergiesError &&
                  typeof totalAllergies === 'number' &&
                  totalAllergies === 0 &&
                  t('noAllergyDetailsFound', 'No allergy details found')}
              </p>
            </div>
          </div>
        </Tile>
      )}
      <h5 className={styles.prescribedHeader}>{t('prescribed', 'Prescribed')}</h5>
      {isLoading && (
        <Tile className={styles.skeletonTile}>
          <SkeletonText paragraph lineCount={2} />
        </Tile>
      )}
      {error && (
        <p className={styles.error}>
          {t('errorLoadingPrescriptionDetails', 'Error loading prescription details')}: {error.message}
        </p>
      )}
      {medicationRequestBundles &&
        (medicationRequestBundles.length > 0 ? (
          medicationRequestBundles.map((bundle) => (
            <React.Fragment key={bundle.request.id}>
              {generateQuantityNotTrackedNotification(bundle)}
              <MedicationEvent medicationEvent={bundle.request} status={generateStatusTag(bundle)}>
                <UserHasAccess privilege={PRIVILEGE_CREATE_DISPENSE}>
                  <ActionButtons
                    patientUuid={patientUuid}
                    encounterUuid={encounterUuid}
                    medicationRequestBundle={bundle}
                    disabled={staleEncounterUuids.includes(encounterUuid)}
                  />
                </UserHasAccess>
              </MedicationEvent>
            </React.Fragment>
          ))
        ) : (
          <p className={styles.emptyState}>{t('noPrescriptionsFound', 'No prescriptions found')}</p>
        ))}
      {medicationRequestBundles?.length > 0 && (
        <PrescriptionsActionsFooter
          encounterUuid={encounterUuid}
          patientUuid={patientUuid}
          medicationRequestBundles={medicationRequestBundles}
        />
      )}
    </div>
  );
};

export default PrescriptionDetails;
