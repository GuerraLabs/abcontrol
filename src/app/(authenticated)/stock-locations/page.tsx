import { ListPage } from '@/components/list-page'
import { PageHeader } from '@/components/page-header'
import { getStockLocations } from '@/features/inventory/Actions/stockLocationActions'
import { StockLocationList } from '@/features/inventory/Components/StockLocationList'
import { catalogRights } from '@/features/inventory/Lib/partCatalog.server'
import { getAuthContext } from '@/lib/get-auth-context'
import { pageTitle } from '@/lib/page-title'
import { PermissionSubject } from '@/lib/permissions'

export function generateMetadata() {
  return pageTitle('stockLocations')
}

export default async function StockLocationsPage() {
  const [result, authCtx] = await Promise.all([getStockLocations(), getAuthContext()])

  if (!result.success || !result.data || !authCtx) {
    return (
      <>
        <PageHeader />
        <div className="flex h-[50vh] items-center justify-center">
          <p className="text-muted-foreground">{result.error}</p>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader />
      <ListPage>
        <StockLocationList
          locations={result.data}
          rights={await catalogRights(authCtx, PermissionSubject.STOCK_LOCATIONS)}
        />
      </ListPage>
    </>
  )
}
