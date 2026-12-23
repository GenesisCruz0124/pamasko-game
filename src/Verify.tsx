import { useEffect, useState, type FormEvent } from 'react'
import { codeText, errText, peso, rpc, when, type Gift } from './lib'
import { ErrorText } from './ui'

export default function Verify({ code }: { code: string }) {
  const [gift, setGift] = useState<Gift | null>()
  const [input, setInput] = useState(code)
  const [error, setError] = useState('')
  useEffect(() => {
    if (code) rpc<Gift | null>('verify_gift', { p_code: code }).then(setGift).catch((e) => setError(errText(e)))
  }, [code])
  function submit(e: FormEvent) { e.preventDefault(); location.hash = '/v/' + input.replace(/[^0-9a-f]/gi, '').toUpperCase() }
  return (
    <div>
      <h1 className="text-3xl font-extrabold text-gold">Check a result</h1>
      <p className="mt-1">Compare the screenshot with the real record below. Every detail must match.</p>
      {code && gift === undefined && !error && <p className="panel mt-4">Checking...</p>}
      {gift === null && <div className="mt-4 rounded-2xl bg-rosas p-4 text-white"><p className="text-2xl font-extrabold">No record found</p><p>This code is wrong, edited, or expired.</p></div>}
      {gift && (
        <div className="mt-4 rounded-2xl bg-capiz p-5 text-night">
          <p className="font-bold">Real record</p>
          <p className="text-6xl font-extrabold text-rosas">{peso(gift.amount!)}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-lg [&_dd]:font-bold [&_dd]:break-words [&_dd]:min-w-0">
            <dt>Name</dt><dd>{gift.nickname}</dd>
            <dt>Relationship</dt><dd>{gift.relation}</dd>
            <dt>From</dt><dd>{gift.host_name}</dd>
            <dt>Gift no.</dt><dd>{gift.gift_no}</dd>
            <dt>Opened</dt><dd>{when(gift.opened_at!)}</dd>
            <dt>Code</dt><dd>{codeText(gift.verify_code!)}</dd>
          </dl>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      <form onSubmit={submit} className="panel mt-4">
        <label className="font-bold">Code on the card<input className="field mt-1 uppercase" required value={input} onChange={(e) => setInput(e.target.value)} placeholder="1A2B-3C4D-5E6F" autoCapitalize="characters" /></label>
        <button className="btn-main mt-3 w-full">Check code</button>
      </form>
      <p className="mt-4 text-sm text-capiz/85">Type the code here yourself, since a fake card could carry a QR to a fake page. If you sent the gift, your own results list is the final record.</p>
    </div>
  )
}
