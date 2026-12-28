import { redirect } from 'next/navigation'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { getCachedSession } from '@/lib/cached-session'
import { db } from '@/lib/db'
import { SetupWizard } from '@/features/onboarding/Components/setup/SetupWizard'
import { SingleWorkshopNotice } from '@/features/onboarding/Components/SingleWorkshopNotice'
import { organizationAllowance } from '@/lib/features'
import { mayCreateWorkshops } from '@/lib/workshop-creation'
import { titleFrom } from '@/lib/page-title'

export function generateMetadata() {
  return titleFrom('onboarding.form', 'title')
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>
}) {
  const params = await searchParams
  const redirectTo = params.redirect ? safeRedirectPath(params.redirect) : undefined
  const session = await getCachedSession()

  if (!session?.user?.id) {
    redirect('/auth/sign-in')
  }

  // If user already has an org, skip onboarding
  const membership = await db.organizationMember.findFirst({
    where: { userId: session.user.id },
    select: { organizationId: true },
  })

  if (membership) {
    redirect('/')
  }

  // Only a super admin opens workshops, and on a self-hosted install only as
  // many as it is licensed for. Everybody else is joining one, which takes an
  // invitation from its owner.
  const [superAdmin, allowance] = await Promise.all([
    mayCreateWorkshops(session),
    organizationAllowance(session.user.id),
  ])
  // The platform's own account has nobody to be invited by, and work to do
  // without a workshop.
  if (superAdmin && !allowance.allowed) redirect('/admin')

  return (
    <div
      className={`grid-bg relative flex min-h-screen justify-center px-4 py-8 sm:px-6 sm:py-10 ${superAdmin ? 'items-start' : 'items-center'}`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-40 h-96 w-96 rounded-full bg-primary/5 blur-3xl" />
      </div>
      {superAdmin ? (
        <SetupWizard redirectTo={redirectTo} />
      ) : (
        <SingleWorkshopNotice email={session.user.email} full={!allowance.allowed} />
      )}
    </div>
  )
}
