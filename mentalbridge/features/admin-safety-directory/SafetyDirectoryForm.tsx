'use client'

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import type {
  SafetyDirectoryAdminEntry,
  SafetyDirectoryEntryInput,
} from '@/lib/content/safety-directory-admin'
import {
  PROVINCES,
  emptyForm,
  formFromEntry,
  todayInVietnam,
  validateForm,
  type FormErrors,
  type FormValues,
} from './model'
import styles from './AdminSafetyDirectory.module.css'

type Props = Readonly<{
  open: boolean
  // null creates; an entry edits it.
  entry: SafetyDirectoryAdminEntry | null
  busy: boolean
  error: string
  onSubmit: (input: SafetyDirectoryEntryInput) => void
  onClose: () => void
}>

// The error sits beside the label, not inside it, so the label stays the field's name.
function Field({
  name,
  label,
  error,
  wide,
  children,
}: Readonly<{
  name: keyof FormValues
  label: string
  error?: string
  wide?: boolean
  children: ReactNode
}>) {
  return (
    <div className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <label htmlFor={`sd-admin-${name}`}>{label}</label>
      {children}
      {error && (
        <small id={`sd-admin-err-${name}`} className={styles.fieldError}>
          {error}
        </small>
      )}
    </div>
  )
}

// The parent mounts this per open (key), so the draft starts fresh each time.
export default function SafetyDirectoryForm({
  open,
  entry,
  busy,
  error,
  onSubmit,
  onClose,
}: Props) {
  const [initial] = useState(() => (entry ? formFromEntry(entry) : null))
  const [values, setValues] = useState<FormValues>(
    () => initial?.values ?? emptyForm(),
  )
  const [errors, setErrors] = useState<FormErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const lockedCoverage = initial?.lockedCoverage ?? null

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const result = validateForm(values, lockedCoverage)
    if (result.errors) {
      setErrors(result.errors)
      const first = Object.keys(result.errors)[0]
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>(`[name="${first}"]`)
          ?.focus(),
      )
      return
    }
    onSubmit(result.input)
  }

  const input = (key: keyof FormValues) => ({
    id: `sd-admin-${key}`,
    name: key,
    value: values[key],
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `sd-admin-err-${key}` : undefined,
  })
  const text = (key: keyof FormValues) => ({
    ...input(key),
    autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && onClose()}
      labelledBy="sd-admin-form-title"
      className={styles.formDialog}
    >
      <form ref={formRef} onSubmit={submit} noValidate className={styles.form}>
        <header className={styles.formHead}>
          <h2 id="sd-admin-form-title">{entry ? 'Sửa cơ sở' : 'Thêm cơ sở'}</h2>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className={styles.formGrid}>
          <Field name="name" label="Tên" error={errors.name} wide>
            <input {...text('name')} autoFocus maxLength={200} />
          </Field>
          <Field name="type" label="Loại">
            <select
              {...input('type')}
              onChange={(e) =>
                set('type', e.target.value as FormValues['type'])
              }
            >
              <option value="FACILITY">Cơ sở</option>
              <option value="HOTLINE">Đường dây</option>
            </select>
          </Field>
          <Field name="phone" label="Số điện thoại" error={errors.phone}>
            <input {...text('phone')} inputMode="tel" maxLength={64} />
          </Field>
          <Field
            name="address"
            label={
              values.type === 'FACILITY'
                ? 'Địa chỉ'
                : 'Địa chỉ (không bắt buộc)'
            }
            error={errors.address}
            wide
          >
            <input {...text('address')} maxLength={500} />
          </Field>

          {lockedCoverage ? (
            <p className={`${styles.wide} ${styles.hint}`}>
              Khu vực hiển thị gồm nhiều nơi nên được giữ nguyên.
            </p>
          ) : (
            <>
              <Field name="coverageLevel" label="Phạm vi">
                <select
                  {...input('coverageLevel')}
                  onChange={(e) =>
                    set(
                      'coverageLevel',
                      e.target.value as FormValues['coverageLevel'],
                    )
                  }
                >
                  <option value="PROVINCE">Một tỉnh/thành phố</option>
                  <option value="NATIONWIDE">Toàn quốc</option>
                </select>
              </Field>
              {values.coverageLevel === 'PROVINCE' && (
                <Field
                  name="provinceCode"
                  label="Tỉnh/thành phố"
                  error={errors.provinceCode}
                >
                  <select
                    {...input('provinceCode')}
                    onChange={(e) => set('provinceCode', e.target.value)}
                  >
                    <option value="">Chọn…</option>
                    {PROVINCES.map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </>
          )}

          <fieldset className={`${styles.wide} ${styles.coords}`}>
            <legend>Toạ độ (không bắt buộc)</legend>
            <Field name="latitude" label="Vĩ độ" error={errors.latitude}>
              <input
                {...text('latitude')}
                inputMode="decimal"
                placeholder="16.0544"
              />
            </Field>
            <Field name="longitude" label="Kinh độ" error={errors.longitude}>
              <input
                {...text('longitude')}
                inputMode="decimal"
                placeholder="108.2022"
              />
            </Field>
          </fieldset>

          <Field name="sourceName" label="Tên nguồn" error={errors.sourceName}>
            <input {...text('sourceName')} maxLength={200} />
          </Field>
          <Field
            name="sourceRetrievedDate"
            label="Ngày lấy nguồn"
            error={errors.sourceRetrievedDate}
          >
            <input
              {...text('sourceRetrievedDate')}
              type="date"
              max={todayInVietnam()}
            />
          </Field>
          <Field
            name="sourceReference"
            label="Đường dẫn nguồn"
            error={errors.sourceReference}
            wide
          >
            <input
              {...text('sourceReference')}
              type="url"
              maxLength={2000}
              placeholder="https://"
            />
          </Field>
        </div>

        <p className={styles.hint}>
          {entry
            ? 'Sửa thông tin sẽ cần kích hoạt lại.'
            : 'Cơ sở mới ở trạng thái Chờ duyệt cho đến khi được kích hoạt.'}
        </p>
        {error && (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        )}

        <footer className={styles.dialogActions}>
          <button
            type="button"
            className={styles.secondary}
            onClick={onClose}
            disabled={busy}
          >
            Huỷ
          </button>
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
