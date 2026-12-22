import { useEffect } from 'react'

const SITE: string = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '')

function meta(attr: 'name' | 'property', key: string, content: string | undefined) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!content) return void el?.remove()
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.append(el)
  }
  el.content = content
}

const absolute = (url?: string) => (url ? new URL(url, SITE).href : undefined)

/** Title, description, Open Graph, canonical and structured data for the current route. */
export function Seo({ title, description, image, path, jsonLd, noindex }: {
  title: string; description?: string; image?: string; path: string; jsonLd?: object; noindex?: boolean
}) {
  const data = jsonLd ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    document.title = title
    meta('name', 'description', description)
    meta('name', 'robots', noindex ? 'noindex' : undefined)
    meta('property', 'og:title', title)
    meta('property', 'og:description', description)
    meta('property', 'og:type', 'website')
    meta('property', 'og:url', SITE + path)
    meta('property', 'og:image', absolute(image))
    meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')
    let link = document.head.querySelector<HTMLLinkElement>('link[rel=canonical]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'canonical'
      document.head.append(link)
    }
    link.href = SITE + path
  }, [title, description, image, path, noindex])

  useEffect(() => {
    if (!data) return
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.textContent = data
    document.head.append(script)
    return () => script.remove()
  }, [data])
  return null
}
export { absolute as absoluteUrl, SITE }
