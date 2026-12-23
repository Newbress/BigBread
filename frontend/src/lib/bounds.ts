import type { MapBounds } from '../api/types.ts'
import { KOREA_BOUNDS } from '../config.ts'

/** 영역 좌표를 소수 넷째 자리(약 11m)까지만 쓴다. 조금 움직여도 요청이 쏟아지지 않게 하고, 같은 영역은 같은 문자열이 되게 한다. */
export function roundBounds(bounds: MapBounds): MapBounds {
  const r = (value: number) => Math.round(value * 10000) / 10000
  return { swLat: r(bounds.swLat), swLng: r(bounds.swLng), neLat: r(bounds.neLat), neLng: r(bounds.neLng) }
}

/** 서버가 받아 주는 영역인가 (한국 범위 안이고, 남서쪽이 북동쪽보다 작거나 같다). */
export function isValidBounds(bounds: MapBounds): boolean {
  const { minLat, maxLat, minLng, maxLng } = KOREA_BOUNDS
  const values = [bounds.swLat, bounds.swLng, bounds.neLat, bounds.neLng]
  if (values.some((v) => !Number.isFinite(v))) return false
  return (
    bounds.swLat >= minLat &&
    bounds.neLat <= maxLat &&
    bounds.swLng >= minLng &&
    bounds.neLng <= maxLng &&
    bounds.swLat <= bounds.neLat &&
    bounds.swLng <= bounds.neLng
  )
}

/** 두 영역이 같은가 (반올림한 값 기준) */
export function sameBounds(a: MapBounds | null, b: MapBounds | null): boolean {
  if (a === null || b === null) return a === b
  return a.swLat === b.swLat && a.swLng === b.swLng && a.neLat === b.neLat && a.neLng === b.neLng
}
