'use client'

import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, Check, CheckCheck, Inbox, Paperclip, RefreshCw, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { ease, useEnterOnce } from '@/lib/motion'
import { JUST_STATUS, JUSTIFICATIONS_BUCKET, KIND_LABEL, formatDay, type Justification, type JustificationStatus } from '@/lib/justifications'
import { PENDING_CHANGED } from '@/components/layout/AppShell'
import { Avatar, Badge, Button, Card, EmptyState, Field, ListSkeleton, Tabs, Textarea, useConfirm, useToast } from '@/components/ui'

export function JustificationsReview({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<JustificationStatus>('pending')
  const [list, setList]     = useState<Justification[] | null>(null)
  const [error, setError]   = useState<string | false>(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const confirm = useConfirm()
  const toast   = useToast()
  const enter   = useEnterOnce()

  const load = useCallback(async (s: JustificationStatus) => {
    setList(null); setError(false)
    const { data, error } = await supabase
      .from('justifications')
      .select('*, employees!justifications_employee_id_fkey(name, department)')
      .eq('status', s)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) setError(error.message)
    else setList(data as Justification[])
  }, [])

  useEffect(() => { load(status) }, [status, load])

  async function openAttachment(path: string) {
    const { data, error } = await supabase.storage.from(JUSTIFICATIONS_BUCKET).createSignedUrl(path, 300)
    if (error || !data) { toast({ tone: 'error', title: 'Não foi possível abrir o anexo' }); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }

  async function review(j: Justification, decision: 'accepted' | 'rejected', note: string) {
    const accept = decision === 'accepted'
    const ok = await confirm({
      title: accept ? 'Aceitar esta justificativa?' : 'Recusar esta justificativa?',
      description: `${j.employees?.name ?? 'Funcionário'} — ${KIND_LABEL[j.kind].toLowerCase()} em ${formatDay(j.date)}.`,
      confirmLabel: accept ? 'Aceitar' : 'Recusar',
      tone: accept ? 'success' : 'danger',
    })
    if (!ok) return
    setBusyId(j.id)
    const { data: { session } } = await supabase.auth.getSession()
    const { data, error } = await supabase
      .from('justifications')
      .update({ status: decision, review_note: note.trim() || null, reviewed_at: new Date().toISOString(), reviewed_by: session?.user.id ?? null })
      .eq('id', j.id)
      .select('id')
    setBusyId(null)
    if (error || !data?.length) {
      toast({ tone: 'error', title: 'Não foi possível salvar', description: 'Atualize a página e tente de novo.' })
      return
    }
    toast({ title: accept ? 'Justificativa aceita' : 'Justificativa recusada', description: j.employees?.name ?? undefined })
    setList(l => l?.filter(x => x.id !== j.id) ?? l)
    window.dispatchEvent(new Event(PENDING_CHANGED))
    onChanged()
  }

  return (
    <>
      <Tabs
        className="mb-4"
        label="Situação das justificativas"
        value={status}
        onChange={setStatus}
        items={(Object.keys(JUST_STATUS) as JustificationStatus[]).map(s => ({ value: s, label: JUST_STATUS[s].label }))}
      />
      {error ? (
        <Card>
          <EmptyState tone="danger" icon={AlertTriangle} title="Não foi possível carregar" description={`Detalhe: ${error}`} action={<Button variant="secondary" icon={RefreshCw} onClick={() => load(status)}>Tentar de novo</Button>} />
        </Card>
      ) : !list ? (
        <Card><ListSkeleton rows={3} /></Card>
      ) : list.length === 0 ? (
        <Card>
          {status === 'pending'
            ? <EmptyState icon={CheckCheck} title="Nenhuma justificativa esperando" description="Quando alguém justificar um atraso ou falta pela tela de bater ponto, aparece aqui." />
            : <EmptyState icon={Inbox} title={`Nenhuma justificativa ${JUST_STATUS[status].label.toLowerCase()}`} />}
        </Card>
      ) : (
        <ul className="space-y-3" key={status}>
          <AnimatePresence>
            {list.map((j, i) => (
              <motion.li key={j.id} layout {...enter(j.id, i)} exit={{ opacity: 0, x: 40, transition: { duration: 0.22, ease } }}>
                <JustificationCard j={j} busy={busyId === j.id} onOpen={openAttachment} onReview={(d, n) => review(j, d, n)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </>
  )
}

function JustificationCard({ j, busy, onOpen, onReview }: {
  j: Justification
  busy: boolean
  onOpen: (path: string) => void
  onReview: (d: 'accepted' | 'rejected', note: string) => void
}) {
  const [note, setNote] = useState('')
  return (
    <Card as="article" className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <Avatar name={j.employees?.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-fg">{j.employees?.name ?? 'Funcionário'}</p>
          <p className="truncate text-sm text-subtle">{j.employees?.department ?? 'Sem departamento'}</p>
        </div>
        {j.status !== 'pending' && <Badge tone={JUST_STATUS[j.status].tone}>{JUST_STATUS[j.status].label}</Badge>}
      </div>
      <div className="mt-4 rounded-sm bg-surface-2 p-3 text-sm">
        <p className="font-medium text-fg">{KIND_LABEL[j.kind]} · <span className="capitalize">{formatDay(j.date)}</span></p>
        <p className="mt-2 text-muted">“{j.reason}”</p>
        {j.attachment_path && (
          <Button variant="secondary" size="sm" icon={Paperclip} className="mt-3" onClick={() => onOpen(j.attachment_path!)}>Abrir anexo</Button>
        )}
        {j.review_note && <p className="mt-2 border-t pt-2 text-muted"><span className="font-medium text-fg">Sua observação:</span> {j.review_note}</p>}
      </div>
      {j.status === 'pending' && (
        <div className="mt-4 space-y-3">
          <Field label="Observação para o funcionário" hint="Opcional">
            <Textarea rows={2} value={note} onChange={e => setNote(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="danger-soft" icon={X} className="flex-1" disabled={busy} onClick={() => onReview('rejected', note)}>Recusar</Button>
            <Button variant="success" icon={Check} className="flex-1" loading={busy} onClick={() => onReview('accepted', note)}>Aceitar</Button>
          </div>
        </div>
      )}
    </Card>
  )
}
