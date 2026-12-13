import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import RuleBreakdown from '../components/RuleBreakdown.jsx';

describe('RuleBreakdown', () => {
  it('lists each fired rule with its weight and evidence', () => {
    render(
      <RuleBreakdown
        score={80}
        rules={[
          {
            key: 'new_device_high_amount',
            weight: 30,
            detail: '₹25,000 sent from a device not previously seen',
          },
          { key: 'high_amount', weight: 30, detail: '₹25,000 is 55.6x the payer average' },
          { key: 'new_payee_high_amount', weight: 20, detail: 'First payment to this payee' },
        ]}
      />,
    );
    expect(screen.getByText('new device high amount')).toBeInTheDocument();
    expect(screen.getByText(/55\.6x the payer average/)).toBeInTheDocument();
    expect(screen.getAllByText('+30')).toHaveLength(2);
    expect(screen.getByText('80 / 100')).toBeInTheDocument();
  });

  it('says so when nothing fired', () => {
    render(<RuleBreakdown rules={[]} score={0} />);
    expect(screen.getByText(/No rules fired/)).toBeInTheDocument();
  });
});
