import bcrypt from 'bcryptjs'
import { GraphQLError } from 'graphql'
import { signToken, requireAuth, requireOwnerOrAdmin } from './auth.js'

function dateToString(value) {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return d.toISOString().slice(0, 10)
}

const resolvers = {
  Query: {
    me: (_, __, { user, User }) => (user ? User.findById(user.userId).exec() : null),
    items: (_, __, { FrozenItem }) => FrozenItem.find().exec(),
    item: (_, { id }, { FrozenItem }) => FrozenItem.findById(id).exec(),
    itemsByName: (_, { search }, { FrozenItem }) => {
      return FrozenItem.find({
        name: { $regex: search, $options: 'i' },
      }).exec()
    },
    expiringSoon: (_, { months }, { FrozenItem }) => {
      const cutoff = new Date()
      cutoff.setMonth(cutoff.getMonth() - months)
      return FrozenItem.find({ frozenOn: { $lte: cutoff } }).exec()
    },
    categories: (_, __, { Category }) => Category.find().exec(),
    category: (_, { id }, { Category }) => Category.findById(id).exec(),
    freezers: (_, __, { Freezer }) => Freezer.find().exec(),
    freezer: (_, { id }, { Freezer }) => Freezer.findById(id).exec(),
  },
  Mutation: {
    register: async (_, { email, password }, { User }) => {
      if (password.length < 8) {
        throw new GraphQLError('Password must be at least 8 characters', {
          extensions: { code: 'BAD_USER_INPUT' },
        })
      }
      const existing = await User.findOne({ email })
      if (existing) {
        throw new GraphQLError('Email already in use', {
          extensions: { code: 'BAD_USER_INPUT' },
        })
      }
      const passwordHash = await bcrypt.hash(password, 10)
      const user = await User.create({ email, passwordHash })
      return { token: signToken(user), user }
    },

    login: async (_, { email, password }, { User }) => {
      const user = await User.findOne({ email })
      const valid = user && (await bcrypt.compare(password, user.passwordHash))
      if (!valid) {
        throw new GraphQLError('Invalid email or password', {
          extensions: { code: 'UNAUTHENTICATED' },
        })
      }
      return { token: signToken(user), user }
    },

    addItem: (_, { name, frozenOn, weight, categoryId, freezerId }, context) => {
      const user = requireAuth(context)
      return context.FrozenItem.create({
        name,
        frozenOn,
        weight,
        categoryId,
        freezerId,
        createdBy: user.userId,
      })
    },

    deleteItem: async (_, { id }, context) => {
      const item = await context.FrozenItem.findById(id)
      if (!item) return null
      requireOwnerOrAdmin(context, item)
      await item.deleteOne()
      return item
    },
  },
  FrozenItem: {
    frozenOn: (item) => dateToString(item.frozenOn),
    category: (item, _, { Category }) => Category.findById(item.categoryId).exec(),
    freezer: (item, _, { Freezer }) => Freezer.findById(item.freezerId).exec(),
    createdBy: (item, _, { User }) => (item.createdBy ? User.findById(item.createdBy).exec() : null),
  },
  Category: {
    items: (category, _, { FrozenItem }) => {
      return FrozenItem.find({ categoryId: category.id }).exec()
    },
  },
  Freezer: {
    items: (freezer, _, { FrozenItem }) => {
      return FrozenItem.find({ freezerId: freezer.id }).exec()
    },
  },
}

export default resolvers
