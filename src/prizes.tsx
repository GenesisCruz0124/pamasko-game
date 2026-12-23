import { useState } from 'react'
import { peso } from './lib'

type Prize = { key: number; qty: string; amount: string }
let nextKey = 1

/** Prize rows shared by both ways of starting a game. */
export function usePrizes(people: number) {
  const [prizes, setPrizes] = useState<Prize[]>([{ key: nextKey++, qty: '1', amount: '100' }])
  const count = prizes.reduce((n, p) => n + (Number(p.qty) || 0), 0)
  const total = prizes.reduce((n, p) => n + (Number(p.qty) || 0) * (Number(p.amount) || 0), 0)
  const gap = people - count
  const setPrize = (key: number, v: Partial<Prize>) => setPrizes(prizes.map((p) => (p.key === key ? { ...p, ...v } : p)))
  const problem = gap > 0 ? `Add ${gap} more prize${gap > 1 ? 's' : ''} so everyone gets one.`
    : gap < 0 ? `You have ${-gap} extra prize${gap < -1 ? 's' : ''}. Remove some or add people.` : ''
  const payload = prizes.map((p) => ({ qty: Number(p.qty), amount: Number(p.amount) }))
  const fields = (
    <section className="panel">
      <h2 className="text-xl font-bold">Prizes ({count})</h2>
      <p className="text-sm">One prize per person. The app shuffles who gets which.</p>
      {prizes.map((p, i) => (
        <div key={p.key} className="mt-3 grid grid-cols-[4.5rem_1fr_auto] items-end gap-2">
          <label className="text-sm font-bold">How many<input className="field" type="number" inputMode="numeric" required min={1} max={50} value={p.qty} onChange={(e) => setPrize(p.key, { qty: e.target.value })} /></label>
          <label className="text-sm font-bold">Amount each (₱)<input className="field" type="number" inputMode="numeric" required min={1} max={100000} value={p.amount} onChange={(e) => setPrize(p.key, { amount: e.target.value })} /></label>
          <button type="button" className="min-h-12 px-2 font-bold text-aqua underline disabled:opacity-40" disabled={prizes.length === 1} aria-label={`Remove prize ${i + 1}`} onClick={() => setPrizes(prizes.filter((q) => q.key !== p.key))}>Remove</button>
        </div>))}
      <button type="button" className="btn-line mt-3 w-full" onClick={() => setPrizes([...prizes, { key: nextKey++, qty: String(Math.max(1, gap)), amount: '' }])}>Add a prize</button>
      <p className="mt-4 text-2xl font-extrabold text-gold">Total: {peso(total)}</p>
      <p>{gap === 0 ? 'Prizes match the number of people.' : gap > 0 ? `${gap} more prize${gap > 1 ? 's' : ''} needed.` : `${-gap} too many prizes.`}</p>
    </section>
  )
  return { fields, problem, payload }
}
