import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useAuth } from '../auth/useAuth'
import { Button } from '../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { PageContainer } from '../ui/PageContainer'
import { PageHeader } from '../ui/PageHeader'
import { useConfirm } from '../ui/useConfirm'
import { civilStatuses, createTaxDraft, deleteTaxDraft, emptyPerson, getTaxDraft,
  getTaxHousehold, listTaxDrafts, listTaxForms, renameTaxDraft, saveTaxHousehold } from './taxApi'
import type { CivilStatus, TaxDraft, TaxFormPack, TaxHousehold, TaxPerson } from './taxApi'

const fieldClass = 'grid min-w-0 gap-1.5 text-sm font-medium'
const selectClass = 'h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground'
const packKey = (p: TaxFormPack) => [p.country, p.tax_year, p.form_code].join(':')
const draftsKey = (userId: number) => ['tax-declarations', userId] as const

export function TaxDeclarationsPage() {
  const { user } = useAuth()
  return user ? <DraftList key={user.id} userId={user.id} /> : null
}

function DraftList({ userId }: { userId: number }) {
  const { t } = useTranslation('tax')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const forms = useQuery({ queryKey: ['tax-forms', userId], queryFn: listTaxForms, gcTime: 0 })
  const drafts = useQuery({ queryKey: draftsKey(userId), queryFn: listTaxDrafts, gcTime: 0 })
  const [selected, setSelected] = useState('')
  const [title, setTitle] = useState('')
  const [creating, setCreating] = useState(false)
  const pack = forms.data?.find((p) => packKey(p) === selected) ?? (!selected ? forms.data?.[0] : undefined)
  async function create() {
    if (!pack || !title.trim() || creating) return
    setCreating(true)
    try {
      const draft = await createTaxDraft({ country: pack.country, tax_year: pack.tax_year,
        form_code: pack.form_code, title: title.trim() })
      await queryClient.invalidateQueries({ queryKey: draftsKey(userId) })
      navigate('/tax-declarations/' + draft.id)
    } catch { toast.error(t('error')) } finally { setCreating(false) }
  }
  return <PageContainer>
    <PageHeader title={t('title')} description={t('draftNotice')} />
    <div className="grid gap-5">
      <Card>
        <CardHeader><CardTitle>{t('create')}</CardTitle></CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => {
            event.preventDefault(); void create()
          }}>
            <label className={fieldClass}>{t('form')}
              <select className={selectClass} value={pack ? packKey(pack) : ''} onChange={(event) => setSelected(event.target.value)} disabled={forms.isPending || creating}>
                {!pack && <option value="">{t('chooseForm')}</option>}
                {forms.data?.map((p) => <option key={packKey(p)} value={packKey(p)}>{p.country} · {p.tax_year} · {p.name}</option>)}
              </select>
            </label>
            <label className={fieldClass}>{t('name')}
              <Input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={200} disabled={creating} />
            </label>
            <Button type="submit" disabled={!pack || !title.trim() || creating}>{t('create')}</Button>
          </form>
          {forms.isError && <p role="alert" className="mt-2 text-sm text-destructive">{t('error')}</p>}
        </CardContent>
      </Card>
      <section className="grid gap-3">
        <h2 className="font-heading text-base font-semibold">{t('yourDrafts')}</h2>
        {drafts.isPending ? <p role="status">{t('loading')}</p> : drafts.isError
          ? <p role="alert" className="text-destructive">{t('error')}</p>
          : drafts.data?.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{t('empty')}</p>
          : drafts.data?.map((draft) => <Link key={draft.id} to={'/tax-declarations/' + draft.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 hover:bg-accent/50">
            <div className="min-w-0">
              <p className="break-words font-medium">{draft.title}</p>
              <p className="text-xs text-muted-foreground">{draft.country} · {draft.tax_year} · {t('form')} {draft.form_code}</p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs">{t('draft')}</span>
          </Link>)}
      </section>
    </div>
  </PageContainer>
}

export function TaxDeclarationDetailPage() {
  const { user } = useAuth()
  const { id } = useParams()
  const { t } = useTranslation('tax')
  const draftId = Number(id)
  if (!user || !Number.isSafeInteger(draftId) || draftId <= 0) return <PageContainer><p role="alert">{t('error')}</p></PageContainer>
  return <DraftDetail key={user.id + ':' + draftId} userId={user.id} id={draftId} />
}

function DraftDetail({ id, userId }: { id: number, userId: number }) {
  const { t } = useTranslation('tax')
  const draft = useQuery({ queryKey: ['tax-draft', userId, id], queryFn: () => getTaxDraft(id), gcTime: 0, retry: false })
  const household = useQuery({ queryKey: ['tax-household', userId, id], queryFn: () => getTaxHousehold(id),
    gcTime: 0, retry: false })
  return <PageContainer>
    <Link to="/tax-declarations" className="mb-4 inline-block text-sm text-primary hover:underline">{t('back')}</Link>
    {draft.isPending || household.isPending ? <p role="status">{t('loading')}</p>
      : draft.isError || household.isError || !draft.data || !household.data
        ? <p role="alert" className="text-destructive">{t('error')}</p>
        : <DraftEditor draft={draft.data} initial={household.data} userId={userId} />}
  </PageContainer>
}

function PersonFields({ person, onChange, year }: { person: TaxPerson; year: number; onChange: (p: TaxPerson) => void }) {
  const { t } = useTranslation('tax')
  function change(field: keyof TaxPerson, value: string) {
    onChange({ ...person, [field]: value || null })
  }
  return <div className="grid gap-3 sm:grid-cols-2">
    <label className={fieldClass}>{t('firstName')}<Input maxLength={100} value={person.first_name ?? ''} onChange={e => change('first_name', e.target.value)} /></label>
    <label className={fieldClass}>{t('lastName')}<Input maxLength={100} value={person.last_name ?? ''} onChange={e => change('last_name', e.target.value)} /></label>
    <label className={fieldClass}>{t('birthDate')}<Input type="date" max={year + '-12-31'} value={person.date_of_birth ?? ''} onChange={e => change('date_of_birth', e.target.value)} /></label>
    <label className={fieldClass}>{t('residence')}<Input maxLength={2} pattern="[A-Z]{2}" placeholder="LU" value={person.residence_country ?? ''} onChange={e => change('residence_country', e.target.value.toUpperCase())} /></label>
  </div>
}

function DraftEditor({ draft, initial, userId }: { draft: TaxDraft; initial: TaxHousehold; userId: number }) {
  const { t } = useTranslation('tax')
  const [profile, setProfile] = useState(initial)
  const [title, setTitle] = useState(draft.title)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { confirm, confirmDialog } = useConfirm()
  const update = (patch: Partial<TaxHousehold>) => { setProfile(p => ({ ...p, ...patch })); setSaved(false) }

  async function save() {
    if (busy) return
    setBusy(true); setSaved(false)
    try {
      // Household and title are separate API operations. Save identity first;
      // if the second operation fails, the user can retry without losing it.
      const result = await saveTaxHousehold(draft.id, profile)
      setProfile(result)
      const renamed = title.trim() !== draft.title ? await renameTaxDraft(draft.id, title.trim()) : draft
      setTitle(renamed.title)
      queryClient.setQueryData(['tax-draft', userId, draft.id], renamed)
      queryClient.setQueryData(['tax-household', userId, draft.id], result)
      await queryClient.invalidateQueries({ queryKey: draftsKey(userId) })
      setSaved(true)
    } catch { toast.error(t('saveError')) } finally { setBusy(false) }
  }
  async function remove() {
    if (busy || !await confirm({ title: t('delete'), description: t('deleteConfirm'),
      confirmLabel: t('delete'), cancelLabel: t('cancel') })) return
    setBusy(true)
    try {
      await deleteTaxDraft(draft.id)
      await queryClient.invalidateQueries({ queryKey: draftsKey(userId) })
      navigate('/tax-declarations')
    } catch { toast.error(t('error')) } finally { setBusy(false) }
  }
  return <>
    <PageHeader title={draft.title} description={draft.country + ' · ' + draft.tax_year + ' · ' + t('form') + ' ' + draft.form_code} />
    <p className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">{t('draftNotice')}</p>
    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save() }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        <Card><CardHeader><CardTitle>{t('details')}</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">
          <label className={fieldClass}>{t('name')}<Input value={title} required maxLength={200} onChange={e => { setTitle(e.target.value); setSaved(false) }} /></label>
          <label className={fieldClass}>{t('civilStatus')}<select className={selectClass} value={profile.civil_status ?? ''} onChange={e => update({ civil_status: (e.target.value || null) as CivilStatus | null })}>
            <option value="">{t('unknown')}</option>{civilStatuses.map(s => <option key={s} value={s}>{t('statuses.' + s)}</option>)}
          </select></label>
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{t('taxpayer')}</CardTitle></CardHeader><CardContent>
          <PersonFields person={profile.taxpayer} year={draft.tax_year} onChange={p => update({ taxpayer: p })} />
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{t('partner')}</CardTitle></CardHeader><CardContent className="grid gap-3">
          {profile.partner ? <>
            <PersonFields person={profile.partner} year={draft.tax_year} onChange={p => update({ partner: p })} />
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => update({ partner: null })}>{t('removePartner')}</Button>
          </> : <Button type="button" variant="outline" className="justify-self-start" onClick={() => update({ partner: emptyPerson() })}>{t('addPartner')}</Button>}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>{t('children')}</CardTitle></CardHeader><CardContent className="grid gap-4">
          {profile.children.map((child, i) => <fieldset key={i} className="grid gap-3 rounded-lg border p-3 min-w-0">
            <legend className="px-1 text-sm font-medium">{t('child', { number: i + 1 })}</legend>
            <PersonFields person={child} year={draft.tax_year} onChange={p => update({ children: profile.children.map((c, j) => i === j ? p : c) })} />
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => update({ children: profile.children.filter((_, j) => j !== i) })}>{t('removeChild')}</Button>
          </fieldset>)}
          <Button type="button" variant="outline" className="justify-self-start" disabled={profile.children.length >= 30} onClick={() => update({ children: [...profile.children, emptyPerson()] })}>{t('addChild')}</Button>
        </CardContent></Card>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || !title.trim()}>{t('save')}</Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>{t('delete')}</Button>
        {saved && <span role="status" className="text-sm text-muted-foreground">{t('saved')}</span>}
      </div>
    </form>
    {confirmDialog}
  </>
}
