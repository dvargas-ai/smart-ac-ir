import { useEffect, useState } from 'react'
import type { Range } from './data'
import { request, type HistoryRecord } from './api'
import { useApp } from '../store'

export function useHistory(period: Range) {
  const app = useApp()
  const [data, setData] = useState<{ period: Range; payload: HistoryRecord } | null>(null)
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const sample = app.snapshot?.measured?.sampled_at
  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    void request<HistoryRecord>(`/history?period=${period}`, 'GET', undefined, controller.signal)
      .then(payload => setData({ period, payload }))
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [period, sample, attempt, app.connection])
  return { data: data?.period === period ? data.payload : null, error, retry: () => retry(value => value + 1) }
}
