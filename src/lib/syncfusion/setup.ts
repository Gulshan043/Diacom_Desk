import { Telemetry, registerLicense } from '@syncfusion/ej2-base';

/**
 * Prepares Syncfusion for the report and template editors; call before
 * creating an editor. Repeated calls do nothing.
 *
 * - Turns off Syncfusion's usage telemetry, which otherwise sends component
 *   usage to Azure Application Insights. DICOM Desk sends nothing to other
 *   origins (the Content Security Policy would block it anyway).
 * - Registers the license key, inlined at build time (see .env.example);
 *   without one the editors still work, under a license banner.
 */
let done = false;

export function setUpSyncfusion(): void {
  if (done) return;
  done = true;
  Telemetry.disable();
  const key = process.env.NEXT_PUBLIC_SYNCFUSION_LICENSE_KEY;
  if (key) registerLicense(key);
}
