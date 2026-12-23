import { createClient } from '@supabase/supabase-js'

export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export const RELATIONS = ['Inaanak', 'Anak', 'Pamangkin', 'Kapatid', 'Pinsan', 'Relative', 'Kawork', 'Friend', 'Kapitbahay', 'Other']

export type Gift = {
  host_name: string; nickname: string; relation: string | null; amount: number | null
  gift_no: number | null; opened_at: string | null; verify_code: string | null; message?: string
}
export type Player = Gift & { id: string; token: string; given_at: string | null }
export type Detail = { id: string; host_name: string; message: string; expires_at: string; total: number; players: Player[] }
export type Summary = { id: string; host_name: string; people: number; opened: number; total: number; expires_at: string }

export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'No connection. Check your internet and try again.' : error.message)
  return data as T
}
export const errText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')
export const peso = (n: number) => '₱' + n.toLocaleString('en-PH')
export const when = (s: string) => new Date(s).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
export const codeText = (c: string) => c.match(/.{1,4}/g)!.join('-')
const base = () => location.href.split('#')[0]
export const giftLink = (token: string) => `${base()}#/g/${token}`
export const verifyLink = (code: string) => `${base()}#/v/${code}`

export async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}
