import type { FastifyInstance } from 'fastify';
import { CONTRACT_REVIEW_MODULE } from '../modules/contractReview/index.js';

/**
 * 模块 4：合同审查（主页面独立板块 · 方案 B）路由注册入口。
 * 边界契约见 docs/architecture/modules.md：
 * - 严禁向 cases 表写独立诉讼案件；
 * - 支持关联常年顾问、正式案件及未委托「临时项目（temp_projects）」。
 */
export function registerContractReviewRoutes(_app: FastifyInstance): void {
  void CONTRACT_REVIEW_MODULE;
}
