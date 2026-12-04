import React, { useState, useRef, useEffect } from 'react';

/**
 * JS Console component for remote code execution on hooked browser.
 * Props:
 *   onSend(code) -> Promise - called when user submits JS code
 */
export default function Terminal({ onSend }) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState([]);
  const [sending, setSending] = useState(false);
  const [cmdHistory, setCmdHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const outputRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [history]);

  async function handleSend() {
    const code = input.trim();
    if (!code || sending) return;

    // Add to command history
    setCmdHistory((prev) => [code, ...prev.slice(0, 49)]);
    setHistoryIndex(-1);

    // Show command in output
    setHistory((prev) => [...prev, { type: 'cmd', text: code, time: new Date() }]);
    setInput('');
    setSending(true);

    try {
      const result = await onSend(code);
      const resultText = result
        ? (typeof result === 'string' ? result : JSON.stringify(result, null, 2))
        : '(task queued)';
      setHistory((prev) => [...prev, { type: 'result', text: resultText, time: new Date() }]);
    } catch (err) {
      setHistory((prev) => [...prev, { type: 'error', text: err.message, time: new Date() }]);
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }

    // Command history navigation
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdHistory.length > 0) {
        const newIdx = Math.min(historyIndex + 1, cmdHistory.length - 1);
        setHistoryIndex(newIdx);
        setInput(cmdHistory[newIdx]);
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex > 0) {
        const newIdx = historyIndex - 1;
        setHistoryIndex(newIdx);
        setInput(cmdHistory[newIdx]);
      } else {
        setHistoryIndex(-1);
        setInput('');
      }
    }
  }

  return (
    <div className="flex flex-col h-64">
      {/* Output area */}
      <div
        ref={outputRef}
        className="flex-1 overflow-y-auto bg-neutral-900 border border-gray-800 rounded-t-md p-3 font-mono text-xs space-y-1"
      >
        {history.length === 0 ? (
          <p className="text-gray-600">// Type JavaScript to execute on hooked browser</p>
        ) : (
          history.map((entry, i) => (
            <div key={i}>
              {entry.type === 'cmd' && (
                <div className="text-red-400">
                  <span className="text-gray-600 select-none">{'> '}</span>
                  {entry.text}
                </div>
              )}
              {entry.type === 'result' && (
                <div className="text-cyan-300 whitespace-pre-wrap pl-2 border-l border-gray-800">
                  {entry.text}
                </div>
              )}
              {entry.type === 'error' && (
                <div className="text-red-400 pl-2 border-l border-red-900">
                  {entry.text}
                </div>
              )}
            </div>
          ))
        )}
        {sending && (
          <div className="text-gray-600">Executing...</div>
        )}
      </div>

      {/* Input area */}
      <div className="flex">
        <span className="bg-gray-900 border-l border-b border-gray-800 px-2 py-2 text-red-500 font-mono text-xs select-none flex items-center">
          {'>'}
        </span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="document.cookie"
          disabled={sending}
          className="flex-1 bg-gray-900 border-b border-r border-gray-800 px-2 py-2
                     font-mono text-xs text-gray-200 placeholder-gray-700
                     focus:outline-none disabled:opacity-50"
        />
        <button
          onClick={handleSend}
          disabled={sending || !input.trim()}
          className="bg-red-700 hover:bg-red-600 disabled:bg-gray-800 disabled:text-gray-600
                     text-white text-xs px-3 py-2 rounded-br-md transition-colors font-medium"
        >
          Run
        </button>
      </div>
    </div>
  );
}
