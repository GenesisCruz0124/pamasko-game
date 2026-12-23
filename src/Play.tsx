import confetti from 'canvas-confetti'
import { useEffect, useState } from 'react'
import { drawCard } from './card'
import { RELATIONS, codeText, errText, peso, rpc, when, type Gift } from './lib'
import { Waiting, type Registration } from './Register'
import { Notice, Parol } from './ui'

const COLORS = [['#d42a63', '#ffb52e'], ['#ffb52e', '#d42a63'], ['#6fd3cb', '#d42a63'], ['#fff6e3', '#d42a63'], ['#d42a63', '#6fd3cb'], ['#ffb52e', '#13484c'], ['#6fd3cb', '#fff6e3'], ['#ffb52e', '#6fd3cb'], ['#fff6e3', '#ffb52e']]

function GiftBox({ n }: { n: number }) {
  const [box, bow] = COLORS[n - 1]
  return (
    <svg viewBox="0 0 100 100" className="w-full" aria-hidden="true">
      <rect x="14" y="44" width="72" height="50" rx="5" fill={box} />
      <rect x="8" y="30" width="84" height="19" rx="5" fill={box} stroke="#0b2f35" strokeOpacity=".25" strokeWidth="2" />
      <rect x="43" y="30" width="14" height="64" fill={bow} />
      <path d="M50 30C36 4 16 12 24 24c4 6 16 6 26 6zM50 30C64 4 84 12 76 24c-4 6-16 6-26 6z" fill={bow} />
      <circle cx="50" cy="70" r="14" fill="#0b2f35" />
      <text x="50" y="77" textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff6e3">{n}</text>
    </svg>
  )
}

export default function Play({ token }: { token: string }) {
  const [gift, setGift] = useState<Gift | null | undefined>()
  const [relation, setRelation] = useState('')
  const [picked, setPicked] = useState(0)
  const [error, setError] = useState('')

  const [reg, setReg] = useState<Registration | null>(null)

  useEffect(() => {
    let timer = 0, live = true
    // Someone who registered waits here until the host opens a game with them in it.
    async function load(first: boolean) {
      try {
        const g = document.hidden && !first ? null : await rpc<Gift | null>('get_invite', { p_token: token })
        const r = g || !first ? null : await rpc<Registration | null>('get_registration', { p_token: token })
        if (!live) return
        if (g || first) { setReg(r); setGift(g) }
        if (!g && (r || !first)) timer = window.setTimeout(() => load(false), 15000)
      } catch (e) {
        if (!live) return
        if (first) { setError(errText(e)); setGift(null) } else timer = window.setTimeout(() => load(false), 15000)
      }
    }
    load(true)
    return () => { live = false; clearTimeout(timer) }
  }, [token])

  if (gift === undefined) return <p className="py-20 text-center text-xl">Loading your gift...</p>
  if (gift === null && reg) return <Waiting token={token} reg={reg} />
  if (gift === null) return <Notice title="We can't open this gift">{error || 'This link is wrong or has expired. Ask the person who sent it for a new one.'}</Notice>
  if (gift.opened_at) return <Result gift={gift} />

  async function open(n: number) {
    if (picked) return
    if (!gift!.relation && !relation) { setError('Choose who you are to ' + gift!.host_name + ' first.'); document.getElementById('relation')?.focus(); return }
    setError(''); setPicked(n)
    try {
      const [result] = await Promise.all([
        rpc<Gift>('open_gift', { p_token: token, p_gift: n, p_relation: relation || null }),
        new Promise((r) => setTimeout(r, 1300)),
      ])
      setGift(result); scrollTo(0, 0)
      confetti({ particleCount: 160, spread: 100, origin: { y: 0.4 }, colors: ['#ffb52e', '#d42a63', '#6fd3cb', '#fff6e3'], disableForReducedMotion: true })
    } catch (e) { setError(errText(e)); setPicked(0) }
  }

  return (
    <div className="text-center">
      <Parol className="mx-auto h-28" />
      <h1 className="mt-2 text-4xl font-extrabold text-gold break-words">May regalo ka, {gift.nickname}!</h1>
      <p className="mt-1 text-lg">Galing kay {gift.host_name}</p>
      {gift.message && <p className="panel mt-4 text-lg break-words">{gift.message}</p>}
      {gift.relation ? null : (
        <label className="mt-4 block text-left font-bold">Who are you to {gift.host_name}?
          <select id="relation" className="field mt-1" value={relation} onChange={(e) => { setRelation(e.target.value); setError('') }}>
            <option value="">Choose one</option>
            {RELATIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
      )}
      <p className="mt-5 text-xl font-bold" aria-live="polite">{picked ? 'Binubuksan...' : 'Pick one gift. Isang beses lang!'}</p>
      {error && <p role="alert" className="mt-2 rounded-xl bg-rosas p-3 font-bold text-white">{error}</p>}
      <div className="mt-3 grid grid-cols-3 gap-3">
        {COLORS.map((_, i) => (
          <button key={i} aria-label={`Gift ${i + 1}`} disabled={!!picked} onClick={() => open(i + 1)}
            className={`gift ${picked === i + 1 ? 'shake' : picked ? 'opacity-30' : ''}`}><GiftBox n={i + 1} /></button>
        ))}
      </div>
      <button className="btn-main mt-5 w-full" disabled={!!picked} onClick={() => open(1 + Math.floor(Math.random() * 9))}>Random: pick for me</button>
      <Safety />
    </div>
  )
}

function Safety() {
  return <p className="mt-6 text-sm text-capiz/85">This game is free. Never pay, or share an OTP or PIN, to claim a gift. Your aguinaldo comes directly from the person who sent this link.</p>
}

function Result({ gift }: { gift: Gift }) {
  const [card, setCard] = useState<{ url: string; file: File }>()
  const [note, setNote] = useState('')
  useEffect(() => {
    let url = ''
    let live = true
    drawCard(gift).then((c) => c.toBlob((b) => {
      if (!b || !live) return
      url = URL.createObjectURL(b)
      setCard({ url, file: new File([b], 'pamasko-result.png', { type: 'image/png' }) })
    })).catch(() => setNote('The card could not be drawn, but your result is saved.'))
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [gift])

  async function share() {
    if (!card) return
    if (navigator.canShare?.({ files: [card.file] })) {
      try { await navigator.share({ files: [card.file] }) } catch { /* closed by the user */ }
    } else setNote('Sharing is not available in this browser. Save the card or take a screenshot instead.')
  }
  return (
    <div className="text-center">
      <h1 className="sr-only">{gift.nickname} got {peso(gift.amount!)}</h1>
      {card
        ? <img src={card.url} width={1080} height={1500} className="pop w-full rounded-3xl border-4 border-gold" alt={`${gift.nickname}, ${gift.relation} ni ${gift.host_name}, got ${peso(gift.amount!)} on ${when(gift.opened_at!)}. Code ${codeText(gift.verify_code!)}.`} />
        : <p className="py-16 text-5xl font-extrabold text-gold">{peso(gift.amount!)}</p>}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button className="btn-main" disabled={!card} onClick={share}>Share card</button>
        <a className="btn-line" href={card?.url} download="pamasko-result.png">Save card</a>
      </div>
      {note && <p role="status" className="mt-3">{note}</p>}
      <p className="mt-4">Send this to {gift.host_name} to claim your aguinaldo.</p>
      <Safety />
    </div>
  )
}
