import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Auth, Game, Home, NewGame } from './Host'
import { db } from './lib'
import Play from './Play'
import Verify from './Verify'

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [session, setSession] = useState<Session | null>()
  useEffect(() => {
    const go = () => { setHash(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', go)
    const { data } = db.auth.onAuthStateChange((_, s) => setSession(s))
    return () => { removeEventListener('hashchange', go); data.subscription.unsubscribe() }
  }, [])
  const [, page = '', arg = ''] = hash.split('/')
  let view
  if (page === 'g') view = <Play key={arg} token={arg} />
  else if (page === 'v') view = <Verify key={arg} code={arg} />
  else if (session === undefined) view = <p>Loading...</p>
  else if (!session) view = <Auth />
  else if (page === 'new') view = <NewGame />
  else if (page === 'game') view = <Game key={arg} id={arg} />
  else view = <Home />
  return <main className="mx-auto max-w-md px-4 pt-5 pb-12">{view}</main>
}
