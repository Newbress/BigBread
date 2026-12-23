import type { SearchParams } from '../api/types.ts'

/** 목록 API의 최대 페이지 크기 (백엔드 검증과 같다). */
export const PAGE_SIZE = 50

/**
 * 검색 조건을 `/api/bakeries` 쿼리 문자열로 만든다.
 * 위치가 없으면 거리 관련 파라미터를 보내지 않고, 거리순은 인기순으로 되돌린다 (백엔드가 400을 주기 때문).
 */
export function buildBakeryQuery(params: SearchParams, page = 0): string {
  const query = new URLSearchParams()
  const { district, location, radius, bounds, sort, size = PAGE_SIZE } = params

  if (district) query.set('district', district)
  if (location) {
    query.set('lat', String(location.lat))
    query.set('lng', String(location.lng))
    if (radius) query.set('radius', String(radius))
  }
  if (bounds) {
    query.set('swLat', String(bounds.swLat))
    query.set('swLng', String(bounds.swLng))
    query.set('neLat', String(bounds.neLat))
    query.set('neLng', String(bounds.neLng))
  }
  query.set('sort', sort === 'DISTANCE' && !location ? 'POPULARITY' : sort)
  query.set('size', String(size))
  // 0쪽(첫 쪽)은 보내지 않는다. "더 보기"로 이어 불러올 때만 쪽 번호를 붙인다.
  if (page > 0) query.set('page', String(page))
  return query.toString()
}
