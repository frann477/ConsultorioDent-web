import { ValidationPipe, type INestApplication } from '@nestjs/common'
import { apiReference } from '@scalar/nestjs-api-reference'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

const VERCEL_PREVIEW_HOST =
  /^consultorio-dent-(?:[a-z0-9]+-)*[a-z0-9]+-francis-f70a\.vercel\.app$/

const parseCorsOrigins = (rawOrigins?: string): Set<string> => {
  const configuredOrigins = (rawOrigins || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  if (configuredOrigins.includes('*')) {
    throw new Error('CORS_ORIGINS debe contener dominios específicos; no se permite "*".')
  }

  const origins = new Set(configuredOrigins)
  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173')
    origins.add('http://localhost:8080')
  }
  return origins
}

const isAllowedVercelPreview = (origin: string): boolean => {
  try {
    const url = new URL(origin)
    return url.protocol === 'https:' &&
      url.origin === origin &&
      VERCEL_PREVIEW_HOST.test(url.hostname)
  } catch {
    return false
  }
}

// Configura prefijo, CORS, validación y Swagger sobre NestJS.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api')
  const expressApp = app.getHttpAdapter().getInstance()
  expressApp.set('trust proxy', process.env.TRUST_PROXY === 'true')

  const allowedOrigins = parseCorsOrigins(process.env.CORS_ORIGINS)
  app.enableCors({
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.has(origin) || isAllowedVercelPreview(origin))
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
    preflightContinue: false,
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

  SwaggerModule.setup('docs', app, document)
  expressApp.use('/reference', apiReference({ content: document }))
}
