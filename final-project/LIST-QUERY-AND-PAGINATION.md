# Freezer: lists vs pages

**Visual copy (open in a browser):** [`LIST-QUERY-AND-PAGINATION.html`](./LIST-QUERY-AND-PAGINATION.html)

In Cursor, this `.md` file is source. To see it formatted here: Command Palette (`Cmd+Shift+P`) → **Markdown: Open Preview to the Side**. GitHub also renders this file when you turn the repo in.

Working note for the pagination requirement. Source: current `final-project/server` schema and Mongoose models.

**Goal:** understand what a “list query” is in this app, and what “page” means for the spec — before we write pagination. Protein is a filter on FrozenItem, not its own collection/table.

| | |
| --- | --- |
| Mongo collections/tables | 4 |
| GraphQL Query fields | 8 |
| Fields that return many FrozenItems | 4 (`items` + nested `category.items`/`freezer.items` use cursor pagination) |

---

## 1. Current collections/tables (Mongo)

One database named `freezer`. Four collections/tables. A pack row does not store a second copy of the category, freezer, or user. It stores **IDs (refs)** that point at those other tables (like a SQL foreign key).

```mermaid
flowchart LR
  frozenitems["frozenitems\nthe packs — categoryId, freezerId, createdBy"]
  categories["categories\nProtein, Vegetable, …"]
  freezers["freezers\nKitchen, Garage"]
  users["users\naccounts (auth)"]
  frozenitems --> categories
  frozenitems --> freezers
  frozenitems --> users
```

**What we do: IDs (refs).** A chicken pack might store `categoryId` = the Protein row’s id. Protein still lives once, in `categories`. Asking GraphQL for the category name is a follow-up lookup, not a copy sitting inside the pack.

**What we do not do: embed.** Embed would mean stuffing the whole Protein object (name, id, …) inside every pack document. Then “rename Protein” would mean editing every pack. We are not doing that.

FrozenItem row: `name`, `frozenOn`, `weight`, `categoryId`, `freezerId`, `createdBy`. `Category.items` and `Freezer.items` are not stored arrays on those rows — nested resolvers run `FrozenItem.find`.

---

## 2. GraphQL Query fields vs Mongo

You do not have only one query. You have **eight Query fields**. Four of them return a list of FrozenItem. Those four are the list queries. Pagination has to land on at least one of them (or a new field that is still “items, in pages”).

| GraphQL Query field | Returns | Typical Mongo | List of packs? |
| --- | --- | --- | --- |
| `items(first, after, last, before)` | `FrozenItemConnection!` | `frozenitems.find(...)` — paged by cursor (10 per page) | Yes — cursor-paged |
| `item(id)` | `FrozenItem` | `frozenitems.findById` | No — one document |
| `itemsByName(search)` | `[FrozenItem!]!` | find name regex | Yes — unpaged |
| `expiringSoon(months)` | `[FrozenItem!]!` | find `frozenOn` ≤ cutoff | Yes — unpaged |
| `categories` / `category(id)` | Category list / one | `categories.find` / `findById` | No (unless you also ask `items`) |
| `freezers` / `freezer(id)` | Freezer list / one | `freezers.find` / `findById` | No (unless you also ask `items`) |
| `me` | `User` | `users.findById` from JWT | No |

### Nested lists (same packs, different door)

Nested fields `category.items` and `freezer.items` are not extra Query names. Each runs `FrozenItem.find` by `categoryId` or `freezerId`, using the same cursor connection shape as `Query.items`.

---

## 3. API shape of the root `Query` (and connection types)

One root type. Eight fields on it. `items` is a field, not the root.

```graphql
type PageInfo {
  hasNextPage: Boolean!
  hasPreviousPage: Boolean!
  startCursor: String
  endCursor: String
}

type FrozenItemEdge {
  cursor: String!
  node: FrozenItem!
}

type FrozenItemConnection {
  edges: [FrozenItemEdge!]!
  pageInfo: PageInfo!
}

type Query {
  me: User
  items(first: Int, after: String, last: Int, before: String): FrozenItemConnection!
  item(id: ID!): FrozenItem
  itemsByName(search: String!): [FrozenItem!]!
  expiringSoon(months: Int!): [FrozenItem!]!
  categories: [Category!]!
  category(id: ID!): Category
  freezers: [Freezer!]!
  freezer(id: ID!): Freezer
}

type Category {
  id: ID!
  name: String!
  items(first: Int, after: String, last: Int, before: String): FrozenItemConnection!
}

type Freezer {
  id: ID!
  name: String!
  items(first: Int, after: String, last: Int, before: String): FrozenItemConnection!
}
```

A client can pick any of those fields in one request.

> **Note on `type FrozenItemConnection`:** the connection wrapper object is made up of `edges` and `pageInfo`, where each edge is a cursor/node pair and each node is one `FrozenItem` (one row/record from the `frozenitems` collection/table).

---

## 4. API shape of `items` (the main list)

> **Terminology note:** first, after, last, and before are arguments on the items field (inputs you pass inside items(...)), while edges, cursor, node, and pageInfo (hasNextPage, endCursor, hasPreviousPage, startCursor) are fields returned in the response.

Example query shape:

```graphql
items(first: Int, after: String, last: Int, before: String) {
  edges {
    cursor
    node {
      id
      name
      frozenOn
      weight
      category { id name }
      freezer { id name }
      createdBy { id }
    }
  }
  pageInfo {
    hasNextPage
    endCursor
    hasPreviousPage
    startCursor
  }
}
```

---

## 5. List query + page requirement (the bar)

**List query.** A Query (or nested field) that returns many FrozenItems. Today that is `items`, `itemsByName`, `expiringSoon`, plus nested `Category.items` / `Freezer.items`. Protein is not its own query; it is items whose category is Protein.

**Page.** The server returns only a chunk. The server also has a max so the client cannot ask for the whole collection/table. Spec: at least one such list.

### Decided

- Page `items`, and also nested `category.items` / `freezer.items`
- 10 items per page (with a server max cap)
- UI: Next arrow and Back arrow
- Style: **Cursor pagination (Relay-style)** with both forward (`first`, `after`) and backward (`last`, `before`) arguments so the server handles both Next arrow and Back arrow. *(Note for `PLAN.md`: offset would be simpler for a single-user freezer, but we chose cursor for production-style practice.)*
