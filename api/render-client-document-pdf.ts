import type { VercelRequest, VercelResponse } from '@vercel/node'
import chromium from '@sparticuz/chromium-min'
import puppeteer from 'puppeteer-core'
import { createClient } from '@supabase/supabase-js'

/** Chromium pack for @sparticuz/chromium-min (matches puppeteer-core 26 / Chrome 158). */
const DEFAULT_CHROMIUM_PACK_URL =
  'https://github.com/Sparticuz/chromium/releases/download/v158.0.1/chromium-v158.0.1-pack.x64.tar'

const MAX_HTML_BYTES = 2_000_000

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim()
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!supabaseUrl || !anonKey) {
    return res.status(503).json({ error: 'server_not_configured' })
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userData, error: userErr } = await userClient.auth.getUser()
  if (userErr || !userData.user) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  const htmlBase64 = (req.body as { html_base64?: string } | undefined)?.html_base64?.trim()
  if (!htmlBase64) {
    return res.status(400).json({ error: 'invalid_payload' })
  }

  let html: string
  try {
    const buf = Buffer.from(htmlBase64, 'base64')
    if (buf.byteLength > MAX_HTML_BYTES) {
      return res.status(400).json({ error: 'payload_too_large' })
    }
    html = buf.toString('utf-8')
  } catch {
    return res.status(400).json({ error: 'invalid_payload' })
  }

  const packUrl = process.env.CHROMIUM_PACK_URL?.trim() || DEFAULT_CHROMIUM_PACK_URL

  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null
  try {
    chromium.setGraphicsMode = false
    browser = await puppeteer.launch({
      args: chromium.args,
      defaultViewport: { width: 794, height: 1123, deviceScaleFactor: 1 },
      executablePath: await chromium.executablePath(packUrl),
      headless: chromium.headless,
    })
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle0', timeout: 25_000 })
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '12mm', right: '12mm', bottom: '12mm', left: '12mm' },
    })
    await browser.close()
    browser = null

    return res.status(200).json({ pdf_base64: Buffer.from(pdf).toString('base64') })
  } catch (e) {
    if (browser) {
      await browser.close().catch(() => undefined)
    }
    const details = e instanceof Error ? e.message : 'pdf_render_failed'
    return res.status(500).json({ error: 'pdf_render_failed', details })
  }
}