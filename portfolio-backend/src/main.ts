import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './middleware/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  // Clean shutdown hooks to release sockets and database connections immediately
  app.enableShutdownHooks();

  // CORS configuration
  const isProduction = process.env.NODE_ENV === 'production';

  const envOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map((url) => url.trim()).filter(Boolean)
    : [];

  // Localhost origins are only allowed outside production
  const devOrigins = isProduction ? [] : ['http://localhost:5173', 'http://localhost:5174'];
  const allowedOrigins = [...new Set([...devOrigins, ...envOrigins])];

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests without an origin (curl, mobile apps, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      // Check explicitly allowed origins (configured FRONTEND_URL entries, and dev origins outside production)
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow localhost with any development port in non-production environments only
      if (
        !isProduction &&
        /^http:\/\/localhost:\d+$/.test(origin)
      ) {
        return callback(null, true);
      }

      // In production, allow approved Vercel preview domains only when an approved pattern is configured
      const vercelPattern = process.env.VERCEL_PREVIEW_PATTERN;
      if (vercelPattern) {
        try {
          const previewRegex = new RegExp(vercelPattern);
          if (previewRegex.test(origin)) {
            return callback(null, true);
          }
        } catch {
          // If regex is invalid, proceed to block
        }
      }

      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Centralized Exception Filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Render production port and host binding
  const port = Number(process.env.PORT) || 3001;

  await app.listen(port, '0.0.0.0');

  logger.log(
    `🚀 Portfolio backend running on port ${port} (environment: ${process.env.NODE_ENV || 'development'})`,
  );
}

bootstrap();
