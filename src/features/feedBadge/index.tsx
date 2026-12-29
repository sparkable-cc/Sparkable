import {type StyleProp, View, type ViewStyle} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useQuery} from '@tanstack/react-query'

import {createServiceClient} from '#/lib/lexClient'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {atoms as a, useTheme} from '#/alf'
import {Button} from '#/components/Button'
import {createSVG} from '#/components/icons/TEMPLATE'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {SPARKABLE_FEED_DID} from '#/env'
import {useFeedFeedbackContext} from '#/features/feedFeedback'
import {cc} from '#/lexicons'

type Badges = {posts: Set<string>; everywhere: boolean}

const useFeedBadgesQueryKeyRoot = 'feed-badges'

/**
 * Every post with the badge. The app downloads the whole list, without the
 * reader's account, and checks posts on the device. So the feed service never
 * learns which posts someone looks at.
 */
export function useFeedBadgesQuery() {
  return useQuery({
    queryKey: createQueryKey(useFeedBadgesQueryKeyRoot, {}),
    queryFn: async ({client, queryKey}): Promise<Badges> => {
      try {
        const {posts, everywhere} = await createServiceClient(
          SPARKABLE_FEED_DID!.replace('did:web:', 'https://'),
        ).call(cc.sparkable.feed.getBadges, {})
        return {posts: new Set(posts), everywhere}
      } catch {
        /*
         * Keep the last list until the next hourly download. An error would
         * make every post that scrolls into view ask again.
         */
        return (
          client.getQueryData<Badges>(queryKey) ?? {
            posts: new Set(),
            everywhere: false,
          }
        )
      }
    },
    staleTime: STALE.HOURS.ONE,
    refetchInterval: STALE.HOURS.ONE,
    gcTime: STALE.HOURS.ONE,
    enabled: Boolean(SPARKABLE_FEED_DID),
  })
}

/**
 * The line "Appreciated by people with different perspectives" on a post that
 * readers who usually disagree both sparked. Renders nothing on other posts,
 * and nothing outside the Sparkable feed until the service turns that on.
 */
export function FeedBadge({
  uri,
  ...props
}: {
  uri: string
  large?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const {data: badges} = useFeedBadgesQuery()
  const {feedSourceInfo} = useFeedFeedbackContext()
  const inSparkableFeed =
    feedSourceInfo?.type === 'feed' &&
    feedSourceInfo.view?.did === SPARKABLE_FEED_DID
  if (!badges?.posts.has(uri)) return null
  if (!badges.everywhere && !inSparkableFeed) return null
  return <Badge {...props} />
}

function Badge({
  large = false,
  style,
}: {
  large?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const control = Prompt.usePromptControl()
  const title = l`Appreciated by people with different perspectives`
  const color = t.palette.primary_700
  return (
    <View style={[a.align_start, style]}>
      <Button
        testID="feedBadge"
        label={title}
        accessibilityHint={l`Opens an explanation`}
        hitSlop={{top: 12, bottom: 12, left: 8, right: 8}}
        // The medal hangs left of the text, like the icon in "Reposted by".
        style={[a.align_start, {gap: 5}, !large && {marginLeft: -19}]}
        onPress={control.open}>
        {({hovered}) => (
          <>
            <Medal
              width={large ? 16 : 14}
              fill={color}
              style={{marginTop: 2}}
            />
            <Text
              style={[
                a.flex_shrink,
                large ? a.text_md : a.text_sm,
                a.font_medium,
                a.leading_snug,
                hovered && a.underline,
                {color},
              ]}>
              {title}
            </Text>
          </>
        )}
      </Button>
      <Prompt.Outer control={control}>
        <Prompt.Content>
          <Prompt.TitleText>{title}</Prompt.TitleText>
          <Prompt.DescriptionText>
            <Trans>
              Readers who usually rate posts differently both sparked this one.
            </Trans>
          </Prompt.DescriptionText>
          <Prompt.DescriptionText>
            <Trans>
              Most posts never go through the Sparkable feed, so a missing badge
              says nothing about a post.
            </Trans>
          </Prompt.DescriptionText>
        </Prompt.Content>
        <Prompt.Actions>
          <Prompt.Action cta={l`Okay`} onPress={() => {}} />
        </Prompt.Actions>
      </Prompt.Outer>
    </View>
  )
}

/** A filled medal. The ring is a gap, so it shows the background. */
const Medal = createSVG({
  viewBox: '0 0 24 24',
  elements: [
    {
      type: 'path',
      d: 'M6.8 12L3.4 17.89L7 17.66L8.6 20.89L12 15ZM12 15L15.4 20.89L17 17.66L20.6 17.89L17.2 12Z',
      fill: 'currentColor',
      stroke: 'currentColor',
      strokeWidth: 1.2,
      strokeLinejoin: 'round',
    },
    {
      type: 'path',
      d: 'M5.4 9a6.6 6.6 0 1 0 13.2 0a6.6 6.6 0 1 0 -13.2 0ZM8 9a4 4 0 1 0 8 0a4 4 0 1 0 -8 0ZM9.4 9a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0Z',
      fill: 'currentColor',
      fillRule: 'evenodd',
      clipRule: 'evenodd',
    },
  ],
})
