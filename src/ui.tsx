import type { ReactNode } from 'react'

export function Parol({ className = '' }: { className?: string }) {
  const star = (r: number, q: number) => Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2, d = i % 2 ? q : r
    return `${100 + d * Math.cos(a)},${100 + d * Math.sin(a)}`
  }).join(' ')
  const tail = (x: number) => <g stroke="#6fd3cb" strokeWidth="4" fill="none"><path d={`M${x} 158v26`} /><path d={`M${x} 184l-9 26M${x} 184l-3 28M${x} 184l3 28M${x} 184l9 26`} stroke="#d42a63" /></g>
  return (
    <svg viewBox="0 0 200 216" className={`parol ${className}`} aria-hidden="true">
      <circle cx="100" cy="100" r="88" fill="none" stroke="#6fd3cb" strokeWidth="5" />
      {tail(52)}{tail(148)}
      <polygon points={star(94, 42)} fill="#ffb52e" />
      <polygon points={star(66, 29)} fill="#d42a63" />
      <polygon points={star(36, 16)} fill="#fff6e3" />
    </svg>
  )
}

export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return <div className="panel mt-10 text-center"><h1 className="text-2xl font-extrabold text-gold">{title}</h1><p className="mt-2 text-lg">{children}</p><a href={location.pathname} className="btn-line mt-4">Go to home</a></div>
}
export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="mt-3 rounded-xl bg-rosas p-3 font-bold text-white">{children}</p> : null
}
