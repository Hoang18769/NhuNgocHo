import { describe, expect, it } from 'vitest'
import {
  BILL_FONT_SCALE_MAX,
  BILL_FONT_SCALE_MIN,
  BILL_SECTIONS,
  DEFAULT_BILL_TEMPLATE,
  defaultBlockConfig,
  getBlockConfig,
  moveSection,
  parseBillTemplate,
  reorderSections,
  resetBlockConfig,
  sectionLabel,
  toggleSectionHidden,
  updateBlockConfig,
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

describe('tuỳ chỉnh sâu từng khối (FR-51, D-76)', () => {
  it('dữ liệu cũ chưa có blocks vẫn dùng mặc định cho mọi khối', () => {
    const template = parseBillTemplate({ shopName: 'Quán Giả' })
    expect(template.blocks).toEqual(DEFAULT_BILL_TEMPLATE.blocks)
    for (const section of BILL_SECTIONS) {
      expect(getBlockConfig(template, section.id)).toEqual(defaultBlockConfig(section.id))
    }
  })

  it('đọc blocks hợp lệ: giữ tiêu đề/nhãn/trường, kẹp cỡ chữ, bỏ căn lề khối không hỗ trợ', () => {
    const template = parseBillTemplate({
      blocks: {
        order: {
          title: ' ĐƠN HÀNG ',
          align: 'right',
          fontScale: 1.2,
          fields: { code: false, type: true, unknown: false },
          labels: { codePrefix: 'Số', createdPrefix: '', unknown: 'x' },
        },
        items: { align: 'right', fontScale: 99, fields: { detail: false } },
        totals: { fontScale: 0.1 },
        header: { title: 'Không dùng', align: 'left', labels: { phonePrefix: 'SĐT' } },
        'khong-co': { title: 'x' },
      },
    })
    const order = getBlockConfig(template, 'order')
    expect(order.title).toBe(' ĐƠN HÀNG ')
    expect(order.align).toBe('right')
    expect(order.fontScale).toBe(1.2)
    expect(order.fields).toEqual({ code: false, type: true, time: true, created: true })
    expect(order.labels).toEqual({ codePrefix: 'Số', createdPrefix: '' })

    const items = getBlockConfig(template, 'items')
    expect(items.align).toBe('left')
    expect(items.fontScale).toBe(BILL_FONT_SCALE_MAX)
    expect(items.fields).toEqual({ detail: false, amount: true })

    expect(getBlockConfig(template, 'totals').fontScale).toBe(BILL_FONT_SCALE_MIN)
    const header = getBlockConfig(template, 'header')
    expect(header.title).toBe('')
    expect(header.align).toBe('left')
    expect(header.labels.phonePrefix).toBe('SĐT')
    expect(Object.keys(template.blocks)).not.toContain('khong-co')
  })

  it('updateBlockConfig chỉ đổi khối được chọn và ép ràng buộc; reset trả về mặc định', () => {
    let template = updateBlockConfig(DEFAULT_BILL_TEMPLATE, 'customer', (block) => ({
      ...block,
      title: 'KHÁCH HÀNG',
      align: 'right',
      fontScale: 9,
      fields: { ...block.fields, phone: false },
      labels: { ...block.labels, customerPrefix: 'Khách hàng' },
    }))
    const customer = getBlockConfig(template, 'customer')
    expect(customer.title).toBe('KHÁCH HÀNG')
    expect(customer.align).toBe('right')
    expect(customer.fontScale).toBe(BILL_FONT_SCALE_MAX)
    expect(customer.fields.phone).toBe(false)
    expect(customer.fields.name).toBe(true)
    expect(customer.labels.customerPrefix).toBe('Khách hàng')
    expect(getBlockConfig(template, 'order')).toEqual(defaultBlockConfig('order'))

    template = updateBlockConfig(template, 'items', (block) => ({
      ...block,
      align: 'right',
      fontScale: 0.75,
    }))
    expect(getBlockConfig(template, 'items').align).toBe('left')
    expect(getBlockConfig(template, 'items').fontScale).toBe(0.75)

    const reset = resetBlockConfig(template, 'customer')
    expect(getBlockConfig(reset, 'customer')).toEqual(defaultBlockConfig('customer'))
    expect(getBlockConfig(reset, 'items').fontScale).toBe(0.75)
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
