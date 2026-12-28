import { redirect } from 'next/navigation'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { isRegistrationOpen } from '@/lib/registration-policy'
import { getCachedSession } from '@/lib/cached-session'
import { SignInForm } from './sign-in-form'
import { isDemoMode } from '@/lib/demo'
import { isCloudMode } from '@/lib/features'
import { isGoogleSignInEnabled } from '@/lib/auth-providers'
import { titleFrom } from '@/lib/page-title'

export function generateMetadata() {
  return titleFrom('common.buttons', 'signIn')
}

export const dynamic = 'force-dynamic'

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>
}) {
  const params = await searchParams
  const redirectTo = params.redirect ? safeRedirectPath(params.redirect) : undefined

  const [session, registrationOpen] = await Promise.all([getCachedSession(), isRegistrationOpen()])

  // Someone who already has a session gets sent on, the same as sign-up does.
  // Without this the marketing site's Login link lands a signed-in customer
  // on a form they have no use for, while Start free takes them straight in.
  if (session?.user?.id) {
    redirect(redirectTo || '/')
  }

  return (
    <SignInForm
      registrationDisabled={!registrationOpen}
      demoMode={isDemoMode}
      cloudMode={isCloudMode()}
      googleEnabled={isGoogleSignInEnabled()}
    />
  )
}
