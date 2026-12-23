import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchBakeries } from '../api/client.ts'
import type { BakerySummary, PageResponse, SearchParams } from '../api/types.ts'
import { hasMorePages, mergePages } from '../lib/pages.ts'
import { buildBakeryQuery } from '../lib/query.ts'

type State = {
  data: PageResponse<BakerySummary> | null
  loading: boolean
  error: string | null
  /** 첫 쪽 뒤에 불러올 쪽이 더 있는가 */
  hasMore: boolean
  /** "더 보기"로 다음 쪽을 불러오는 중인가 */
  loadingMore: boolean
  /** "더 보기"가 실패했을 때의 메시지 (이미 불러온 목록은 그대로 둔다) */
  moreError: string | null
  /** 다음 쪽을 불러와 목록 뒤에 붙인다 */
  loadMore: () => void
}

/** 어떤 쿼리에 대한 응답인지 함께 저장해서, 현재 쿼리의 응답이 왔는지(loading)를 계산한다. */
type Result = {
  query: string
  refreshKey: number
  data: PageResponse<BakerySummary> | null
  error: string | null
}

/** "더 보기"로 이어 불러온 쪽들. 어떤 조건(key)의 것인지 함께 저장해서, 조건이 바뀌면 버린다. */
type Extra = { key: string; page: number; items: BakerySummary[] }

type MoreStatus = { key: string; loading: boolean; error: string | null }

/**
 * 검색 조건이 바뀔 때마다 목록을 다시 불러오고, 이전 요청은 취소한다.
 * 새 응답이 오기 전까지는 이전 목록을 유지해서 지도 마커가 깜빡이지 않게 한다.
 * "더 보기"(loadMore)는 같은 조건의 다음 쪽을 불러와 목록 뒤에 붙인다. 조건이 바뀌면 첫 쪽부터 다시 시작한다.
 */
/** refreshKey가 바뀌면 같은 조건으로 다시 불러온다 (리뷰로 평점·순서가 바뀐 경우 등). */
export function useBakeries(params: SearchParams, refreshKey = 0): State {
  const query = useMemo(() => buildBakeryQuery(params), [params])
  const key = `${query}#${refreshKey}`
  const [result, setResult] = useState<Result | null>(null)
  const [extra, setExtra] = useState<Extra | null>(null)
  const [more, setMore] = useState<MoreStatus | null>(null)
  const moreController = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetchBakeries(query, controller.signal)
      .then((data) => setResult({ query, refreshKey, data, error: null }))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setResult((prev) => ({
          query,
          refreshKey,
          data: prev?.data ?? null,
          error: e instanceof Error ? e.message : '빵집 목록을 불러오지 못했어요.',
        }))
      })

    return () => {
      controller.abort()
      // 조건이 바뀌었으니, 진행 중이던 "더 보기" 요청도 취소한다.
      moreController.current?.abort()
    }
  }, [query, refreshKey])

  const settled = result !== null && result.query === query && result.refreshKey === refreshKey
  const currentExtra = extra !== null && extra.key === key ? extra : null
  const currentMore = more !== null && more.key === key ? more : null
  const base = result?.data ?? null
  const loadedPage = currentExtra?.page ?? 0
  const hasMore = settled && base !== null && hasMorePages(loadedPage, base.totalPages)
  const loadingMore = currentMore?.loading ?? false

  const loadMore = useCallback(() => {
    if (!settled || base === null || !hasMorePages(loadedPage, base.totalPages) || loadingMore) return
    const nextPage = loadedPage + 1
    const controller = new AbortController()
    moreController.current?.abort()
    moreController.current = controller
    setMore({ key, loading: true, error: null })

    fetchBakeries(buildBakeryQuery(params, nextPage), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setExtra((prev) => ({
          key,
          page: nextPage,
          items: [...(prev !== null && prev.key === key ? prev.items : []), ...data.items],
        }))
        setMore({ key, loading: false, error: null })
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setMore({
          key,
          loading: false,
          error: e instanceof Error ? e.message : '빵집을 더 불러오지 못했어요.',
        })
      })
  }, [settled, base, loadedPage, loadingMore, key, params])

  const data = useMemo(
    () => (base === null ? null : { ...base, items: mergePages(base.items, currentExtra?.items ?? []) }),
    [base, currentExtra],
  )

  return {
    data,
    loading: !settled,
    error: settled ? (result?.error ?? null) : null,
    hasMore,
    loadingMore,
    moreError: currentMore?.error ?? null,
    loadMore,
  }
}
