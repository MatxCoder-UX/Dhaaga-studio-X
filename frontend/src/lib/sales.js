import { useEffect, useState } from 'react'

export const isSaleActive = (product, now = Date.now()) => {
  const saleStartsAt = product?.saleStartsAt ? Date.parse(product.saleStartsAt) : 0
  const saleEndsAt = Date.parse(product?.saleEndsAt || '')
  return Boolean(
    product?.isHotSale
    && Number(product.saleDiscountPercent) > 0
    && Number.isFinite(saleStartsAt)
    && saleStartsAt <= now
    && Number.isFinite(saleEndsAt)
    && saleEndsAt > now,
  )
}

export const isSaleScheduled = (product, now = Date.now()) => {
  const saleStartsAt = Date.parse(product?.saleStartsAt || '')
  const saleEndsAt = Date.parse(product?.saleEndsAt || '')
  return Boolean(
    product?.isHotSale
    && Number(product.saleDiscountPercent) > 0
    && Number.isFinite(saleStartsAt)
    && saleStartsAt > now
    && Number.isFinite(saleEndsAt)
    && saleEndsAt > saleStartsAt,
  )
}

export const getSalePrice = (product, now = Date.now()) => {
  if (!isSaleActive(product, now)) return product.price
  const discountPercent = Number(product.saleDiscountPercent)
  return Math.round((product.price * (100 - discountPercent) / 100 + Number.EPSILON) * 100) / 100
}

export const getSaleStatus = (sale, now = Date.now()) => {
  if (sale?.cancelledAt) return 'cancelled'
  const startsAt = Date.parse(sale?.startsAt ?? sale?.saleStartsAt ?? '')
  const endsAt = Date.parse(sale?.endsAt ?? sale?.saleEndsAt ?? '')
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt || endsAt <= now) {
    return 'ended'
  }
  return startsAt > now ? 'scheduled' : 'active'
}

export const getSaleTimeRemaining = (saleEndsAt, now = Date.now()) =>
  Math.max(0, Math.ceil((Date.parse(saleEndsAt || '') - now) / 1000))

export const formatSaleCountdown = (seconds) => {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60
  const time = [hours, minutes, remainingSeconds].map((value) => String(value).padStart(2, '0')).join(':')
  return days > 0 ? `${days}d ${time}` : time
}

export const useSaleClock = (products, intervalMs = 1000) => {
  const [now, setNow] = useState(() => Date.now())
  const hasTimedSale = products.some((product) => {
    const saleEndsAt = Date.parse(product?.saleEndsAt || '')
    return (isSaleActive(product, now) || isSaleScheduled(product, now))
      && Number.isFinite(saleEndsAt)
      && saleEndsAt > now
  })

  useEffect(() => {
    if (!hasTimedSale) return undefined
    const intervalId = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(intervalId)
  }, [hasTimedSale, intervalMs])

  return now
}
