import { useSyncExternalStore } from 'react'

function store<T>(first: T) {
  let value = first
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) { value = next; listeners.forEach(fn => fn()) },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  }
}

// ---------- Message bref ----------

const toasts = store<{ text: string; id: number } | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined
export function toast(text: string) {
  toasts.set({ text, id: Date.now() })
  clearTimeout(timer)
  timer = setTimeout(() => toasts.set(null), 3200)
}
export const useToast = () => useSyncExternalStore(toasts.subscribe, toasts.get)

// ---------- Question ----------

export interface Choice { value: string; label: string; kind?: 'main' | 'danger' }
export interface Question { title: string; text?: string; field?: { label: string; value?: string }; choices: Choice[] }
export interface Answer { choice: string; text: string }
interface Asked extends Question { answer: (a: Answer | null) => void }

const questions = store<Asked | null>(null)
export const useQuestion = () => useSyncExternalStore(questions.subscribe, questions.get)

/** Pose une question dans une fenêtre. null : fermée sans choisir. */
export function ask(question: Question): Promise<Answer | null> {
  questions.get()?.answer(null)
  return new Promise(resolve => questions.set({ ...question, answer: a => { questions.set(null); resolve(a) } }))
}

export async function confirm(title: string, text: string, label: string): Promise<boolean> {
  return (await ask({ title, text, choices: [{ value: 'yes', label, kind: 'danger' }] })) !== null
}
