import { gql } from '@apollo/client'

export const GET_ITEMS = gql`
  query GetItems($first: Int, $after: String, $last: Int, $before: String) {
    items(first: $first, after: $after, last: $last, before: $before) {
      edges {
        cursor
        node {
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
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
    }
  }
`

export const ME = gql`
  query Me {
    me { id email role }
  }
`

export const LOGIN = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
      user { id email role }
    }
  }
`

export const REGISTER = gql`
  mutation Register($email: String!, $password: String!) {
    register(email: $email, password: $password) {
      token
      user { id email role }
    }
  }
`

export const GET_CATEGORIES = gql`
  query GetCategories {
    categories {
      id
      name
    }
  }
`

export const GET_FREEZERS = gql`
  query GetFreezers {
    freezers {
      id
      name
    }
  }
`

export const GET_CATEGORY_ITEMS = gql`
  query GetCategoryItems($id: ID!, $first: Int, $after: String, $last: Int, $before: String) {
    category(id: $id) {
      id
      name
      items(first: $first, after: $after, last: $last, before: $before) {
        edges {
          cursor
          node {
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
        }
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
      }
    }
  }
`

export const ITEMS_BY_NAME = gql`
  query ItemsByName($search: String!) {
    itemsByName(search: $search) {
      id
      name
      frozenOn
      weight
      category {
        name
      }
      freezer {
        name
      }
    }
  }
`

export const EXPIRING_SOON = gql`
  query ExpiringSoon($months: Int!) {
    expiringSoon(months: $months) {
      id
      name
      frozenOn
      weight
      category {
        name
      }
      freezer {
        name
      }
    }
  }
`

export const ADD_ITEM = gql`
  mutation AddItem(
    $name: String!
    $frozenOn: String!
    $weight: Float!
    $categoryId: ID!
    $freezerId: ID!
  ) {
    addItem(
      name: $name
      frozenOn: $frozenOn
      weight: $weight
      categoryId: $categoryId
      freezerId: $freezerId
    ) {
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
  }
`

export const DELETE_ITEM = gql`
  mutation DeleteItem($id: ID!) {
    deleteItem(id: $id) {
      id
      name
    }
  }
`
