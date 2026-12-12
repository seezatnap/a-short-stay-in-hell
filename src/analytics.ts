const id = document.querySelector<HTMLMetaElement>('meta[name="google-analytics"]')?.content
export const liveSite = location.hostname === 'a-short-stay-in-hell.seezatnap.com'

// No catalogue queries, saved files, addresses or player actions are sent by the game.
let installed = false
export function setAnalytics(enabled: boolean) {
  if (!liveSite || !id) return
  Object.assign(window, { ['ga-disable-' + id]: !enabled })
  if (!enabled || installed) return
  installed = true

  const dataLayer: IArguments[] = []
  function gtag(..._args: unknown[]) { dataLayer.push(arguments) }
  Object.assign(window, { dataLayer, gtag })
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  })
  gtag('js', new Date())
  gtag('config', id, {
    page_location: location.origin + '/',
    page_referrer: document.referrer ? new URL(document.referrer).origin : '',
    allow_google_signals: false, allow_ad_personalization_signals: false
  })
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
  document.head.append(script)
}
