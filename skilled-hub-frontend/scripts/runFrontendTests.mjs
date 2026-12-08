import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const testFiles = [
  'crmImport.test.mjs',
  'crmNotesLoader.test.mjs',
  'crmStatusParity.test.mjs',
  'businessZipIsolation.test.mjs',
  'phone.test.mjs',
  'auth.test.mjs',
  'crmNotes.test.mjs',
  'crmEmailTemplates.test.mjs',
  'data.test.mjs',
  'api.test.mjs',
  'technicianMap.test.mjs',
  'coordinates.test.mjs',
  'jobAccessSettings.test.mjs',
  'demoRouting.test.mjs',
  'stripeConfig.test.mjs',
  'stripeConfig.build.test.mjs',
  'payBasis.test.mjs',
  'jobStatus.test.mjs',
  'endAssignmentModal.test.mjs',
  'technicianClass.test.mjs',
  'tradeQualifications.test.mjs',
  'metaPixel.test.mjs',
  'adminUsersCompleteness.test.mjs',
  'adminUsersSearch.test.mjs',
  'adminUsersPagination.test.mjs',
  'adminUsersSort.test.mjs',
  'technicianActivation.test.mjs',
  'tableColumnPrefs.test.mjs',
  'usAddress.test.mjs',
  'licenseCredentials.test.mjs',
  'scheduleAvailability.test.mjs',
  'workSchedule.test.mjs',
  'dateTimePicker.test.mjs',
  'appNavItems.test.mjs',
  'trustSafety.test.mjs',
  'adminVerificationWorkspace.test.mjs',
];

let successful = 0;
let failure = 0;

for (const testFile of testFiles) {
  const result = spawnSync(process.execPath, [path.join(__dirname, testFile)], {
    stdio: 'inherit',
  });

  if (result.status === 0) {
    successful += 1;
  } else {
    failure += 1;
  }
}

console.log(`successfull = ${successful}; failure = ${failure}`);

if (failure > 0) {
  process.exit(1);
}
