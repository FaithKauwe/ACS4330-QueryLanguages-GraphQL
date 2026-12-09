import { ApolloServer } from '@apollo/server'
import { expressMiddleware } from '@as-integrations/express5'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import 'dotenv/config'
import typeDefs from './schema.js'
import resolvers from './resolvers.js'
import seed from './seed.js'
import FrozenItem from './models/FrozenItem.js'
import Category from './models/Category.js'
import Freezer from './models/Freezer.js'
import User from './models/User.js'
import { getUserFromToken } from './auth.js'

await mongoose.connect(process.env.MONGO_URI)
console.log('Connected to MongoDB')

await seed({ Category, Freezer, FrozenItem })

const server = new ApolloServer({ typeDefs, resolvers })
await server.start()

const app = express()

// Locally, CLIENT_ORIGIN is unset so origin: true allows local dev requests.
// In production (Render), set CLIENT_ORIGIN to the Vercel URL (no trailing slash).
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : true

app.get('/', (_req, res) => {
  res.send('Freezer GraphQL API running at /graphql')
})

app.use(
  '/graphql',
  cors({ origin: allowedOrigins }),
  express.json(),
  expressMiddleware(server, {
    context: async ({ req }) => ({
      user: getUserFromToken(req.headers.authorization),
      FrozenItem,
      Category,
      Freezer,
      User,
    }),
  }),
)

const port = Number(process.env.PORT) || 4000
app.listen(port, () => {
  console.log(`Server ready at: http://localhost:${port}/graphql`)
})
