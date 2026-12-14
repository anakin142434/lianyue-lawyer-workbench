import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply } from 'fastify';

export const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

export function intakePreviewMime(fileName: string): string | undefined {
  const mime = MIME_BY_EXT[path.extname(fileName).toLowerCase()];
  return mime === 'application/pdf' || mime?.startsWith('image/') ? mime : undefined;
}

export function sendIntakeOriginal(
  reply: FastifyReply,
  original: { fileName: string; stream: fs.ReadStream },
  download = false
) {
  const mime = download ? undefined : intakePreviewMime(original.fileName);
  const encoded = encodeURIComponent(original.fileName).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return reply.type(mime || 'application/octet-stream')
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'no-store')
    .header('Content-Disposition', `${mime ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`)
    .send(original.stream);
}
