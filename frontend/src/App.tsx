import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { fetchBakery } from './api/client.ts'
import type { BakerySort, BakerySummary, MapBounds, RouteResponse, SearchParams } from './api/types.ts'
import AuthMenu from './components/AuthMenu.tsx'
import BakeryDetailPanel from './components/BakeryDetailPanel.tsx'
import BakeryList from './components/BakeryList.tsx'
import CoursesPanel from './components/CoursesPanel.tsx'
import FavoritesPanel from './components/FavoritesPanel.tsx'
import FilterBar from './components/FilterBar.tsx'
import KakaoMap from './components/KakaoMap.tsx'
import ReportBakeryDialog, { type ReportBakeryTarget } from './components/ReportBakeryDialog.tsx'
import RoutePanel from './components/RoutePanel.tsx'
import { KAKAO_JS_KEY } from './config.ts'
import { useBakeries } from './hooks/useBakeries.ts'
import { useAuth } from './hooks/useAuth.ts'
import { useCourses } from './hooks/useCourses.ts'
import { useFavorites } from './hooks/useFavorites.ts'
import { useDistricts } from './hooks/useDistricts.ts'
import { useGeolocation } from './hooks/useGeolocation.ts'
import { useRoute } from './hooks/useRoute.ts'
import { sameBounds } from './lib/bounds.ts'
import { wantsLoginOnLoad } from './lib/loginParam.ts'
import { routeColor } from './lib/route.ts'

const DEFAULT_RADIUS = 3000

type View = 'list' | 'detail' | 'route' | 'favorites' | 'courses'
/** 상세에서 '뒤로'를 눌렀을 때 돌아갈 화면 (= 상세가 열려 있는 탭) */
type TabView = Exclude<View, 'detail'>

export default function App() {
  const { districts, error: districtError } = useDistricts()
  const geo = useGeolocation()
  const auth = useAuth()
  // 소셜 로그인이 실패해 돌아오면 주소에 ?login=error가 붙는다.
  const [loginFailed, setLoginFailed] = useState(() => new URLSearchParams(window.location.search).get('login') === 'error')

  const [district, setDistrict] = useState<string | null>(null)
  const [sort, setSort] = useState<BakerySort>('POPULARITY')
  const [radius, setRadius] = useState<number | null>(DEFAULT_RADIUS)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // 내 계정 등 다른 화면에서 넘어올 때: /?tab=favorites|courses|route 로 탭을, /?bakery=번호 로 빵집 상세를 바로 연다.
  const [entry] = useState(() => new URLSearchParams(window.location.search))
  const [view, setView] = useState<View>(() => {
    const tab = entry.get('tab')
    return tab === 'favorites' || tab === 'courses' || tab === 'route' ? tab : 'list'
  })
  /** 주소로 직접 연 빵집 (목록에 없어도 상세를 보고 담을 수 있게 요약을 따로 들고 있는다) */
  const [linkedBakery, setLinkedBakery] = useState<BakerySummary | null>(null)
  const [returnView, setReturnView] = useState<TabView>('list')
  const [loginOpen, setLoginOpen] = useState(wantsLoginOnLoad)

  /**
   * 지도에 보이는 영역. 구 필터와 내 위치가 모두 꺼져 있을 때만 목록 검색에 쓴다.
   * 이용자가 지도를 움직여야 값이 생기고, 그 전에는 null이라 대전 전체를 인기순으로 보여 준다.
   * 상세·즐겨찾기 같은 다른 화면에서는 갱신하지 않고 그대로 두어, 선택한 빵집이 목록에서 사라지지 않게 한다.
   */
  const [mapBounds, setMapBounds] = useState<MapBounds | null>(null)
  const boundsActive = district === null && geo.location === null && mapBounds !== null
  const params = useMemo<SearchParams>(
    () => ({
      district,
      location: geo.location,
      radius: geo.location ? radius : null,
      bounds: district === null && geo.location === null ? mapBounds : null,
      sort,
    }),
    [district, geo.location, radius, mapBounds, sort],
  )
  const [listVersion, setListVersion] = useState(0)
  /** 제보 창: undefined면 닫힘, null이면 새 빵집 제보, 값이 있으면 그 빵집에 대한 제보 */
  const [reportTarget, setReportTarget] = useState<ReportBakeryTarget | undefined>(undefined)
  const { data, loading, error, hasMore, loadingMore, moreError, loadMore } = useBakeries(params, listVersion)
  const items = useMemo(() => data?.items ?? [], [data])
  const route = useRoute(geo.location)
  const favorites = useFavorites(auth.user)
  const courses = useCourses(auth.user)
  const basketIds = useMemo(() => new Set(route.basket.map((bakery) => bakery.id)), [route.basket])

  // 필터가 바뀌어 결과에서 사라진 빵집은 선택을 풀어 준다.
  const activeId =
    selectedId !== null && (items.some((bakery) => bakery.id === selectedId) || linkedBakery?.id === selectedId) ? selectedId : null

  // 상세는 목록에 없어도 동선에 담았거나 즐겨찾기한 빵집이면 열 수 있다.
  const detailId =
    selectedId !== null &&
    (activeId !== null || basketIds.has(selectedId) || favorites.ids.has(selectedId) || linkedBakery?.id === selectedId)
      ? selectedId
      : null
  const detailSummary =
    detailId === null
      ? undefined
      : (items.find((b) => b.id === detailId) ??
        (linkedBakery?.id === detailId ? linkedBakery : undefined) ??
        route.basket.find((b) => b.id === detailId) ??
        favorites.items.find((item) => item.bakery.id === detailId)?.bakery)

  // 상세는 들어온 화면의 탭 아래에 열린다.
  const tab: TabView = view === 'detail' ? returnView : view

  useEffect(() => {
    const id = Number(entry.get('bakery'))
    if (!Number.isInteger(id) || id <= 0) return
    const controller = new AbortController()
    fetchBakery(id, controller.signal)
      .then((detail) => {
        setLinkedBakery({
          id: detail.id,
          name: detail.name,
          district: detail.district,
          roadAddress: detail.roadAddress,
          lat: detail.lat,
          lng: detail.lng,
          popularityScore: detail.popularityScore,
          ratingAvg: detail.ratingAvg,
          reviewCount: detail.reviewCount,
          signatureBreads: detail.breads.filter((b) => b.signature).slice(0, 3).map((b) => b.name),
          distanceMeters: null,
        })
        setSelectedId(detail.id)
        setReturnView('list')
        setView('detail')
      })
      .catch(() => {
        // 없어졌거나 숨겨진 빵집이면 그냥 목록을 보여 준다.
      })
    return () => controller.abort()
  }, [entry])

  const requireLogin = () => {
    if (auth.user) return true
    setLoginOpen(true)
    return false
  }
  const openReport = (target: ReportBakeryTarget) => {
    if (requireLogin()) setReportTarget(target)
  }
  const toggleFavorite = (bakery: BakerySummary) => {
    if (requireLogin()) void favorites.toggle(bakery)
  }
  const favoriteBakeries = useMemo(() => favorites.items.map((item) => item.bakery), [favorites.items])
  const saveCourse = (title: string, result: RouteResponse) =>
    courses.save(title, result.order, result.stops.map((stop) => stop.bakery.id))
  const loadCourse = async (id: number) => {
    route.replaceBasket(await courses.loadStops(id))
    setView('route')
  }

  const routeResult = view === 'route' ? route.route : null
  const mapBakeries = useMemo(
    () =>
      routeResult
        ? routeResult.stops.map((stop) => stop.bakery)
        : tab === 'favorites'
          ? favoriteBakeries
          : linkedBakery && !items.some((b) => b.id === linkedBakery.id)
            ? [...items, linkedBakery]
            : items,
    [routeResult, tab, favoriteBakeries, items, linkedBakery],
  )
  const mapSelectedId = routeResult ? null : tab === 'favorites' ? (selectedId !== null && favorites.ids.has(selectedId) ? selectedId : null) : activeId
  const pinColors = useMemo(() => routeResult?.stops.map((stop) => routeColor(stop.seq)), [routeResult])
  const segments = useMemo(
    () =>
      routeResult?.stops.flatMap((stop) =>
        stop.leg && stop.leg.path.length >= 2
          ? [{ path: stop.leg.path, color: routeColor(stop.seq), estimated: stop.leg.estimated }]
          : [],
      ),
    [routeResult],
  )

  const handleSelect = (id: number) => {
    setSelectedId(id)
    if (view !== 'detail') setReturnView(view)
    setView('detail')
  }

  const handleBoundsChange = (bounds: MapBounds) => {
    if (view !== 'list') return
    setMapBounds((current) => (current !== null && sameBounds(current, bounds) ? current : bounds))
  }

  const handleDistrictChange = (code: string | null) => {
    setDistrict(code)
    // 구를 고르거나 풀면 지도 영역 기준을 비우고, 결과에 맞춰 지도를 다시 맞춘다.
    setMapBounds(null)
  }

  const handleLocate = async () => {
    const coords = await geo.locate()
    if (coords) setSort('DISTANCE')
  }

  const handleClearLocation = () => {
    geo.clear()
    setMapBounds(null)
    setSort((current) => (current === 'DISTANCE' ? 'POPULARITY' : current))
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1>
          대빵 <span aria-hidden="true">🥖</span>
        </h1>
        <p>대전 빵집 지도</p>
        <AuthMenu
          loading={auth.loading}
          providers={auth.providers}
          options={auth.options}
          user={auth.user}
          error={auth.error}
          onLogin={auth.login}
          onLogout={auth.logout}
          loginOpen={loginOpen}
          onLoginOpenChange={setLoginOpen}
        />
      </header>
      {loginFailed && (
        <p className="notice notice--error app__banner" role="alert">
          로그인에 실패했어요. 잠시 후 다시 시도해 주세요.{' '}
          <button
            type="button"
            className="btn btn--small"
            onClick={() => {
              setLoginFailed(false)
              window.history.replaceState(null, '', window.location.pathname)
            }}
          >
            닫기
          </button>
        </p>
      )}

      <main className="app__main">
        <aside className="app__side">
          <nav className="tabs" aria-label="보기 전환">
            {(
              [
                ['list', '빵집 목록'],
                ['favorites', auth.user ? `즐겨찾기 (${favorites.items.length})` : '즐겨찾기'],
                ['route', `내 동선 (${route.basket.length})`],
                ['courses', '내 코스'],
              ] as [TabView, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className="tabs__tab"
                aria-current={tab === value ? 'page' : undefined}
                onClick={() => setView(value)}
              >
                {label}
              </button>
            ))}
          </nav>

          {favorites.error && tab !== 'favorites' && (
            <p className="notice notice--error" role="alert">
              {favorites.error}
            </p>
          )}

          {tab === 'list' && (
          <FilterBar
            districts={districts}
            district={district}
            onDistrictChange={handleDistrictChange}
            sort={sort}
            onSortChange={setSort}
            hasLocation={geo.location !== null}
            locating={geo.status === 'locating'}
            locationError={geo.error}
            onLocate={handleLocate}
            onClearLocation={handleClearLocation}
            radius={radius}
            onRadiusChange={setRadius}
          />
          )}

          {districtError && (
            <p className="notice notice--error" role="alert">
              {districtError}
            </p>
          )}

          {view === 'detail' && detailId !== null ? (
            <BakeryDetailPanel
              id={detailId}
              onBack={() => setView(returnView)}
              inBasket={basketIds.has(detailId)}
              basketFull={route.full}
              onToggleBasket={detailSummary ? () => route.toggle(detailSummary) : undefined}
              isFavorite={favorites.ids.has(detailId)}
              onToggleFavorite={detailSummary ? () => toggleFavorite(detailSummary) : undefined}
              user={auth.user}
              onLogin={() => setLoginOpen(true)}
              onReviewsChanged={() => setListVersion((n) => n + 1)}
              onReport={openReport}
            />
          ) : view === 'favorites' ? (
            <FavoritesPanel
              loggedIn={auth.user !== null}
              onLogin={() => setLoginOpen(true)}
              items={favorites.items}
              loading={favorites.loading}
              error={favorites.error}
              selectedId={selectedId}
              onSelect={handleSelect}
              basketIds={basketIds}
              basketFull={route.full}
              onToggleBasket={route.toggle}
              favoriteIds={favorites.ids}
              onToggleFavorite={toggleFavorite}
            />
          ) : view === 'courses' ? (
            <CoursesPanel
              loggedIn={auth.user !== null}
              onLogin={() => setLoginOpen(true)}
              courses={courses.items}
              loading={courses.loading}
              error={courses.error}
              onLoad={loadCourse}
              onDelete={courses.remove}
            />
          ) : view === 'route' ? (
            <RoutePanel
              basket={route.basket}
              order={route.order}
              onOrderChange={route.setOrder}
              hasStart={geo.location !== null}
              route={route.route}
              planning={route.planning}
              error={route.error}
              onPlan={route.plan}
              onRemove={route.remove}
              onClear={route.clear}
              onSelect={handleSelect}
              loggedIn={auth.user !== null}
              onLogin={() => setLoginOpen(true)}
              onSaveCourse={saveCourse}
              onOpenCourses={() => setView('courses')}
            />
          ) : (
            <BakeryList
              items={items}
              total={data?.totalElements ?? 0}
              loading={loading}
              error={error}
              hasLocation={geo.location !== null}
              inMapArea={boundsActive}
              selectedId={activeId}
              onSelect={handleSelect}
              basketIds={basketIds}
              basketFull={route.full}
              onToggleBasket={route.toggle}
              favoriteIds={favorites.ids}
              onToggleFavorite={toggleFavorite}
              onReportNew={() => openReport(null)}
              hasMore={hasMore}
              loadingMore={loadingMore}
              moreError={moreError}
              onLoadMore={loadMore}
            />
          )}
        </aside>

        <div className="app__map">
          {KAKAO_JS_KEY ? (
            <KakaoMap
              appKey={KAKAO_JS_KEY}
              bakeries={mapBakeries}
              selectedId={mapSelectedId}
              userLocation={geo.location}
              onSelect={handleSelect}
              segments={segments}
              pinColors={pinColors}
              fitToResults={!boundsActive}
              onBoundsChange={handleBoundsChange}
              start={routeResult?.start}
            />
          ) : (
            <div className="map map--empty">
              <p className="map__status map__status--error" role="alert">
                지도를 보려면 레포 루트 <code>.env</code>에 <code>KAKAO_JS_KEY</code>를 설정하고 개발 서버(
                <code>npm run dev</code>)를 다시 시작해 주세요.
              </p>
            </div>
          )}
        </div>
      </main>

      {reportTarget !== undefined && <ReportBakeryDialog bakery={reportTarget} onClose={() => setReportTarget(undefined)} />}
    </div>
  )
}
