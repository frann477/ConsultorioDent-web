import 'reflect-metadata'
import './config/env'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { configureApp } from './app.setup'

// Punto de entrada del backend: configuración global, Swagger/Scalar y arranque HTTP.
async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET es obligatorio en producción.')
  }
  const app = await NestFactory.create(AppModule)
  configureApp(app)

  await app.listen(Number(process.env.PORT || 3000), '0.0.0.0')
}

void bootstrap()
