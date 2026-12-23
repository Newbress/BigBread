import { useEffect, useRef, useState } from 'react'
import type { BakerySummary, Coords, MapBounds } from '../api/types.ts'
import { DAEJEON_CENTER, DEFAULT_MAP_LEVEL } from '../config.ts'
import { roundBounds } from '../lib/bounds.ts'
import { loadKakaoMaps } from '../lib/kakao.ts'
import type { RouteSegment } from '../lib/route.ts'

type Props = {
  appKey: string
  bakeries: BakerySummary[]
  selectedId: number | null
  userLocation: Coords | null
  onSelect: (id: number) => void
  /** 동선 구간별 경로선. 구간마다 색이 다르고, 직선 추정 구간은 점선으로 그린다. */
  segments?: RouteSegment[]
  /** bakeries와 같은 순서의 마커 색. 없으면 기본 색 */
  pinColors?: string[]
  /** 동선 출발 위치. 있으면 '출발' 깃발을 표시한다. */
  start?: Coords | null
  /**
   * false면 목록이 바뀌어도 지도를 자동으로 맞추지 않는다 (지도 영역 기준 목록일 때:
   * 지도를 맞추면 영역이 바뀌어 목록이 또 바뀌는 반복을 막기 위해). 기본 true.
   */
  fitToResults?: boolean
  /** 이용자가 지도를 움직이거나 확대·축소하고 멈추면 보이는 영역을 알려 준다. */
  onBoundsChange?: (bounds: MapBounds) => void
}

/** 지도 이동이 멈춘 뒤 영역을 알리기까지 기다리는 시간 (계속 움직이는 동안은 알리지 않는다) */
const BOUNDS_DEBOUNCE_MS = 400
/** 프로그램이 지도를 옮긴 뒤, 그로 인한 이동 알림을 무시하는 시간 */
const PROGRAMMATIC_QUIET_MS = 1500

type Pin = {
  overlay: kakao.maps.CustomOverlay
  element: HTMLElement
  position: kakao.maps.LatLng
}

/** 점이 하나면 그 위치로, 여럿이면 모두 보이도록 지도를 맞춘다. */
function fitTo(map: kakao.maps.Map, points: kakao.maps.LatLng[]) {
  if (points.length === 0) return
  if (points.length === 1) {
    map.setCenter(points[0])
    map.setLevel(4)
    return
  }
  const bounds = new kakao.maps.LatLngBounds()
  points.forEach((point) => bounds.extend(point))
  map.setBounds(bounds, 60, 60, 60, 60)
}

function createPinElement(bakery: BakerySummary, rank: number, color: string | undefined, onClick: () => void): HTMLElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'pin'
  if (color) element.style.setProperty('--pin-color', color)
  element.setAttribute('aria-label', `${rank}. ${bakery.name}`)

  // 텍스트는 textContent로만 넣는다 (수집된 이름이 HTML로 해석되지 않게).
  const number = document.createElement('span')
  number.className = 'pin__num'
  number.textContent = String(rank)
  const name = document.createElement('span')
  name.className = 'pin__name'
  name.textContent = bakery.name

  element.append(number, name)
  element.addEventListener('click', onClick)
  return element
}

const NO_SEGMENTS: RouteSegment[] = []

export default function KakaoMap({
  appKey,
  bakeries,
  selectedId,
  userLocation,
  onSelect,
  segments = NO_SEGMENTS,
  pinColors,
  start = null,
  fitToResults = true,
  onBoundsChange,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<kakao.maps.Map | null>(null)
  const pinsRef = useRef(new Map<number, Pin>())
  const viewPointsRef = useRef<kakao.maps.LatLng[]>([])
  const onSelectRef = useRef(onSelect)
  const onBoundsChangeRef = useRef(onBoundsChange)
  const fitToResultsRef = useRef(fitToResults)
  /** 이 시각 전의 지도 이동은 프로그램이 한 것이라 영역 알림에서 뺀다. */
  const quietUntilRef = useRef(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    onSelectRef.current = onSelect
    onBoundsChangeRef.current = onBoundsChange
    fitToResultsRef.current = fitToResults
  }, [onSelect, onBoundsChange, fitToResults])

  /** 프로그램이 지도를 옮기기 직전에 부른다. 그 이동으로 생기는 알림은 이용자의 이동이 아니다. */
  const markProgrammatic = () => {
    quietUntilRef.current = Date.now() + PROGRAMMATIC_QUIET_MS
  }

  // SDK를 불러온 뒤 지도를 한 번 만든다.
  useEffect(() => {
    let cancelled = false
    loadKakaoMaps(appKey)
      .then(() => {
        if (cancelled || !containerRef.current) return
        quietUntilRef.current = Date.now() + PROGRAMMATIC_QUIET_MS
        mapRef.current = new kakao.maps.Map(containerRef.current, {
          center: new kakao.maps.LatLng(DAEJEON_CENTER.lat, DAEJEON_CENTER.lng),
          level: DEFAULT_MAP_LEVEL,
        })
        setReady(true)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : '지도를 불러오지 못했어요.')
      })
    return () => {
      cancelled = true
      mapRef.current = null
      setReady(false)
    }
  }, [appKey])

  // 컨테이너 크기가 바뀌면(반응형 레이아웃) 지도를 다시 맞춘다.
  useEffect(() => {
    const container = containerRef.current
    if (!ready || !container) return
    const observer = new ResizeObserver(() => mapRef.current?.relayout())
    observer.observe(container)
    return () => observer.disconnect()
  }, [ready])

  // 이용자가 지도를 옮기거나 확대·축소하고 멈추면 보이는 영역을 알린다.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const emit = () => {
      if (Date.now() < quietUntilRef.current) return
      const bounds = map.getBounds()
      const sw = bounds.getSouthWest()
      const ne = bounds.getNorthEast()
      onBoundsChangeRef.current?.(
        roundBounds({ swLat: sw.getLat(), swLng: sw.getLng(), neLat: ne.getLat(), neLng: ne.getLng() }),
      )
    }
    const handleIdle = () => {
      clearTimeout(timer)
      timer = setTimeout(emit, BOUNDS_DEBOUNCE_MS)
    }
    kakao.maps.event.addListener(map, 'idle', handleIdle)
    return () => {
      clearTimeout(timer)
      kakao.maps.event.removeListener(map, 'idle', handleIdle)
    }
  }, [ready])

  // 빵집 마커. 목록이나 내 위치가 바뀌면 다시 만들고 화면을 맞춘다.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return

    const pins = pinsRef.current
    bakeries.forEach((bakery, index) => {
      const position = new kakao.maps.LatLng(bakery.lat, bakery.lng)
      const element = createPinElement(bakery, index + 1, pinColors?.[index], () => onSelectRef.current(bakery.id))
      const overlay = new kakao.maps.CustomOverlay({ position, content: element, yAnchor: 1, clickable: true, map })
      pins.set(bakery.id, { overlay, element, position })
    })

    const points = bakeries.map((bakery) => new kakao.maps.LatLng(bakery.lat, bakery.lng))
    if (userLocation) points.push(new kakao.maps.LatLng(userLocation.lat, userLocation.lng))
    if (start) points.push(new kakao.maps.LatLng(start.lat, start.lng))
    segments.forEach((segment) => segment.path.forEach((p) => points.push(new kakao.maps.LatLng(p.lat, p.lng))))
    viewPointsRef.current = points
    if (fitToResultsRef.current) {
      markProgrammatic()
      fitTo(map, points)
    }

    return () => {
      pins.forEach((pin) => pin.overlay.setMap(null))
      pins.clear()
    }
  }, [ready, bakeries, userLocation, segments, pinColors, start])

  // 동선 경로선: 구간마다 색을 달리하고, 뒤 구간이 위에 오게 쌓는다. (직선 추정이면 점선)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || segments.length === 0) return
    const lines = segments
      .filter((segment) => segment.path.length >= 2)
      .map(
        (segment, index) =>
          new kakao.maps.Polyline({
            path: segment.path.map((p) => new kakao.maps.LatLng(p.lat, p.lng)),
            strokeWeight: 6,
            strokeColor: segment.color,
            strokeOpacity: 0.9,
            strokeStyle: segment.estimated ? 'shortdash' : 'solid',
            zIndex: index,
            map,
          }),
      )
    return () => lines.forEach((line) => line.setMap(null))
  }, [ready, segments])

  // 동선 출발 깃발
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !start) return
    const flag = document.createElement('div')
    flag.className = 'start-flag'
    flag.textContent = '출발'
    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(start.lat, start.lng),
      content: flag,
      xAnchor: 0.5,
      yAnchor: 2.2,
      zIndex: 5,
      map,
    })
    return () => overlay.setMap(null)
  }, [ready, start])

  // 선택된 마커 강조
  useEffect(() => {
    pinsRef.current.forEach((pin, id) => {
      const selected = id === selectedId
      pin.element.classList.toggle('pin--selected', selected)
      pin.overlay.setZIndex(selected ? 10 : 1)
    })
  }, [ready, bakeries, selectedId])

  // 선택이 바뀌었을 때만 그 마커로 이동 (목록이 바뀔 때는 fitTo가 화면을 정한다)
  useEffect(() => {
    if (!ready || selectedId == null) return
    const pin = pinsRef.current.get(selectedId)
    if (pin) {
      markProgrammatic()
      mapRef.current?.panTo(pin.position)
    }
  }, [ready, selectedId])

  // 내 위치 표시
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !userLocation) return

    const dot = document.createElement('div')
    dot.className = 'me-dot'
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', '내 위치')
    const overlay = new kakao.maps.CustomOverlay({
      position: new kakao.maps.LatLng(userLocation.lat, userLocation.lng),
      content: dot,
      xAnchor: 0.5,
      yAnchor: 0.5,
      zIndex: 0,
      map,
    })
    return () => overlay.setMap(null)
  }, [ready, userLocation])

  const showAll = () => {
    const map = mapRef.current
    if (!map) return
    if (fitToResultsRef.current) {
      markProgrammatic()
      fitTo(map, viewPointsRef.current)
    } else {
      // 지도 영역 기준일 때의 "전체 보기"는 처음의 대전 전체 화면으로 돌아간다. (이동 알림은 받아서 목록도 맞춘다.)
      map.setCenter(new kakao.maps.LatLng(DAEJEON_CENTER.lat, DAEJEON_CENTER.lng))
      map.setLevel(DEFAULT_MAP_LEVEL)
    }
  }
  const goToMe = () => {
    if (!mapRef.current || !userLocation) return
    const me = new kakao.maps.LatLng(userLocation.lat, userLocation.lng)
    markProgrammatic()
    mapRef.current.setLevel(4)
    mapRef.current.panTo(me)
  }

  return (
    <div className="map">
      <div ref={containerRef} className="map__canvas" />
      {ready && (
        <div className="map__controls">
          <button type="button" className="btn btn--small" onClick={showAll}>
            {segments.length > 0 ? '동선 전체 보기' : '전체 보기'}
          </button>
          {userLocation && (
            <button type="button" className="btn btn--small" onClick={goToMe}>
              내 위치로
            </button>
          )}
        </div>
      )}
      {!ready && !error && <p className="map__status">지도를 불러오는 중…</p>}
      {error && (
        <p className="map__status map__status--error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
