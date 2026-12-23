// Stand-in for the Supabase API, backed by the local test database. Tests only.
import http from 'node:http'
import pg from 'pg'
const pool = new pg.Pool({ host: '/tmp', port: 5433, user: 'postgres', database: 'pamasko_test' })
const UID = '11111111-1111-1111-1111-111111111111'
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const exp = Math.floor(Date.now() / 1000) + 3600
const token = `${b({ alg: 'HS256', typ: 'JWT' })}.${b({ sub: UID, exp, role: 'authenticated' })}.sig`
const user = { id: UID, aud: 'authenticated', email: 'ninong@example.com', app_metadata: {}, user_metadata: {}, created_at: '' }
http.createServer(async (req, res) => {
  const send = (s, o) => { res.writeHead(s, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-client-info, content-profile, x-supabase-api-version', 'Access-Control-Allow-Methods': '*', 'Content-Type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)) }
  if (req.method === 'OPTIONS') return send(200)
  let body = ''; for await (const c of req) body += c
  const args = body ? JSON.parse(body) : {}
  const path = req.url.split('?')[0]
  if (path === '/functions/v1/signup') return args.email.startsWith('taken') ? send(409, { error: 'That email already has an account. Please log in.' }) : send(200, { ok: true })
  if (path === '/auth/v1/token') return send(200, { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user })
  const fn = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1]
  if (!fn) return send(404, { message: 'no route ' + path })
  const authed = req.headers.authorization === 'Bearer ' + token
  const c = await pool.connect()
  try {
    await c.query('begin'); await c.query(`set local role ${authed ? 'authenticated' : 'anon'}`)
    if (authed) await c.query(`set local request.jwt.claim.sub='${UID}'`)
    const k = Object.keys(args)
    const r = await c.query(`select public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(',')}) as r`, k.map((n) => (args[n] && typeof args[n] === 'object' && n !== 'p_ids' ? JSON.stringify(args[n]) : args[n])))
    await c.query('commit'); send(200, r.rows[0].r === '' ? null : r.rows[0].r)
  } catch (e) { await c.query('rollback'); send(400, { message: e.message }) } finally { c.release() }
}).listen(54321)
