import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Spark_Filled_Stroke2_Corner0_Rounded as SparkIcon} from '#/components/icons/Spark'
import {InlineLinkText} from '#/components/Link'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {
  dismissFeedRatingsBanner,
  feedRatingsPreview,
  hideFeedRatingsPost,
  useFeedRatingsBannerDismissed,
} from '#/features/feedRatings/storage'

function AgreementCopy() {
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
        <Trans>Stop and delete anytime in Settings.</Trans>{' '}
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
}: {
  post?: boolean
  size?: 'small' | 'medium'
}) {
  const {t} = useLingui()
  const label = post ? t`Agree and mark Not helpful` : t`Agree`
  return (
    <Button label={label} size={size} color="primary" disabled>
      <ButtonText>{label}</ButtonText>
    </Button>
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
  if (dismissed) return null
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
        <Text
          accessibilityRole="header"
          style={[a.flex_1, a.text_lg, a.font_bold]}>
          <Trans>Help choose the Sparkable feed</Trans>
        </Text>
      </View>
      <AgreementCopy />
      <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm]}>
        <AgreementButton />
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
      <Text style={[a.text_sm, theme.atoms.text_contrast_medium]}>
        <Trans>Rating is unavailable in this preview.</Trans>
      </Text>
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
  const {t} = useLingui()
  const {currentAccount} = useSession()
  const title = postUri ? t`Not helpful` : t`Help choose the Sparkable feed`

  function hide() {
    if (!currentAccount || !postUri) return
    const undo = hideFeedRatingsPost(currentAccount.did, postUri)
    control.close()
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
  }

  return (
    <Dialog.Outer control={control}>
      <Dialog.ScrollableInner label={title} style={[a.gap_md]}>
        <Text style={[a.text_xl, a.font_bold]}>{title}</Text>
        {postUri && (
          <Text style={[a.text_md, a.leading_snug]}>
            <Trans>
              Hide this post on this device. With your agreement, “Not helpful”
              also helps decide which posts stay in the Sparkable feed.
            </Trans>
          </Text>
        )}
        <AgreementCopy />
        <Text style={[a.text_sm]}>
          <Trans>Rating is unavailable in this preview.</Trans>
        </Text>
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
          <AgreementButton post={Boolean(postUri)} size="small" />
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
        <Dialog.Close />
      </Dialog.ScrollableInner>
    </Dialog.Outer>
  )
}
