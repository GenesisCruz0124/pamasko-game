import { useEffect, useState } from 'react'
import { rpc } from './lib'

type Counts = { hosts: number; participants: number }

/** Totals for the whole app. Holds its space while loading, and disappears if the numbers can't load. */
export default function Counter() {
  const [counts, setCounts] = useState<Counts | null>()
  useEffect(() => { rpc<Counts>('public_counts').then(setCounts).catch(() => setCounts(null)) }, [])
  if (counts === null) return null
  const stat = (n: number | undefined, label: string) => (
    <p><strong className="block text-4xl leading-tight font-extrabold text-gold">{(n ?? 0).toLocaleString('en-PH')}</strong><span className="font-bold">{label}</span></p>
  )
  return (
    <div className={`mt-4 grid grid-cols-2 gap-3 text-center ${counts ? '' : 'invisible'}`}>
      {stat(counts?.hosts, 'Ninong at Ninang')}
      {stat(counts?.participants, counts?.participants === 1 ? 'Participant' : 'Participants')}
    </div>
  )
}
