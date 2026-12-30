import { describe, expect, it } from 'vitest'
import {
  BILL_SECTIONS,
  DEFAULT_BILL_TEMPLATE,
  moveSection,
  parseBillTemplate,
  reorderSections,
  sectionLabel,
  toggleSectionHidden,
} from './billTemplate'

describe('parseBillTemplate (FR-51)', () => {
  it('giá trị thiếu hoặc sai kiểu trả về mẫu mặc định đủ khối', () => {
    expect(parseBillTemplate(null)).toEqual(DEFAULT_BILL_TEMPLATE)
    expect(parseBillTemplate('x')).toEqual(DEFAULT_BILL_TEMPLATE)
    expect(parseBillTemplate([])).toEqual(DEFAULT_BILL_TEMPLATE)
    expect(parseBillTemplate({ size: 'huge' }).size).toBe('medium')
  })

  it('giữ thông tin quán đã tuỳ chỉnh, kể cả chuỗi rỗng', () => {
    const template = parseBillTemplate({
      shopName: 'Quán Giả',
      shopAddress: '',
      shopPhone: '0900 000 000',
      footer: 'Hẹn gặp lại',
      size: 'large',
      sections: ['footer', 'header'],
    })
    expect(template.shopName).toBe('Quán Giả')
    expect(template.shopAddress).toBe('')
    expect(template.shopPhone).toBe('0900 000 000')
    expect(template.footer).toBe('Hẹn gặp lại')
    expect(template.size).toBe('large')
  })

  it('bỏ khối lạ, gộp khối trùng và thêm khối còn thiếu theo thứ tự mặc định', () => {
    const template = parseBillTemplate({
      sections: ['items', 'items', 'khong-co', 'header', 123],
    })
    expect(template.sections.slice(0, 2)).toEqual(['items', 'header'])
    expect(new Set(template.sections).size).toBe(BILL_SECTIONS.length)
    expect(template.sections).toHaveLength(BILL_SECTIONS.length)
    for (const section of BILL_SECTIONS) {
      expect(template.sections).toContain(section.id)
    }
  })
  it('đọc danh sách khối ẩn hợp lệ, bỏ khối lạ/trùng, thiếu thì rỗng', () => {
    expect(parseBillTemplate({}).hidden).toEqual([])
    const template = parseBillTemplate({ hidden: ['note', 'note', 'khong-co', 123, 'footer'] })
    expect(template.hidden).toEqual(['note', 'footer'])
    expect(template.sections).toContain('note')
    expect(template.sections).toContain('footer')
  })
})

describe('toggleSectionHidden', () => {
  it('bật/tắt khối ẩn, giữ nguyên vị trí trong sections', () => {
    const base = ['note', 'footer'] as const
    const hidden = [...base]
    expect(toggleSectionHidden(hidden, 'order')).toEqual(['note', 'footer', 'order'])
    expect(toggleSectionHidden(hidden, 'note')).toEqual(['footer'])
    expect(hidden).toEqual([...base])
  })
})

describe('moveSection', () => {
  it('đổi chỗ khối lên/xuống và giữ nguyên khi ra ngoài biên', () => {
    const base = ['header', 'order', 'items'] as const
    const sections = [...base]
    expect(moveSection(sections, 1, -1)).toEqual(['order', 'header', 'items'])
    expect(moveSection(sections, 0, 1)).toEqual(['order', 'header', 'items'])
    expect(moveSection(sections, 0, -1)).toBe(sections)
    expect(moveSection(sections, 2, 1)).toBe(sections)
    expect(sections).toEqual([...base])
  })

  it('mọi khối đều có nhãn tiếng Việt', () => {
    for (const section of BILL_SECTIONS) {
      expect(sectionLabel(section.id)).toBe(section.label)
    }
  })
})

describe('reorderSections', () => {
  it('kéo khối tới vị trí mới, giữ nguyên khi trùng vị trí hoặc ngoài biên', () => {
    const base = ['header', 'order', 'items', 'footer'] as const
    const sections = [...base]
    expect(reorderSections(sections, 0, 2)).toEqual(['order', 'items', 'header', 'footer'])
    expect(reorderSections(sections, 3, 1)).toEqual(['header', 'footer', 'order', 'items'])
    expect(reorderSections(sections, 1, 1)).toBe(sections)
    expect(reorderSections(sections, -1, 2)).toBe(sections)
    expect(reorderSections(sections, 0, 4)).toBe(sections)
    expect(sections).toEqual([...base])
  })
})
