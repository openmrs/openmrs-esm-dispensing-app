import { Type, validators } from '@openmrs/esm-framework';
import { type CustomTab } from './types';

export const configSchema = {
  drugOrderTypeUUID: {
    _type: Type.UUID,
    _description:
      "UUID for the 'Drug' order type, used to filter the order basket to show only drug order panels. Must match the orderTypeUuid config in @openmrs/esm-patient-medications-app.",
    _default: '131168f4-15f5-102d-96e4-000c29c2a5d7',
  },
  appName: {
    _type: Type.String,
    _default: 'Pharmacy',
  },
  enableDuplicateDispenseCheck: {
    _type: Type.Boolean,
    _description: 'Enable/Disable the duplicate dispense check feature',
    _default: true,
  },
  duplicateCheckWindowDays: {
    _type: Type.Number,
    _description: 'Number of days to look back when checking for duplicate dispenses',
    _default: 7,
  },
  actionButtons: {
    pauseButton: {
      enabled: {
        _type: Type.Boolean,
        _description: 'Enabled/Disable including a Pause button in the button action bar',
        _default: true,
      },
    },
    closeButton: {
      enabled: {
        _type: Type.Boolean,
        _description: 'Enabled/Disable including a Close button in the button action bar',
        _default: true,
      },
    },
    printPrescriptionsButton: {
      enabled: {
        _type: Type.Boolean,
        _description: 'Enabled/Disable including a Print Prescriptions button in the prescriptions action bar',
        _default: true,
      },
    },
  },
  dispenseBehavior: {
    allowModifyingPrescription: {
      _type: Type.Boolean,
      _description:
        'Enable/Disable editing the prescription. If Disabled, Quantity will be he only editable field on prescription form. Note that this means that quantity units will need to be mandatory and set correctly on the prescription.',
      _default: true,
    },
    restrictTotalQuantityDispensed: {
      _type: Type.Boolean,
      _description:
        'Enable/Disable restricting dispensing quantity greater than total quantity ordered. Marks prescription as complete when total quantity dispensed. If true, allowModifyingPrescription *must* be false, as this functionality relies solely on numeric quantity and assumes no change in formulation, dosage, unit, etc',
      _default: false,
    },
  },
  dispenserProviderRoles: {
    _type: Type.Array,
    _description:
      'Array of provider roles uuids.  If specified, only providers with these roles will be listed in the "Dispensed By" dropdown.  Note that this simply restricts the providers that can be recorded as Dispensers, it does not limit who can create dispense events.',
    _default: [],
  },
  medicationRequestExpirationPeriodInDays: {
    _type: Type.Number,
    _description: 'Medication Requests older that this will be considered expired',
    _default: 90,
  },
  locationBehavior: {
    locationColumn: {
      enabled: {
        _type: Type.Boolean,
        _description:
          'Enabled/Disable including a Location column in the main prescriptions table showing ordering location',
        _default: false,
      },
    },
    locationFilter: {
      enabled: {
        _type: Type.Boolean,
        _description: 'Enable/Disable Location filter on main prescriptions page',
        _default: false,
      },
      tag: {
        _type: Type.String,
        _description: 'Only locations with this tag will appear as options in the location dropdown filter',
        _default: 'Login Location',
      },
      associatedPharmacyLocationAttribute: {
        _type: Type.String,
        _description:
          "Name of the location attribute whose value identifies the associated pharmacy location. The location whose attribute value matches the user's login location will be pre-selected in the filter dropdown. This attribute has no effect on which locations appear as options.",
        _default: 'Associated Pharmacy Location',
      },
    },
    restrictToVisitLocationDescendants: {
      _type: Type.Boolean,
      _description:
        "If true, limits prescriptions shown to locations that are descendants of the current login location's nearest ancestor tagged as a visit location. Requires the EMR API module to be installed.",
      _default: false,
    },
    restrictToLoginLocation: {
      _type: Type.Boolean,
      _description:
        'If true, users only see prescriptions for their own login location: the location filter options that are the login location itself, or whose associated pharmacy location is the login location. This applies to every tab and to patient search, and the location filter is hidden. Use it where each facility must only see its own prescriptions. Logins at a location that matches none of the options are not affected. While it is on, no prescriptions are requested until the locations have loaded successfully, and custom tabs whose customPrescriptionsTableEndpoint has no ${location} placeholder are not shown, because they could not be limited to the login location.',
      _default: false,
    },
  },
  refreshInterval: {
    _type: Type.Number,
    _description: 'The interval, in milliseconds, to query the backend for new/changed data',
    _default: 60000,
  },
  valueSets: {
    reasonForPause: {
      uuid: {
        _type: Type.UUID,
        _description:
          "UUID for the Value Set of valid answers to the 'Reason for Pause' question. Defaults to CIEL value set: https://app.openconceptlab.org/#/orgs/CIEL/sources/CIEL/concepts/168099/",
        _default: '2462a9d7-61fb-4bf5-9359-aedecb8d03cb',
      },
    },
    reasonForClose: {
      uuid: {
        _type: Type.UUID,
        _description:
          "UUID for the Value Set of valid answers to the 'Reason for Close' question. Defaults to CIEL value set: https://app.openconceptlab.org/#/orgs/CIEL/sources/CIEL/concepts/168099/",
        _default: '2462a9d7-61fb-4bf5-9359-aedecb8d03cb',
      },
    },
    substitutionReason: {
      uuid: {
        _type: Type.UUID,
        _description:
          "UUID for the Value Set of valid answers to the 'Reason for Substitution' question. Defaults to CIEL value set: https://app.openconceptlab.org/#/orgs/CIEL/sources/CIEL/concepts/167862/",
        _default: '2de6e1be-f2dd-4ba0-9516-8a611aa2af9b',
      },
    },
    substitutionType: {
      uuid: {
        _type: Type.UUID,
        _description:
          "UUID for the Value Set of valid answers to the 'Type of Substitution' question. Defaults to CIEL value set: https://app.openconceptlab.org/#/orgs/CIEL/sources/CIEL/concepts/167859/",
        _default: 'b9c5bca0-d026-4245-a4d2-e4c0a8999082',
      },
    },
  },
  enableStockDispense: {
    _type: Type.Boolean,
    _description:
      'Enable or disable stock deduction during the dispensing process. Requires the stock management module to be installed and configured.',
    _default: false,
  },
  validateBatch: {
    _type: Type.Boolean,
    _description:
      'Enable or disable stock item batch number validation. Requires the stock management module to be installed and configured.',
    _default: true,
  },
  leftNavMode: {
    _type: Type.String,
    _description: 'Sets the left nav mode for the dispensing app.',
    _validators: [validators.oneOf(['normal', 'collapsed', 'hidden'])],
    _default: 'collapsed',
  },
  completeOrderWithThisDispense: {
    _type: Type.Boolean,
    _description: 'Enable or disable the "Complete order with this dispense" checkbox on the dispense form.',
    _default: false,
  },
  customTabs: {
    _type: Type.Array,
    _description: 'Custom tabs to be added to the prescription panel. See README for more details.',
    _default: [],
  },
};

export interface PharmacyConfig {
  drugOrderTypeUUID: string;
  enableDuplicateDispenseCheck: boolean;
  duplicateCheckWindowDays: number;
  appName: string;
  actionButtons: {
    pauseButton: {
      enabled: boolean;
    };
    closeButton: {
      enabled: boolean;
    };
    /**
     * @deprecated This property is deprecated and will be removed in a future release.
     * Configure the button in the `prescription-actions-footer-slot` extension slot instead.
     */
    printPrescriptionsButton: {
      enabled: boolean;
    };
  };
  refreshInterval: number;
  dispenseBehavior: {
    allowModifyingPrescription: boolean;
    restrictTotalQuantityDispensed: boolean;
  };
  dispenserProviderRoles: [];
  medicationRequestExpirationPeriodInDays: number;
  locationBehavior: {
    locationColumn: {
      enabled: boolean;
    };
    locationFilter: {
      enabled: boolean;
      tag: string;
      associatedPharmacyLocationAttribute: string;
    };
    restrictToVisitLocationDescendants: boolean;
    restrictToLoginLocation: boolean;
  };
  valueSets: {
    reasonForPause: {
      uuid: string;
    };
    reasonForClose: {
      uuid: string;
    };
    substitutionReason: {
      uuid: string;
    };
    substitutionType: {
      uuid: string;
    };
  };
  enableStockDispense: boolean;
  completeOrderWithThisDispense: boolean;
  validateBatch: boolean;
  leftNavMode: 'normal' | 'collapsed' | 'hidden';
  customTabs: Array<CustomTab>;
}
