const typeDefs = `#graphql
  type User {
    id: ID!
    email: String!
    role: String!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  type FrozenItem {
    id: ID!
    name: String!
    frozenOn: String!
    weight: Float!
    category: Category!
    freezer: Freezer!
    createdBy: User
  }

  type Category {
    id: ID!
    name: String!
    items: [FrozenItem!]!
  }

  type Freezer {
    id: ID!
    name: String!
    items: [FrozenItem!]!
  }

  type Query {
    me: User
    items: [FrozenItem!]!
    item(id: ID!): FrozenItem
    itemsByName(search: String!): [FrozenItem!]!
    expiringSoon(months: Int!): [FrozenItem!]!
    categories: [Category!]!
    category(id: ID!): Category
    freezers: [Freezer!]!
    freezer(id: ID!): Freezer
  }

  type Mutation {
    register(email: String!, password: String!): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    addItem(
      name: String!
      frozenOn: String!
      weight: Float!
      categoryId: ID!
      freezerId: ID!
    ): FrozenItem!
    deleteItem(id: ID!): FrozenItem
  }
`

export default typeDefs
