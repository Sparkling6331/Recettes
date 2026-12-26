import { useEffect, useRef, useState } from 'react'
import { useQuestion } from '../messages.ts'

export default function DialogHost() {
  const question = useQuestion()
  return question && <Question key={question.title} question={question} />
}

function Question({ question }: { question: NonNullable<ReturnType<typeof useQuestion>> }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState(question.field?.value ?? '')
  useEffect(() => { ref.current?.showModal() }, [])
  const empty = !!question.field && !text.trim()
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="question" onCancel={e => { e.preventDefault(); question.answer(null) }}
      onClick={e => { if (e.target === ref.current) question.answer(null) }}>
      <form onSubmit={e => { e.preventDefault(); if (!empty) question.answer({ choice: question.choices[0].value, text: text.trim() }) }}>
        <h2 id="question">{question.title}</h2>
        {question.text && <p>{question.text}</p>}
        {question.field && <label>{question.field.label}<input value={text} onChange={e => setText(e.target.value)} autoFocus /></label>}
        {question.choices.map((c, i) => (
          <button key={c.value} type={i ? 'button' : 'submit'} disabled={empty} className={`button ${c.kind === 'danger' ? 'danger' : i || c.kind !== 'main' ? 'plain' : ''}`}
            onClick={i ? () => question.answer({ choice: c.value, text: text.trim() }) : undefined}>{c.label}</button>
        ))}
        <button type="button" className="button plain" onClick={() => question.answer(null)}>Annuler</button>
      </form>
    </dialog>
  )
}
