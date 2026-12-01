import { closeDatabaseConnection } from '../client';
import { runDevelopmentSeed } from './development';

export { runDevelopmentSeed };

async function runSeed(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Production seed routine is not configured; refusing to run development seed.');
  }

  await runDevelopmentSeed();
}

const isDirectExecution =
  process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');

if (isDirectExecution) {
  runSeed()
    .then(() => {
      process.stdout.write('Database seed completed successfully.\n');
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown seed error';
      process.stderr.write(`Database seed failed: ${message}\n`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDatabaseConnection();
    });
}
