import { useEffect, useState, type FormEvent } from 'react'
import Counter from './Counter'
import { RELATIONS, copy, errText, giftLink, registerLink, rpc } from './lib'
import { ErrorText, Notice, Parol } from './ui'

type Saved = { token: string; nickname: string }
const key = (event: string) => 'pamasko-reg-' + event
function saved(event: string): Saved[] {
  try { return JSON.parse(localStorage.getItem(key(event)) ?? '[]') } catch { return [] }
}

/** The page behind the shared link. People add themselves, or each of their children. */
export default function Register({ token }: { token: string }) {
  const [event, setEvent] = useState<{ host_name: string; message: string; is_open: boolean } | null>()
  const [mine] = useState(() => saved(token))
  const [nickname, setNickname] = useState('')
  const [relation, setRelation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { rpc<typeof event>('get_event', { p_token: token }).then(setEvent).catch((e) => { setError(errText(e)); setEvent(null) }) }, [token])

  if (event === undefined) return <p className="py-20 text-center text-xl">Loading...</p>
  if (event === null) return <Notice title="We can't open this link">{error || 'This link is wrong or has expired. Ask the person who shared it for a new one.'}</Notice>

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const own = await rpc<string>('register', { p_token: token, p_nickname: nickname, p_relation: relation })
      try { localStorage.setItem(key(token), JSON.stringify([...mine, { token: own, nickname: nickname.trim() }])) } catch { /* private browsing: the page link still works */ }
      location.hash = '/g/' + own
    } catch (e) { setError(errText(e)); setBusy(false) }
  }
  return (
    <div>
      <Parol className="mx-auto h-28" />
      <h1 className="mt-2 text-center text-4xl font-extrabold text-gold break-words">Pamasko ni {event.host_name}</h1>
      <Counter />
      {event.message && <p className="panel mt-4 text-center text-lg break-words">{event.message}</p>}
      {mine.length > 0 && (
        <section className="panel mt-4">
          <h2 className="text-xl font-bold">Registered on this phone</h2>
          <ul>{mine.map((m) => <li key={m.token}><a className="block py-2 text-lg font-bold text-aqua underline break-words" href={'#/g/' + m.token}>{m.nickname}</a></li>)}</ul>
        </section>
      )}
      {event.is_open ? (
        <form onSubmit={submit} className="panel mt-4 space-y-3">
          <h2 className="text-xl font-bold">{mine.length ? 'Register another person' : 'Register to join'}</h2>
          <label className="block font-bold">Your nickname<input className="field mt-1" required maxLength={30} value={nickname} onChange={(e) => setNickname(e.target.value)} />
            <span className="text-sm font-medium">Use a name {event.host_name} will recognize. For a child, use the child's nickname.</span></label>
          <label className="block font-bold">Kaano-ano mo si {event.host_name}?
            <select className="field mt-1" required value={relation} onChange={(e) => setRelation(e.target.value)}>
              <option value="">Choose one</option>{RELATIONS.map((r) => <option key={r}>{r}</option>)}
            </select></label>
          <ErrorText>{error}</ErrorText>
          <button className="btn-main w-full" disabled={busy}>{busy ? 'Registering...' : 'Register'}</button>
        </form>
      ) : <p className="panel mt-4 text-center text-lg font-bold">Registration is closed.</p>}
      <p className="mt-6 text-center text-sm text-capiz/85">This game is free. Never pay, or share an OTP or PIN, to join. {event.host_name} chooses who will play.</p>
    </div>
  )
}

/** Shown after registering, until the host puts this person in a game. */
export function Waiting({ token, reg }: { token: string; reg: Registration }) {
  const [note, setNote] = useState('')
  const url = giftLink(token)
  return (
    <div className="text-center">
      <Parol className="mx-auto h-28" />
      <h1 className="mt-2 text-4xl font-extrabold text-gold break-words">Registered ka na, {reg.nickname}!</h1>
      <p className="mt-1 text-lg">{reg.relation} ni {reg.host_name}</p>
      <p className="panel mt-4 text-lg">Hintayin mong buksan ni {reg.host_name} ang laro. If you are chosen to play, your gifts will appear on this page.</p>
      <p className="mt-5">Save your link so you can come back. Don't share it, because whoever opens your gift first uses your pick.</p>
      <button className="btn-main mt-3 w-full" onClick={async () => setNote((await copy(url)) ? 'Your link is copied. Paste it in your notes or a chat with yourself.' : url)}>Copy my link</button>
      {note && <p role="status" className="mt-3 rounded-xl bg-capiz p-3 font-bold break-all text-night">{note}</p>}
      <a className="mt-3 inline-block py-2 font-bold text-aqua underline" href={registerLink(reg.event_token)}>Register another person</a>
    </div>
  )
}
export type Registration = { host_name: string; nickname: string; relation: string; event_token: string }
