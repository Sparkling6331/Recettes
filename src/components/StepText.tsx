import type { Segment } from '../quantities.ts'

export default function StepText({ segments }: { segments: Segment[] }) {
  return segments.map((s, i) => typeof s === 'string' ? s : <b className="qty" key={i}>{s.qty}</b>)
}
