/**
 * UI-OS-1 fikstür API kayıt defteri. Modüller ayrı dosyalarda (sosyal / operasyon).
 */
import { matchFixtureRoute, type FixtureRoute } from './uiOsFixtureApiTypes'
import { SOCIAL_FIXTURE_ROUTES } from './uiOsFixtureApiSocial'
import { CITY_GUIDE_FIXTURE_ROUTES } from './uiOsFixtureApiCityGuide'
import { OPS_FIXTURE_ROUTES } from './uiOsFixtureApiOps'
import { DASHBOARD_FIXTURE_ROUTES } from './uiOsFixtureDashboard'
import { MEDIA_FIXTURE_ROUTES } from './uiOsFixtureApiMedia'
import { CARD_FIXTURE_ROUTES } from './uiOsFixtureApiCards'
import { API_CENTER_FIXTURE_ROUTES } from './uiOsFixtureApiCenter'
import { MERCEK_FIXTURE_ROUTES } from './uiOsFixtureApiMercek'

export const UI_OS_FIXTURE_ROUTES: FixtureRoute[] = [...DASHBOARD_FIXTURE_ROUTES, ...CARD_FIXTURE_ROUTES, ...API_CENTER_FIXTURE_ROUTES, ...MERCEK_FIXTURE_ROUTES, ...MEDIA_FIXTURE_ROUTES, ...SOCIAL_FIXTURE_ROUTES, ...OPS_FIXTURE_ROUTES, ...CITY_GUIDE_FIXTURE_ROUTES]

export function resolveUiOsFixtureApi(method: string, pathname: string, search: URLSearchParams, body: unknown): { status: number; json: unknown } | null {
  const r = matchFixtureRoute(UI_OS_FIXTURE_ROUTES, method, pathname)
  if (!r) return null
  const out = r.respond({ pathname, search, body })
  return { status: out.status ?? 200, json: out.json }
}
