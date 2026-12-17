import { ValidationPipe, type INestApplication } from '@nestjs/common'
import { apiReference } from '@scalar/nestjs-api-reference'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

const parseCorsOrigins = (rawOrigins?: string): string[] | true => {
  const value = (rawOrigins || 'http://localhost:5173,http://localhost:8080').trim()
  if (value === '*') return true
  return value.split(',').map((origin) => origin.trim()).filter(Boolean)
}

// Configura prefijo, CORS, validación y Swagger sobre NestJS.
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api')
  const expressApp = app.getHttpAdapter().getInstance()
  expressApp.set('trust proxy', process.env.TRUST_PROXY === 'true')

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

  SwaggerModule.setup('docs', app, document)
  expressApp.use('/reference', apiReference({ content: document }))
}
