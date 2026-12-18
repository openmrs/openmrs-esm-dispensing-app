import React from 'react';
import { PharmacyHeader } from '../pharmacy-header/pharmacy-header.component';
import PrescriptionTabLists from '../prescriptions/prescription-tab-lists.component';
import FillPrescriptionButton from '../fill-prescription/fill-prescription-button.component';

export default function DispensingDashboard() {
  return (
    <div className={`omrs-main-content`}>
      <PharmacyHeader />
      {/* <DispensingTiles /> */}
      <FillPrescriptionButton />
      <PrescriptionTabLists />
    </div>
  );
}
