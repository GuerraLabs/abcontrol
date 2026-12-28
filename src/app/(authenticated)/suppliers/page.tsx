import { ListPage } from '@/components/list-page'
import { PageHeader } from '@/components/page-header'
import { getSuppliers } from '@/features/inventory/Actions/supplierActions'
import { SupplierList } from '@/features/inventory/Components/SupplierList'
import { catalogRights } from '@/features/inventory/Lib/partCatalog.server'
import { getAuthContext } from '@/lib/get-auth-context'
import { pageTitle } from '@/lib/page-title'
import { PermissionSubject } from '@/lib/permissions'

export function generateMetadata() {
  return pageTitle('suppliers')
}

export default async function SuppliersPage() {
  const [result, authCtx] = await Promise.all([getSuppliers(), getAuthContext()])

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
        <SupplierList
          suppliers={result.data}
          rights={await catalogRights(authCtx, PermissionSubject.SUPPLIERS)}
        />
      </ListPage>
    </>
  )
}
