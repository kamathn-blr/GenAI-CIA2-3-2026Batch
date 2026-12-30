export default function handler(req, res) {
  res.status(200).json({
    status: 'ok',
    service: 'knowsphere-ai',
    timestamp: new Date().toISOString(),
  })
}
