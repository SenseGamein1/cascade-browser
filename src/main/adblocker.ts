const BLOCKED_DOMAINS = new Set([
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagmanager.com',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'adnxs.com',
  'adsrvr.org',
  'criteo.com',
  'criteo.net',
  'outbrain.com',
  'taboola.com',
  'scorecardresearch.com',
  'quantserve.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'amazon-adsystem.com',
  'ads-twitter.com',
  'analytics.twitter.com',
  'hotjar.com',
  'mixpanel.com',
  'segment.io',
  'segment.com',
  'amplitude.com',
  'moatads.com',
  'zedo.com',
  'chartbeat.com',
  'adform.net',
  'casalemedia.com',
  'serving-sys.com',
  'yieldmo.com',
  'sharethrough.com',
  'mediavine.com',
  'adcolony.com',
  'bidswitch.net',
  'indexww.com',
  'lijit.com',
  '3lift.com',
  'omtrdc.net',
  'demdex.net',
  'krxd.net',
  'rlcdn.com',
  'bluekai.com',
  'tapad.com',
  'branch.io',
  'app-measurement.com',
  'bugsnag.com',
  'sentry-cdn.com'
])

const BLOCKED_URL_FRAGMENTS = [
  'connect.facebook.net/en_us/fbevents.js',
  'facebook.com/tr/',
  '/pagead/',
  '/ads/ga-audiences',
  'adsystem.',
  'adserver.'
]

export function isTrackerOrAdUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()

    // Exact or subdomain match
    const parts = host.split('.')
    for (let i = 0; i < parts.length - 1; i++) {
      const candidate = parts.slice(i).join('.')
      if (BLOCKED_DOMAINS.has(candidate)) {
        return true
      }
    }

    const lower = rawUrl.toLowerCase()
    for (const frag of BLOCKED_URL_FRAGMENTS) {
      if (lower.includes(frag)) return true
    }
    return false
  } catch {
    return false
  }
}
