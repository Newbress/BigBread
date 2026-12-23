import { describe, expect, it } from 'vitest'
import { isValidBounds, roundBounds, sameBounds } from './bounds.ts'

const daejeon = { swLat: 36.17, swLng: 127.22, neLat: 36.52, neLng: 127.58 }

describe('roundBounds', () => {
  it('소수 넷째 자리까지만 남긴다', () => {
    expect(roundBounds({ swLat: 36.123456, swLng: 127.987654, neLat: 36.5, neLng: 127.6 })).toEqual({
      swLat: 36.1235,
      swLng: 127.9877,
      neLat: 36.5,
      neLng: 127.6,
    })
  })
})

describe('isValidBounds', () => {
  it('대전 전체 영역은 유효하다', () => {
    expect(isValidBounds(daejeon)).toBe(true)
  })

  it('한국 밖이면 무효다', () => {
    expect(isValidBounds({ ...daejeon, swLat: 10 })).toBe(false)
    expect(isValidBounds({ ...daejeon, neLng: 140 })).toBe(false)
  })

  it('남서쪽이 북동쪽보다 크면 무효다', () => {
    expect(isValidBounds({ ...daejeon, swLat: 36.9 })).toBe(false)
    expect(isValidBounds({ ...daejeon, swLng: 127.9 })).toBe(false)
  })

  it('숫자가 아니면 무효다', () => {
    expect(isValidBounds({ ...daejeon, neLat: Number.NaN })).toBe(false)
  })
})

describe('sameBounds', () => {
  it('값이 같으면 같다', () => {
    expect(sameBounds(daejeon, { ...daejeon })).toBe(true)
  })

  it('하나라도 다르면 다르다', () => {
    expect(sameBounds(daejeon, { ...daejeon, neLng: 127.59 })).toBe(false)
  })

  it('null은 null끼리만 같다', () => {
    expect(sameBounds(null, null)).toBe(true)
    expect(sameBounds(null, daejeon)).toBe(false)
  })
})
