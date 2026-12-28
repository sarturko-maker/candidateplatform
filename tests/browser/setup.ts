// Runs once, before the browser tests.
import { rebuild } from '../../scripts/rebuild.ts';

export default () => rebuild({ sampleData: false });
