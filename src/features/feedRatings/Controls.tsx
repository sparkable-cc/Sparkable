import {useState} from 'react'
import {useWindowDimensions, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Divider} from '#/components/Divider'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {CircleInfo_Stroke2_Corner0_Rounded as Info} from '#/components/icons/Circle'
import {Lock_Stroke2_Corner0_Rounded as Lock} from '#/components/icons/Lock'
import {Spark_Filled_Stroke2_Corner0_Rounded as SparkIcon} from '#/components/icons/Spark'
import {Trash_Stroke2_Corner0_Rounded as Trash} from '#/components/icons/Trash'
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
  popupSeen,
  useFeedRatingsBannerDismissed,
  wasDeleted,
} from '#/features/feedRatings/storage'

function AgreementCopy({inSettings = false}: {inSettings?: boolean}) {
  const {t} = useLingui()
  const theme = useTheme()
  const copy = {
    fontSize: 13.5,
    lineHeight: 20.25,
    color: theme.name === 'light' ? '#33406B' : theme.atoms.text.color,
  }
  const points = [
    t`We show only which posts were chosen, never your taps or scrolling.`,
    t`What we keep is stored under a code, not your account, and deleted within 90 days.`,
    t`To compare ratings, we estimate where you stand, which can include politics. We never save it.`,
  ]
  return (
    <View style={[a.gap_sm]}>
      <Text style={[copy]}>
        <Trans>
          Your sparks (public likes in any Bluesky app), “Not helpful” taps and
          the Sparkable feed posts you scroll past help Sparkable find posts
          that people with different perspectives both value.
        </Trans>
      </Text>
      <View role="list" style={[a.gap_xs]}>
        {points.map(point => (
          <View key={point} role="listitem" style={[a.flex_row, a.gap_sm]}>
            <Text aria-hidden style={[copy]}>
              {'\u2022'}
            </Text>
            <Text style={[a.flex_1, copy]}>{point}</Text>
          </View>
        ))}
      </View>
      <Text style={[copy]}>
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
  size = 'medium',
  pending = false,
  onPress,
}: {
  size?: 'small' | 'medium'
  pending?: boolean
  onPress: () => void
}) {
  const {t} = useLingui()
  const label = t`Agree`
  return (
    <Button
      label={label}
      style={[{minHeight: 40, paddingHorizontal: 22, borderRadius: 999}]}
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
          width: 32,
          height: 32,
          backgroundColor: light
            ? '#E6E9FE'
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
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_xs,
          a.rounded_full,
          a.px_md,
          theme.atoms.bg_contrast_50,
          {minHeight: 40},
        ]}>
        <Check width={16} fill={theme.atoms.text_contrast_medium.color} />
        <Text style={[a.font_semi_bold, theme.atoms.text_contrast_medium]}>
          <Trans>Agreed on</Trans>{' '}
          {day
            ? i18n.date(new Date(day + 'T00:00:00Z'), {
                dateStyle: 'medium',
                timeZone: 'UTC',
              })
            : '—'}
        </Text>
      </View>
      <Button
        label={t`Stop and delete`}
        size="small"
        color="negative_subtle"
        disabled={pending}
        onPress={onWithdraw}>
        <Trash width={16} fill={theme.palette.negative_500} />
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
          borderRadius: 20,
          paddingHorizontal: 20,
          paddingVertical: 18,
          gap: 10,
          ...(light && {
            backgroundColor: '#F3F5FF',
            borderColor: '#DDE1FD',
          }),
        },
      ]}>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <SparkMark />
        <Text
          accessibilityRole="header"
          style={[
            a.flex_1,
            a.font_bold,
            {fontSize: 16, lineHeight: 21},
            light && {color: '#1C2754'},
          ]}>
          <Trans>Help choose the Sparkable feed</Trans>
        </Text>
      </View>
      <AgreementCopy />
      <View
        style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_sm, a.mt_xs]}>
        <AgreementButton pending={isPending} onPress={agree} />
        <Button
          label={t`Not now`}
          style={[{backgroundColor: 'transparent', paddingHorizontal: 10}]}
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
  const {data: agreed, isError, refetch} = useFeedRatingsAgreementQuery()
  const {mutate, isPending} = useFeedRatingsMutation()
  const markNotHelpful = useMarkNotHelpful()

  const theme = useTheme()
  const dismissed = useFeedRatingsBannerDismissed(currentAccount?.did ?? '')
  const [confirming, setConfirming] = useState(false)
  const [details, setDetails] = useState(false)
  const [saving, setSaving] = useState(false)
  const managing = !postUri && agreed === true
  const title = postUri ? t`Not helpful` : t`Help choose the Sparkable feed`
  function agree() {
    if (postUri) {
      setSaving(true)
      void markNotHelpful(postUri, {consent: !agreed}).then(ok => {
        setSaving(false)
        if (ok) control.close()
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

  const pending = isPending || saving
  const body = [
    {
      fontSize: 13.5,
      lineHeight: 20.25,
      color:
        theme.name === 'light'
          ? '#33406B'
          : theme.atoms.text_contrast_high.color,
    },
  ]
  const cancel = (
    <Button
      label={t`Cancel`}
      size="small"
      variant="ghost"
      color="secondary"
      onPress={() => (confirming ? setConfirming(false) : control.close())}
      disabled={pending}>
      <ButtonText>
        <Trans>Cancel</Trans>
      </ButtonText>
    </Button>
  )
  if (confirming)
    return (
      <Dialog.ScrollableInner
        label={t`Stop and delete your ratings?`}
        contentContainerStyle={[a.gap_md]}>
        <Text
          accessibilityRole="header"
          style={[
            a.font_bold,
            {fontSize: 19, lineHeight: 24},
            theme.name === 'light' && {color: '#1C2754'},
            web({paddingRight: 32}),
          ]}>
          <Trans>Stop and delete your ratings?</Trans>
        </Text>
        <Text style={body}>
          <Trans>
            Everything Sparkable kept from your ratings is deleted for good. It
            can’t be brought back.
          </Trans>
        </Text>
        <Text style={body}>
          <Trans>
            Posts you hid with “Not helpful” show again on this device. Your
            sparks stay on Bluesky as likes but stop counting.
          </Trans>
        </Text>
        <Text style={body}>
          <Trans>You can agree again anytime and start fresh.</Trans>
        </Text>
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm, a.mt_xs]}>
          <Button
            label={t`Stop and delete`}
            color="negative"
            size="medium"
            disabled={pending}
            onPress={withdraw}>
            <ButtonText>
              <Trans>Stop and delete</Trans>
            </ButtonText>
          </Button>
          {cancel}
        </View>
        <Dialog.Close />
      </Dialog.ScrollableInner>
    )
  return (
    <Dialog.ScrollableInner label={title} contentContainerStyle={[a.gap_md]}>
      <View
        style={[a.flex_row, a.align_center, a.gap_sm, web({paddingRight: 32})]}>
        {postUri ? <Minus size={22} /> : <SparkMark />}
        <Text
          accessibilityRole="header"
          style={[
            a.flex_1,
            a.font_bold,
            {fontSize: 19, lineHeight: 24},
            theme.name === 'light' && {color: '#1C2754'},
          ]}>
          {title}
        </Text>
      </View>
      {postUri ? (
        <>
          <Text style={body}>
            <Trans>
              Misleading or false, mean or unfair, adds nothing, or just not for
              you.
            </Trans>
          </Text>
          <Text style={body}>
            <Trans>
              Hides the post for you on this device. Together with Sparks, it
              helps decide which posts stay in the Sparkable feed.
            </Trans>
          </Text>
          <Text
            accessibilityRole="button"
            accessibilityState={{expanded: details}}
            onPress={() => setDetails(!details)}
            style={[a.underline, {color: theme.palette.primary_500}]}>
            <Trans>How our bridging algorithm works</Trans>
          </Text>
          {details && (
            <Text style={body}>
              <Trans>
                We look for posts valued by readers who usually rate
                differently. When readers across those groups find a post
                unhelpful, it may leave the feed.
              </Trans>
            </Text>
          )}
          <View style={[a.flex_row, a.gap_xs, a.align_center]}>
            <Lock width={15} fill={theme.atoms.text_contrast_medium.color} />
            <Text
              style={[a.flex_1, a.text_sm, theme.atoms.text_contrast_medium]}>
              <Trans>
                Private. Never shown to anyone, not even as a total.
              </Trans>
            </Text>
          </View>
          {!agreed && (
            <>
              <Divider style={[a.my_xs]} />
              <Text style={[a.font_bold, a.text_lg]}>
                <Trans>Help choose the Sparkable feed</Trans>
              </Text>
              <AgreementCopy />
            </>
          )}
        </>
      ) : (
        <>
          {!managing && dismissed && (
            <View
              style={[
                a.flex_row,
                a.gap_sm,
                a.rounded_md,
                a.p_md,
                theme.atoms.bg_contrast_50,
              ]}>
              <Info width={16} fill={theme.atoms.text_contrast_medium.color} />
              <Text style={[a.flex_1, ...body]}>
                {currentAccount && wasDeleted(currentAccount.did)
                  ? t`Your ratings were deleted. Nothing is collected, and your sparks don’t count.`
                  : t`You chose “Not now”. Nothing is collected, and your sparks don’t count.`}
              </Text>
            </View>
          )}
          <AgreementCopy inSettings />
        </>
      )}
      {managing ? (
        <>
          <Divider style={[a.my_xs]} />
          <Agreed pending={pending} onWithdraw={() => setConfirming(true)} />
        </>
      ) : (
        <>
          <PreviewNotice />
          {isError && (
            <Button
              label={t`Retry`}
              color="secondary"
              size="small"
              onPress={() => void refetch()}>
              <ButtonText>
                <Trans>Couldn’t check your agreement. Retry</Trans>
              </ButtonText>
            </Button>
          )}
          <View
            style={[
              a.flex_row,
              a.flex_wrap,
              a.align_center,
              a.gap_sm,
              a.mt_xs,
            ]}>
            {postUri ? (
              <Button
                label={
                  agreed
                    ? t`Mark “Not helpful”`
                    : t`Agree and mark “Not helpful”`
                }
                size="medium"
                color="primary"
                style={[{paddingHorizontal: 16, maxWidth: '100%'}]}
                disabled={
                  !feedRatingsConnected || pending || agreed === undefined
                }
                onPress={agree}>
                <ButtonText>
                  {agreed
                    ? t`Mark “Not helpful”`
                    : t`Agree and mark “Not helpful”`}
                </ButtonText>
              </Button>
            ) : (
              <AgreementButton
                pending={pending || agreed === undefined}
                onPress={agree}
              />
            )}
            {postUri
              ? cancel
              : !dismissed && (
                  <Button
                    label={t`Not now`}
                    style={[
                      {backgroundColor: 'transparent', paddingHorizontal: 10},
                    ]}
                    size="medium"
                    variant="ghost"
                    color="primary"
                    disabled={pending}
                    onPress={() => {
                      if (currentAccount)
                        dismissFeedRatingsBanner(currentAccount.did)
                      control.close()
                    }}>
                    <ButtonText style={[a.underline]}>
                      <Trans>Not now</Trans>
                    </ButtonText>
                  </Button>
                )}
          </View>
        </>
      )}
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}

function Minus({size = 18}: {size?: number}) {
  const theme = useTheme()
  const color =
    theme.name === 'light' ? '#5A628A' : theme.atoms.text_contrast_medium.color
  return (
    <View
      aria-hidden
      style={[
        a.rounded_full,
        a.align_center,
        a.justify_center,
        {width: size, height: size, borderWidth: 1.7, borderColor: color},
      ]}>
      <View style={{width: size * 0.48, height: 1.7, backgroundColor: color}} />
    </View>
  )
}
export function NotHelpfulButton({uri, did}: {uri: string; did: string}) {
  const {t} = useLingui()
  const theme = useTheme()
  const {width} = useWindowDimensions()
  const control = Dialog.useDialogControl()
  const {data: agreed} = useFeedRatingsAgreementQuery()
  const mark = useMarkNotHelpful()
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button
        testID="postNotHelpful"
        label={t`Not helpful`}
        disabled={busy}
        variant="ghost"
        color="secondary"
        style={[
          a.flex_row,
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            backgroundColor: 'transparent',
            height: 38,
            minWidth: 38,
            gap: 6,
            paddingHorizontal: width < 800 ? 0 : 12,
          },
        ]}
        onPress={() => {
          if (!agreed || !popupSeen(did)) {
            control.open()
            return
          }
          setBusy(true)
          void mark(uri).finally(() => setBusy(false))
        }}>
        <Minus />
        {width >= 800 && (
          <Text
            style={[
              a.font_medium,
              {
                fontSize: 13,
                color:
                  theme.name === 'light'
                    ? '#5A628A'
                    : theme.atoms.text_contrast_medium.color,
              },
            ]}>
            <Trans>Not helpful</Trans>
          </Text>
        )}
      </Button>
      <FeedRatingsDialog control={control} postUri={uri} />
    </>
  )
}

export function HiddenRow({uri}: {uri: string}) {
  const {t} = useLingui()
  const {mutate, isPending} = useFeedRatingsMutation()
  return (
    <View
      style={[a.flex_row, a.align_center, a.justify_center, a.gap_sm, a.py_md]}>
      <Minus />
      <Text>
        <Trans>Hidden ·</Trans>
      </Text>
      <Button
        label={t`Undo`}
        size="small"
        variant="ghost"
        color="primary"
        disabled={isPending}
        onPress={() =>
          mutate([{kind: 'clear', post: uri}], {
            onError: () =>
              showSaveError(t`Couldn’t undo Not helpful. Try again.`),
          })
        }>
        <ButtonText style={[a.underline]}>
          <Trans>Undo</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
