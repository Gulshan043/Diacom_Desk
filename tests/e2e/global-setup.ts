import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { SAMPLE_DATA } from './helpers';

/** Generates the synthetic sample data the tests load, if it is missing. */
export default function globalSetup(): void {
  if (!existsSync(SAMPLE_DATA)) {
    execFileSync(process.execPath, ['scripts/generate-sample-data.ts'], { stdio: 'inherit' });
  }
}
