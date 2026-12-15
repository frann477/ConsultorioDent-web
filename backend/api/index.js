require('reflect-metadata')
const { NestFactory } = require('@nestjs/core')
const { AppModule } = require('../dist/app.module')
const { configureApp } = require('../dist/app.setup')

let cachedHandlerPromise

async function getHandler() {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = (async () => {
      if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET es obligatorio en producción.')
      }
      const app = await NestFactory.create(AppModule)
      configureApp(app)
      await app.init()
      return app.getHttpAdapter().getInstance()
    })().catch((error) => {
      cachedHandlerPromise = undefined
      throw error
    })
  }
  return cachedHandlerPromise
}

// Entrypoint serverless para Vercel Functions; reutiliza la instancia NestJS entre peticiones.
module.exports = async (req, res) => {
  const handler = await getHandler()
  return handler(req, res)
}
