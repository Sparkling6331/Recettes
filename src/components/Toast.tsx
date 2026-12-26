import { useToast } from '../messages.ts'
import { unbroken } from '../text.ts'

export default function Toast() {
  const toast = useToast()
  return <div role="status" className="toast-area">{toast && <p className="toast" key={toast.id}>{unbroken(toast.text)}</p>}</div>
}
