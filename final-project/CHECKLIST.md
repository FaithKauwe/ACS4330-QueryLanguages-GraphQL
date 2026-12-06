# Freezer project — remaining work

Project only. Pets lesson challenges are skipped (Bernadette: tracker gets a checkmark, not GH challenge links).

Mitchell: subscriptions are **not** required. “At least one of subscription *or* DataLoader” is treated as **stretch**, not a must.

Tracker leftover: **Final Repo** (live URLs + repo when deployed).

**Ports:** freezer API `4000` (later `/graphql`), client `5173`. Don’t run Pets on 4000 at the same time.

---

## Still required

### Pagination (Advanced W4)

- [x] Paginate the **items** list (cursor/Relay on `items`, `Category.items`, `Freezer.items`), with a **capped** page size (10) and a stable `_id` sort
- [x] Matching UI: Back / Next arrows (page controls)
- [x] One sentence in `PLAN.md` on why that pagination style

### Express (needed to deploy — not subscriptions)

- [ ] Switch freezer server to **Express**, GraphQL at `/graphql`
- [ ] `process.env.PORT` (hosting will set this)
- [ ] Client talks to that `/graphql` URL (not only `http://localhost:4000/`)

### Deploy (Advanced W7)

- [ ] Server hosted (Render, Railway, or similar)
- [ ] Client hosted (Vercel, Netlify, or similar)
- [ ] Atlas Network Access allows the host (`0.0.0.0/0` is typical for school)
- [ ] Secrets only in the host dashboard — **never commit `.env`**
- [ ] Client GraphQL URL from `VITE_…` env vars (not hardcoded localhost)

### README + tracker

- [ ] `final-project/README.md`: live client URL, live server URL, a **test account** (email + password), what’s done, how to run locally (example env names only)
- [ ] Paste repo + live URL in the tracker (**Final Repo**)

### Presentation (10 min, deployed app, no slides)

- [ ] Demo (3): register, log in, main freezer features
- [ ] Schema (2): types, one relationship, one embed-vs-reference call
- [ ] Deep-dive (3): auth **or** pagination (not subscriptions)
- [ ] Reflection (2): what was hardest / what you’d change

---

## Stretch (skip unless extra time)

- [ ] GraphQL subscriptions
- [ ] DataLoader on a nested resolver
- [ ] Cursor/Relay pagination if you already shipped offset
- [ ] QR stickers / scan in-out
- [ ] Field-level email privacy
- [ ] Pets W4–W6 challenges

---

## Already done (short)

Last term: in-memory GraphQL freezer, React door/packs UI, proposal.

This term:

- Mongo + Mongoose (`FrozenItem`, `Category`, `Freezer`); `categoryId` / `freezerId` **referenced**; nested resolvers; validation; `PLAN.md`
- Apollo cache: add via `cache.modify`, delete via `evict`; **optimistic** add (and delete)
- JWT `register` / `login` / `me`; hashed passwords; token on context
- Add/delete require login; **ownership** on eat/toss (`createdBy`); UI hides those actions when logged out
- Loading/error UI already in the client

Not done until the list at the top is: pagination, Express `/graphql`, deploy, README URLs, presentation.
