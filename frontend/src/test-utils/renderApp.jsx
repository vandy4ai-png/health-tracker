import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import App from '../App.jsx'
import { AuthProvider } from '../context/AuthContext.jsx'

function CurrentPath() {
  return <output data-testid="current-path">{useLocation().pathname}</output>
}

/** Render the whole app, as main.jsx does, starting at the given address. */
export function renderApp(path = '/') {
  const user = userEvent.setup()
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
        <CurrentPath />
      </AuthProvider>
    </MemoryRouter>,
  )
  return { user, ...view }
}

export const currentPath = () => screen.getByTestId('current-path').textContent
