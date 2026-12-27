import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { aiSetup } from '@/features/integrations/Lib/ai'
import { InventoryBotChat } from '@/features/inventory-bot/Components/InventoryBotChat'
import {
  botTestChatEnabled,
  INVENTORY_BOT_PERMISSIONS,
} from '@/features/inventory-bot/Lib/testChat.server'
import { getCachedMembership } from '@/lib/cached-session'
import { getFeatures } from '@/lib/features'
import { getAuthContext } from '@/lib/get-auth-context'
import { pageTitle } from '@/lib/page-title'
import { hasAllPermissions } from '@/lib/permissions'

export function generateMetadata() {
  return pageTitle('inventoryBot')
}

/** The bench for the inventory bot. Development only; see botTestChatEnabled. */
export default async function InventoryBotPage() {
  if (!botTestChatEnabled()) notFound()
  const ctx = await getAuthContext()
  if (!ctx) notFound()
  if (!ctx.isAdmin) {
    const membership = await getCachedMembership(ctx.userId)
    const permissions = membership?.customRole?.permissions ?? []
    if (!hasAllPermissions(permissions, INVENTORY_BOT_PERMISSIONS)) notFound()
  }

  const [t, features, setup] = await Promise.all([
    getTranslations('aiChat.inventoryBot'),
    getFeatures(ctx.organizationId),
    aiSetup(ctx.organizationId),
  ])

  return (
    // Shorter on a phone, where the tab bar covers the bottom of the screen.
    <div className="flex h-[calc(100svh-3.5rem)] flex-col overflow-hidden md:h-svh">
      <PageHeader />
      <div className="min-h-0 flex-1 p-4">
        {features.ai && setup ? (
          <InventoryBotChat />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
            <p className="max-w-md text-muted-foreground">{t('notConnected')}</p>
            <Button asChild>
              <Link href="/settings/integrations">{t('connect')}</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
