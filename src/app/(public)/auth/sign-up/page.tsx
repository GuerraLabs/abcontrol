import { redirect } from 'next/navigation'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { db } from '@/lib/db'
import { getCachedSession } from '@/lib/cached-session'
import { SignUpForm } from './sign-up-form'
import { isRegistrationOpen } from '@/lib/registration-policy'
import { isCloudMode } from '@/lib/features'
import { isGoogleSignInEnabled } from '@/lib/auth-providers'
import { acceptInvitation } from '@/features/team/Actions/acceptInvitation'
import { titleFrom } from '@/lib/page-title'

export function generateMetadata() {
  return titleFrom('auth.signUp', 'title')
}

export const dynamic = 'force-dynamic'

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; redirect?: string; error?: string }>
}) {
  const params = await searchParams
  const inviteToken = params.invite
  const redirectTo = params.redirect ? safeRedirectPath(params.redirect) : undefined
  const oauthFailed = Boolean(params.error)

  // The three lookups do not depend on each other. This is the first page a
  // new visitor sees, so it should not pay for three round-trips in a row.
  const [session, registrationOpen, verificationSetting] = await Promise.all([
    getCachedSession(),
    // An invitation is let in either way, so nothing is looked up for one.
    inviteToken ? true : isRegistrationOpen(),
    db.systemSetting.findUnique({
      where: { key: 'email.verificationRequired' },
      select: { value: true },
    }),
  ])

  // If already authenticated, redirect to the target or home. A Google
  // sign-up with an invitation comes back here signed in and still holding
  // the token, so the invitation is accepted first; the email path does the
  // same from the form after signUp.email.
  if (session?.user?.id) {
    if (inviteToken) {
      await acceptInvitation({ token: inviteToken }).catch(() => null)
    }
    redirect(redirectTo || '/')
  }

  if (!registrationOpen) {
    redirect('/auth/sign-in')
  }

  const emailVerificationRequired = verificationSetting?.value === 'true'

  return (
    <SignUpForm
      inviteToken={inviteToken}
      emailVerificationRequired={emailVerificationRequired}
      redirectTo={redirectTo}
      cloudMode={isCloudMode()}
      googleEnabled={isGoogleSignInEnabled()}
      oauthFailed={oauthFailed}
    />
  )
}
