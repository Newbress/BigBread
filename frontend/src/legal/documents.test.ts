import { OPERATOR } from './operator.ts'
import { describe, expect, it } from 'vitest'
import { privacy, terms } from './documents.ts'

describe('법적 문서', () => {
  it('약관과 처리방침은 모든 절에 내용이 있다', () => {
    for (const doc of [terms(), privacy()]) {
      expect(doc.sections.length).toBeGreaterThan(5)
      for (const s of doc.sections) {
        expect((s.paragraphs?.length ?? 0) + (s.items?.length ?? 0)).toBeGreaterThan(0)
      }
    }
  })

  it('운영자 정보가 설정돼 있어 미설정 표시가 없다', () => {
    expect(OPERATOR.name).not.toBe('')
    expect(OPERATOR.contactEmail).not.toBe('')
    expect(JSON.stringify([terms(), privacy()])).not.toContain('미설정')
  })

  it('소셜 전용이라 비밀번호·이메일 인증 문구가 없다', () => {
    const text = JSON.stringify([terms(), privacy()])
    for (const w of ['이메일 인증', '비밀번호 찾기', '암호화해 저장']) expect(text).not.toContain(w)
  })
})
