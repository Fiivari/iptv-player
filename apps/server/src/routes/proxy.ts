import { Router } from 'express'
import { proxyChannelStream } from '../services/proxyService'

const router = Router()

router.get('/stream/channel/:id', proxyChannelStream)

export default router
