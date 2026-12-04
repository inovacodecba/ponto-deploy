// Gera o PDF do espelho de ponto no navegador (um funcionário ou a equipe inteira).
import { jsPDF } from 'jspdf'
import { monthLabel } from './format'

export interface MirrorForPdf {
  employee: { name: string; cpf?: string | null; position?: string | null; department?: string | null }
  schedule?: { name: string; expected_hours: number } | null
  summary: { days_worked: number; total_worked_hours: number; expected_hours: number; balance_hours: number | null }
  days?: Record<string, { records: { recorded_at: string; adjusted?: boolean }[]; worked_minutes: number | null }>
}

const hm = (hours: number) => {
  const total = Math.round(Math.abs(hours) * 60)
  return `${hours < 0 ? '-' : ''}${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`
}
const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dayLabel = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

const M = 15         // margem
const W = 210 - 2 * M // largura útil (A4)

function header(doc: jsPDF, title: string, subtitle: string) {
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(15, 23, 42)
  doc.text(title, M, 20)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(71, 85, 105)
  doc.text(subtitle, M, 26)
  doc.setDrawColor(226, 232, 240); doc.line(M, 30, M + W, 30)
  return 38
}

function footer(doc: jsPDF, company: string) {
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8); doc.setTextColor(100, 116, 139)
    doc.text(`${company} · Ponto Code · gerado em ${new Date().toLocaleString('pt-BR')}`, M, 290)
    doc.text(`Página ${i} de ${pages}`, M + W, 290, { align: 'right' })
  }
}

function ensureSpace(doc: jsPDF, y: number, needed: number, onNewPage: () => number) {
  if (y + needed <= 280) return y
  doc.addPage()
  return onNewPage()
}

function employeePage(doc: jsPDF, m: MirrorForPdf, month: string) {
  const sub = [m.employee.position, m.employee.department, m.employee.cpf ? `CPF ${m.employee.cpf}` : null].filter(Boolean).join(' · ')
  let y = header(doc, `Espelho de ponto — ${m.employee.name}`, `${monthLabel(month)}${sub ? ' · ' + sub : ''}`)

  // Resumo
  const boxes: [string, string][] = [
    ['Dias trabalhados', String(m.summary.days_worked)],
    ['Horas trabalhadas', hm(m.summary.total_worked_hours)],
    ['Horas previstas', hm(m.summary.expected_hours)],
    ['Saldo', m.summary.balance_hours === null ? '—' : (m.summary.balance_hours >= 0 ? '+' : '') + hm(m.summary.balance_hours)],
  ]
  const bw = W / 4
  boxes.forEach(([label, value], i) => {
    const x = M + i * bw
    doc.setFillColor(241, 245, 249); doc.roundedRect(x + 1, y, bw - 2, 16, 2, 2, 'F')
    doc.setFontSize(8); doc.setTextColor(71, 85, 105); doc.text(label, x + 4, y + 5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(15, 23, 42); doc.text(value, x + 4, y + 12)
    doc.setFont('helvetica', 'normal')
  })
  y += 24

  // Tabela de dias
  const head = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(71, 85, 105)
    doc.text('Data', M, y); doc.text('Batidas', M + 32, y); doc.text('Horas', M + W, y, { align: 'right' })
    doc.setDrawColor(226, 232, 240); doc.line(M, y + 2, M + W, y + 2)
    doc.setFont('helvetica', 'normal'); doc.setTextColor(15, 23, 42)
    y += 7
  }
  head()
  const days = Object.entries(m.days ?? {}).sort(([a], [b]) => a.localeCompare(b))
  if (days.length === 0) {
    doc.setFontSize(10); doc.setTextColor(100, 116, 139); doc.text('Nenhuma batida no mês.', M, y)
    return
  }
  let hasAdjusted = false
  for (const [date, day] of days) {
    y = ensureSpace(doc, y, 7, () => { y = header(doc, `Espelho de ponto — ${m.employee.name}`, `${monthLabel(month)} (continuação)`); head(); return y })
    const punches = day.records.length === 0 ? 'Falta' : day.records.map(r => { if (r.adjusted) hasAdjusted = true; return time(r.recorded_at) + (r.adjusted ? '*' : '') }).join('   ')
    doc.setFontSize(9.5)
    doc.text(dayLabel(date), M, y)
    doc.text(doc.splitTextToSize(punches, W - 32 - 22)[0] ?? '', M + 32, y)
    doc.text(day.worked_minutes ? hm(day.worked_minutes / 60) : '—', M + W, y, { align: 'right' })
    y += 6.5
  }
  if (hasAdjusted) {
    y = ensureSpace(doc, y, 8, () => 38)
    doc.setFontSize(8); doc.setTextColor(100, 116, 139)
    doc.text('* horário de correção aprovada pelo gestor (a batida original continua registrada no sistema).', M, y + 3)
  }

  // Assinaturas
  y = ensureSpace(doc, y + 12, 22, () => 38)
  doc.setDrawColor(148, 163, 184)
  doc.line(M, y + 12, M + 80, y + 12); doc.line(M + W - 80, y + 12, M + W, y + 12)
  doc.setFontSize(8); doc.setTextColor(71, 85, 105)
  doc.text('Assinatura do funcionário', M, y + 16); doc.text('Assinatura do responsável', M + W - 80, y + 16)
}

function teamSummaryPage(doc: jsPDF, mirrors: MirrorForPdf[], month: string, company: string) {
  let y = header(doc, `Resumo da equipe — ${company}`, monthLabel(month))
  const cols = [M, M + 85, M + 115, M + 145]
  const head = () => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(71, 85, 105)
    doc.text('Funcionário', cols[0], y); doc.text('Dias', cols[1], y); doc.text('Trabalhadas', cols[2], y); doc.text('Previstas', cols[3], y)
    doc.text('Saldo', M + W, y, { align: 'right' })
    doc.setDrawColor(226, 232, 240); doc.line(M, y + 2, M + W, y + 2)
    doc.setFont('helvetica', 'normal')
    y += 7
  }
  head()
  for (const m of mirrors) {
    y = ensureSpace(doc, y, 7, () => { y = header(doc, `Resumo da equipe — ${company}`, `${monthLabel(month)} (continuação)`); head(); return y })
    const b = m.summary.balance_hours ?? 0
    doc.setFontSize(9.5); doc.setTextColor(15, 23, 42)
    doc.text(doc.splitTextToSize(m.employee.name, 80)[0], cols[0], y)
    doc.text(String(m.summary.days_worked), cols[1], y)
    doc.text(hm(m.summary.total_worked_hours), cols[2], y)
    doc.text(hm(m.summary.expected_hours), cols[3], y)
    if (b > 0) doc.setTextColor(21, 128, 61); else if (b < 0) doc.setTextColor(220, 38, 38)
    doc.text((b > 0 ? '+' : '') + hm(b), M + W, y, { align: 'right' })
    y += 6.5
  }
}

export function downloadMirrorPdf(opts: { mirrors: MirrorForPdf[]; month: string; company: string; filename: string; teamSummary: boolean }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  if (opts.teamSummary) teamSummaryPage(doc, opts.mirrors, opts.month, opts.company)
  opts.mirrors.forEach((m, i) => {
    if (opts.teamSummary || i > 0) doc.addPage()
    employeePage(doc, m, opts.month)
  })
  footer(doc, opts.company)
  doc.save(opts.filename)
}
