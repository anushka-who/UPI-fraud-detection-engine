import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import axios from 'axios';
import App from './App.jsx';

vi.mock('axios');

describe('App', () => {
  it('shows API health from /api/health', async () => {
    axios.get.mockResolvedValue({ data: { status: 'ok', db: 'up' } });
    render(<App />);
    expect(await screen.findByTestId('health')).toHaveTextContent('API: ok');
  });
});
