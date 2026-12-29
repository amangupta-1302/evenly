import app from '../../server/app'

export default (req: Request) => app.fetch(req)

export const config = {
  path: '/api/login',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 10 },
}
