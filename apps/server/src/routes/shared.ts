import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply } from 'fastify';
import { FilingInputError } from '@litigation/shared';
import { RETAINER_TEMPLATE_SLOT_MISSING, RetainerInputError, RetainerTemplateSlotError } from '../retainerService.js';
import { inferRetainerFieldPaths } from '../retainerValidation.js';

/**
 * 委托手续生成失败的错误映射：
 * - 模板缺必需槽位 → 400 + code=RETAINER_TEMPLATE_SLOT_MISSING + missing/template；
 * - 用户输入校验错误 → 保留 {message}，追加 fieldPaths 字段定位；
 * - 其余系统错误继续抛给框架 → 500。
 */
export function replyRetainerError(reply: FastifyReply, error: unknown) {
  if (error instanceof RetainerTemplateSlotError) {
    return reply.code(400).send({
      error: error.message,
      code: RETAINER_TEMPLATE_SLOT_MISSING,
      missing: error.missing,
      template: error.template
    });
  }
  if (error instanceof RetainerInputError) {
    const fieldPaths = error.fieldPaths ?? inferRetainerFieldPaths(error.message).map((field) => ({
      field,
      label: field,
      message: error.message
    }));
    return reply.code(400).send({ message: error.message, fieldPaths });
  }
  if (error instanceof FilingInputError) {
    return reply.code(400).send({ message: error.message });
  }
  throw error;
}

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
