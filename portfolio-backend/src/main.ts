
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './middleware/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');

  // Clean shutdown hooks
  app.enableShutdownHooks();

  // CORS configuration
  const isProduction = process.env.NODE_ENV === 'production';

  // Read allowed frontend origins from environment variables
  const envOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL
      .split(',')
      .map((url) => url.trim().replace(/\/+$/, ''))
      .filter(Boolean)
    : [];

  // Explicitly allow the production Netlify frontend
  const productionOrigins = [
    'https://maibub-portfolio.netlify.app',
  ];

  // Localhost origins are allowed only outside production
  const devOrigins = isProduction
    ? []
    : [
      'http://localhost:5173',
      'http://localhost:5174',
    ];

  const allowedOrigins = [
    ...new Set([
      ...devOrigins,
      ...envOrigins,
      ...productionOrigins,
    ]),
  ];

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests without an origin
      if (!origin) {
        return callback(null, true);
      }

      // Allow explicitly configured frontend origins
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow localhost with any port in development
      if (
        !isProduction &&
        /^http:\/\/localhost:\d+$/.test(origin)
      ) {
        return callback(null, true);
      }

      // Allow approved Vercel preview domains if configured
      const vercelPattern = process.env.VERCEL_PREVIEW_PATTERN;

      if (isProduction && vercelPattern) {
        try {
          const previewRegex = new RegExp(vercelPattern);

          if (previewRegex.test(origin)) {
            return callback(null, true);
          }
        } catch {
          logger.warn('Invalid VERCEL_PREVIEW_PATTERN configuration.');
        }
      }

      logger.warn(`CORS blocked origin: ${origin}`);

      return callback(new Error(`CORS blocked origin: ${origin}`));
    },

    methods: [
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],

    credentials: true,
  });

  // Centralized exception filter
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
    `Portfolio backend running on port ${port} (environment: ${process.env.NODE_ENV || 'development'})`,
  );
}

bootstrap();
