import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Link} from '#/components/Link'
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
  return (
    <View style={[a.gap_sm]}>
      <Text style={[a.text_md, a.leading_snug]}>
        <Trans>
          Your Sparks (public likes in any Bluesky app), “Not helpful” taps and
          the Sparkable feed posts you scroll past help find posts that people
          with different perspectives both value.
        </Trans>
      </Text>
      <Text style={[a.text_md, a.leading_snug]}>
        <Trans>
          We never show what you rated, only which posts were chosen. What we
          keep is stored under a code and deleted within 90 days. To compare
          ratings, we estimate where you stand, including on politics. We never
          save it. You can stop and delete your ratings in Settings.
        </Trans>
      </Text>
      <Link to={webLinks.privacy} label={t`Privacy policy`}>
        <Text style={[a.text_md, a.underline]}>
          <Trans>Privacy policy</Trans>
        </Text>
      </Link>
    </View>
  )
}

function AgreementButton({post = false}: {post?: boolean}) {
  const {t} = useLingui()
  const label = post ? t`Agree and mark Not helpful` : t`Agree`
  return (
    <Button label={label} size="small" variant="solid" color="primary" disabled>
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
  return (
    <View
      style={[a.p_lg, a.gap_md, a.border_b, theme.atoms.border_contrast_low]}>
      <Text style={[a.text_lg, a.font_bold]}>
        <Trans>Help choose the Sparkable feed</Trans>
      </Text>
      <AgreementCopy />
      <Text style={[a.text_sm, theme.atoms.text_contrast_medium]}>
        <Trans>Rating is unavailable in this preview.</Trans>
      </Text>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        <AgreementButton />
        <Button
          label={t`Not now`}
          size="small"
          variant="outline"
          color="secondary"
          onPress={() => dismissFeedRatingsBanner(did)}>
          <ButtonText>
            <Trans>Not now</Trans>
          </ButtonText>
        </Button>
      </View>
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
          <AgreementButton post={Boolean(postUri)} />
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
