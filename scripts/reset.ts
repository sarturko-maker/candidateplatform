import { rebuild } from './rebuild.ts';

await rebuild({ sampleData: true });
console.log('Done. The local database is empty again, apart from the made-up data.');
process.exit(0);
