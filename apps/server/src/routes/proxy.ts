import { Router } from 'express'
import { proxyChannelStream, proxyVodStream, proxyEpisodeStream, proxySegment } from '../services/proxyService'
import { requireProfile } from '../middleware/identity'

const router = Router()

router.get('/stream/channel/:id', requireProfile, proxyChannelStream)
router.get('/stream/vod/:id', requireProfile, proxyVodStream)
router.get('/stream/episode/:id', requireProfile, proxyEpisodeStream)
// Segment URLs are opaque base64url-encoded CDN targets with no channel/source
// id to check ownership against — the real check happened upstream when the
// manifest containing these URLs was fetched. Deliberately ungated.
router.get('/segment', proxySegment)

export default router
