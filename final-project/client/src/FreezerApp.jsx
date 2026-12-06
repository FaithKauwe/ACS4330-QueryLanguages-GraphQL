import { useState } from 'react'
import { gql } from '@apollo/client'
import { useQuery, useLazyQuery, useMutation } from '@apollo/client/react'
import {
  GET_ITEMS,
  GET_CATEGORY_ITEMS,
  GET_CATEGORIES,
  GET_FREEZERS,
  ITEMS_BY_NAME,
  EXPIRING_SOON,
  ADD_ITEM,
  DELETE_ITEM,
  ME
} from './queries'
import Auth from './Auth.jsx'
import './FreezerApp.css'

function canToss(item, me) {
  if (!me) return false
  if (me.role === 'admin') return true
  if (!item.createdBy) return true
  return item.createdBy.id === me.id
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

const CAT_PACK = ['#f4d35e', '#7dce82', '#6ec6ff', '#ff9f7a', '#d4a5ff', '#ffd166']
const PAGE_SIZE = 10

function PaginationControls({ pageNum, pageInfo, loading, onPrev, onNext }) {
  return (
    <div className="pagination">
      <button
        type="button"
        className="ghost"
        disabled={!pageInfo.hasPreviousPage || loading}
        onClick={onPrev}
      >
        ← Back
      </button>
      <span className="page-label">
        Page {pageNum}
        {loading ? ' (loading…)' : ''}
      </span>
      <button
        type="button"
        className="ghost"
        disabled={!pageInfo.hasNextPage || loading}
        onClick={onNext}
      >
        Next →
      </button>
    </div>
  )
}

function ItemTable({ items, onDelete, deleting, me }) {
  if (!items.length) {
    return <p>Nothing in here.</p>
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Date in</th>
          <th>Lbs</th>
          <th>Category</th>
          <th>Freezer</th>
          {onDelete ? <th></th> : null}
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} style={{ opacity: String(item.id).startsWith('temp-') ? 0.5 : 1 }}>
            <td>{item.name}</td>
            <td>{item.frozenOn}</td>
            <td>{item.weight}</td>
            <td>{item.category?.name}</td>
            <td>{item.freezer?.name}</td>
            {onDelete ? (
              <td>
                {canToss(item, me) ? (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => onDelete(item)}
                >
                  Eat / toss
                </button>
                ) : null}
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function FreezerApp() {
  const [view, setView] = useState('home')
  const [doorOpen, setDoorOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [frozenOn, setFrozenOn] = useState(today())
  const [weight, setWeight] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [freezerId, setFreezerId] = useState('')
  const [formError, setFormError] = useState(null)
  const [useSearchResults, setUseSearchResults] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState(null)
  const [pageVars, setPageVars] = useState({ first: PAGE_SIZE })
  const [pageNum, setPageNum] = useState(1)

  const itemsQuery = useQuery(GET_ITEMS, {
    variables: pageVars,
    skip: Boolean(categoryFilter),
  })
  const categoryItemsQuery = useQuery(GET_CATEGORY_ITEMS, {
    variables: { id: categoryFilter?.id, ...pageVars },
    skip: !categoryFilter,
  })
  const { data: meData } = useQuery(ME)
  const me = meData?.me
  const categoriesQuery = useQuery(GET_CATEGORIES)
  const freezersQuery = useQuery(GET_FREEZERS)

  const [runSearch, searchQuery] = useLazyQuery(ITEMS_BY_NAME, {
    fetchPolicy: 'network-only'
  })
  const [runSoon, soonQuery] = useLazyQuery(EXPIRING_SOON, {
    fetchPolicy: 'network-only'
  })

  // Apollo's InMemoryCache stores query results so optimistic adds show up immediately
  // before the server responds. Because `items` is now a connection ({ edges, pageInfo }),
  // we update the cached connection shape here and then refetch for real server cursors.
  const [addItem, addState] = useMutation(ADD_ITEM, {
    refetchQueries: ['GetItems', 'GetCategoryItems'],
    update(cache, { data }) {
      if (!data?.addItem) return
      // Write the new FrozenItem into Apollo's normalized cache so we get a reference to it.
      const newRef = cache.writeFragment({
        data: data.addItem,
        fragment: gql`
          fragment NewItem on FrozenItem {
            id
            name
            frozenOn
            weight
            category {
              id
              name
            }
            freezer {
              id
              name
            }
            createdBy { id }
          }
        `,
      })
      cache.modify({
        fields: {
          items(existing, { readField }) {
            if (!existing) return existing
            const edges = readField('edges', existing) ?? []
            const existingPageInfo = readField('pageInfo', existing)
            // If the cached last page still has room (< 10 items), append the new edge
            // so the optimistic item appears right away; otherwise mark hasNextPage true.
            if (edges.length < PAGE_SIZE && !existingPageInfo?.hasNextPage) {
              return {
                ...existing,
                edges: [
                  ...edges,
                  { __typename: 'FrozenItemEdge', cursor: '', node: newRef },
                ],
              }
            }
            return {
              ...existing,
              pageInfo: existingPageInfo
                ? { ...existingPageInfo, hasNextPage: true }
                : existingPageInfo,
            }
          },
        },
      })
    },
  })

  // Optimistic delete = remove the item from the UI immediately (assuming the delete
  // will succeed) instead of waiting for the server; Apollo rolls it back if the request fails.
  // Here we strip the item's edge from the cached connection first (so no edge points at a
  // missing node), evict the normalized FrozenItem + run gc(), then refetch so the server
  // backfills the page and refreshes cursors/pageInfo.
  const [deleteItem, deleteState] = useMutation(DELETE_ITEM, {
    refetchQueries: ['GetItems', 'GetCategoryItems'],
    update(cache, _result, { variables }) {
      cache.modify({
        fields: {
          items(existing, { readField }) {
            if (!existing) return existing
            const edges = readField('edges', existing) ?? []
            return {
              ...existing,
              edges: edges.filter((edge) => {
                const node = readField('node', edge)
                return readField('id', node) !== variables.id
              }),
            }
          },
        },
      })
      cache.evict({
        id: cache.identify({ __typename: 'FrozenItem', id: variables.id }),
      })
      cache.gc()
    },
  })

  const categories = categoriesQuery.data?.categories ?? []
  const freezers = freezersQuery.data?.freezers ?? []

  const showingSearch = useSearchResults && searchQuery.data
  const activeQuery = categoryFilter ? categoryItemsQuery : itemsQuery
  const activeConnection = categoryFilter
    ? (categoryItemsQuery.data?.category?.items ?? categoryItemsQuery.previousData?.category?.items)
    : (itemsQuery.data?.items ?? itemsQuery.previousData?.items)
  const pageItems = (activeConnection?.edges ?? []).map((e) => e.node)
  const pageInfo = activeConnection?.pageInfo ?? {
    hasNextPage: false,
    hasPreviousPage: false,
    startCursor: null,
    endCursor: null,
  }
  const list = showingSearch ? searchQuery.data.itemsByName : pageItems

  const loadError =
    itemsQuery.error?.message ||
    categoryItemsQuery.error?.message ||
    categoriesQuery.error?.message ||
    freezersQuery.error?.message
  const loading = activeQuery.loading && !activeConnection

  async function handleAdd(e) {
    e.preventDefault()
    setFormError(null)
    const lbs = parseFloat(weight)
    if (!name.trim() || !categoryId || !freezerId || Number.isNaN(lbs)) {
      setFormError('Fill in name, weight, category, and freezer.')
      return
    }
    const category = categories.find((c) => c.id === categoryId)
    const freezer = freezers.find((f) => f.id === freezerId)
    try {
      await addItem({
        variables: {
          name: name.trim(),
          frozenOn,
          weight: lbs,
          categoryId,
          freezerId
        },
        optimisticResponse: {
          addItem: {
            __typename: 'FrozenItem',
            id: `temp-${Date.now()}`,
            name: name.trim(),
            frozenOn,
            weight: lbs,
            category: {
              __typename: 'Category',
              id: categoryId,
              name: category?.name ?? '',
            },
            freezer: {
              __typename: 'Freezer',
              id: freezerId,
              name: freezer?.name ?? '',
            },
            createdBy: me ? { __typename: 'User', id: me.id } : null,
          },
        },
      })
      setName('')
      setWeight('')
      setFrozenOn(today())
      setCategoryFilter(null)
      resetPagination()
      setView('list')
    } catch (err) {
      setFormError(err.message || 'Could not add item.')
    }
  }

  function handleSearch(e) {
    e.preventDefault()
    const q = search.trim()
    if (!q) return
    runSearch({ variables: { search: q } })
    setUseSearchResults(true)
  }

  async function handleDelete(item) {
    setFormError(null)
    try {
      await deleteItem({
        variables: { id: item.id },
        optimisticResponse: {
          deleteItem: {
            __typename: 'FrozenItem',
            id: item.id,
            name: item.name,
          },
        },
      })
    } catch (err) {
      setFormError(err.message || 'Could not delete.')
    }
  }

  function resetPagination() {
    setPageVars({ first: PAGE_SIZE })
    setPageNum(1)
  }

  function handleNextPage() {
    if (!pageInfo.hasNextPage || !pageInfo.endCursor) return
    setPageVars({ first: PAGE_SIZE, after: pageInfo.endCursor })
    setPageNum((n) => n + 1)
  }

  function handlePrevPage() {
    if (!pageInfo.hasPreviousPage || !pageInfo.startCursor) return
    setPageVars({ last: PAGE_SIZE, before: pageInfo.startCursor })
    setPageNum((n) => Math.max(1, n - 1))
  }

  function goHome() {
    setView('home')
    setFormError(null)
    setUseSearchResults(false)
    setSearch('')
    setCategoryFilter(null)
    resetPagination()
  }

  function openList(category = null) {
    setCategoryFilter(category)
    setUseSearchResults(false)
    setSearch('')
    resetPagination()
    setView('list')
  }

  return (
    <div className="FreezerApp">
      <h1>What’s in the freezer</h1>
      <p className="lede">Open the door, then pick a pack — that’s the menu, not the food.</p>
      <Auth />

      {loading ? <p>Loading…</p> : null}
      {loadError ? (
        <p className="error">Can’t reach the server. Is it running on port 4000? {loadError}</p>
      ) : null}
      {formError ? <p className="error">{formError}</p> : null}
      {addState.error ? <p className="error">{addState.error.message}</p> : null}

      {view === 'home' ? (
        <>
          <p className="hint">Click the door to open it.</p>
          <div className="row">
            <div className="unit">
              <div className={doorOpen ? 'cabinet open' : 'cabinet'}>
                <div className="interior">
                  <div className="shelf">
                    <div className="shelf-label">Look</div>
                    <div className="shelf-packs">
                      <button
                        type="button"
                        className="pack action"
                        style={{ '--lid': '#f4d35e' }}
                        onClick={() => openList()}
                      >
                        See what’s in there
                        <small>Kitchen + garage</small>
                      </button>
                    </div>
                  </div>
                  <div className="shelf shelf-type">
                    <div className="shelf-label">By type</div>
                    <div className="shelf-packs">
                      {categories.map((c, i) => (
                        <button
                          key={c.id}
                          type="button"
                          className={
                            ['dessert', 'fruit'].includes(c.name.toLowerCase())
                              ? 'pack action pack-narrow'
                              : 'pack action'
                          }
                          style={{ '--lid': CAT_PACK[i % CAT_PACK.length] }}
                          onClick={() => openList(c)}
                        >
                          See {c.name.toLowerCase()}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="pack action"
                        style={{ '--lid': '#ff6b6b' }}
                        onClick={() => {
                          runSoon({ variables: { months: 6 } })
                          setView('soon')
                        }}
                      >
                        Use these soon
                        <small>About 6 months in</small>
                      </button>
                    </div>
                  </div>
                  <div className="shelf">
                    <div className="shelf-label">Change</div>
                    <div className="shelf-packs">
                      {me ? (
                      <button
                        type="button"
                        className="pack action"
                        style={{ '--lid': '#7dce82' }}
                        onClick={() => setView('add')}
                      >
                        Add an item
                        <small>Opens a form</small>
                      </button>
                      ) : (
                        <p className="lede">Log in to add or toss packs.</p>
                      )}
                      {me ? (
                      <button
                        type="button"
                        className="pack action"
                        style={{ '--lid': '#ff9f7a' }}
                        onClick={() => {
                          setCategoryFilter(null)
                          resetPagination()
                          setView('use')
                        }}
                      >
                        Use an item
                        <small>Eat / toss</small>
                      </button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="door"
                  aria-expanded={doorOpen}
                  aria-label={doorOpen ? 'Close freezer' : 'Open freezer'}
                  onClick={() => setDoorOpen((open) => !open)}
                >
                  <span className="door-label">{doorOpen ? '' : 'Open'}</span>
                  <span className="handle" />
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      {view === 'list' ? (
        <section className="panel">
          <button type="button" className="ghost" onClick={goHome}>
            ← Back to the freezer
          </button>
          <h2>{categoryFilter ? `See ${categoryFilter.name.toLowerCase()}` : 'What’s in there'}</h2>
          {!categoryFilter ? (
            <>
              <form className="search" onSubmit={handleSearch}>
                <input
                  type="text"
                  placeholder="Search (e.g. chicken)"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button type="submit">Search</button>
                {showingSearch ? (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      setSearch('')
                      setUseSearchResults(false)
                      resetPagination()
                    }}
                  >
                    Show all
                  </button>
                ) : null}
              </form>
              {searchQuery.loading ? <p>Searching…</p> : null}
            </>
          ) : null}
          <ItemTable items={list} />
          {!showingSearch ? (
            <PaginationControls
              pageNum={pageNum}
              pageInfo={pageInfo}
              loading={activeQuery.loading}
              onPrev={handlePrevPage}
              onNext={handleNextPage}
            />
          ) : null}
        </section>
      ) : null}

      {view === 'soon' ? (
        <section className="panel">
          <button type="button" className="ghost" onClick={goHome}>
            ← Back to the freezer
          </button>
          <h2>Use these soon</h2>
          <p className="lede">Frozen about 6 months or longer — eat these first.</p>
          {soonQuery.loading ? <p>Loading…</p> : null}
          {soonQuery.error ? <p className="error">{soonQuery.error.message}</p> : null}
          <ItemTable items={soonQuery.data?.expiringSoon ?? []} />
        </section>
      ) : null}

      {view === 'use' ? (
        <section className="panel">
          <button type="button" className="ghost" onClick={goHome}>
            ← Back to the freezer
          </button>
          <h2>Use an item</h2>
          <p className="lede">Eat / toss takes it out of the list.</p>
          <ItemTable
            items={pageItems}
            onDelete={handleDelete}
            deleting={deleteState.loading}
            me={me}
          />
          <PaginationControls
            pageNum={pageNum}
            pageInfo={pageInfo}
            loading={activeQuery.loading}
            onPrev={handlePrevPage}
            onNext={handleNextPage}
          />
        </section>
      ) : null}

      {view === 'add' ? (
        <section className="panel">
          <button type="button" className="ghost" onClick={goHome}>
            ← Back to the freezer
          </button>
          <h2>Put something in</h2>
          <form className="add" onSubmit={handleAdd}>
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Date in
              <input type="date" value={frozenOn} onChange={(e) => setFrozenOn(e.target.value)} />
            </label>
            <label>
              Weight (lbs)
              <input
                type="number"
                step="0.1"
                min="0"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </label>
            <label>
              Category
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Choose…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Which freezer
              <select value={freezerId} onChange={(e) => setFreezerId(e.target.value)}>
                <option value="">Kitchen or garage…</option>
                {freezers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={addState.loading}>
              {addState.loading ? 'Saving…' : 'Add'}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  )
}

export default FreezerApp
