import { useEffect, useRef, useState } from 'react'
import { Bot, Check, Sparkles } from 'lucide-react'

const SUGGESTIONS = [
  'Executive overview of revenue, profit, and margin',
  'Profitability by category with a waterfall',
  'Pipeline conversion funnel by stage',
  'Top 8 products by revenue as a bar chart',
  'Ribbon of category mix over time',
  'Revenue by region and channel',
]

export function Copilot({ messages, busy, onPrompt }) {
  const [text, setText] = useState('')
  const end = useRef(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages, busy])

  function submit(event) {
    event.preventDefault()
    const prompt = text.trim()
    if (!prompt || busy) return
    setText('')
    onPrompt(prompt)
  }

  return (
    <div className="copilot">
      <div className="thread">
        {messages.length === 0 && (
          <div className="suggest">
            <p>Describe a report. The agent reads the model, previews the measure, and places a full page you can still drag.</p>
            {SUGGESTIONS.map((prompt) => (
              <button key={prompt} type="button" onClick={() => onPrompt(prompt)} disabled={busy}>{prompt}</button>
            ))}
          </div>
        )}
        {messages.map((message) => (
          message.role === 'user' ? (
            <div className="bubble user" key={message.id}>{message.text}</div>
          ) : (
            <div className="bubble agent" key={message.id}>
              <div className="agent-label"><Bot size={14} /> Copilot</div>
              <ol className="steps">
                {message.steps.map((step) => (
                  <li key={step.tool} className={step.done ? 'done' : ''}>
                    <Check size={13} />
                    <div>
                      <strong>{step.title}</strong>
                      {step.done && <span>{step.detail}</span>}
                    </div>
                  </li>
                ))}
              </ol>
              {message.summary && <p>{message.summary}</p>}
            </div>
          )
        ))}
        <div ref={end} />
      </div>
      <form className="copilot-form" onSubmit={submit}>
        <Sparkles size={16} />
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Describe the dashboard you need"
          aria-label="Describe the dashboard you need"
        />
        <button type="submit" disabled={busy || !text.trim()}>Generate</button>
      </form>
    </div>
  )
}

export { SUGGESTIONS }
