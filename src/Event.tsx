import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { RELATIONS, copy, errText, registerLink, rpc, when, type EventDetail } from './lib'
import { usePrizes } from './prizes'
import { ErrorText, Notice } from './ui'

export function NewEvent() {
  const [host, setHost] = useState('')
  const [message, setMessage] = useState('Merry Christmas! Mag-register para sumali sa pamasko.')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { location.hash = '/event/' + await rpc<string>('create_event', { p_host: host, p_message: message }) } catch (e) { setError(errText(e)); setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <a className="inline-block py-2 font-bold text-aqua underline" href="#/">Back to home</a>
      <h1 className="text-3xl font-extrabold text-gold">Create a registration link</h1>
      <p>Share one link on Facebook. People add their own names, then you choose who plays.</p>
      <section className="panel space-y-3">
        <label className="block font-bold">Your name on the gift<input className="field mt-1" required maxLength={40} pattern=".*\S.*" placeholder="Ninong Jun" value={host} onChange={(e) => setHost(e.target.value)} /></label>
        <label className="block font-bold">Christmas message<textarea className="field mt-1 py-2" rows={2} maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      </section>
      <ErrorText>{error}</ErrorText>
      <button className="btn-main w-full" disabled={busy}>{busy ? 'Creating...' : 'Create link'}</button>
    </form>
  )
}

type Person = EventDetail['people'][number]

export function Event({ id }: { id: string }) {
  const [event, setEvent] = useState<EventDetail | null>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [active, setActive] = useState('')
  const [confirm, setConfirm] = useState(false)
  const load = useCallback(() => rpc<EventDetail | null>('event_detail', { p_event: id }).then((d) => { setEvent(d); setError('') }).catch((e) => setError(errText(e))), [id])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 15000)
    return () => clearInterval(t)
  }, [load])
  if (event === undefined) return error ? <ErrorText>{error}</ErrorText> : <p>Loading...</p>
  if (event === null) return <Notice title="Registration link not found">It may have been deleted or expired.</Notice>

  const url = registerLink(event.token)
  // Returns the error text, so it can be shown next to what was tapped.
  const act = async (name: string, args: Record<string, unknown>) => {
    let failed = ''
    try { await rpc(name, args) } catch (e) { failed = errText(e) }
    await load()
    return failed
  }
  async function share() {
    const text = `May pamasko si ${event!.host_name}! Mag-register dito:`
    if (navigator.share) { try { await navigator.share({ text, url }) } catch { /* closed by the user */ } return }
    setNote((await copy(`${text} ${url}`)) ? 'Link copied. Paste it in your Facebook post.' : url)
  }
  const groups = RELATIONS.map((r) => ({ relation: r, people: event.people.filter((p) => p.relation === r) })).filter((g) => g.people.length)
  return (
    <div>
      <a className="inline-block py-2 font-bold text-aqua underline" href="#/">Back to home</a>
      <h1 className="text-3xl font-extrabold text-gold break-words">{event.host_name}</h1>
      <p className="text-lg">{event.people.length} registered. Registration is {event.is_open ? 'open' : 'closed'}.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-main" onClick={share}>Share link</button>
        <button className="btn-line" onClick={async () => setNote((await copy(url)) ? 'Link copied. Paste it in your Facebook post.' : url)}>Copy link</button>
      </div>
      {note && <p role="status" className="mt-3 rounded-xl bg-capiz p-3 font-bold break-all text-night">{note}</p>}
      <ErrorText>{error}</ErrorText>
      <h2 className="mt-6 text-2xl font-extrabold text-gold">Choose who plays</h2>
      <p className="text-sm">Open a category, tick the people who will play, then set their prizes. Anyone with the link can type any name, so make sure you know each person.</p>
      {!groups.length && <p className="panel mt-3 text-lg">No one has registered yet. Share your link to start.</p>}
      <ul className="mt-3 space-y-3">{groups.map((g) => {
        const waiting = g.people.filter((p) => !p.game_id)
        const open = active === g.relation
        return (
          <li key={g.relation}>
            <button className="panel flex w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setActive(open ? '' : g.relation)}>
              <span><span className="block text-xl font-bold">{g.relation} ({g.people.length})</span><span>{g.people.length - waiting.length} playing, {waiting.length} waiting</span></span>
              <span aria-hidden="true" className="text-2xl font-extrabold text-gold">{open ? '−' : '+'}</span>
            </button>
            {open && <Category event={event} relation={g.relation} people={g.people} act={act} reload={load} />}
          </li>)
      })}</ul>
      <button className="btn-line mt-6 w-full" onClick={async () => setNote(await act('set_event_open', { p_event: id, p_open: !event.is_open }))}>{event.is_open ? 'Close registration' : 'Open registration again'}</button>
      <p className="mt-5 text-sm">Deleted automatically on {when(event.expires_at)}.</p>
      {confirm
        ? <div className="panel mt-3"><p className="font-bold">Delete this link and its list of people? Games you already opened will stay.</p><div className="mt-3 grid grid-cols-2 gap-2"><button className="btn bg-rosas text-white" onClick={async () => { try { await rpc('delete_event', { p_event: id }); location.hash = '/' } catch (e) { setError(errText(e)) } }}>Delete link</button><button className="btn-line" onClick={() => setConfirm(false)}>Keep it</button></div></div>
        : <button className="mt-2 min-h-11 font-bold text-aqua underline" onClick={() => setConfirm(true)}>Delete this link</button>}
    </div>
  )
}

function Category({ event, relation, people, act, reload }: { event: EventDetail; relation: string; people: Person[]; act: (name: string, args: Record<string, unknown>) => Promise<string>; reload: () => Promise<void> }) {
  const [ticked, setTicked] = useState<string[]>([])
  const [removing, setRemoving] = useState('')
  const [failed, setFailed] = useState({ id: '', text: '' })
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const change = async (p: Person, name: string, args: Record<string, unknown>) => setFailed({ id: p.id, text: await act(name, { p_registrant: p.id, ...args }) })
  const waiting = people.filter((p) => !p.game_id)
  const picked = waiting.filter((p) => ticked.includes(p.id))
  const prizes = usePrizes(picked.length)
  const same = (p: Person) => event.people.some((q) => q.id !== p.id && q.nickname.toLowerCase() === p.nickname.toLowerCase())
  const problem = !picked.length ? 'Tick at least one person.' : picked.length > 50 ? 'Pick up to 50 people for one game.' : prizes.problem

  async function submit(e: FormEvent) {
    e.preventDefault(); setTried(true); setError('')
    if (problem) return
    setBusy(true)
    try {
      location.hash = '/game/' + await rpc<string>('open_registered_game', { p_event: event.id, p_relation: relation, p_ids: picked.map((p) => p.id), p_prizes: prizes.payload })
    } catch (e) { await reload(); setError(errText(e)); setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="mt-2 space-y-3 border-l-4 border-aqua/40 pl-3">
      <ul className="space-y-2">{people.map((p) => (
        <li key={p.id} className="panel">
          {p.game_id
            ? <p className="flex items-center justify-between gap-3"><span className="min-w-0 text-lg font-bold break-words">{p.nickname}</span><a className="shrink-0 py-2 font-bold text-aqua underline" href={'#/game/' + p.game_id}>Playing</a></p>
            : <>
              <label className="flex min-h-11 items-center gap-3 text-lg font-bold">
                <input type="checkbox" className="size-6 shrink-0 accent-gold" checked={ticked.includes(p.id)} onChange={(e) => setTicked(e.target.checked ? [...ticked, p.id] : ticked.filter((t) => t !== p.id))} />
                <span className="min-w-0 break-words">{p.nickname}</span></label>
              <p className="text-sm">Registered {when(p.created_at)}{same(p) && <strong className="block text-gold">This name is registered more than once.</strong>}</p>
              <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                <select className="field" aria-label={`Relationship of ${p.nickname}`} value={p.relation} onChange={(e) => change(p, 'set_registrant_relation', { p_relation: e.target.value })}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select>
                {removing === p.id
                  ? <button type="button" className="btn bg-rosas px-3 text-white" onClick={() => change(p, 'remove_registrant', {})}>Remove now</button>
                  : <button type="button" className="min-h-11 px-2 font-bold text-aqua underline" aria-label={`Remove ${p.nickname}`} onClick={() => setRemoving(p.id)}>Remove</button>}
              </div>
            </>}
          {failed.id === p.id && <ErrorText>{failed.text}</ErrorText>}
        </li>))}</ul>
      {waiting.length > 0 && <>
        <button type="button" className="btn-line w-full" onClick={() => setTicked(picked.length === waiting.length ? [] : waiting.map((p) => p.id))}>{picked.length === waiting.length ? 'Untick everyone' : `Tick everyone (${waiting.length})`}</button>
        <p className="text-lg font-bold">{picked.length} picked to play</p>
        {prizes.fields}
        <ErrorText>{(tried && problem) || error}</ErrorText>
        <button className="btn-main w-full" disabled={busy}>{busy ? 'Opening...' : 'Open game'}</button>
      </>}
    </form>
  )
}
