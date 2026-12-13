import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Login from '../pages/Login.jsx';
import { useAuth } from '../context/AuthContext.jsx';

vi.mock('../context/AuthContext.jsx', () => ({ useAuth: vi.fn() }));

const setup = () =>
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  );

describe('Login', () => {
  beforeEach(() => vi.resetAllMocks());

  it('submits the credentials to login()', async () => {
    const login = vi.fn().mockResolvedValue({ role: 'analyst' });
    useAuth.mockReturnValue({ user: null, login });
    setup();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'analyst@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-pw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(login).toHaveBeenCalledWith('analyst@example.com', 'secret-pw'));
  });

  it('shows the server error message when sign-in fails', async () => {
    const login = vi.fn().mockRejectedValue({
      response: { data: { error: { message: 'Incorrect email or password' } } },
    });
    useAuth.mockReturnValue({ user: null, login });
    setup();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Incorrect email or password'),
    );
  });
});
