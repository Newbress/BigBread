import { describe, expect, it } from 'vitest'
import type { BakerySummary } from '../api/types.ts'
import { hasMorePages, mergePages } from './pages.ts'

function bakery(id: number): BakerySummary {
  return {
    id,
    name: `빵집${id}`,
    district: { id: 4, code: 'YUSEONG', name: '유성구' },
    roadAddress: null,
    lat: 36.3,
    lng: 127.3,
    popularityScore: 0,
    ratingAvg: null,
    reviewCount: 0,
    signatureBreads: [],
    distanceMeters: null,
  }
}

describe('mergePages', () => {
  it('더 불러온 쪽이 없으면 첫 쪽 그대로다', () => {
    expect(mergePages([bakery(1), bakery(2)], []).map((b) => b.id)).toEqual([1, 2])
  })

  it('순서를 지켜 뒤에 이어 붙인다', () => {
    expect(mergePages([bakery(1), bakery(2)], [bakery(3), bakery(4)]).map((b) => b.id)).toEqual([1, 2, 3, 4])
  })

  it('두 쪽에 걸쳐 같은 빵집이 오면 먼저 온 것만 남긴다', () => {
    expect(mergePages([bakery(1), bakery(2)], [bakery(2), bakery(3), bakery(3)]).map((b) => b.id)).toEqual([1, 2, 3])
  })

  it('입력 배열을 바꾸지 않는다', () => {
    const first = [bakery(1)]
    mergePages(first, [bakery(2)])
    expect(first).toHaveLength(1)
  })
})

describe('hasMorePages', () => {
  it('마지막 쪽까지 불러왔으면 false', () => {
    expect(hasMorePages(0, 1)).toBe(false)
    expect(hasMorePages(12, 13)).toBe(false)
  })

  it('더 남았으면 true', () => {
    expect(hasMorePages(0, 13)).toBe(true)
    expect(hasMorePages(11, 13)).toBe(true)
  })

  it('결과가 없는 경우(0쪽)도 false', () => {
    expect(hasMorePages(0, 0)).toBe(false)
  })
})
