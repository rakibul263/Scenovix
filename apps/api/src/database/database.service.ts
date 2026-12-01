import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  closeDatabaseConnection,
  getDb,
  type ScenovixDatabase,
  verifyDatabaseConnection,
} from '@scenovix/database';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);

  getClient(): ScenovixDatabase {
    return getDb();
  }

  async checkHealth(): Promise<boolean> {
    return verifyDatabaseConnection();
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('Closing Neon PostgreSQL connection pool...');
    await closeDatabaseConnection();
  }
}
