import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Divider} from '#/components/Divider'
import {Spark_Filled_Stroke2_Corner0_Rounded as SparkIcon} from '#/components/icons/Spark'
import {InlineLinkText} from '#/components/Link'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {
  feedRatingsConnected,
  useFeedRatingsAgreedDay,
  useFeedRatingsAgreementQuery,
  useFeedRatingsMutation,
} from '#/features/feedRatings/api'
import {
  dismissFeedRatingsBanner,
  feedRatingsPreview,
  hideFeedRatingsPost,
  useFeedRatingsBannerDismissed,
} from '#/features/feedRatings/storage'

function AgreementCopy({inSettings = false}: {inSettings?: boolean}) {
  const {t} = useLingui()
  const points = [
    t`We show only which posts were chosen, never your taps or scrolling.`,
    t`What we keep is stored under a code, not your account, and deleted within 90 days.`,
    t`To compare ratings, we estimate where you stand, which can include politics. We never save it.`,
  ]
  return (
    <View style={[a.gap_sm]}>
      <Text style={[a.text_md, a.leading_snug]}>
        <Trans>
          Your Sparks (public likes in any Bluesky app), “Not helpful” taps and
          the Sparkable feed posts you scroll past help find posts that people
          with different perspectives both value.
        </Trans>
      </Text>
      <View role="list" style={[a.gap_xs]}>
        {points.map(point => (
          <View key={point} role="listitem" style={[a.flex_row, a.gap_sm]}>
            <Text aria-hidden style={[a.text_md, a.leading_snug]}>
              {'\u2022'}
            </Text>
            <Text style={[a.flex_1, a.text_md, a.leading_snug]}>{point}</Text>
          </View>
        ))}
      </View>
      <Text style={[a.text_md, a.leading_snug]}>
        {inSettings ? (
          <Trans>Stop and delete anytime here.</Trans>
        ) : (
          <Trans>Stop and delete anytime in Settings.</Trans>
        )}{' '}
        <InlineLinkText to={webLinks.privacy} label={t`Privacy policy`}>
          <Trans>Privacy policy</Trans>
        </InlineLinkText>
      </Text>
    </View>
  )
}

function AgreementButton({
  post = false,
  size = 'medium',
  pending = false,
  onPress,
}: {
  post?: boolean
  size?: 'small' | 'medium'
  pending?: boolean
  onPress: () => void
}) {
  const {t} = useLingui()
  const label = post ? t`Agree and mark Not helpful` : t`Agree`
  return (
    <Button
      label={label}
      size={size}
      color="primary"
      disabled={!feedRatingsConnected || pending}
      onPress={onPress}>
      <ButtonText>{label}</ButtonText>
    </Button>
  )
}

function PreviewNotice() {
  const theme = useTheme()
  if (feedRatingsConnected) return null
  return (
    <Text style={[a.text_sm, theme.atoms.text_contrast_medium]}>
      <Trans>Rating is unavailable in this preview.</Trans>
    </Text>
  )
}

function showSaveError(message: string) {
  Toast.show(message, {type: 'error'})
}

/**
 * Hides a post on this device and marks it Not helpful. Pass `consent` when
 * the reader agrees in the same step, so both are sent together.
 */
export function useMarkNotHelpful() {
  const {t} = useLingui()
  const {currentAccount} = useSession()
  const {mutateAsync} = useFeedRatingsMutation()

  return async function markNotHelpful(
    postUri: string,
    {consent = false}: {consent?: boolean} = {},
  ) {
    if (!currentAccount) return false
    try {
      await mutateAsync([
        ...(consent ? [{kind: 'consent' as const}] : []),
        {kind: 'notHelpful', post: postUri},
      ])
    } catch {
      showSaveError(t`Couldn’t mark this post Not helpful. Try again.`)
      return false
    }
    const unhide = hideFeedRatingsPost(currentAccount.did, postUri)
    function undo() {
      unhide()
      mutateAsync([{kind: 'clear', post: postUri}]).catch(() => {
        showSaveError(t`Couldn’t undo Not helpful. Try again.`)
      })
    }
    Toast.show(
      <Toast.Outer>
        <Toast.Text>
          <Trans>Marked Not helpful</Trans>
        </Toast.Text>
        <Toast.Action label={t`Undo`} onPress={undo}>
          <Trans>Undo</Trans>
        </Toast.Action>
      </Toast.Outer>,
    )
    return true
  }
}

function SparkMark() {
  const theme = useTheme()
  const light = theme.name === 'light'
  return (
    <View
      aria-hidden
      style={[
        a.align_center,
        a.justify_center,
        a.rounded_full,
        {
          width: 36,
          height: 36,
          backgroundColor: light
            ? theme.palette.primary_50
            : theme.atoms.bg_contrast_100.backgroundColor,
        },
      ]}>
      <SparkIcon width={16} fill={theme.palette.primary_500} />
    </View>
  )
}

function Agreed({
  pending,
  onWithdraw,
}: {
  pending: boolean
  onWithdraw: () => void
}) {
  const {t, i18n} = useLingui()
  const theme = useTheme()
  const day = useFeedRatingsAgreedDay()
  return (
    <View
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
      ]}>
      {day && (
        <View style={[a.gap_2xs]}>
          <Text style={[a.text_sm, theme.atoms.text_contrast_medium]}>
            <Trans>Agreed on</Trans>
          </Text>
          <Text style={[a.text_md, a.font_bold]}>
            {i18n.date(new Date(`${day}T00:00:00Z`), {
              dateStyle: 'medium',
              timeZone: 'UTC',
            })}
          </Text>
        </View>
      )}
      <Button
        label={t`Stop and delete`}
        size="small"
        color="negative_subtle"
        disabled={pending}
        onPress={onWithdraw}>
        <ButtonText>
          <Trans>Stop and delete</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}

export function FeedRatingsBanner() {
  const {currentAccount} = useSession()
  return (
    <>
      {feedRatingsPreview && currentAccount && (
        <Banner key={currentAccount.did} did={currentAccount.did} />
      )}
    </>
  )
}

function Banner({did}: {did: string}) {
  const {t} = useLingui()
  const theme = useTheme()
  const dismissed = useFeedRatingsBannerDismissed(did)
  const {data: agreed} = useFeedRatingsAgreementQuery()
  const {mutate, isPending} = useFeedRatingsMutation()
  if (dismissed) return null
  // Wait for the answer rather than flash the banner at readers who agreed.
  if (feedRatingsConnected && agreed !== false) return null

  function agree() {
    mutate([{kind: 'consent'}], {
      onSuccess: () =>
        Toast.show(
          t`Thanks. Your ratings now help choose the Sparkable feed.`,
          {
            type: 'success',
          },
        ),
      onError: () => showSaveError(t`Couldn’t save your agreement. Try again.`),
    })
  }
  const light = theme.name === 'light'
  return (
    <View
      style={[
        a.mx_sm,
        a.my_sm,
        a.p_lg,
        a.gap_md,
        a.border,
        light ? null : theme.atoms.bg_contrast_25,
        light ? null : theme.atoms.border_contrast_low,
        {
          borderRadius: 24,
          ...(light && {
            backgroundColor: theme.palette.primary_25,
            borderColor: theme.palette.primary_100,
          }),
        },
      ]}>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <SparkMark />
        <Text
          accessibilityRole="header"
          style={[a.flex_1, a.text_lg, a.font_bold]}>
          <Trans>Help choose the Sparkable feed</Trans>
        </Text>
      </View>
      <AgreementCopy />
      <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
        <AgreementButton pending={isPending} onPress={agree} />
        <Button
          label={t`Not now`}
          size="medium"
          variant="ghost"
          color="primary"
          onPress={() => dismissFeedRatingsBanner(did)}>
          <ButtonText style={[a.underline]}>
            <Trans>Not now</Trans>
          </ButtonText>
        </Button>
      </View>
      <PreviewNotice />
    </View>
  )
}

export function FeedRatingsDialog({
  control,
  postUri,
}: {
  control: ReturnType<typeof Dialog.useDialogControl>
  postUri?: string
}) {
  return (
    <Dialog.Outer control={control}>
      <DialogInner control={control} postUri={postUri} />
    </Dialog.Outer>
  )
}

function DialogInner({
  control,
  postUri,
}: {
  control: ReturnType<typeof Dialog.useDialogControl>
  postUri?: string
}) {
  const {t} = useLingui()
  const {currentAccount} = useSession()
  const {data: agreed} = useFeedRatingsAgreementQuery()
  const {mutate, isPending} = useFeedRatingsMutation()
  const markNotHelpful = useMarkNotHelpful()
  const managing = !postUri && agreed === true
  const title = postUri ? t`Not helpful` : t`Help choose the Sparkable feed`

  function hide() {
    if (!currentAccount || !postUri) return
    const undo = hideFeedRatingsPost(currentAccount.did, postUri)
    control.close(() => {
      Toast.show(
        <Toast.Outer>
          <Toast.Text>
            <Trans>Hidden</Trans>
          </Toast.Text>
          <Toast.Action label={t`Undo`} onPress={undo}>
            <Trans>Undo</Trans>
          </Toast.Action>
        </Toast.Outer>,
      )
    })
  }

  function agree() {
    if (postUri) {
      // The toast from markNotHelpful must wait for the dialog to close.
      control.close(() => {
        void markNotHelpful(postUri, {consent: true})
      })
      return
    }
    mutate([{kind: 'consent'}], {
      onSuccess: () =>
        control.close(() =>
          Toast.show(
            t`Thanks. Your ratings now help choose the Sparkable feed.`,
            {type: 'success'},
          ),
        ),
      onError: () => showSaveError(t`Couldn’t save your agreement. Try again.`),
    })
  }

  function withdraw() {
    mutate([{kind: 'withdraw'}], {
      onSuccess: () =>
        control.close(() =>
          Toast.show(t`Stopped. Your ratings were deleted.`, {
            type: 'success',
          }),
        ),
      onError: () => showSaveError(t`Couldn’t delete your ratings. Try again.`),
    })
  }

  return (
    <Dialog.ScrollableInner label={title} style={[a.gap_md]}>
      {/* Leave room for the close button in the corner on web. */}
      <Text
        accessibilityRole="header"
        style={[a.text_xl, a.font_bold, web({paddingRight: 32})]}>
        {title}
      </Text>
      {postUri && (
        <Text style={[a.text_md, a.leading_snug]}>
          <Trans>
            Hide this post on this device. With your agreement, “Not helpful”
            also helps decide which posts stay in the Sparkable feed.
          </Trans>
        </Text>
      )}
      <AgreementCopy inSettings={!postUri} />
      {managing ? (
        <>
          <Divider />
          <Agreed pending={isPending} onWithdraw={withdraw} />
        </>
      ) : (
        <>
          <PreviewNotice />
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            <AgreementButton
              post={Boolean(postUri)}
              size="small"
              pending={isPending}
              onPress={agree}
            />
            {postUri && (
              <Button
                label={t`Hide on this device`}
                size="small"
                variant="solid"
                color="secondary"
                onPress={hide}>
                <ButtonText>
                  <Trans>Hide on this device</Trans>
                </ButtonText>
              </Button>
            )}
            <Button
              label={t`Cancel`}
              size="small"
              variant="ghost"
              color="secondary"
              onPress={() => control.close()}>
              <ButtonText>
                <Trans>Cancel</Trans>
              </ButtonText>
            </Button>
          </View>
        </>
      )}
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
