export type Coords = { lat: number; lng: number }

export type District = { id: number; code: string; name: string }

export type BakerySort = 'POPULARITY' | 'DISTANCE' | 'NAME'

export type BakerySummary = {
  id: number
  name: string
  district: District
  roadAddress: string | null
  lat: number
  lng: number
  popularityScore: number
  /** 리뷰가 없으면 null */
  ratingAvg: number | null
  reviewCount: number
  signatureBreads: string[]
  /** 기준 위치(lat/lng)를 보냈을 때만 값이 있다. */
  distanceMeters: number | null
}

export type PageResponse<T> = {
  items: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export type BakeryDetail = {
  id: number
  name: string
  district: District
  roadAddress: string | null
  jibunAddress: string | null
  lat: number
  lng: number
  phone: string | null
  /** { mon: "08:00-21:00", ..., sun: "closed" } 형태의 JSON. 없으면 null */
  openingHours: unknown
  popularityScore: number
  ratingAvg: number | null
  reviewCount: number
  links: { instagram: string | null; kakaoMap: string | null; naverMap: string | null }
  breads: {
    id: number
    name: string
    description: string | null
    price: number | null
    signature: boolean
  }[]
  sourceLinks: {
    id: number
    platform: 'NAVER_BLOG' | 'INSTAGRAM'
    url: string
    title: string | null
    summary: string | null
    authorName: string | null
    publishedAt: string | null
  }[]
}

/** 지도에 보이는 영역 (남서쪽·북동쪽 모서리) */
export type MapBounds = { swLat: number; swLng: number; neLat: number; neLng: number }

export type SearchParams = {
  district: string | null
  location: Coords | null
  radius: number | null
  /** 지도 영역 안의 빵집만. 구·내 위치 조건이 없을 때만 쓴다. */
  bounds?: MapBounds | null
  sort: BakerySort
  size?: number
}

export type AuthProvider = {
  id: string
  name: string
  /** 브라우저가 이동할 로그인 시작 주소 */
  loginUrl: string
}

export type User = {
  id: number
  nickname: string
  email: string | null
  profileImageUrl: string | null
  role: 'USER' | 'ADMIN'
}

export type Me = { authenticated: boolean; user: User | null }
export type RouteOrder = 'NEAREST' | 'POPULARITY' | 'MANUAL'

export type RouteLeg = {
  distanceMeters: number
  durationMinutes: number
  /** 이 구간(직전 지점 → 이 빵집)의 카카오맵 도보 길찾기 링크 */
  kakaoWalkUrl: string
  /** 이 구간만의 경로 좌표 (구간마다 색을 달리 그리는 데 쓴다) */
  path: Coords[]
  /** 이 구간이 실제 길찾기가 아니라 직선 추정이면 true */
  estimated: boolean
}

export type RouteStop = {
  seq: number
  bakery: BakerySummary
  /** 출발지가 없는 동선의 첫 정류장은 구간이 없다. */
  leg: RouteLeg | null
}

export type RouteResponse = {
  order: RouteOrder
  start: Coords | null
  stops: RouteStop[]
  totalDistanceMeters: number
  totalDurationMinutes: number
  /** true면 실제 길찾기가 아니라 직선거리 기반 추정이 섞여 있다. */
  estimated: boolean
  /** 지도에 그릴 경로 좌표 (출발지 포함) */
  path: Coords[]
}

export type RouteRequest = {
  bakeryIds: number[]
  start: Coords | null
  order: RouteOrder
}

/**
 * signupEnabled: 회원가입을 쓸 수 있음 / collectEmail: 가입할 때 이메일을 받음
 * verifyEmail: 이메일 인증 링크를 열어야 가입이 끝남(false 면 바로 가입·로그인)
 * recoveryEnabled: 메일로 아이디 찾기·비밀번호 재설정을 쓸 수 있음
 */
export type AuthOptions = {
  signupEnabled: boolean
  collectEmail: boolean
  verifyEmail: boolean
  recoveryEnabled: boolean
  /** 휴대폰 본인확인(PASS)으로 가입하고, 아이디·비밀번호 찾기도 본인확인으로 함 */
  verifyIdentity: boolean
  /** 본인확인 제공자 이름 (fake 는 개발용) */
  identityProvider: string
  /** 아이디·비밀번호 로그인을 쓸 수 있음 (false 면 소셜 로그인 버튼만 보여준다) */
  localLogin: boolean
}

export type SignupRequest = {
  loginId: string
  email: string
  password: string
  nickname: string
  agreedToTerms: boolean
  /** 본인확인(PASS) 가입에서 본인확인 뒤 받은 1회용 확인표 */
  identityTicket?: string
}

export type IdentityPurpose = 'SIGNUP' | 'RESET' | 'FIND_ID'

export type Message = { message: string }

export type FavoriteItem = { bakery: BakerySummary; favoritedAt: string }

export type CourseSummary = {
  id: number
  title: string
  description: string | null
  order: RouteOrder
  stopCount: number
  stopNames: string[]
  createdAt: string
}

export type CourseDetail = {
  id: number
  title: string
  description: string | null
  order: RouteOrder
  createdAt: string
  /** 저장한 방문 순서 그대로 */
  stops: BakerySummary[]
}

export type SaveCourseRequest = {
  title: string
  description?: string
  order: RouteOrder
  bakeryIds: number[]
}

export type Review = {
  id: number
  rating: number
  content: string | null
  nickname: string
  /** 내가 쓴 리뷰인지 (비로그인이면 항상 false) */
  mine: boolean
  photos: ReviewPhoto[]
  /** 신고·운영자 처리로 숨겨졌는지 (내 리뷰를 내가 볼 때만 true) */
  hidden: boolean
  createdAt: string
  updatedAt: string
}

export type ReviewPhoto = {
  id: number
  /** 원본(긴 변 2560px 이하) 주소 */
  url: string
  /** 목록용 작은 사진 주소 */
  thumbUrl: string
  width: number
  height: number
}

export type ReportTarget = 'REVIEW' | 'PHOTO'
export type ReportReason = 'SPAM' | 'ABUSE' | 'PRIVACY' | 'INAPPROPRIATE' | 'OTHER'

export type BakeryReportKind = 'NEW' | 'CLOSED' | 'WRONG_INFO'

export type BakeryReportRequest = {
  kind: BakeryReportKind
  /** CLOSED / WRONG_INFO일 때 대상 빵집 */
  bakeryId?: number
  name?: string
  address?: string
  instagram?: string
  note?: string
}

export type BakeryReport = {
  id: number
  kind: BakeryReportKind
  name: string | null
  address: string | null
  instagramUsername: string | null
  note: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  /** 운영자가 남긴 안내 (반려 사유 등) */
  adminNote: string | null
  bakeryId: number | null
  bakeryName: string | null
  createdAt: string
  reviewedAt: string | null
}

export type AccountInfo = { hasPassword: boolean; loginId: string | null; providers: string[] }

export type MyReview = {
  id: number
  bakery: BakerySummary
  rating: number
  content: string | null
  photos: ReviewPhoto[]
  hidden: boolean
  createdAt: string
  updatedAt: string
}

export type MyContentReport = {
  id: number
  targetType: ReportTarget
  reason: ReportReason
  detail: string | null
  /** PENDING 확인 중 / DISMISSED 문제없음 / ACTIONED 조치됨 */
  status: 'PENDING' | 'DISMISSED' | 'ACTIONED'
  bakeryName: string | null
  excerpt: string | null
  targetGone: boolean
  createdAt: string
  handledAt: string | null
}
