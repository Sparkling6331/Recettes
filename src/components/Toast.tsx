import { useToast } from '../messages.ts'

export default function Toast() {
  const toast = useToast()
  return <div role="status" className="toast-area">{toast && <p className="toast" key={toast.id}>{toast.text}</p>}</div>
}
