import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Counter from './Counter'
import { RELATIONS, codeText, copy, db, errText, giftLink, peso, rpc, when, type Detail, type EventSummary, type Player, type Summary } from './lib'
import { usePrizes } from './prizes'
import { ErrorText, Notice, Parol } from './ui'

export function Auth() {
  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      if (mode === 'signup') {
        const { error } = await db.functions.invoke('signup', { body: { email, password } })
        if (error) {
          const body = await (error.context as Response | undefined)?.json?.().catch(() => null)
          throw new Error(body?.error ?? 'Could not sign up. Check your internet and try again.')
        }
      }
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw new Error(error.code === 'invalid_credentials' ? 'Wrong email or password.' : 'Could not log in. Please try again.')
    } catch (e) { setError(errText(e)) }
    setBusy(false)
  }
  return (
    <div>
      <Parol className="mx-auto h-36" />
      <h1 className="mt-3 text-center text-4xl font-extrabold text-gold">Pamasko Game</h1>
      <p className="mt-1 text-center text-lg">Let your inaanak, family, or kawork pick a gift and find out their aguinaldo.</p>
      <Counter />
      <form onSubmit={submit} className="panel mt-5 space-y-3">
        <h2 className="text-xl font-bold">{mode === 'signup' ? 'Create your account' : 'Log in'}</h2>
        <label className="block font-bold">Email<input className="field mt-1" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block font-bold">Password<input className="field mt-1" type="password" required minLength={8} maxLength={72} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === 'signup' && <span className="text-sm font-medium">At least 8 characters. Keep it safe: there is no password reset yet.</span>}</label>
        <ErrorText>{error}</ErrorText>
        <button className="btn-main w-full" disabled={busy}>{busy ? 'Please wait...' : mode === 'signup' ? 'Sign up' : 'Log in'}</button>
        <button type="button" className="min-h-11 w-full font-bold text-aqua underline" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError('') }}>{mode === 'signup' ? 'I already have an account' : 'Create a new account'}</button>
      </form>
      <p className="mt-4 text-center"><a className="font-bold text-aqua underline" href="#/v/">Check a result code</a></p>
      <p className="mt-4 text-sm text-capiz/85">Free to use. This app never holds or sends money: you give each aguinaldo yourself. Games are deleted after 60 days.</p>
    </div>
  )
}

export function Home() {
  const [games, setGames] = useState<Summary[]>()
  const [events, setEvents] = useState<EventSummary[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    rpc<EventSummary[]>('my_events').then(setEvents).catch((e) => setError(errText(e)))
    rpc<Summary[]>('my_games').then(setGames).catch((e) => setError(errText(e)))
  }, [])
  return (
    <div>
      <h1 className="text-3xl font-extrabold text-gold">Registration links</h1>
      <p className="mt-1">Share one link on Facebook. People register, then you choose who plays.</p>
      <ul className="mt-3 space-y-3">{events.map((v) => (
        <li key={v.id}><a href={'#/event/' + v.id} className="panel block">
          <span className="block text-xl font-bold break-words">{v.host_name}</span>
          <span>{v.registered} registered, {v.playing} playing{v.is_open ? '' : ', closed'}</span>
        </a></li>))}</ul>
      <a href="#/new-event" className="btn-main mt-3 w-full">Create a registration link</a>
      <h2 className="mt-8 text-3xl font-extrabold text-gold">Your games</h2>
      <ErrorText>{error}</ErrorText>
      {!games && !error && <p className="mt-4">Loading...</p>}
      {games?.length === 0 && <p className="panel mt-4 text-lg">No games yet. Start with a registration link, or type the names yourself.</p>}
      <ul className="mt-4 space-y-3">{games?.map((g) => (
        <li key={g.id}><a href={'#/game/' + g.id} className="panel block">
          <span className="block text-xl font-bold break-words">{g.host_name}{g.label && `: ${g.label}`}</span>
          <span>{g.opened} of {g.people} opened, {peso(g.total)} total</span>
        </a></li>))}</ul>
      <a href="#/new" className="btn-line mt-5 w-full">Type names myself</a>
      <div className="mt-6 flex justify-between"><a className="py-2 font-bold text-aqua underline" href="#/v/">Check a result code</a><button className="py-2 font-bold text-aqua underline" onClick={() => db.auth.signOut()}>Log out</button></div>
    </div>
  )
}

type Person = { key: number; nickname: string; relation: string }
let nextKey = 1

export function NewGame() {
  const [host, setHost] = useState('')
  const [message, setMessage] = useState('Merry Christmas! Pili ka ng isang regalo.')
  const [people, setPeople] = useState<Person[]>([{ key: nextKey++, nickname: '', relation: 'Inaanak' }])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const prizes = usePrizes(people.length)
  // Worked out on every render, so the message goes away once the form is fixed.
  const problem = prizes.problem || (!host.trim() || people.some((p) => !p.nickname.trim()) ? 'Fill in every name.' : '')
  const setPerson = (key: number, v: Partial<Person>) => setPeople(people.map((p) => (p.key === key ? { ...p, ...v } : p)))

  async function submit(e: FormEvent) {
    e.preventDefault(); setError('')
    setTried(true)
    if (problem) return
    setBusy(true)
    try {
      const id = await rpc<string>('create_game', {
        p_host: host, p_message: message,
        p_players: people.map(({ nickname, relation }) => ({ nickname, relation })),
        p_prizes: prizes.payload,
      })
      location.hash = '/game/' + id
    } catch (e) { setError(errText(e)); setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <a className="inline-block py-2 font-bold text-aqua underline" href="#/">Back to your games</a>
      <h1 className="text-3xl font-extrabold text-gold">Create a game</h1>
      <section className="panel space-y-3">
        <label className="block font-bold">Your name on the gift<input className="field mt-1" required maxLength={40} placeholder="Ninong Jun" value={host} onChange={(e) => setHost(e.target.value)} /></label>
        <label className="block font-bold">Christmas message<textarea className="field mt-1 py-2" rows={2} maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} /></label>
      </section>
      <section className="panel">
        <h2 className="text-xl font-bold">People ({people.length})</h2>
        <p className="text-sm">Use nicknames only, not full names.</p>
        {people.map((p, i) => (
          <div key={p.key} className="mt-3 grid grid-cols-[1fr_auto] gap-2 border-t border-aqua/30 pt-3">
            <input className="field" required maxLength={30} aria-label={`Nickname of person ${i + 1}`} placeholder="Nickname" value={p.nickname} onChange={(e) => setPerson(p.key, { nickname: e.target.value })} />
            <button type="button" className="min-w-11 px-2 font-bold text-aqua underline disabled:opacity-40" disabled={people.length === 1} aria-label={`Remove person ${i + 1}`} onClick={() => setPeople(people.filter((q) => q.key !== p.key))}>Remove</button>
            <select className="field col-span-2" aria-label={`Relationship of person ${i + 1}`} value={p.relation} onChange={(e) => setPerson(p.key, { relation: e.target.value })}>
              <option value="">Let them choose</option>{RELATIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>))}
        <button type="button" className="btn-line mt-3 w-full" disabled={people.length >= 50} onClick={() => setPeople([...people, { key: nextKey++, nickname: '', relation: people.at(-1)!.relation }])}>Add a person</button>
      </section>
      {prizes.fields}
      <ErrorText>{(tried && problem) || error}</ErrorText>
      <button className="btn-main w-full" disabled={busy}>{busy ? 'Creating...' : 'Create game and links'}</button>
    </form>
  )
}

export function Game({ id }: { id: string }) {
  const [game, setGame] = useState<Detail | null>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const load = useCallback(() => rpc<Detail | null>('game_detail', { p_game: id }).then((g) => { setGame(g); setError('') }).catch((e) => setError(errText(e))), [id])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 15000)
    return () => clearInterval(t)
  }, [load])
  if (game === undefined) return error ? <ErrorText>{error}</ErrorText> : <p>Loading...</p>
  if (game === null) return <Notice title="Game not found">It may have been deleted or expired.</Notice>

  async function send(p: Player) {
    const text = `Hi ${p.nickname}! May regalo ka galing kay ${game!.host_name}. Pumili ng isa:`
    const url = giftLink(p.token)
    if (navigator.share) { try { await navigator.share({ text, url }) } catch { /* closed by the user */ } return }
    setNote((await copy(`${text} ${url}`)) ? `Link for ${p.nickname} copied.` : url)
  }
  async function given(p: Player) {
    try { await rpc('set_given', { p_player: p.id, p_given: !p.given_at }); await load() } catch (e) { setError(errText(e)) }
  }
  async function remove() {
    try { await rpc('delete_game', { p_game: id }); location.hash = '/' } catch (e) { setError(errText(e)) }
  }
  const opened = game.players.filter((p) => p.opened_at)
  const toGive = opened.filter((p) => !p.given_at).reduce((n, p) => n + p.amount!, 0)
  return (
    <div>
      <a className="inline-block py-2 font-bold text-aqua underline" href={game.event_id ? '#/event/' + game.event_id : '#/'}>{game.event_id ? 'Back to registered people' : 'Back to your games'}</a>
      <h1 className="text-3xl font-extrabold text-gold break-words">{game.host_name}{game.label && `: ${game.label}`}</h1>
      <p className="text-lg">{opened.length} of {game.players.length} opened. {peso(toGive)} left to give out of {peso(game.total)}.</p>
      <p className="mt-1 text-sm">These amounts are the real ones. If a screenshot shows something else, it was edited. Send each link only to its owner, because whoever opens it first uses the pick.</p>
      {game.label && <p className="panel mt-3 font-bold">The game is open. Gifts now show on the page where each person registered. Use Send link only if someone lost theirs.</p>}
      <ErrorText>{error}</ErrorText>
      {note && <p role="status" className="mt-3 rounded-xl bg-capiz p-3 font-bold break-all text-night">{note}</p>}
      <ul className="mt-4 space-y-3">{game.players.map((p) => (
        <li key={p.id} className="panel">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="text-xl font-bold break-words">{p.nickname}</p><p>{p.relation ?? 'Will choose relationship'}</p></div>
            <p className={p.amount ? 'text-3xl font-extrabold text-gold' : 'font-bold text-aqua'}>{p.amount ? peso(p.amount) : 'Not opened'}</p>
          </div>
          {p.opened_at && <p className="mt-1 text-sm">{codeText(p.verify_code!)}, opened {when(p.opened_at)}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button className={p.opened_at ? 'btn-line' : 'btn-main'} onClick={() => send(p)}>Send link</button>
            {p.opened_at
              ? <button className={p.given_at ? 'btn-line' : 'btn-main'} aria-pressed={!!p.given_at} onClick={() => given(p)}>{p.given_at ? 'Given ✓' : 'Mark as given'}</button>
              : <button className="btn-line" onClick={async () => { const u = giftLink(p.token); setNote((await copy(u)) ? `Link for ${p.nickname} copied.` : u) }}>Copy link</button>}
          </div>
        </li>))}</ul>
      <p className="mt-5 text-sm">Deleted automatically on {when(game.expires_at)}.</p>
      {confirm
        ? <div className="panel mt-3"><p className="font-bold">Delete this game? All links and results will stop working.</p><div className="mt-3 grid grid-cols-2 gap-2"><button className="btn bg-rosas text-white" onClick={remove}>Delete game</button><button className="btn-line" onClick={() => setConfirm(false)}>Keep it</button></div></div>
        : <button className="mt-2 min-h-11 font-bold text-aqua underline" onClick={() => setConfirm(true)}>Delete this game</button>}
    </div>
  )
}
