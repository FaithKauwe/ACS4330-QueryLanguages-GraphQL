import { useState } from 'react'
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import { LOGIN, REGISTER, ME } from './queries.js'

export default function Auth() {
  const client = useApolloClient()
  const { data } = useQuery(ME)
  const [login, { error: loginError }] = useMutation(LOGIN)
  const [register, { error: registerError }] = useMutation(REGISTER)
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const saveToken = async (token) => {
    localStorage.setItem('token', token)
    await client.resetStore()
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    try {
      const { data } = await login({ variables: { email, password } })
      await saveToken(data.login.token)
    } catch {
      // error is shown below
    }
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    try {
      const { data } = await register({ variables: { email, password } })
      await saveToken(data.register.token)
    } catch {
      // error is shown below
    }
  }

  const handleLogout = async () => {
    localStorage.removeItem('token')
    await client.resetStore()
  }

  if (data?.me) {
    return (
      <p className="lede">
        Logged in as {data.me.email}{' '}
        <button type="button" className="ghost" onClick={handleLogout}>Log out</button>
      </p>
    )
  }

  const error = mode === 'login' ? loginError : registerError

  return (
    <div className="auth">
      <form className="search" onSubmit={mode === 'login' ? handleLogin : handleRegister}>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" required />
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" required />
        <button type="submit">{mode === 'login' ? 'Log in' : 'Register'}</button>
      </form>
      {error && <p className="error" role="alert">{error.message}</p>}
      <button type="button" className="ghost" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'Need an account? Register' : 'Have an account? Log in'}
      </button>
    </div>
  )
}
