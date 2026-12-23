package com.bigbread.api.bakery;

import com.bigbread.api.common.ApiException;

/**
 * 빵집 목록 검색 조건. 필드 간 규칙은 생성 시점에 검증한다.
 *
 * @param district 구 코드(DONG, JUNG, SEO, YUSEONG, DAEDEOK). null이면 전체
 * @param lat      기준 위도 (lng와 함께 지정)
 * @param lng      기준 경도 (lat와 함께 지정)
 * @param radius   반경(m). lat/lng가 있을 때만 사용 가능
 * @param swLat    지도 영역의 남서쪽 위도 (swLng, neLat, neLng와 함께 지정)
 * @param swLng    지도 영역의 남서쪽 경도
 * @param neLat    지도 영역의 북동쪽 위도
 * @param neLng    지도 영역의 북동쪽 경도
 */
public record BakerySearchCondition(
        String district,
        Double lat,
        Double lng,
        Integer radius,
        Double swLat,
        Double swLng,
        Double neLat,
        Double neLng,
        BakerySort sort,
        int page,
        int size) {

    public BakerySearchCondition {
        int boundsGiven = (swLat != null ? 1 : 0) + (swLng != null ? 1 : 0) + (neLat != null ? 1 : 0) + (neLng != null ? 1 : 0);
        if (boundsGiven != 0 && boundsGiven != 4) {
            throw ApiException.badRequest("지도 영역(swLat, swLng, neLat, neLng)은 네 값을 모두 지정해야 합니다.");
        }
        if (boundsGiven == 4 && (swLat > neLat || swLng > neLng)) {
            throw ApiException.badRequest("지도 영역은 남서쪽이 북동쪽보다 작아야 합니다.");
        }
        if ((lat == null) != (lng == null)) {
            throw ApiException.badRequest("lat과 lng는 함께 지정해야 합니다.");
        }
        if (radius != null && lat == null) {
            throw ApiException.badRequest("radius를 사용하려면 lat과 lng가 필요합니다.");
        }
        if (sort == BakerySort.DISTANCE && lat == null) {
            throw ApiException.badRequest("sort=DISTANCE를 사용하려면 lat과 lng가 필요합니다.");
        }
        if (district != null) {
            district = district.trim().toUpperCase();
        }
    }

    public boolean hasLocation() {
        return lat != null;
    }

    public boolean hasBounds() {
        return swLat != null;
    }

    public long offset() {
        return (long) page * size;
    }
}
