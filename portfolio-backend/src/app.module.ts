
import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bull';
import { RedisModule } from '@nestjs-modules/ioredis';

import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import redisConfig, { getRedisConnectionOptions } from './config/redis.config';
import mailConfig from './config/mail.config';
import aiConfig from './config/ai.config';

import { PrismaModule } from './prisma/prisma.module';
import { ContactController } from './controllers/contact.controller';
import { ChatController } from './controllers/chat.controller';
import { HealthController } from './controllers/health.controller';
import { ContactService } from './services/contact.service';
import { ChatService } from './services/chat.service';
import { OpenAIService } from './services/openai.service';
import { MailService } from './services/mail.service';
import { QueueService, CONTACT_QUEUE } from './services/queue.service';
import { ContactRepository } from './repositories/contact.repository';
import { ChatLogRepository } from './repositories/chat-log.repository';
import { ContactEmailProcessor } from './processors/contact-email.processor';
import { LoggerMiddleware } from './middleware/logger.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, mailConfig, aiConfig],
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    BullModule.forRoot({
      redis: getRedisConnectionOptions(),
    }),

    BullModule.registerQueue({
      name: CONTACT_QUEUE,
    }),

    RedisModule.forRoot({
      type: 'single',
      options: getRedisConnectionOptions(),
    }),

    PrismaModule,
  ],

  controllers: [
    ContactController,
    ChatController,
    HealthController,
  ],

  providers: [
    ContactService,
    ChatService,
    OpenAIService,
    MailService,
    QueueService,
    ContactRepository,
    ChatLogRepository,
    ContactEmailProcessor,

    // Enable global rate limiting
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggerMiddleware).forRoutes('*');
  }
}
