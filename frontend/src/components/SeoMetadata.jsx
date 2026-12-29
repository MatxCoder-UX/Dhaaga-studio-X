import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import {
  DEFAULT_OG_IMAGE,
  getCanonicalUrl,
  truncateDescription,
} from '../lib/seo'

const setMetaContent = (attribute, key, value) => {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.append(element)
  }
  element.content = value
}

const SeoMetadata = ({
  title,
  description,
  image,
  structuredData,
  keywords,
  type = 'website',
  robots = 'index, follow',
}) => {
  const { pathname } = useLocation()

  useEffect(() => {
    const canonicalUrl = getCanonicalUrl(pathname)
    const pageDescription = truncateDescription(description)
    const pageImage = image || DEFAULT_OG_IMAGE

    document.title = title
    setMetaContent('name', 'description', pageDescription)
    setMetaContent('name', 'keywords', keywords || '')
    setMetaContent('name', 'robots', robots)
    setMetaContent('property', 'og:title', title)
    setMetaContent('property', 'og:description', pageDescription)
    setMetaContent('property', 'og:type', type)
    setMetaContent('property', 'og:url', canonicalUrl)
    setMetaContent('property', 'og:image', pageImage)
    setMetaContent('name', 'twitter:card', 'summary_large_image')
    setMetaContent('name', 'twitter:title', title)
    setMetaContent('name', 'twitter:description', pageDescription)
    setMetaContent('name', 'twitter:image', pageImage)

    let canonical = document.head.querySelector('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.append(canonical)
    }
    canonical.href = canonicalUrl

    let schemaScript = document.getElementById('seo-structured-data')
    if (structuredData) {
      if (!schemaScript) {
        schemaScript = document.createElement('script')
        schemaScript.id = 'seo-structured-data'
        schemaScript.type = 'application/ld+json'
        document.head.append(schemaScript)
      }
      schemaScript.textContent = JSON.stringify(structuredData).replace(/</g, '\\u003c')
    } else {
      schemaScript?.remove()
    }
  }, [description, image, keywords, pathname, robots, structuredData, title, type])

  return null
}

export default SeoMetadata
