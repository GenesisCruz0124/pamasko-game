import QRCode from 'qrcode'
import { codeText, peso, verifyLink, when, type Gift } from './lib'

/** Draws the result card people screenshot or share. The QR opens the real record. */
export async function drawCard(g: Gift): Promise<HTMLCanvasElement> {
  await Promise.all(['500 40px "Baloo 2"', '700 40px "Baloo 2"', '800 40px "Baloo 2"'].map((f) => document.fonts.load(f, 'A₱')))
  const W = 1080, H = 1500
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const x = c.getContext('2d')!
  x.fillStyle = '#0b2f35'; x.fillRect(0, 0, W, H)
  // Capiz panes behind the amount
  const cols = ['#ffb52e', '#d42a63', '#6fd3cb', '#fff6e3']
  x.save(); x.translate(W / 2, 520)
  for (let i = 0; i < 24; i++) {
    x.rotate(Math.PI / 12); x.globalAlpha = 0.2; x.fillStyle = cols[i % 4]
    x.beginPath(); x.moveTo(0, 0); x.lineTo(-190, -1540); x.lineTo(190, -1540); x.fill()
  }
  x.restore()
  const text = (s: string, y: number, size: number, color: string, weight = 700, max = 940) => {
    x.textAlign = 'center'; x.fillStyle = color
    do { x.font = `${weight} ${size}px "Baloo 2", sans-serif`; size -= 2 } while (x.measureText(s).width > max && size > 20)
    x.fillText(s, W / 2, y)
  }
  text('Maligayang Pasko!', 150, 84, '#ffb52e', 800)
  text(g.nickname, 285, 84, '#fff6e3', 800)
  text(`${g.relation} ni ${g.host_name}`, 355, 46, '#6fd3cb')
  x.fillStyle = '#fff6e3'; x.beginPath(); x.roundRect(110, 420, 860, 330, 48); x.fill()
  text('Aguinaldo', 500, 48, '#0b2f35')
  text(peso(g.amount!), 690, 200, '#d42a63', 800, 780)
  text(`Gift no. ${g.gift_no}, opened ${when(g.opened_at!)}`, 825, 38, '#fff6e3', 500)
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(370, 875, 340, 340, 28); x.fill()
  const qr = document.createElement('canvas')
  await QRCode.toCanvas(qr, verifyLink(g.verify_code!), { width: 300, margin: 0, errorCorrectionLevel: 'M' })
  x.drawImage(qr, 390, 895, 300, 300)
  text(codeText(g.verify_code!), 1300, 56, '#ffb52e', 800)
  text('Scan to check the real amount.', 1368, 38, '#fff6e3', 500)
  text('An edited screenshot will not match.', 1418, 38, '#fff6e3', 500)
  return c
}
