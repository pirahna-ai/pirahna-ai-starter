import { Module } from '@nestjs/common';
import { MongoWorkService } from './mongo.service';
import { WorkController } from './work.controller';
import { MemoryWorkService, WORK_STORE, type WorkStore } from './work.service';

@Module({
  controllers: [WorkController],
  providers: [
    {
      provide: WORK_STORE,
      useFactory: async (): Promise<WorkStore> => {
        if (process.env.MONGO_URI) {
          return MongoWorkService.connect(process.env.MONGO_URI, process.env.MONGO_DB || 'workflow');
        }
        return new MemoryWorkService();
      },
    },
  ],
})
export class AppModule {}
