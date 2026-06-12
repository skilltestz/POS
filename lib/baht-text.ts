const DIGITS = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
const POSITIONS = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

function readSixDigits(s: string): string {
  let out = ''
  const n = s.length
  for (let i = 0; i < n; i++) {
    const d = Number(s[i])
    const pos = n - i - 1
    if (d === 0) continue
    if (pos === 1) {
      if (d === 1) out += 'สิบ'
      else if (d === 2) out += 'ยี่สิบ'
      else out += DIGITS[d] + 'สิบ'
    } else if (pos === 0) {
      out += d === 1 && n > 1 && Number(s[n - 2]) !== 0 ? 'เอ็ด' : DIGITS[d]
    } else {
      out += DIGITS[d] + POSITIONS[pos]
    }
  }
  return out
}

function readInteger(numStr: string): string {
  if (Number(numStr) === 0) return DIGITS[0]
  // 6-digit groups joined by 'ล้าน' (supports >= 1,000,000)
  const groups: string[] = []
  for (let end = numStr.length; end > 0; end -= 6) {
    groups.push(numStr.slice(Math.max(0, end - 6), end))
  }
  return groups
    .reverse()
    .map(g => readSixDigits(g))
    .join('ล้าน')
}

const EN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const EN_SCALES = ['', 'Thousand', 'Million', 'Billion']

function readHundredsEN(n: number): string {
  const parts: string[] = []
  if (n >= 100) {
    parts.push(`${EN_ONES[Math.floor(n / 100)]} Hundred`)
    n %= 100
  }
  if (n >= 20) {
    const t = EN_TENS[Math.floor(n / 10)]
    const o = n % 10
    parts.push(o > 0 ? `${t}-${EN_ONES[o]}` : t)
  } else if (n > 0) {
    parts.push(EN_ONES[n])
  }
  return parts.join(' ')
}

function readIntegerEN(n: number): string {
  if (n === 0) return 'Zero'
  const groups: string[] = []
  let scaleIdx = 0
  while (n > 0) {
    const g = n % 1000
    if (g > 0) {
      const scale = EN_SCALES[scaleIdx]
      groups.unshift(scale ? `${readHundredsEN(g)} ${scale}` : readHundredsEN(g))
    }
    n = Math.floor(n / 1000)
    scaleIdx++
  }
  return groups.join(' ')
}

/** Convert an amount to English baht text, e.g. 100 → 'One Hundred Baht' */
export function bahtTextEN(amount: number): string {
  if (!isFinite(amount)) return ''
  const negative = amount < 0
  const rounded = Math.round(Math.abs(amount) * 100) / 100
  const baht = Math.floor(rounded)
  const satang = Math.round((rounded - baht) * 100)

  let text = `${readIntegerEN(baht)} Baht`
  if (satang > 0) text += ` and ${readIntegerEN(satang)} Satang`
  return (negative ? 'Minus ' : '') + text
}

/** Convert an amount to Thai baht text, e.g. 4995 → 'สี่พันเก้าร้อยเก้าสิบห้าบาทถ้วน' */
export function bahtText(amount: number): string {
  if (!isFinite(amount)) return ''
  const negative = amount < 0
  const rounded = Math.round(Math.abs(amount) * 100) / 100
  const baht = Math.floor(rounded)
  const satang = Math.round((rounded - baht) * 100)

  let text = readInteger(String(baht)) + 'บาท'
  text += satang > 0 ? readSixDigits(String(satang)) + 'สตางค์' : 'ถ้วน'
  return (negative ? 'ลบ' : '') + text
}
