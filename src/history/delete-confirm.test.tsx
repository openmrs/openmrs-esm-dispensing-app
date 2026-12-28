import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import DeleteConfirmModal from './delete-confirm.modal';

const defaultProps = {
  isOpen: true,
  title: 'Delete dispense record',
  message: 'Are you sure you want to delete this record?',
  onClose: vi.fn(),
  onDelete: vi.fn(),
};

describe('DeleteConfirmModal', () => {
  it('shows the title and message', () => {
    render(<DeleteConfirmModal {...defaultProps} />);

    expect(screen.getByText(defaultProps.title)).toBeInTheDocument();
    expect(screen.getByText(defaultProps.message)).toBeInTheDocument();
  });

  it('calls onClose when Cancel is clicked', async () => {
    const user = userEvent.setup();
    render(<DeleteConfirmModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(defaultProps.onClose).toHaveBeenCalledTimes(1);
    expect(defaultProps.onDelete).not.toHaveBeenCalled();
  });

  it('calls onDelete when Delete is clicked', async () => {
    const user = userEvent.setup();
    render(<DeleteConfirmModal {...defaultProps} />);

    await user.click(screen.getByRole('button', { name: /Delete/i }));

    expect(defaultProps.onDelete).toHaveBeenCalledTimes(1);
    expect(defaultProps.onClose).not.toHaveBeenCalled();
  });
});
