import { FormEvent, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { streamChat, type ChatStatus } from './api';
import { ChatDrawing } from './components/ChatDrawing';
import { addPart, addStep, isEmpty, toMessage } from './lib/chat';
import { SuggestedPaperCard, type Processing } from './components/SuggestedPaperCard';
import { MAX_CHAT_PAPERS } from './lib/constants';
import type { ChatEntry, LibraryItem } from './types';

type Props = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  selectedPapers: LibraryItem[];
  onClearSelection: () => void;
  onDeselect: (arxivId: string) => void;
  processing: Processing;
};

const STATUS_TEXT: Record<ChatStatus, string> = {
  connecting: 'Connecting. This can take a minute if the server was asleep…',
  thinking: 'Claude is thinking…',
  searching: 'Claude is looking through your library…',
  searching_arxiv: 'Claude is searching arXiv…',
  reading: 'Claude is reading…',
  retrying: 'Claude hit a problem and is trying again…'
};
const WHATS_NEW = 'What’s new for me?';

function isMobileWidth(): boolean {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

export function ChatPanel({
  isOpen,
  onOpenChange,
  selectedPapers,
  onClearSelection,
  onDeselect,
  processing
}: Props): JSX.Element {
  const [isMobile, setIsMobile] = useState(isMobileWidth());
  const [isFullscreen, setIsFullscreen] = useState(isMobileWidth());
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef<string | null>(null);
  const lastSendRef = useRef<{ history: ChatEntry[]; question: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, status]);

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
  const canSend = input.trim().length > 0 && !streaming;

  function handleClose(): void {
    onOpenChange(false);
    if (!isMobile) setIsFullscreen(false);
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!canSend) return;
    setInput('');
    void send(messages, input.trim());
  }

  function handleRetry(): void {
    if (lastSendRef.current) void send(lastSendRef.current.history, lastSendRef.current.question);
  }

  async function send(history: ChatEntry[], question: string): Promise<void> {
    lastSendRef.current = { history, question };
    const userMessage: ChatEntry = { role: 'user', parts: [question] };
    setMessages([...history, userMessage, { role: 'assistant', parts: [] }]);
    setError(null);
    setStatus(STATUS_TEXT.connecting);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamChat(
      selectedPapers.map((p) => p.arxiv_id),
      [...history, userMessage].map(toMessage),
      sessionRef.current,
      {
        onStatus: (next, paper) => setStatus(paper ? `Claude is reading “${paper}”…` : STATUS_TEXT[next]),
        onSession: (sessionId) => {
          sessionRef.current = sessionId;
        },
        onToken: (text) => {
          setStatus(null);
          setMessages((prev) => addPart(prev, text));
        },
        onDrawing: (title) => {
          setStatus('Claude is drawing…');
          setMessages((prev) => addPart(prev, { title, steps: [] }));
        },
        onStep: (step) => setMessages((prev) => addStep(prev, step)),
        onPapers: (papers) => setMessages((prev) => addPart(prev, papers)),
        onDone: () => {
          setStatus(null);
          setStreaming(false);
        },
        onError: (message) => {
          sessionRef.current = null;
          setError(message);
          setStatus(null);
          setStreaming(false);
          setMessages((prev) => (isEmpty(prev[prev.length - 1]) ? prev.slice(0, -1) : prev));
        },
        controller
      }
    );
  }

  function handleClearChat(): void {
    abortRef.current?.abort();
    sessionRef.current = null;
    setMessages([]);
    setError(null);
    setStatus(null);
    setStreaming(false);
  }

  const title = hasSelection ? `Chat (${selectedPapers.length})` : 'Chat';
  const panelSizeClass = isFullscreen
    ? 'bottom-0 right-0 w-screen h-[100dvh] rounded-none'
    : 'bottom-(--chat-bottom) right-7 w-[420px] max-w-[calc(100vw-3.5rem)] h-[660px] max-h-[calc(100dvh-var(--chat-bottom)-1.75rem)] rounded-[1.75rem]';
  const headerButtonClass =
    'h-11 min-w-11 rounded-full px-2 text-sm font-semibold hover:bg-on-bar/15 focus-visible:outline-on-bar';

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
            {title}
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
          >
            {isFullscreen ? 'Shrink' : 'Expand'}
          </button>
          <button type="button" className={headerButtonClass} onClick={handleClose} aria-label="Close chat">
            Close
          </button>
        </header>

        {hasSelection && (
          <div className="flex flex-wrap gap-2 px-5 pt-4">
            {selectedPapers.map((p) => (
              <button
                key={p.arxiv_id}
                type="button"
                onClick={() => onDeselect(p.arxiv_id)}
                className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-cover bg-canvas px-3 text-[0.8125rem] font-semibold hover:text-bad"
              >
                <span className="max-w-[14ch] truncate">{p.title}</span>
                <span className="font-medium text-muted">Remove</span>
              </button>
            ))}
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4">
          {messages.length === 0 && (
            <>
              <p className="text-[0.9375rem] text-muted">
                {hasSelection
                  ? `Ask a question about the selected paper${selectedPapers.length > 1 ? 's' : ''}.`
                  : `Ask anything about your library, or for new papers on arXiv. Claude finds the papers that fit. To choose them yourself, add up to ${MAX_CHAT_PAPERS} to the chat.`}
              </p>
              {!hasSelection && (
                <button type="button" className="soft-btn mt-3.5" onClick={() => void send([], WHATS_NEW)}>
                  {WHATS_NEW}
                </button>
              )}
            </>
          )}
          <div className="mx-auto max-w-[860px] space-y-3.5">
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
                    toMessage(m).content
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {m.parts.map((part, index) =>
                        typeof part === 'string' ? (
                          <div key={index} className="chat-markdown w-full">
                            {/* An image address could carry the conversation to another site. */}
                            <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']}>
                              {part}
                            </ReactMarkdown>
                          </div>
                        ) : Array.isArray(part) ? (
                          <div key={index} className="grid w-full gap-2.5">
                            {part.map((paper) => (
                              <SuggestedPaperCard key={paper.arxiv_id} paper={paper} processing={processing} />
                            ))}
                          </div>
                        ) : (
                          part.steps.length > 0 && (
                            <ChatDrawing
                              key={index}
                              drawing={part}
                              writing={streaming && i === messages.length - 1 && index === m.parts.length - 1}
                            />
                          )
                        )
                      )}
                      {status && i === messages.length - 1 && (
                        <p role="status" className="w-full text-muted">
                          {status}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-3 px-5 py-2 text-sm font-medium text-bad">
            <p className="flex-1">{error}</p>
            <button
              type="button"
              className="h-11 flex-none rounded-full border-[1.5px] border-line px-4 font-semibold text-ink"
              onClick={handleRetry}
            >
              Try again
            </button>
          </div>
        )}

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
            placeholder="Ask a question…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            disabled={streaming}
          />
          <button
            type="submit"
            className="h-11 flex-none rounded-full bg-ink px-5 text-[0.9375rem] font-semibold text-on-ink disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canSend}
          >
            Send
          </button>
        </form>
      </div>

      <button
        type="button"
        onClick={() => onOpenChange(true)}
        className={`fixed right-4 bottom-(--chat-bottom) z-40 hidden h-14 items-center rounded-full bg-bar px-6 font-semibold text-on-bar transition-all duration-300 md:right-7 md:inline-flex
          ${isOpen ? 'opacity-0 invisible pointer-events-none scale-90' : 'opacity-100 visible scale-100'}`}
        aria-label="Open chat"
      >
        {title}
      </button>
    </div>
  );
}
