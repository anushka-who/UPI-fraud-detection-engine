import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import { useAuth } from '../context/AuthContext.jsx';

vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

function renderAt(roles) {
  return render(
    <MemoryRouter initialEntries={['/secret']}>
      <Routes>
        <Route path="/login" element={<p>login page</p>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute roles={roles}>
              <p>secret content</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => vi.resetAllMocks());

  it('redirects anonymous visitors to the login page', () => {
    useAuth.mockReturnValue({ user: null, loading: false });
    renderAt();
    expect(screen.getByText('login page')).toBeInTheDocument();
  });

  it('shows a loading state while the session is being restored', () => {
    useAuth.mockReturnValue({ user: null, loading: true });
    renderAt();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('lets any signed-in user through when no role is required', () => {
    useAuth.mockReturnValue({ user: { role: 'analyst' }, loading: false });
    renderAt();
    expect(screen.getByText('secret content')).toBeInTheDocument();
  });

  it('blocks analysts from admin-only pages', () => {
    useAuth.mockReturnValue({ user: { role: 'analyst' }, loading: false });
    renderAt(['admin']);
    expect(screen.getByText('Not authorised')).toBeInTheDocument();
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  });

  it('admits admins to admin-only pages', () => {
    useAuth.mockReturnValue({ user: { role: 'admin' }, loading: false });
    renderAt(['admin']);
    expect(screen.getByText('secret content')).toBeInTheDocument();
  });
});
