import type { Segment } from '../quantities.ts'
import { unbroken } from '../text.ts'

export default function StepText({ segments }: { segments: Segment[] }) {
  return segments.map((s, i) => typeof s === 'string' ? unbroken(s) : <b className="qty" key={i}>{unbroken(s.qty)}</b>)
}
