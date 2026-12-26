import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AmountInput } from './AmountInput';
import { Breakdown } from './Breakdown';
import { OtpInput } from './OtpInput';
import { VisualBankCard } from './VisualBankCard';
import type { CardOffer } from '../../types/domain';

describe('AmountInput', () => {
  it('accepts manual typing, rejects letters, chips fill/add', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState('1000');
      const paise = Math.round((parseFloat(value) || 0) * 100);
      return <AmountInput value={value} onChange={setValue} amountPaise={paise} error="" />;
    }
    render(<Harness />);
    const input = screen.getByLabelText(/order amount/i);
    await user.clear(input);
    await user.type(input, '2500x');
    expect(input).toHaveValue('2500');
    await user.click(screen.getByRole('button', { name: '+₹1,000' }));
    expect(input).toHaveValue('3500');
    await user.click(screen.getByRole('button', { name: '₹10,000' }));
    expect(input).toHaveValue('10000');
  });
  it('shows inline validation error', () => {
    render(
      <AmountInput value="10" onChange={vi.fn()} amountPaise={1000} error="Minimum for this card is ₹100." />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Minimum');
    expect(screen.getByLabelText(/order amount/i)).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Breakdown', () => {
  it('shows discount, ₹5 fee, net hold and net saving', () => {
    render(<Breakdown amountPaise={100_000} discountPaise={10_000} feePaise={500} />);
    expect(screen.getByText('₹1,000')).toBeInTheDocument();
    expect(screen.getByText('−₹100')).toBeInTheDocument();
    expect(screen.getByText('+₹5.00')).toBeInTheDocument();
    expect(screen.getByText('₹1,005')).toBeInTheDocument();
    expect(screen.getByText(/You save ₹95/)).toBeInTheDocument();
  });
});

describe('OtpInput', () => {
  it('entry advances, paste fills all, backspace moves back', async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState('');
      return <OtpInput value={value} onChange={setValue} />;
    }
    render(<Harness />);
    const first = screen.getByLabelText('OTP digit 1');
    await user.click(first);
    await user.paste('123456');
    expect(screen.getByLabelText('OTP digit 6')).toHaveValue('6');
    await user.clear(screen.getByLabelText('OTP digit 6'));
    await user.type(screen.getByLabelText('OTP digit 6'), '{backspace}');
    expect(screen.getByLabelText('OTP digit 5')).toHaveFocus();
  });
});

const offer: CardOffer = {
  id: 1,
  bankId: 1,
  bankName: 'HDFC Bank',
  displayName: 'Millennia',
  tokenId: 'tok_1',
  maskedPan: '****-****-****-4242',
  network: 'VISA',
  cardType: 'CREDIT',
  discountBasisPoints: 1000,
  maxDiscountPaise: 50_000,
  minAmountPaise: 10_000,
  maxAmountPaise: 5_000_000,
  dailyLimitPaise: 2_000_000,
  monthlyLimitPaise: 10_000_000,
  merchants: ['AMAZON'],
  active: true,
  bankMaintenance: false,
  estimatedDiscountPaise: 10_000,
  commissionPaise: 500,
};

describe('VisualBankCard', () => {
  it('renders masked card, saving, eligibility; click selects', async () => {
    const onClick = vi.fn();
    render(<VisualBankCard offer={offer} index={0} selected={false} onClick={onClick} />);
    expect(screen.getByText('•••• •••• •••• 4242')).toBeInTheDocument();
    expect(screen.getByText('Save ₹100')).toBeInTheDocument();
    expect(screen.getByText(/Eligible/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });
  it('shows maintenance and inactive states, selected pressed', () => {
    render(<VisualBankCard offer={{ ...offer, bankMaintenance: true, active: false }} index={0} selected />);
    expect(screen.getByText('Bank maintenance')).toBeInTheDocument();
    expect(screen.getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });
});

import { LedgerTable } from './LedgerTable';
import { TicketTable } from './TicketTable';
import { PreCheckChecklist } from './PreCheckChecklist';
import { Stepper } from './Stepper';
import { Modal } from '../ui/Modal';

describe('tables, checklist, stepper, modal', () => {
  it('ledger table searches and expands', async () => {
    const user = userEvent.setup();
    render(
      <LedgerTable
        searchable
        entries={[
          {
            id: 1,
            reference: 'TXN-1',
            walletId: 7,
            direction: 'CREDIT',
            bucket: 'AVAILABLE',
            entryType: 'SEED_FUNDING',
            amountPaise: 1_000_000,
            description: 'seed',
            createdAt: '2026-12-26T10:00:00Z',
          },
        ]}
      />,
    );
    expect(screen.getByText('+₹10,000')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/search reference/i), 'nope');
    expect(screen.getByText(/No ledger entries/)).toBeInTheDocument();
  });
  it('ticket table filters by status', async () => {
    const user = userEvent.setup();
    render(
      <TicketTable
        tickets={[
          {
            id: 1,
            userId: 1,
            transactionId: 9,
            category: 'OTP',
            summary: 'failed otp',
            status: 'OPEN',
            resolution: null,
            createdAt: '2026-12-26T10:00:00Z',
          },
          {
            id: 2,
            userId: 1,
            transactionId: 10,
            category: 'X',
            summary: 'done',
            status: 'RESOLVED',
            resolution: 'ok',
            createdAt: '2026-12-26T10:00:00Z',
          },
        ]}
      />,
    );
    await user.selectOptions(screen.getByDisplayValue('All statuses'), 'OPEN');
    expect(screen.getByText('failed otp')).toBeInTheDocument();
    expect(screen.queryByText('done')).not.toBeInTheDocument();
  });
  it('pre-check checklist shows verdict and rules', () => {
    render(
      <PreCheckChecklist
        cardName="Millennia"
        busy={false}
        rules={[
          { label: 'Card active', ok: true },
          { label: 'Bank health', ok: false },
        ]}
        precheck={{
          status: 'REJECTED',
          code: 'BANK_MAINTENANCE',
          message: 'Down',
          estimatedDiscountPaise: 0,
          commissionPaise: 500,
          totalPayablePaise: 100500,
          suggestedCardId: 5,
        }}
      />,
    );
    expect(screen.getByText(/REJECTED/)).toBeInTheDocument();
    expect(screen.getByText(/Suggested alternative card #5/)).toBeInTheDocument();
  });
  it('stepper and modal esc-close', async () => {
    const onClose = vi.fn();
    render(
      <>
        <Stepper step={2} />
        <Modal open onClose={onClose} title="Hello">
          <p>body</p>
        </Modal>
      </>,
    );
    expect(screen.getByText(/Step 2 of 4/)).toBeInTheDocument();
    await userEvent.setup().keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
