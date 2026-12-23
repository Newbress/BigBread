import { useEffect, useRef } from 'react'
import type { BakerySummary } from '../api/types.ts'
import { formatDistance, formatRating } from '../lib/format.ts'
import FavoriteButton from './FavoriteButton.tsx'

type Props = {
  items: BakerySummary[]
  total: number
  loading: boolean
  error: string | null
  hasLocation: boolean
  /** 지도에 보이는 영역 안의 빵집을 보여 주고 있는가 */
  inMapArea?: boolean
  selectedId: number | null
  onSelect: (id: number) => void
  basketIds: ReadonlySet<number>
  basketFull: boolean
  onToggleBasket: (bakery: BakerySummary) => void
  favoriteIds: ReadonlySet<number>
  onToggleFavorite: (bakery: BakerySummary) => void
  /** 찾는 빵집이 없을 때 제보 창을 연다 */
  onReportNew: () => void
  /** 첫 쪽 뒤에 불러올 빵집이 더 있는가 */
  hasMore: boolean
  loadingMore: boolean
  /** "더 보기"가 실패했을 때의 메시지 */
  moreError: string | null
  onLoadMore: () => void
}

type ItemProps = {
  bakery: BakerySummary
  rank: number
  selected: boolean
  onSelect: (id: number) => void
  inBasket: boolean
  basketFull: boolean
  onToggleBasket: (bakery: BakerySummary) => void
  isFavorite: boolean
  onToggleFavorite: (bakery: BakerySummary) => void
}

/** 빵집 한 줄: 카드(눌러서 상세) + 동선에 담기 + 즐겨찾기. 즐겨찾기 탭에서도 같이 쓴다. */
export function BakeryListItem({
  bakery,
  rank,
  selected,
  onSelect,
  inBasket,
  basketFull,
  onToggleBasket,
  isFavorite,
  onToggleFavorite,
}: ItemProps) {
  const ref = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected])

  return (
    <li ref={ref} className={selected ? 'list__row list__row--selected' : 'list__row'}>
      <button
        type="button"
        className={selected ? 'card card--selected' : 'card'}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(bakery.id)}
      >
        <span className="card__rank" aria-hidden="true">
          {rank}
        </span>
        <span className="card__body">
          <span className="card__title">
            <span className="card__name">{bakery.name}</span>
            {bakery.distanceMeters != null && (
              <span className="badge">{formatDistance(bakery.distanceMeters)}</span>
            )}
          </span>
          {bakery.reviewCount > 0 && (
            <span className="card__meta">
              <span className="stars" aria-hidden="true">
                ★
              </span>{' '}
              {formatRating(bakery.ratingAvg, bakery.reviewCount)}
            </span>
          )}
          <span className="card__meta">
            {bakery.district.name}
            {bakery.roadAddress ? ` · ${bakery.roadAddress}` : ''}
          </span>
          {bakery.signatureBreads.length > 0 && (
            <span className="card__breads">
              {bakery.signatureBreads.map((bread) => (
                <span key={bread} className="tag">
                  {bread}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      <div className="list__actions">
        <button
          type="button"
          className={inBasket ? 'btn btn--small btn--toggle btn--on' : 'btn btn--small btn--toggle'}
          disabled={!inBasket && basketFull}
          title={!inBasket && basketFull ? '동선에는 최대 10곳까지 담을 수 있어요' : undefined}
          aria-label={`${inBasket ? '담음' : '담기'}: ${bakery.name}`}
          onClick={() => onToggleBasket(bakery)}
        >
          {inBasket ? '담음' : '담기'}
        </button>
        <FavoriteButton active={isFavorite} name={bakery.name} onToggle={() => onToggleFavorite(bakery)} />
      </div>
    </li>
  )
}

export default function BakeryList({
  items,
  total,
  loading,
  error,
  hasLocation,
  inMapArea = false,
  selectedId,
  onSelect,
  basketIds,
  basketFull,
  onToggleBasket,
  favoriteIds,
  onToggleFavorite,
  onReportNew,
  hasMore,
  loadingMore,
  moreError,
  onLoadMore,
}: Props) {
  return (
    <section aria-label="빵집 목록" aria-busy={loading}>
      <p className="summary" aria-live="polite">
        {loading ? '불러오는 중…' : `${inMapArea ? '지도 영역 ' : ''}${total}곳`}
        {!loading && total > items.length && ` (${items.length}곳 표시 중)`}
      </p>

      {error && (
        <p className="notice notice--error" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && items.length === 0 && (
        <p className="notice">
          {inMapArea ? '이 지역에는 빵집이 없어요. 지도를 움직이거나 줄여 보세요.' : '조건에 맞는 빵집이 없어요.'}
          {hasLocation && ' 반경을 넓히거나 내 위치를 꺼 보세요.'}
        </p>
      )}

      <ol className="list">
        {items.map((bakery, index) => (
          <BakeryListItem
            key={bakery.id}
            bakery={bakery}
            rank={index + 1}
            selected={bakery.id === selectedId}
            onSelect={onSelect}
            inBasket={basketIds.has(bakery.id)}
            basketFull={basketFull}
            onToggleBasket={onToggleBasket}
            isFavorite={favoriteIds.has(bakery.id)}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </ol>

      {!loading && hasMore && (
        <div className="list__more">
          {moreError && (
            <p className="notice notice--error" role="alert">
              {moreError}
            </p>
          )}
          <button type="button" className="btn btn--block" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? '불러오는 중…' : `더 보기 (${total - items.length}곳 남음)`}
          </button>
        </div>
      )}

      <p className="list__footer">
        찾는 빵집이 없나요?{' '}
        <button type="button" className="btn btn--link" onClick={onReportNew}>
          빵집 제보하기
        </button>
      </p>
    </section>
  )
}
