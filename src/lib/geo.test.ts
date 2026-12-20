import { describe, expect, it } from 'vitest'
import {
  distanceKm,
  formatCoordinates,
  formatDistanceKm,
  isValidLatLng,
  roundCoordinate,
} from './geo'

describe('distanceKm — cùng công thức calc_distance_km', () => {
  it('cùng một điểm cho 0 km', () => {
    expect(distanceKm(10.7769, 106.7009, 10.7769, 106.7009)).toBe(0)
  })

  it('1 độ vĩ tuyến theo cung tròn 6371 km làm tròn 2 chữ số', () => {
    // 6371 * pi / 180 = 111.1949... -> 111.19
    expect(distanceKm(0, 0, 1, 0)).toBe(111.19)
  })

  it('cùng vĩ độ, lệch kinh độ ngắn trong phạm vi miễn phí', () => {
    // 10 độ vĩ, lệch 0.01 độ kinh: ~1.095 km -> 1.1
    expect(distanceKm(10, 106, 10, 106.01)).toBe(1.1)
  })

  it('khoảng cách ngắn trong bán kính 2 km và trên 2 km', () => {
    const near = distanceKm(10.7769, 106.7009, 10.792, 106.708)
    expect(near).toBeGreaterThan(0)
    expect(near).toBeLessThan(2)

    const far = distanceKm(10.7769, 106.7009, 10.85, 106.8)
    expect(far).toBeGreaterThan(2)
  })

  it('điểm đối cực không trả NaN', () => {
    expect(distanceKm(0, 0, 0, 180)).toBe(20015.09)
  })
})

describe('kiểm tra và định dạng toạ độ', () => {
  it('chỉ nhận toạ độ hữu hạn trong miền hợp lệ', () => {
    expect(isValidLatLng(10.7769, 106.7009)).toBe(true)
    expect(isValidLatLng(-90, 180)).toBe(true)
    expect(isValidLatLng(91, 106)).toBe(false)
    expect(isValidLatLng(10, 181)).toBe(false)
    expect(isValidLatLng(null, 106)).toBe(false)
    expect(isValidLatLng(Number.NaN, 106)).toBe(false)
  })

  it('làm tròn 6 chữ số thập phân', () => {
    expect(roundCoordinate(10.77691234)).toBe(10.776912)
    expect(roundCoordinate(106.70098765)).toBe(106.700988)
  })

  it('định dạng khoảng cách kiểu Việt Nam và toạ độ', () => {
    expect(formatDistanceKm(1.5)).toBe('1,50 km')
    expect(formatDistanceKm(12.345)).toBe('12,35 km')
    expect(formatCoordinates(10.7769, 106.7009)).toBe('10.776900, 106.700900')
  })
})
