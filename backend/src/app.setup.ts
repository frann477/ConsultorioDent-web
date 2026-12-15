import { ValidationPipe, type INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import type { Request, Response } from 'express'

const SCALAR_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Sonrisa · Referencia API (Scalar)</title>
  </head>
  <body>
    <script id="api-reference" data-url="/docs-json"></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
  </body>
</html>`

const parseCorsOrigins = (rawOrigins?: string): string[] | true => {
  const value = (rawOrigins || 'http://localhost:5173,http://localhost:8080').trim()
  if (value === '*') return true
  return value.split(',').map((origin) => origin.trim()).filter(Boolean)
}

// Configura prefijo, CORS, validación, Swagger UI y Scalar sobre una instancia NestJS.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api')
  const expressApp = app.getHttpAdapter().getInstance()
  expressApp.set('trust proxy', process.env.TRUST_PROXY === 'true' || Boolean(process.env.VERCEL))

  app.enableCors({
    origin: parseCorsOrigins(process.env.CORS_ORIGINS),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })

  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }))

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Sonrisa · API de clínica dental')
      .setDescription('API de pacientes, odontólogos, citas, usuarios, seguridad y reportes PDF.')
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  )

  const swaggerOptions = process.env.VERCEL
    ? {
        customCssUrl: 'https://unpkg.com/swagger-ui-dist@5/swagger-ui.css',
        customJs: [
          'https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js',
          'https://unpkg.com/swagger-ui-dist@5/swagger-ui-standalone-preset.js',
        ],
      }
    : undefined

  SwaggerModule.setup('docs', app, document, swaggerOptions)

  expressApp.get('/reference', (_req: Request, res: Response) => {
    res.type('text/html').send(SCALAR_HTML)
  })
}
