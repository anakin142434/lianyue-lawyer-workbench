import type { FastifyInstance } from 'fastify';
import { type CaseDocument } from '@litigation/shared';
import { getCaseRow, listDocuments } from '../db.js';
import { caseEvents } from '../caseManager.js';
import { getCaseOcrStatus, runCaseIncrementalOcr } from '../caseOcrService.js';
import { generateEvidenceListDocx, type EvidenceListEntry } from '../docxExporter.js';
import { OUR_EVIDENCE_FOLDER, buildEvidenceListEntries, normalizeEvidenceListEntries } from '../evidenceListRules.js';
import { extractCaseProfileFromMaterials } from '../caseProfileExtractor.js';
import {
  handleCriminalReviewCancel,
  handleCriminalReviewAbandon,
  handleCriminalReviewOcr,
  handleCriminalReviewPreflight,
  handleCriminalReviewResume,
  handleCriminalReviewStart,
  handleCriminalReviewStatus
} from '../criminalReviewService.js';

/** 模块 6：案卷梳理（案卷画像抽取、PRO 4000 增量 OCR、证据清单导出与刑事阅卷）。 */
export function registerCaseAnalysisRoutes(app: FastifyInstance): void {
  app.post<{ Params: { caseId: string } }>('/api/cases/:caseId/extract-profile', async (req, reply) => {
    if (!getCaseRow(req.params.caseId)) return reply.code(404).send({ error: '案件不存在' });
    return extractCaseProfileFromMaterials(req.params.caseId);
  });


  // Incremental PDF -> Markdown via Pro 4000 MinerU OCR (strictly queued & logged)
  app.get<{ Params: { caseId: string }; Querystring: { folderRelPath?: string } }>('/api/cases/:caseId/ocr/status', async (req, reply) => {
    const { folderRelPath } = req.query;
    if (typeof folderRelPath !== 'string' || !folderRelPath.trim()) {
      return reply.code(400).send({ error: '请先选择要识别的文件夹' });
    }
    try {
      return getCaseOcrStatus(req.params.caseId, folderRelPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return reply.code(msg === '案件不存在' ? 404 : 400).send({ error: msg });
    }
  });

  app.post<{ Params: { caseId: string }; Body: { folderRelPath?: string; selectedPaths?: string[]; retryFailed?: boolean } }>('/api/cases/:caseId/ocr/run', async (req, reply) => {
    const { folderRelPath, selectedPaths, retryFailed } = req.body || {};
    if (typeof folderRelPath !== 'string' || !folderRelPath.trim()) {
      return reply.code(400).send({ error: '请先选择要识别的文件夹' });
    }
    if (!Array.isArray(selectedPaths) || !selectedPaths.length || selectedPaths.some(item => typeof item !== 'string' || !item.trim())) {
      return reply.code(400).send({ error: '请至少勾选一份 PDF' });
    }
    if (!getCaseRow(req.params.caseId)) return reply.code(404).send({ error: '案件不存在' });

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive'
    });
    const sendSse = (event: string, data: unknown) => {
      if (!reply.raw.writableEnded) {
        reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      await runCaseIncrementalOcr(req.params.caseId, {
        folderRelPath, selectedPaths, retryFailed: retryFailed === true,
        onStatus: (d) => sendSse('status', d),
        onFileStart: (d) => sendSse('file_start', d),
        onFileProgress: (d) => sendSse('file_progress', d),
        onFileDone: (d) => sendSse('file_done', d),
        onFileError: (d) => sendSse('file_error', d),
        onDone: (d) => sendSse('done', d),
        onError: (message) => sendSse('error', { error: message })
      });
    } catch (err) {
      sendSse('error', { error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (!reply.raw.writableEnded) reply.raw.end();
    }
  });


  // Export 《证据清单》 .docx
  app.post<{ Params: { caseId: string } }>('/api/cases/:caseId/export/evidence-list', async (req, reply) => {
    const caseRow = getCaseRow(req.params.caseId);
    if (!caseRow) return reply.code(404).send({ error: '案件不存在' });
    const body = (req.body || {}) as {
      title?: string;
      entries?: Array<Partial<EvidenceListEntry>>;
      documentIds?: string[];
    };
    const caseDocs = listDocuments(req.params.caseId);
    const selected = body.documentIds ? [...new Set(body.documentIds)].map((id) => caseDocs.find((d) => d.id === id)) : null;
    if (selected?.some((d) => !d)) return reply.code(400).send({ error: '所选材料与当前案件不匹配' });
    // 编号/来源/页数/证明目的/原始路径统一由 evidenceListRules 产出（与 evidence-list 技能同一套规则）；
    // 手工条目（前端或对话工具传入）也先归一，服务端不再保留第二套机械拼接逻辑。
    const sourceDocs = selected
      ? selected.filter((d): d is CaseDocument => !!d)
      : caseDocs.filter((d) => d.folderPath.startsWith(OUR_EVIDENCE_FOLDER));
    const entries =
      body.entries && body.entries.length > 0 ? normalizeEvidenceListEntries(body.entries) : buildEvidenceListEntries(sourceDocs);
    if (entries.length === 0) {
      return reply.code(400).send({ error: '本案尚无我方证据材料，请先加入并核对证据后再生成清单' });
    }

    const created = await generateEvidenceListDocx({
      caseId: req.params.caseId,
      rootPath: caseRow.rootPath,
      profile: caseRow.profile,
      title: body.title,
      entries
    });
    caseEvents.emit('case_update', { caseId: req.params.caseId, type: 'doc_created', docId: created.id });
    return { document: created, entries };
  });


  // 刑事阅卷：精确 PDF 快照、只读预检、后台批次与续阅
  app.post('/api/cases/:caseId/criminal-review/preflight', handleCriminalReviewPreflight);
  app.post('/api/cases/:caseId/criminal-review/start', handleCriminalReviewStart);
  app.get('/api/cases/:caseId/criminal-review/status', handleCriminalReviewStatus);
  app.post('/api/cases/:caseId/criminal-review/cancel', handleCriminalReviewCancel);
  app.post('/api/cases/:caseId/criminal-review/resume', handleCriminalReviewResume);
  app.post('/api/cases/:caseId/criminal-review/abandon', handleCriminalReviewAbandon);
  app.post('/api/cases/:caseId/criminal-review/ocr', handleCriminalReviewOcr);

}
