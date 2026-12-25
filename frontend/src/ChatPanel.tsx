import { FormEvent, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamChat } from './api';
import { Icon } from './components/Icon';
import type { ChatMessage, LibraryItem } from './types';

type Props = {
  selectedPapers: LibraryItem[];
  onClearSelection: () => void;
  onDeselect: (arxivId: string) => void;
};

function isMobileWidth(): boolean {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

export function ChatPanel({ selectedPapers, onClearSelection, onDeselect }: Props): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(isMobileWidth());
  const [isFullscreen, setIsFullscreen] = useState(isMobileWidth());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    function handleResize(): void {
      const mobile = isMobileWidth();
      setIsMobile(mobile);
      if (mobile) setIsFullscreen(true);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const lockScroll = isOpen && isFullscreen && isMobile;
    document.body.style.overflow = lockScroll ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, isFullscreen, isMobile]);

  const hasSelection = selectedPapers.length > 0;
  const canSend = hasSelection && input.trim().length > 0 && !streaming;

  function handleOpen(): void {
    setIsOpen(true);
    if (isMobile) setIsFullscreen(true);
  }

  function handleClose(): void {
    setIsOpen(false);
    if (!isMobile) setIsFullscreen(false);
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!canSend) return;

    const userMessage: ChatMessage = { role: 'user', content: input.trim() };
    const next = [...messages, userMessage, { role: 'assistant' as const, content: '' }];
    setMessages(next);
    setInput('');
    setError(null);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamChat(
      selectedPapers.map((p) => p.arxiv_id),
      [...messages, userMessage],
      {
        onToken: (text) => {
          setMessages((prev) => {
            const copy = prev.slice();
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant') {
              copy[copy.length - 1] = { ...last, content: last.content + text };
            }
            return copy;
          });
        },
        onDone: () => {
          setStreaming(false);
        },
        onError: (message) => {
          setError(message);
          setStreaming(false);
          setMessages((prev) => {
            const copy = prev.slice();
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant' && last.content === '') {
              copy.pop();
            }
            return copy;
          });
        },
        signal: controller.signal
      }
    );
  }

  function handleClearChat(): void {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setStreaming(false);
  }

  const panelSizeClass = isFullscreen
    ? 'bottom-0 right-0 w-screen h-[100dvh] rounded-none'
    : 'bottom-(--chat-bottom) right-7 w-[420px] max-w-[calc(100vw-3.5rem)] h-[660px] max-h-[calc(100dvh-var(--chat-bottom)-1.75rem)] rounded-[1.75rem]';
  const headerButtonClass =
    'inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-sm font-semibold hover:bg-on-bar/15 focus-visible:outline-on-bar';

  return (
    <div className="[--chat-bottom:calc(var(--tab-bar-space)+var(--player-space)+1.25rem)]">
      <div
        className={`fixed z-50 flex flex-col overflow-hidden bg-surface shadow-float origin-bottom-right transition-[transform,opacity,width,height,bottom,right,border-radius] duration-300 ease-out
          ${panelSizeClass}
          ${isOpen ? 'scale-100 opacity-100 visible' : 'scale-0 opacity-0 invisible pointer-events-none'}`}
      >
        <header
          className={`flex items-center gap-1 bg-bar pr-2.5 pb-3.5 pl-5.5 text-on-bar ${
            isFullscreen ? 'pt-[calc(env(safe-area-inset-top,0px)+0.875rem)]' : 'pt-3.5'
          }`}
        >
          <h2 className="min-w-0 flex-1 truncate text-[1.375rem]">
            {hasSelection ? `Chat with ${selectedPapers.length} paper${selectedPapers.length > 1 ? 's' : ''}` : 'Chat'}
          </h2>
          {messages.length > 0 && (
            <button type="button" className={headerButtonClass} onClick={handleClearChat}>
              New
            </button>
          )}
          {hasSelection && (
            <button type="button" className={headerButtonClass} onClick={onClearSelection}>
              Clear
            </button>
          )}
          <button
            type="button"
            className={`${headerButtonClass} max-md:hidden`}
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? 'Exit fullscreen' : 'Expand'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Expand chat'}
          >
            <Icon name={isFullscreen ? 'collapse' : 'expand'} />
          </button>
          <button type="button" className={headerButtonClass} onClick={handleClose} title="Close" aria-label="Close chat">
            <Icon name="close" />
          </button>
        </header>

        {hasSelection && (
          <div className="flex flex-wrap gap-2 px-5 pt-4">
            {selectedPapers.map((p) => (
              <button
                key={p.arxiv_id}
                type="button"
                onClick={() => onDeselect(p.arxiv_id)}
                title="Remove from chat"
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-cover bg-canvas px-3 text-[0.8125rem] font-semibold hover:text-bad"
              >
                <span className="max-w-[14ch] truncate">{p.title}</span>
                <Icon name="close" className="size-3.5" />
              </button>
            ))}
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4">
          {!hasSelection && (
            <p className="text-[0.9375rem] text-muted">
              Select up to 5 completed papers from the library to start chatting.
            </p>
          )}
          {hasSelection && messages.length === 0 && (
            <p className="text-[0.9375rem] text-muted">
              Ask a question about the selected paper{selectedPapers.length > 1 ? 's' : ''}.
            </p>
          )}
          <div className="space-y-3.5">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`min-w-0 rounded-row text-[0.9375rem] ${
                    m.role === 'user'
                      ? 'max-w-[85%] whitespace-pre-wrap rounded-br-[5px] bg-marigold px-4 py-3 leading-[1.4] font-medium text-on-marigold'
                      : 'max-w-full rounded-bl-[5px] bg-canvas px-4.5 py-4 leading-[1.55]'
                  }`}
                >
                  {m.role === 'user' ? (
                    m.content || ''
                  ) : m.content ? (
                    <div className="chat-markdown">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    </div>
                  ) : streaming && i === messages.length - 1 ? (
                    '…'
                  ) : (
                    ''
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {error && <p className="px-5 py-2 text-sm font-medium text-bad">{error}</p>}

        <form
          onSubmit={handleSubmit}
          className={`mx-4 mt-2 flex items-end rounded-[1.6875rem] border-[1.5px] border-line py-1 pr-1 pl-5 outline-offset-2 outline-ink has-[textarea:focus-visible]:outline-2 ${
            isFullscreen ? 'mb-[calc(env(safe-area-inset-bottom,0px)+1.125rem)]' : 'mb-4.5'
          }`}
        >
          <textarea
            className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-base outline-none"
            rows={1}
            aria-label="Ask a question"
            placeholder={hasSelection ? 'Ask a question…' : 'Select papers first'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e as unknown as FormEvent);
              }
            }}
            disabled={!hasSelection || streaming}
          />
          <button
            type="submit"
            aria-label="Send"
            className="grid size-11 flex-none place-items-center rounded-full bg-ink text-on-ink disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canSend}
          >
            {streaming ? '…' : <Icon name="send" />}
          </button>
        </form>
      </div>

      <button
        type="button"
        onClick={handleOpen}
        className={`fixed right-4 bottom-(--chat-bottom) z-40 inline-flex h-14 items-center gap-2.5 rounded-full bg-bar px-6 font-semibold text-on-bar transition-all duration-300 md:right-7
          ${isOpen ? 'opacity-0 invisible pointer-events-none scale-90' : 'opacity-100 visible scale-100'}`}
        aria-label="Open chat"
      >
        <Icon name="chat" />
        Chat{selectedPapers.length > 0 ? ` (${selectedPapers.length})` : ''}
      </button>
    </div>
  );
}
