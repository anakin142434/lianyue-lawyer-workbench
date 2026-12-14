import type { FastifyInstance } from 'fastify';
import { ARCHIVE_AND_KNOWLEDGE_MODULE } from '../modules/archiveAndKnowledge/index.js';

/**
 * 模块 8：案件归档与知识沉淀入库路由注册入口。
 * 边界契约见 docs/architecture/modules.md：跨案知识库与单案坚果云卷宗目录物理隔离。
 */
export function registerArchiveAndKnowledgeRoutes(_app: FastifyInstance): void {
  void ARCHIVE_AND_KNOWLEDGE_MODULE;
}
