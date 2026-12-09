# Freezer tracker

A GraphQL + React app for tracking what is in my kitchen freezer and garage freezer: item name, date frozen, weight, category, and which freezer it is in.

Docs in this folder:
- [PROPOSAL.md](PROPOSAL.md) — original project idea
- [PLAN.md](PLAN.md) — MongoDB models, reference vs. embed choices, and why I picked cursor pagination
- [LIST-QUERY-AND-PAGINATION.md](LIST-QUERY-AND-PAGINATION.md) (and [LIST-QUERY-AND-PAGINATION.html](LIST-QUERY-AND-PAGINATION.html)) — table setup, GraphQL vs. Mongo queries, and cursor pagination shape notes

## What is built

- **MongoDB Atlas + Mongoose:** four collections/tables (`frozenitems`, `categories`, `freezers`, `users`). `FrozenItem` stores ID references (`categoryId`, `freezerId`, `createdBy`) instead of embedding copies. First run seeds categories, freezers, and 19 real freezer items if the database is empty.
- **Auth + ownership:** JWT `register`, `login`, and `me` with hashed passwords (`bcrypt`). Anyone can view and page through items. Adding or deleting items requires logging in, and deleting checks ownership (`createdBy`) or admin role.
- **Apollo cache + optimistic UI:** `addItem` updates the cached connection via `cache.modify` / `writeFragment`, and `deleteItem` removes the edge and evicts the item from `InMemoryCache`, so adds and deletes show up right away and roll back if the server rejects them.
- **Relay-style cursor pagination:** `Query.items`, `Category.items`, and `Freezer.items` return a `FrozenItemConnection` (`edges` + `pageInfo`) sorted by `_id`, capped at 10 items per page, using opaque base64 cursors, `first`/`after` for the Next arrow, `last`/`before` for the Back arrow, and `BAD_USER_INPUT` errors for invalid argument combinations or malformed cursors.

## Setup (run locally)

Needs **Node 20+**. Use **two terminals**. Only one Apollo server can run on port **4000** at a time (do not run the Pets server at the same time).

### 1. Add server environment variables

Create `final-project/server/.env` (do not commit this file):

```env
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=any_long_random_string
```

### 2. Start the API

```bash
cd final-project/server
npm install
npm start
```

You should see `Connected to MongoDB` and `Server ready at: http://localhost:4000/`. Apollo Sandbox is at `http://localhost:4000/` if you want to run GraphQL queries by hand.

### 3. Start the React app

In a second terminal:

```bash
cd final-project/client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) (or the local URL Vite prints).

## How to use it

1. Click the freezer **door** to open it.
2. The Pyrex tubs are actions:
   - **See what’s in there** — full paginated list (10 items per page with **← Back** and **Next →** arrows) plus name search
   - **See protein / vegetable / …** — server-paginated list for one category (`Category.items`)
   - **Use these soon** — items frozen 6 months or longer
   - **Add an item** — add a pack to Kitchen or Garage (requires login)
   - **Use an item** — paginated list with **Eat / toss** buttons to delete items from MongoDB (requires login; only shows for items you own or seeded items without an owner)
3. **Back to the freezer** returns to the door.

### Test account

Register any account from the **Register** button at the top of the app (any email + password of at least 8 characters, for example `demo@freezer.test` / `freezer123`) to test adding and deleting items.

## Deployment status

The production code prep lives on the `deployment-prep` branch (Express 5 mounted at `/graphql`, `process.env.PORT`, `CLIENT_ORIGIN` CORS config, `node server.js` start script, and `VITE_GRAPHQL_HTTP` in the React client), and MongoDB Atlas Network Access was configured for hosting. Live deployment was skipped because GitHub sign-in/auth loops blocked account access across Render, Railway, and Vercel.

## If something does not load

- **Port 4000 already in use:** stop any other running server (`Ctrl+C`), then start `final-project/server` again.
- **Client cannot reach the server:** make sure `final-project/server` is running on port 4000 and not the Pets server.
- **`npm start` / `npm run dev` says no `package.json`:** run those commands inside `final-project/server` or `final-project/client`, not inside `final-project/`.
