import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MultiSelect, Search, TabPanel } from '@carbon/react';
import { useConfig, useDebounce, useSession } from '@openmrs/esm-framework';
import { type PharmacyConfig } from '../config-schema';
import PrescriptionsTable from './prescriptions-table.component';
import styles from './prescriptions.scss';
import { type SimpleLocation } from '../types';

interface PrescriptionTabPanelProps {
  isTabActive: boolean;
  status?: string;
  customPrescriptionsTableEndpoint?: string;
  locations: SimpleLocation[];
  isLocationsLoading: boolean;
  /** The locations are the user's own login location (restrictToLoginLocation), so they cannot be changed */
  isRestrictedToLoginLocation?: boolean;
}

const PrescriptionTabPanel: React.FC<PrescriptionTabPanelProps> = ({
  status,
  isTabActive,
  customPrescriptionsTableEndpoint,
  locations,
  isLocationsLoading,
  isRestrictedToLoginLocation = false,
}) => {
  const { t } = useTranslation();
  const config = useConfig<PharmacyConfig>();
  const isInitialized = useRef(false);
  const { sessionLocation } = useSession();
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  const [filterLocations, setFilterLocations] = useState<SimpleLocation[]>([]);

  // set any initially selected locations
  useEffect(() => {
    if (!isInitialized.current && !isLocationsLoading && sessionLocation?.uuid) {
      setFilterLocations(
        locations?.filter((l) => {
          return sessionLocation?.uuid === l.associatedPharmacyLocation;
        }) || [],
      );
      isInitialized.current = true; // we only want to run when the component is first mounted so we don't override user changes
    }
  }, [isLocationsLoading, sessionLocation, locations]);

  // with restrictToLoginLocation, wait for the locations so that other locations' prescriptions are never requested
  const isWaitingForLocations = !!config.locationBehavior?.restrictToLoginLocation && isLocationsLoading;

  return (
    <TabPanel>
      <div className={styles.searchContainer}>
        {config.locationBehavior?.locationFilter?.enabled &&
          !isRestrictedToLoginLocation &&
          !isLocationsLoading &&
          isInitialized.current &&
          locations?.length > 1 && (
            <MultiSelect
              hideLabel
              id="locationFilter"
              label={t('filterByLocations', 'Filter by locations')}
              initialSelectedItems={filterLocations}
              items={locations}
              itemToString={(item: SimpleLocation) => item?.name}
              onChange={({ selectedItems }) => {
                setFilterLocations(selectedItems);
              }}
              className={styles.locationFilter}
            />
          )}
        <Search
          closeButtonLabelText={t('clearSearchInput', 'Clear search input')}
          defaultValue={searchTerm}
          placeholder={t('searchByPatientIdOrName', 'Search by patient ID or name')}
          labelText={t('searchByPatientIdOrName', 'Search by patient ID or name')}
          onChange={(e) => {
            e.preventDefault();
            setSearchTerm(e.target.value);
          }}
          size="md"
          className={styles.patientSearch}
        />
      </div>
      <PrescriptionsTable
        loadData={isTabActive && !isWaitingForLocations}
        status={status}
        customPrescriptionsTableEndpoint={customPrescriptionsTableEndpoint}
        debouncedSearchTerm={debouncedSearchTerm}
        locations={
          isRestrictedToLoginLocation ||
          (config.locationBehavior.restrictToVisitLocationDescendants && filterLocations.length === 0)
            ? locations
            : filterLocations
        }
      />
    </TabPanel>
  );
};

export default PrescriptionTabPanel;
