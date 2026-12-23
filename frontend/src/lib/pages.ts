import type { BakerySummary } from '../api/types.ts'

/**
 * 첫 쪽 뒤에 "더 보기"로 불러온 쪽들을 이어 붙인다.
 * 사이에 순서가 바뀌거나 새 빵집이 들어와 같은 빵집이 두 쪽에 걸쳐 오면 먼저 온 것만 남긴다.
 */
export function mergePages(first: readonly BakerySummary[], more: readonly BakerySummary[]): BakerySummary[] {
  if (more.length === 0) return [...first]
  const seen = new Set(first.map((bakery) => bakery.id))
  const merged = [...first]
  for (const bakery of more) {
    if (seen.has(bakery.id)) continue
    seen.add(bakery.id)
    merged.push(bakery)
  }
  return merged
}

/** 지금까지 불러온 마지막 쪽(0부터) 뒤에 더 불러올 쪽이 있는가 */
export function hasMorePages(loadedPage: number, totalPages: number): boolean {
  return loadedPage + 1 < totalPages
}
