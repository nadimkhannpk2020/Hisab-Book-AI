import { Request, Response, Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

export function createAndroidDistributionRouter(): Router {
  const router = Router();

  // Serve Google Play Store Trusted Web Activity (TWA) Digital Asset Links
  router.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const assetLinksPath = path.join(ROOT_DIR, 'public', '.well-known', 'assetlinks.json');
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (fs.existsSync(assetLinksPath)) {
      res.sendFile(assetLinksPath);
      return;
    }
    res.json([]);
  });

  // Live Play Store–compliant Privacy Policy URL (required by Google Play Console)
  router.get('/privacy', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy – HISABBOOK AI</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 0 auto; padding: 32px 20px; line-height: 1.65; color: #0f172a; background: #f8fafc; }
    h1 { font-size: 1.8rem; margin-bottom: 4px; color: #0f766e; }
    h2 { font-size: 1.15rem; margin-top: 28px; color: #0f172a; }
    .meta { color: #64748b; font-size: 0.9rem; margin-bottom: 24px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    a { color: #0f766e; }
  </style>
</head>
<body>
  <div class="card">
    <h1>HISABBOOK AI – Privacy Policy</h1>
    <p class="meta">Effective Date: ${new Date().toISOString().slice(0, 10)} · Package ID: com.hisabbook.ai</p>

    <h2>1. Local-First Financial Data Storage</h2>
    <p>HISABBOOK AI stores your expenses, income records, categories, budgets, recurring rules, bill reminders, and uploaded bill attachments locally on your device using IndexedDB. You retain full ownership of your data and may export JSON/Excel/PDF/CSV backups or delete all data at any time from Settings.</p>

    <h2>2. Camera &amp; File Upload Permission (AI Bill Scanner)</h2>
    <p>Camera and gallery/file access are requested only when you actively tap <strong>Scan Bill</strong> to photograph or upload a receipt, invoice, or PDF bill. Submitted bill documents are processed solely to extract vendor, date, line items, and totals for your review before saving.</p>

    <h2>3. Microphone Permission (AI Voice Assistant)</h2>
    <p>Microphone access is requested only when you actively tap the microphone button in <strong>Voice Entry</strong>. Voice transcripts are used solely to interpret your Hindi, English, or Hinglish expense command and require your explicit confirmation before saving any transaction.</p>

    <h2>4. No Sale of Personal Data</h2>
    <p>HISABBOOK AI does not sell, rent, or trade your personal or financial information to third parties or advertising networks.</p>

    <h2>5. Security &amp; Data Deletion</h2>
    <p>You can enable an optional 4-digit local App Lock PIN in Settings. To permanently remove all locally stored records, open <strong>Profile / Settings &rarr; Reset Data</strong> or uninstall the application.</p>

    <p style="margin-top: 28px;"><a href="/">&larr; Back to HISABBOOK AI</a></p>
  </div>
</body>
</html>`);
  });

  return router;
}
