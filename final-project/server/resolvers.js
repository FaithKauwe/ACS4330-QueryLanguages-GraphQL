import bcrypt from 'bcryptjs'
import { GraphQLError } from 'graphql'
import { signToken, requireAuth, requireOwnerOrAdmin } from './auth.js'

const DEFAULT_PAGE_SIZE = 10
const MAX_PAGE_SIZE = 10

// "Opaque" cursor: a value the client cannot inspect, parse, or build itself—
// the client only passes the exact string back in `after` or `before`.
// Base64 is NOT encryption; it simply signals that the internal format (_id)
// is an implementation detail the server is free to change later.
const encodeCursor = (id) => Buffer.from(String(id), 'utf8').toString('base64')

function decodeCursor(cursor) {
  const decoded = Buffer.from(cursor, 'base64').toString('utf8')
  const isValidObjectId = /^[a-f0-9]{24}$/i.test(decoded)
  if (!isValidObjectId || encodeCursor(decoded) !== cursor) {
    throw new GraphQLError('Invalid pagination cursor', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  return decoded
}

function dateToString(value) {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  return d.toISOString().slice(0, 10)
}

// MongoDB does not guarantee a fixed row order unless we sort explicitly.
// The server sorts by _id (already indexed) on every page request, filters
// relative to the cursor _id, and returns the edges + pageInfo wrapper to the client.
async function paginateItems(FrozenItem, baseFilter, { first, after, last, before }) {
  const hasForward = first != null || after != null
  const hasBackward = last != null || before != null
  if (hasForward && hasBackward) {
    throw new GraphQLError(
      'Cannot combine forward (first/after) and backward (last/before) pagination arguments',
      { extensions: { code: 'BAD_USER_INPUT' } },
    )
  }

  // Back arrow sends last/before; initial load and Next arrow send first/after.
  const isBackward = hasBackward
  const requested = isBackward ? last : first
  if (requested != null && requested < 1) {
    throw new GraphQLError('Pagination size (first/last) must be at least 1', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const limit = Math.min(requested ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)

  // Filter rows by _id relative to the decoded cursor so Mongo jumps directly to the
  // next or previous chunk instead of loading the entire table.
  const filter = { ...baseFilter }
  if (isBackward && before) {
    filter._id = { $lt: decodeCursor(before) }
  } else if (!isBackward && after) {
    filter._id = { $gt: decodeCursor(after) }
  }

  // Forward (Next arrow): sort ascending (_id: 1) to grab rows right after `after`.
  // Backward (Back arrow): sort descending (_id: -1) so .limit() grabs the rows
  // immediately before `before`, not the very first rows in the table.
  // Always ask Mongo for `limit + 1` rows (e.g. 11) so we can tell if another
  // page exists in that direction without running a second DB query.
  const docs = await FrozenItem.find(filter)
    .sort({ _id: isBackward ? -1 : 1 })
    .limit(limit + 1)
    .exec()

  // If the extra (11th) row came back, there is another page in this direction.
  // Drop that extra row before returning, and reverse backward results so they
  // are back in ascending _id display order for the client.
  const hasExtra = docs.length > limit
  const pageDocs = hasExtra ? docs.slice(0, limit) : docs
  if (isBackward) pageDocs.reverse()

  const edges = pageDocs.map((item) => ({
    cursor: encodeCursor(item.id),
    node: item,
  }))

  // Populate pageInfo for the client's Next/Back arrows:
  // - Forward: hasNextPage comes from the extra row; hasPreviousPage is true if `after` was sent.
  // - Backward: hasPreviousPage comes from the extra row; hasNextPage is true if `before` was sent.
  // - startCursor / endCursor are the first and last cursors on this page.
  return {
    edges,
    pageInfo: {
      hasNextPage: isBackward ? Boolean(before) : hasExtra,
      hasPreviousPage: isBackward ? hasExtra : Boolean(after),
      startCursor: edges.length ? edges[0].cursor : null,
      endCursor: edges.length ? edges[edges.length - 1].cursor : null,
    },
  }
}

const resolvers = {
  Query: {
    me: (_, __, { user, User }) => (user ? User.findById(user.userId).exec() : null),
    items: (_, args, { FrozenItem }) => paginateItems(FrozenItem, {}, args),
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
    items: (category, args, { FrozenItem }) => {
      return paginateItems(FrozenItem, { categoryId: category.id }, args)
    },
  },
  Freezer: {
    items: (freezer, args, { FrozenItem }) => {
      return paginateItems(FrozenItem, { freezerId: freezer.id }, args)
    },
  },
}

export default resolvers
