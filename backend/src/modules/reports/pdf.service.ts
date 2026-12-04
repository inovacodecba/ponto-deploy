// Gera o PDF do espelho de ponto em HTML renderizado via Chromium (serverless-safe)

interface MirrorData {
  employee: { name: string; cpf?: string; position?: string; department?: string }
  period:   { month: string }
  schedule: { name: string; expected_hours: number } | null
  summary:  { days_worked: number; total_worked_hours: number; expected_hours: number; balance_label: string }
  days:     Record<string, { records: any[]; worked_minutes: number | null }>
  adjustments: any[]
}

export async function generateMirrorPdf(data: MirrorData): Promise<Buffer> {
  const html = buildHtml(data)

  // Carregado só aqui: é pesado e não pode atrasar (nem derrubar) a inicialização do servidor
  const [{ default: puppeteer }, { default: chromium }] = await Promise.all([
    import('puppeteer-core'),
    import('@sparticuz/chromium'),
  ])
  const browser = await puppeteer.launch({
    args:            chromium.args,
    defaultViewport: chromium.defaultViewport,
    executablePath:  await chromium.executablePath(),
    headless:        chromium.headless,
  })

  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle0' })
    const pdf = await page.pdf({
      format:     'A4',
      printBackground: true,
      margin:     { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
    })
    return Buffer.from(pdf)
  } finally {
    await browser.close()
  }
}

function buildHtml(d: MirrorData): string {
  const monthLabel = new Date(d.period.month + '-02')
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  const rows = Object.entries(d.days)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => {
      const dateObj  = new Date(date + 'T12:00:00')
      const dateStr  = dateObj.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
      const batidas  = day.records
        .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
        .map(r => new Date(r.recorded_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))
        .join(' · ')
      const horas = day.worked_minutes ? `${(day.worked_minutes / 60).toFixed(1)}h` : '—'
      return `<tr><td>${dateStr}</td><td>${batidas || '—'}</td><td class="right">${horas}</td></tr>`
    })
    .join('')

  const adjRows = d.adjustments.length === 0
    ? '<tr><td colspan="3" class="center">Nenhum ajuste no período</td></tr>'
    : d.adjustments.map(a => `
        <tr>
          <td>${new Date(a.requested_time).toLocaleString('pt-BR')}</td>
          <td>${a.reason}</td>
          <td>${a.adjustment_type}</td>
        </tr>`).join('')

  const positivo = d.summary.balance_label.startsWith('+')

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #111; }
  h1 { font-size: 18px; color: #1e3a8a; margin-bottom: 2px; }
  h2 { font-size: 13px; color: #374151; margin: 16px 0 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 2px solid #2563eb; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin-bottom: 16px; }
  .meta-item { font-size: 10px; }
  .meta-label { color: #6b7280; }
  .meta-val   { font-weight: 600; }
  .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
  .stat { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px; text-align: center; }
  .stat-val { font-size: 18px; font-weight: 800; color: #111; }
  .stat-val.positive { color: #16a34a; }
  .stat-val.negative { color: #dc2626; }
  .stat-label { font-size: 9px; color: #6b7280; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th { background: #f3f4f6; text-align: left; padding: 6px 8px; font-size: 10px; color: #6b7280; border-bottom: 1px solid #e5e7eb; }
  td { padding: 5px 8px; border-bottom: 1px solid #f3f4f6; font-size: 10px; }
  tr:last-child td { border-bottom: none; }
  .right  { text-align: right; }
  .center { text-align: center; color: #9ca3af; }
  .footer { margin-top: 20px; font-size: 9px; color: #9ca3af; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 8px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Espelho de Ponto</h1>
      <p style="color:#6b7280;font-size:11px;text-transform:capitalize">${monthLabel}</p>
    </div>
    <div style="text-align:right;font-size:9px;color:#9ca3af">
      <p>Gerado em ${new Date().toLocaleString('pt-BR')}</p>
      <p style="margin-top:2px">PontoCode · Sistema REP-P</p>
    </div>
  </div>

  <div class="meta">
    <div class="meta-item"><span class="meta-label">Funcionário: </span><span class="meta-val">${d.employee.name}</span></div>
    <div class="meta-item"><span class="meta-label">CPF: </span><span class="meta-val">${d.employee.cpf ?? '—'}</span></div>
    <div class="meta-item"><span class="meta-label">Cargo: </span><span class="meta-val">${d.employee.position ?? '—'}</span></div>
    <div class="meta-item"><span class="meta-label">Departamento: </span><span class="meta-val">${d.employee.department ?? '—'}</span></div>
    <div class="meta-item"><span class="meta-label">Jornada: </span><span class="meta-val">${d.schedule?.name ?? '—'}</span></div>
    <div class="meta-item"><span class="meta-label">Horas/dia: </span><span class="meta-val">${d.schedule?.expected_hours ?? 8}h</span></div>
  </div>

  <h2>Resumo do Período</h2>
  <div class="summary">
    <div class="stat"><div class="stat-val">${d.summary.days_worked}</div><div class="stat-label">Dias trabalhados</div></div>
    <div class="stat"><div class="stat-val">${d.summary.total_worked_hours}h</div><div class="stat-label">Horas trabalhadas</div></div>
    <div class="stat"><div class="stat-val">${d.summary.expected_hours}h</div><div class="stat-label">Horas previstas</div></div>
    <div class="stat"><div class="stat-val ${positivo ? 'positive' : 'negative'}">${d.summary.balance_label}</div><div class="stat-label">Saldo</div></div>
  </div>

  <h2>Registro de Ponto</h2>
  <table>
    <thead><tr><th>Data</th><th>Horários</th><th class="right">Total</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <h2>Ajustes Aprovados</h2>
  <table>
    <thead><tr><th>Data/Hora</th><th>Motivo</th><th>Tipo</th></tr></thead>
    <tbody>${adjRows}</tbody>
  </table>

  <div class="footer">
    Documento gerado pelo sistema PontoCode (REP-P) conforme Portaria 671/2021 do MTE.
    Hash de integridade garantido por registro imutável em banco de dados.
  </div>
</body>
</html>`
}
