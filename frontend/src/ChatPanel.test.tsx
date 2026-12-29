import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from './ChatPanel';
import { streamChat } from './api';
import { libraryItem } from './test/fixtures';

vi.mock('./api', () => ({ streamChat: vi.fn() }));

const alpha = libraryItem({ arxiv_id: '2301.00001', title: 'Alpha Paper' });

beforeEach(() => {
  vi.mocked(streamChat).mockReset();
});

describe('ChatPanel', () => {
  it('starts a new chat with the New button', async () => {
    const user = userEvent.setup();
    vi.mocked(streamChat).mockImplementation(async (_ids, _messages, handlers) => {
      handlers.onToken('An answer');
      handlers.onDone();
    });
    render(
      <ChatPanel
        isOpen
        onOpenChange={vi.fn()}
        selectedPapers={[alpha]}
        onClearSelection={vi.fn()}
        onDeselect={vi.fn()}
      />
    );

    await user.type(screen.getByPlaceholderText('Ask a question…'), 'hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('An answer');
    await user.click(screen.getByRole('button', { name: 'New' }));

    expect(screen.queryByText('An answer')).not.toBeInTheDocument();
  });
});
