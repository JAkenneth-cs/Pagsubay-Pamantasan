import { useState, type FormEvent } from 'react';
import { HelpCircle, Send } from 'lucide-react';
import { FAQ_QUICK_PROMPTS } from '../data/registrarFaq';
import { askRegistrarFaq } from '../lib/aiClient';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

export function RegistrarFaqWidget() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask about Registrar document requirements, pickup rules, account verification, or office hours.',
    },
  ]);

  async function submitQuestion(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const result = await askRegistrarFaq(question);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: result.answer,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion(input);
  }

  return (
    <section
      aria-label="Registrar FAQ Assistant"
      className="bg-white border border-[#DCD9D0] rounded-md overflow-hidden flex flex-col"
    >
      <div className="px-5 py-4 bg-[#1E3A5F] text-white flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-sm bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
          <HelpCircle className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-semibold tracking-tight leading-tight">
            Registrar FAQ Assistant
          </h2>
          <p className="text-xs text-white/75 mt-0.5">
            Answers strictly from official Registrar guidelines
          </p>
        </div>
      </div>

      <div className="p-4 space-y-2.5 min-h-[260px] max-h-[420px] overflow-y-auto bg-[#F7F6F3]/60">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`text-sm leading-relaxed px-3.5 py-2.5 rounded-sm ${
              msg.role === 'user'
                ? 'bg-[#1E3A5F] text-white ml-8'
                : 'bg-white text-[#1C2024] border border-[#E2E0DA] mr-6'
            }`}
          >
            {msg.text}
          </div>
        ))}

        {loading && (
          <div className="text-xs text-[#555E68] px-3.5 py-2.5 bg-white border border-[#E2E0DA] rounded-sm mr-6">
            Checking Registrar FAQ...
          </div>
        )}

        {messages.length === 1 && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-medium text-[#555E68]">Common questions</div>
            <div className="flex flex-wrap gap-2">
              {FAQ_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  className="text-left text-xs px-3 py-1.5 bg-white hover:bg-[#EEF3F8] text-[#1E3A5F] border border-[#C9C6BE] rounded-sm transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="p-3 border-t border-[#E2E0DA] bg-white flex items-center gap-2"
      >
        <label htmlFor="faq-input" className="sr-only">
          Ask a registrar FAQ question
        </label>
        <input
          id="faq-input"
          type="text"
          maxLength={400}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about pickup rules, TOR requirements, office hours..."
          className="flex-1 px-3 py-2 text-sm bg-white border border-[#C9C6BE] rounded-sm focus:outline-none focus:border-[#1E3A5F]"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2 bg-[#1E3A5F] hover:bg-[#162C49] disabled:opacity-50 text-white text-sm font-medium rounded-md inline-flex items-center gap-1.5 transition-colors"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}
